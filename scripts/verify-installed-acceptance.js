'use strict';

// Runs the offline acceptance cases of the Brightdesk offline-first test matrix against the INSTALLED Brightdesk
// Decks, the program a customer gets from the installer. The internet is replaced by a stand-in that refuses every
// request (or, once "connected", lets a secure connection begin and then hangs up) and keeps the first bytes of
// each one, so the check can prove which places were asked for and that no customer words went with them.
//
// Cases (see docs/architecture/OFFLINE_FIRST_TEST_EXECUTION_MATRIX.md in Brightdesk-suite):
//   OF-003 a presentation: slides, layouts, a theme, words and speaker notes, a picture from this computer, Find,
//          the slide show, closing it (File > New) and opening it again from File > Home; dictation
//   OF-004 a PowerPoint file kept as one of the customer's own templates is opened through File > New, turned into
//          slides on this computer and found with Find; the presentation is saved as a PowerPoint file and a PDF
//          through File > Export and the system's Save window, and the PowerPoint file is opened again through
//          File > Open and the system's Open window
//   OF-005 a template import stopped before its final step, and a template rename stopped half way, leave the last
//          complete template listed and opening; a new rename then works
//   OF-007 the update check and an optional font download fail cleanly while work carries on and saves
//   OF-008 after reconnecting, the optional action works again and nothing is repeated by itself
//   OF-010 unique marker words in slides, notes, file names and folders never appear in any request
//   OF-011 bundled fonts, dictionaries and language packs work offline; a missing resource only affects itself
//   OF-012 a presentation kept in the earlier storage format and slide model is moved to the current one offline
//
// usage: node scripts/verify-installed-acceptance.js <path to the installed program> [--report=<file>] [--label=<text>]

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');

const { UPDATE_HOSTS, FONT_HOST, Page, until, pause, standInInternet, freePort, start, cutPower, leaveHome } = require('./verify-offline-work.js');

// Looks for any of the words in what the stand-in internet received, in the spellings a request could carry them.
function findWords(carried, words) {
  const found = [];
  for (const { target, bytes } of carried) {
    const texts = [bytes.toString('latin1'), bytes.toString('utf8'), bytes.toString('utf16le')];
    for (const word of words) {
      const spellings = [word, encodeURIComponent(word), word.replace(/ /g, '+')];
      if (texts.some(text => spellings.some(spelling => text.includes(spelling)))) found.push({ target, word });
    }
  }
  return found;
}

// A small PNG picture, made here, so the slide gets a real local picture file. Its colours depend on the seed.
function makePicture(seed, width = 64, height = 48) {
  const table = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = bytes => {
    let c = 0xffffffff;
    for (const byte of bytes) c = table[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const check = Buffer.alloc(4);
    check.writeUInt32BE(crc(body));
    return Buffer.concat([length, body, check]);
  };
  const colour = crypto.createHash('sha256').update(seed).digest();
  const rows = [];
  for (let y = 0; y < height; y += 1) {
    const row = Buffer.alloc(1 + width * 3);
    for (let x = 0; x < width; x += 1) {
      const band = (x < width / 2) === (y < height / 2) ? 0 : 3;
      row.set([colour[band], colour[band + 1], colour[band + 2]], 1 + x * 3);
    }
    rows.push(row);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]);
}

// Answers the system's Open and Save windows inside the program's main process, as a person would, with the files this
// check chose. It runs there through Node's inspector (--inspect), so nothing in Brightdesk Decks is changed for the
// test. Each chosen file answers one window, in order; any other window is cancelled. Every window asked for is noted,
// so the check sees which windows Decks really opened.
function answerSystemWindows(electron, chosen) {
  const { dialog } = electron;
  const store = (globalThis.brightdeskTestWindows ||= { own: { save: dialog.showSaveDialog, open: dialog.showOpenDialog } });
  store.asked = [];
  const queue = { save: [...(chosen?.save || [])], open: [...(chosen?.open || [])] };
  const reply = kind => async (...given) => {
    const options = given.length > 1 ? given[given.length - 1] || {} : given[0] || {};
    const file = queue[kind].shift() || null;
    store.asked.push({
      kind,
      title: String(options.title || ''),
      defaultPath: String(options.defaultPath || ''),
      extensions: (options.filters || []).flatMap(filter => filter.extensions || []),
      answered: file
    });
    if (!file) return kind === 'save' ? { canceled: true } : { canceled: true, filePaths: [] };
    return kind === 'save' ? { canceled: false, filePath: file } : { canceled: false, filePaths: [file] };
  };
  dialog.showSaveDialog = reply('save');
  dialog.showOpenDialog = reply('open');
  return true;
}

// Puts the program's own Open and Save windows back.
function restoreSystemWindows(electron) {
  const store = globalThis.brightdeskTestWindows;
  if (!store) return false;
  electron.dialog.showSaveDialog = store.own.save;
  electron.dialog.showOpenDialog = store.own.open;
  return true;
}

const inMain = action => `value => (${action})(process.mainModule.require('electron'), value)`;

class Cases {
  constructor() {
    this.results = [];
  }

  record(id, result, observed) {
    this.results.push({ id, result, observed });
    console.log(`${id}: ${result} - ${observed}`);
  }

  async check(id, what, steps) {
    try {
      const observed = await steps();
      // A known product gap is recorded as one, without stopping the rest; it is never counted as a pass.
      if (observed?.gap) this.record(id, 'Gap', observed.gap);
      else if (observed?.notRun) this.record(id, 'Not run', observed.notRun);
      else this.record(id, 'Pass', observed || what);
    } catch (error) {
      this.record(id, 'Fail', `${what}: ${error.message}`);
    }
  }

  failed() {
    return this.results.filter(item => item.result === 'Fail');
  }
}

// Accepts the Terms when the program asks for them (Linux packages do on first launch) and opens the work window.
async function openProduct(program, profile, internet) {
  const port = await freePort();
  const mainPort = await freePort();
  const child = start(program, profile, port, internet.port, [`--inspect=127.0.0.1:${mainPort}`]);
  const first = await Page.open(port, /(terms|index)\.html/i);
  if (/terms\.html/i.test(first.url)) {
    await until('the Terms', () =>
      first.run(`() => {
      const agree = document.querySelector('#agree');
      if (!agree) return false;
      agree.checked = true;
      agree.dispatchEvent(new Event('change', { bubbles: true }));
      const accept = document.querySelector('#accept');
      if (accept.disabled) return false;
      setTimeout(() => accept.click(), 50);
      return true;
    }`)
    );
  }
  first.close();
  const page = await Page.open(port, /index\.html/i);
  page.port = port;
  page.mainPort = mainPort;
  await until(
    'Brightdesk Decks to finish opening',
    () => page.run("() => document.readyState === 'complete' && window.BrightdeskFrame?.isStarted() && !!document.querySelector('.deck-canvas .slide-title') && typeof state === 'object'"),
    60
  );
  await pause(1500);
  await leaveHome(page);
  return { child, page };
}

const deck = page => page.run('() => JSON.parse(JSON.stringify(state.docs.slides))');
const kept = page => page.run("() => localStorage.getItem('brightdesk-docs-v3') || ''");
// The presentations put aside with File > New or Open, from the product's own list on this computer.
const putAside = page =>
  page.run("async () => window.BrightdeskDocumentShelf.createShelf({ store: window.BrightdeskDocumentShelf.openStore('brightdesk-decks-documents') }).list()");

// Opens a ribbon tab by its name, as a person clicks it.
const openTab = (page, name) =>
  until(`the ${name} tab`, () =>
    page.run(`name => {
      const tab = [...document.querySelectorAll('#ribbon-tabs [role="tab"]')].find(item => item.textContent.trim() === name);
      if (!tab) return false;
      tab.click();
      return tab.getAttribute('aria-selected') === 'true';
    }`, name)
  );

// Clicks a visible button whose words contain the text, inside the given part of the window.
const pressContaining = (page, within, words) =>
  until(`a button with "${words}"`, () =>
    page.run(`(within, words) => {
      const button = [...document.querySelectorAll(within + ' button')].find(item => item.getClientRects().length && !item.disabled && item.textContent.includes(words));
      if (!button) return false;
      button.click();
      return true;
    }`, within, words)
  );

// File > the page of the left rail, as a person clicks it.
async function openFilePage(page, id) {
  await page.click('File');
  await until(`the File ${id} page`, () =>
    page.run(`id => {
      const rail = document.querySelector('.bd-file-area:not([hidden]) .bd-file-rail button[data-page="' + id + '"]');
      if (!rail) return false;
      rail.click();
      return rail.getAttribute('aria-current') === 'page';
    }`, id)
  );
}

// Uses Find on the Home tab and answers with the slide number Decks reports, or 0.
async function find(page, words) {
  await openTab(page, 'Home');
  await page.click('Find');
  await until('the Find box', () => page.run("() => !!document.querySelector('dialog[open] input')"), 10);
  // The status line also shows the save state, which replaces "Found on slide N" as soon as AutoSave
  // runs, so every message it shows from here on is kept and the Find result is read from those.
  await page.run(`words => {
    const status = document.getElementById('save-status');
    window.brightdeskTestStatus = [];
    window.brightdeskTestStatusWatch?.disconnect();
    window.brightdeskTestStatusWatch = new MutationObserver(() => window.brightdeskTestStatus.push(status.textContent));
    window.brightdeskTestStatusWatch.observe(status, { childList: true, characterData: true, subtree: true });
    const box = [...document.querySelectorAll('dialog[open]')].pop();
    box.querySelector('input').value = words;
    box.querySelector('button[type=submit]').click();
  }`, words);
  return until(`Find to report a slide for "${words}"`, async () => {
    const shown = await page.run("() => [...(window.brightdeskTestStatus || []), document.getElementById('save-status')?.textContent || '']");
    return Number(shown.map(text => /Found on slide (\d+)/.exec(text)?.[1]).find(Boolean) || 0);
  }, 10);
}

// Lets the product's own file field choose a file, the way a person picks one in the system window.
async function answerFileWindow(page, files, open) {
  await page.send('Page.enable');
  await page.send('Page.setInterceptFileChooserDialog', { enabled: true });
  const before = page.socket.onmessage;
  const opened = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The file window did not open.')), 15000);
    page.socket.onmessage = event => {
      const message = JSON.parse(event.data);
      if (message.method === 'Page.fileChooserOpened') {
        clearTimeout(timer);
        resolve(message.params);
      } else before(event);
    };
  });
  try {
    await open();
    const { backendNodeId } = await opened;
    const answer = await page.send('DOM.setFileInputFiles', { files, backendNodeId });
    if (answer.error) throw new Error(`The file could not be chosen: ${answer.error.message}`);
  } finally {
    page.socket.onmessage = before;
    await page.send('Page.setInterceptFileChooserDialog', { enabled: false });
  }
}

async function windows(port) {
  return (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).filter(item => item.type === 'page');
}

// One second of a quiet tone, made here, so dictation has real sound to work on without a microphone.
const DICTATE = `async () => {
  const sound = new Float32Array(16000);
  for (let i = 0; i < sound.length; i += 1) sound[i] = 0.05 * Math.sin((2 * Math.PI * 220 * i) / 16000);
  await window.brightdesk.startSpeech();
  try {
    const words = await window.brightdesk.recogniseSpeech(sound);
    return { started: true, answered: typeof words === 'string', words };
  } finally {
    await window.brightdesk.stopSpeech();
  }
}`;

// A PowerPoint file made with Decks' own PowerPoint writer, kept as one of the customer's templates with Decks' own
// import code. The Import button opens the system's Open window, which an unattended test cannot answer.
async function keepTemplate(profile, file, slides) {
  const { exportOfficeFile } = require('../src/file-service');
  const { createTemplateLibrary } = require('../src/template-library');
  await exportOfficeFile({ kind: 'slides', title: path.basename(file, '.pptx'), slides }, file);
  const imported = await createTemplateLibrary({ root: path.join(profile, 'Templates'), families: ['slides'] }).importFile(file);
  if (!imported.ok) throw new Error(`The PowerPoint file was not kept as a template: ${imported.message}`);
  return imported.template;
}

async function main() {
  const program = process.argv[2] && path.resolve(process.argv[2]);
  if (!program || !fs.existsSync(program)) throw new Error('Give the path of the installed program.');
  const reportFile = process.argv.find(item => item.startsWith('--report='))?.slice('--report='.length);
  const label = process.argv.find(item => item.startsWith('--label='))?.slice('--label='.length) || 'installed program';

  const M = `BDD${crypto.randomBytes(5).toString('hex')}`;
  // Every place customer words appear: slides, notes, names, files, and the folders on this computer.
  const words = {
    name: `Deck ${M}`,
    title: `Title ${M}`,
    subtitle: `Subtitle ${M} alpha`,
    second: `Second ${M}`,
    body: `Body ${M} beta`,
    notes: `Notes ${M} gamma`,
    typedWhileFailing: `Typed while offline ${M}`,
    imported: `Imported ${M}-pptx`,
    importedBody: `Imported words ${M}-body`,
    importedNotes: `Imported notes ${M}-notes`,
    renamed: `Renamed template ${M}`,
    legacy: `Legacy words ${M}-legacy`
  };
  const work = fs.mkdtempSync(path.join(os.tmpdir(), `brightdesk-accept-${M}-`));
  const profile = path.join(work, 'customer');
  const legacyProfile = path.join(work, 'earlier-customer');
  const pictureFile = path.join(work, `picture ${M}.png`);
  fs.writeFileSync(pictureFile, makePicture(M));
  const pptxFile = path.join(work, `presentation ${M}.pptx`);

  const cases = new Cases();
  const internet = await standInInternet();
  let child;
  let page;
  let fontAskedAt = Infinity;
  let template;
  let pictureId;
  const report = { product: 'Brightdesk Decks', label, program, platform: `${os.type()} ${os.release()} ${os.version?.() || ''} (${process.platform} ${process.arch})`, commit: process.env.GITHUB_SHA || null, startedAt: new Date().toISOString() };
  try {
    // ---------- First launch: offline from the start ----------
    ({ child, page } = await openProduct(program, profile, internet));

    await cases.check('OF-003', 'Create a presentation, add and edit slides, layouts, a theme, notes and a local picture, Find, present, close and reopen it', async () => {
      // The name of the presentation, as typed in the title bar.
      await page.type('#doc-title', words.name);
      await page.press('Tab');
      // The first slide: a title and a subtitle.
      await page.type('.deck-canvas .slide-title', words.title);
      await page.press('Tab');
      await page.type('.deck-canvas .slide-body', words.subtitle);
      await page.press('Tab');
      await until('the first slide to keep its words', async () => {
        const now = await deck(page);
        return now.title === words.name && now.slides[0].title === words.title && now.slides[0].body.includes(words.subtitle);
      }, 10);
      // A second slide, with another layout, its own words and speaker notes.
      await openTab(page, 'Home');
      await page.click('New slide');
      await until('the second slide', async () => (await deck(page)).slides.length === 2);
      const layout = await until('the Slide layout list', () =>
        page.run(`() => {
          const list = [...document.querySelectorAll('select[aria-label="Slide layout"]')].find(item => item.getClientRects().length);
          if (!list) return false;
          const from = list.value;
          list.value = 'section-header';
          list.dispatchEvent(new Event('change', { bubbles: true }));
          return { from };
        }`)
      );
      await until('the new layout', async () => (await deck(page)).slides[1].layout === 'section-header', 10);
      await page.type('.deck-canvas .slide-title', words.second);
      await page.press('Tab');
      await page.type('.deck-canvas .slide-body', words.body);
      await page.press('Tab');
      await page.type('.slide-notes textarea', words.notes);
      await page.press('Tab');
      // A theme from the Design tab.
      await openTab(page, 'Design');
      await pressContaining(page, '#toolbar', 'Midnight');
      await until('the Midnight theme', async () => (await deck(page)).theme === 'midnight', 10);
      // A picture from this computer, through Insert > Pictures > From this computer.
      await openTab(page, 'Insert');
      await answerFileWindow(page, [pictureFile], async () => {
        await page.click('Pictures');
        await page.click('From this computer…');
      });
      const picture = await until('the picture on the slide', async () => (await deck(page)).slides[1].objects?.find(item => item.type === 'picture'), 20);
      pictureId = picture.picture;
      // Decks draws pictures as SVG images on the slide, from the picture data kept on this computer.
      const drawn = await until('the picture to be drawn', () => page.run(`() => {
        const shown = [...document.querySelectorAll('.deck-canvas svg image')].find(item => /^data:image\\/png/.test(item.getAttribute('href') || item.getAttribute('xlink:href') || ''));
        return shown ? { width: Number(shown.getAttribute('width')), height: Number(shown.getAttribute('height')) } : false;
      }`), 15);
      if (!String(picture.label || '').includes(M)) throw new Error(`The picture lost its name: ${JSON.stringify(picture.label)}`);
      await until('everything to be kept on this computer', async () => {
        const text = await kept(page);
        return [words.name, words.title, words.subtitle, words.second, words.body, words.notes, pictureId, '"section-header"', '"midnight"'].every(word => text.includes(word));
      }, 15);
      // Find, from the first slide, finds the speaker notes on the second.
      await page.run('() => { state.docs.slides.current = 0; renderSlides(); renderToolbar(); }');
      const foundNotes = await find(page, words.notes);
      if (foundNotes !== 2) throw new Error(`Find reported slide ${foundNotes} for the notes.`);

      // The slide show, from the beginning, in Decks' own show window.
      await openTab(page, 'Slide Show');
      await page.click('From beginning');
      const show = await until('the slide show window', async () => (await windows(page.port)).find(item => /audience\.html/i.test(item.url)), 30);
      const audience = await Page.open(page.port, /audience\.html/i);
      let shown;
      try {
        shown = await until('the first slide in the show', () => audience.run('words => document.body.innerText.includes(words)', words.title), 20);
        // Esc, as a person ends the show. The window closes at once, so it is pressed from inside a moment later.
        await audience.run("() => { setTimeout(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })), 50); return true; }");
      } finally {
        audience.close();
      }
      await until('the slide show to end', async () => !(await windows(page.port)).some(item => item.id === show.id), 20);

      // Close the presentation (File > New puts it aside), then open it again from File > Home.
      await openFilePage(page, 'new');
      await pressContaining(page, '.bd-file-area', 'Blank presentation');
      await until('a blank presentation', async () => {
        const now = await deck(page);
        return now.slides.length === 1 && !JSON.stringify(now).includes(M);
      }, 15);
      const aside = await until('the presentation in the list of recent work', async () => (await putAside(page)).find(item => item.name === words.name), 15);
      await openFilePage(page, 'home');
      await pressContaining(page, '.bd-file-area', words.name);
      const back = await until('the presentation to open again', async () => {
        const now = await deck(page);
        return now.slides.length === 2 && now.slides[1].objects?.some(item => item.picture === pictureId) && now;
      }, 20);
      const same = back.slides[0].title === words.title && back.slides[1].title === words.second && back.slides[1].body.includes(words.body) && back.slides[1].notes.includes(words.notes) && back.slides[1].layout === 'section-header' && back.theme === 'midnight';
      if (!same) throw new Error(`The reopened presentation differs: ${JSON.stringify(back).slice(0, 400)}`);
      const pictureBack = await page.run('id => (window.BrightdeskDeckTools.pictureAt(id) || "").length', pictureId);
      if (!pictureBack) throw new Error('The picture data did not come back with the presentation.');
      return `a presentation "${words.name}" with two slides was made: words typed on both, slide 2 changed from layout "${layout.from}" to "section-header", speaker notes, the Midnight theme, and a PNG from this computer inserted through Insert > Pictures and drawn on the slide (${drawn.width}x${drawn.height}); all kept on this computer; Find went to slide ${foundNotes} for the notes; the slide show opened (${shown ? 'it showed the first slide' : ''}) and ended with Esc; File > New put the presentation aside (listed as "${aside.name}") and File > Home opened it again with every slide, layout, note, the theme and the picture (${pictureBack} characters of picture data)`;
    });

    await cases.check('OF-004', 'Open a PowerPoint file kept as a template through File > New, convert it locally and find its words', async () => {
      template = await keepTemplate(profile, pptxFile, [
        { title: words.imported, body: words.importedBody, notes: words.importedNotes },
        { title: `Second imported ${M}`, body: 'Plain words' }
      ]);
      // The open presentation is put aside first, as File > New does, so opening the template replaces a blank one.
      await openFilePage(page, 'new');
      await pressContaining(page, '.bd-file-area', 'Blank presentation');
      await until('a blank presentation', async () => !JSON.stringify(await deck(page)).includes(M), 15);
      await openFilePage(page, 'new');
      await until('the template among your templates', () => page.run(`id => {
        const card = document.querySelector('.bd-file-area [data-own-template="' + id + '"]');
        if (!card) return false;
        card.click();
        return true;
      }`, template.id), 20);
      await until('the Create button', () => page.run(`() => {
        const go = document.querySelector('dialog.bd-tpl-look[open] .bd-tpl-go');
        if (!go) return false;
        go.click();
        return true;
      }`), 20);
      const opened = await until('the PowerPoint slides', async () => {
        const now = await deck(page);
        return now.slides.length === 2 && now.slides[0].title === words.imported && now;
      }, 30);
      if (!opened.slides[0].body.includes(words.importedBody) || !opened.slides[0].notes?.includes(words.importedNotes)) throw new Error(`The opened file lost words: ${JSON.stringify(opened.slides[0])}`);
      await page.run('() => { state.docs.slides.current = 1; renderSlides(); renderToolbar(); }');
      const found = await find(page, words.importedNotes);
      if (found !== 1) throw new Error(`Find reported slide ${found} for the imported notes.`);
      await until('the opened slides to be kept on this computer', async () => (await kept(page)).includes(words.importedBody), 15);
      // Back to the presentation of OF-003, from File > Home; the opened one is put aside in its place.
      await openFilePage(page, 'home');
      await pressContaining(page, '.bd-file-area', words.name);
      await until('the earlier presentation to open again', async () => (await deck(page)).slides[1]?.title === words.second, 20);
      return `"${path.basename(pptxFile)}" (made by Decks' PowerPoint writer) was kept as a template by Decks' own import code (safety check passed, virus scan: ${template.checks.virusScan}); in the installed program File > New listed it, Create turned it into ${opened.slides.length} slides with their words and speaker notes, and Find went to slide ${found}.`;
    });

    await cases.check('OF-004 Save and Open windows', 'Save the presentation as a PowerPoint file and a PDF through File > Export, then open the PowerPoint file again through File > Open', async () => {
      let main;
      try {
        main = await Page.open(page.mainPort, /./, 'node');
      } catch (error) {
        return { notRun: `The program's main process could not be reached with --inspect (${error.message}), so the system's Save and Open windows could not be answered.` };
      }
      const { openOfficeFile } = require('../src/file-service');
      const folder = path.join(work, `Saved ${M}`);
      fs.mkdirSync(folder, { recursive: true });
      const copy = path.join(folder, `Copy ${M}.pptx`);
      const pdf = path.join(folder, `Copy ${M}.pdf`);
      const before = await deck(page);
      const asked = [];
      const saveThrough = async (choice, file) => {
        await main.run(inMain(answerSystemWindows), { save: [file] });
        await openFilePage(page, 'export');
        await pressContaining(page, '.bd-file-area', choice);
        await until('the Save button', () => page.run(`() => {
          const go = document.querySelector('.bd-file-area:not([hidden]) .bd-file-export .bd-print-go');
          if (!go) return false;
          go.click();
          return true;
        }`), 10);
        await until(`the system's Save window for "${choice}"`, async () => (await main.run('() => globalThis.brightdeskTestWindows.asked.length')) > 0, 20);
        asked.push(...(await main.run('() => globalThis.brightdeskTestWindows.asked')));
      };
      try {
        // A PowerPoint file, written by Decks through the Save window and read back by Decks' own reader.
        await saveThrough('PowerPoint file', copy);
        const back = await until('the saved PowerPoint file to be complete', async () => {
          try {
            return await openOfficeFile(copy, {});
          } catch {
            return false;
          }
        }, 30);
        const words1 = JSON.stringify(back.slides);
        if (back.slides.length !== before.slides.length || ![words.title, words.second, words.body, words.notes].every(word => words1.includes(word))) throw new Error(`The saved PowerPoint file lost slides or words: ${words1.slice(0, 400)}`);
        // A PDF, written by Decks through the Save window.
        await saveThrough('PDF document', pdf);
        const printed = await until('the saved PDF to be complete', () => {
          if (!fs.existsSync(pdf)) return false;
          const bytes = fs.readFileSync(pdf);
          return bytes.subarray(0, 5).toString('latin1') === '%PDF-' && bytes.subarray(-1024).toString('latin1').includes('%%EOF') && bytes;
        }, 30);
        // The PowerPoint file opened again through File > Open > This computer and the Open window.
        await main.run(inMain(answerSystemWindows), { open: [copy] });
        // The file holds the same slides as the presentation already open, so the check waits for Decks to replace that one.
        await page.run('() => { globalThis.brightdeskTestBefore = state.docs.slides; }');
        await openFilePage(page, 'open');
        await pressContaining(page, '.bd-file-area', 'This computer');
        const reopened = await until('the PowerPoint file to open', async () => {
          if (!(await page.run('() => state.docs.slides !== globalThis.brightdeskTestBefore'))) return false;
          const now = await deck(page);
          return now.slides.length === before.slides.length && now.slides[0].title === words.title && now.slides[1]?.title === words.second && now;
        }, 30);
        asked.push(...(await main.run('() => globalThis.brightdeskTestWindows.asked')));
        if (!JSON.stringify(reopened).includes(words.notes)) throw new Error('The opened PowerPoint file lost its speaker notes.');
        const found = await find(page, words.body);
        if (!found) throw new Error('Find did not locate words of the opened PowerPoint file.');
        const order = asked.map(item => `${item.kind}:${item.answered && path.basename(item.answered)}`).join(', ');
        if (order !== `save:${path.basename(copy)}, save:${path.basename(pdf)}, open:${path.basename(copy)}`) throw new Error(`Decks asked for other windows than expected: ${order}`);
        if (!asked[0].extensions.includes('pptx') || !asked[1].extensions.includes('pdf')) throw new Error(`The Save windows offered other file types: ${JSON.stringify(asked)}`);
        // Back to the presentation of OF-003, from File > Home; the opened copy is put aside in its place.
        await openFilePage(page, 'home');
        await pressContaining(page, '.bd-file-area', words.name);
        await until('the earlier presentation to open again', async () => (await deck(page)).slides[1]?.title === words.second && (await page.run('id => !!window.BrightdeskDeckTools.pictureAt(id)', pictureId)), 20);
        return `in the installed program, File > Export > PowerPoint file > Save opened the system's Save window (file types: ${asked[0].extensions.join(', ')}; suggested "${asked[0].defaultPath}"); the test answered it with "${path.basename(copy)}" in a folder of its own, and Decks wrote a PowerPoint file that Decks' reader opened with all ${back.slides.length} slides, their words and speaker notes. File > Export > PDF document > Save wrote a complete PDF of ${printed.length} bytes the same way. File > Open > This computer opened the system's Open window; answered with the saved PowerPoint file, Decks showed its ${reopened.slides.length} slides with their notes and Find went to slide ${found}. The windows were answered inside the program's main process, reached with --inspect, because an unattended test cannot click them.`;
      } finally {
        await main.run(inMain(restoreSystemWindows)).catch(() => {});
        main.close();
      }
    });


    await cases.check('OF-004 template import through the Open window', "Import a PowerPoint template through File > New > Import a template and the system's Open window", async () => {
      let main;
      try {
        main = await Page.open(page.mainPort, /./, 'node');
      } catch (error) {
        return { notRun: `The program's main process could not be reached with --inspect (${error.message}), so the system's Open window could not be answered.` };
      }
      // A PowerPoint file made here with Decks' own PowerPoint writer, the kind a customer downloads from a template website.
      const { exportOfficeFile } = require('../src/file-service');
      const file = path.join(work, `Pitch template ${M}.pptx`);
      await exportOfficeFile({ kind: 'slides', title: `Pitch template ${M}`, slides: [{ title: `Pitch ${M}`, body: `Opening line ${M}`, notes: '' }] }, file);
      const before = await page.run('() => window.brightdesk.templates.list()');
      try {
        await main.run(inMain(answerSystemWindows), { open: [file] });
        await openFilePage(page, 'new');
        await pressContaining(page, '.bd-file-area', 'Import a template\u2026');
        const asked = await until("the system's Open window", async () => {
          const list = await main.run('() => globalThis.brightdeskTestWindows.asked');
          return list.length && list;
        }, 20);
        const listed = await until('the imported template', async () => (await page.run('() => window.brightdesk.templates.list()')).find(item => !before.some(old => old.id === item.id)), 30);
        const status = await until('the import message', () => page.run("() => document.querySelector('.bd-tpl-own [role=\"status\"]')?.textContent || ''"), 10);
        if (!/Template imported/.test(status)) throw new Error(`The File page said "${status}".`);
        const card = await until('the template card', () => page.run("id => !!document.querySelector('[data-own-template=\"' + id + '\"]')", listed.id), 10);
        const order = asked.map(item => `${item.kind}:${item.answered && path.basename(item.answered)}`).join(', ');
        if (order !== `open:${path.basename(file)}`) throw new Error(`Decks asked for other windows than expected: ${order}`);
        if (!asked[0].extensions.includes('pptx')) throw new Error(`The Open window offered other file types: ${JSON.stringify(asked)}`);
        const opened = await page.run('async id => JSON.stringify(await window.brightdesk.templates.open(id))', listed.id);
        if (!opened.includes(`Opening line ${M}`)) throw new Error('The imported template opened without its words.');
        return `in the installed program, File > New > Import a template\u2026 opened the system's Open window ("${asked[0].title}", file types: ${asked[0].extensions.join(', ')}); the test answered it with "${path.basename(file)}", made here with Decks' PowerPoint writer, and Decks' own import checks kept it as "${listed.name}", said "${status}" and showed it${card ? '' : ' (no card)'} under Your templates; opened, it held the slide's words. The window was answered inside the program's main process, reached with --inspect, because an unattended test cannot click it.`;
      } finally {
        await main.run(inMain(restoreSystemWindows)).catch(() => {});
        main.close();
        await page.press('Escape').catch(() => {});
      }
    });

    await cases.check('OF-004 pictures of the slides', "Save every slide as a PNG picture through File > Export > Pictures of the slides and the system's folder window", async () => {
      let main;
      try {
        main = await Page.open(page.mainPort, /./, 'node');
      } catch (error) {
        return { notRun: `The program's main process could not be reached with --inspect (${error.message}), so the system's folder window could not be answered.` };
      }
      const folder = path.join(work, `Pictures ${M}`);
      fs.mkdirSync(folder, { recursive: true });
      const slides = (await deck(page)).slides.length;
      try {
        await main.run(inMain(answerSystemWindows), { open: [folder] });
        await openFilePage(page, 'export');
        await pressContaining(page, '.bd-file-area', 'Pictures of the slides');
        await until('the Save button', () => page.run(`() => {
          const go = document.querySelector('.bd-file-area:not([hidden]) .bd-file-export .bd-print-go');
          if (!go) return false;
          go.click();
          return true;
        }`), 10);
        const asked = await until("the system's folder window", async () => {
          const list = await main.run('() => globalThis.brightdeskTestWindows.asked');
          return list.length && list;
        }, 20);
        const pictures = await until(`${slides} pictures in the chosen folder`, () => {
          const names = fs.readdirSync(folder).filter(name => name.endsWith('.png')).sort();
          return names.length === slides && names;
        }, 60);
        const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
        const bad = pictures.filter(name => !fs.readFileSync(path.join(folder, name)).subarray(0, 8).equals(signature));
        if (bad.length) throw new Error(`These files are not PNG pictures: ${bad.join(', ')}`);
        const order = asked.map(item => `${item.kind}:${item.answered && path.basename(item.answered)}`).join(', ');
        if (order !== `open:${path.basename(folder)}`) throw new Error(`Decks asked for other windows than expected: ${order}`);
        const bytes = pictures.reduce((sum, name) => sum + fs.statSync(path.join(folder, name)).size, 0);
        return `in the installed program, File > Export > Pictures of the slides > Save opened the system's folder window ("${asked[0].title}"); the test answered it with a folder of its own, and Decks wrote ${pictures.length} PNG pictures there, one for each of the ${slides} slides (${bytes} bytes in all; ${pictures.map(name => `"${name}"`).join(', ')}). The window was answered inside the program's main process, reached with --inspect, because an unattended test cannot click it.`;
      } finally {
        await main.run(inMain(restoreSystemWindows)).catch(() => {});
        main.close();
        await page.press('Escape').catch(() => {});
      }
    });

    await cases.check('OF-004 video', "Make an MP4 video of the slides through File > Export > Video and the system's Save window", async () => {
      let main;
      try {
        main = await Page.open(page.mainPort, /./, 'node');
      } catch (error) {
        return { notRun: `The program's main process could not be reached with --inspect (${error.message}), so the system's Save window could not be answered.` };
      }
      const file = path.join(work, `Video ${M}.mp4`);
      // Decks makes its video with Chromium's own H.264 encoder (src/video-maker.js). Some computers have none, and Decks
      // then says so; that is this computer's limit, not a fault in the check or in Decks' saving.
      const encoder = await page.run(`async () => {
        if (typeof VideoEncoder === 'undefined') return { supported: false, why: 'no VideoEncoder' };
        const answer = await VideoEncoder.isConfigSupported({ codec: 'avc1.640028', width: 1280, height: 720, bitrate: 2949120, framerate: 30, avc: { format: 'avc' } });
        return { supported: !!answer.supported, why: 'isConfigSupported' };
      }`);
      if (!encoder.supported) {
        main.close();
        return { notRun: `This computer's Chromium offers no H.264 video encoder (${encoder.why}), so Decks cannot make an MP4 video here; Decks tells the customer to choose a smaller size in that case.` };
      }
      try {
        await main.run(inMain(answerSystemWindows), { save: [file] });
        // Keep what the hidden window that draws the video says, so a stall shows where it stopped.
        await main.run(inMain(electron => {
          globalThis.brightdeskVideoLog = [];
          electron.app.on('web-contents-created', (_event, contents) => {
            const note = words => globalThis.brightdeskVideoLog.push(String(words).slice(0, 300));
            contents.on('console-message', (...given) => note(given.length > 1 ? given.slice(1, 3).join(' ') : given[0]?.message));
            contents.on('render-process-gone', (_gone, details) => note(`gone ${JSON.stringify(details)}`));
            contents.on('did-fail-load', (_failed, code, words) => note(`load failed ${code} ${words}`));
          });
        }));
        await openFilePage(page, 'export');
        await pressContaining(page, '.bd-file-area', 'Video');
        await until('the Create button', () => page.run(`() => {
          const go = document.querySelector('.bd-file-area:not([hidden]) .bd-file-export .bd-print-go');
          if (!go) return false;
          go.click();
          return true;
        }`), 10);
        // The smallest video, one second a slide, so the check stays short.
        await until('the video choices', () => page.run(`() => {
          const box = [...document.querySelectorAll('dialog[open]')].find(item => /Save as a video/.test(item.textContent));
          if (!box) return false;
          const [size, usual] = box.querySelectorAll('select');
          size.value = '720';
          size.dispatchEvent(new Event('change', { bubbles: true }));
          usual.value = '1';
          usual.dispatchEvent(new Event('change', { bubbles: true }));
          const go = [...box.querySelectorAll('button')].find(item => item.textContent.includes('Choose where to save it'));
          if (!go) return false;
          go.click();
          return true;
        }`), 15);
        const asked = await until("the system's Save window", async () => {
          const list = await main.run('() => globalThis.brightdeskTestWindows.asked');
          return list.length && list;
        }, 20);
        const video = await until('the video file', () => {
          if (!fs.existsSync(file)) return false;
          const bytes = fs.readFileSync(file);
          return bytes.length > 1024 && bytes.subarray(4, 8).toString('latin1') === 'ftyp' && bytes;
        }, 300).catch(async error => {
          // Say how far Decks got, so a failure here shows where the video stopped.
          const seen = await page.run(`() => ({
            progress: [...document.querySelectorAll('dialog[open] progress')].map(bar => bar.value),
            dialogs: [...document.querySelectorAll('dialog[open]')].map(box => box.textContent.trim().slice(0, 160)),
            message: [...document.querySelectorAll('[role="status"], [role="alert"], .bd-message')].map(item => item.textContent.trim()).filter(Boolean).slice(-3)
          })`).catch(() => ({}));
          const hidden = await main.run(`() => ({ log: globalThis.brightdeskVideoLog, windows: process.mainModule.require('electron').BrowserWindow.getAllWindows().map(item => item.webContents.getURL().split('/').pop()) })`).catch(() => ({}));
          throw new Error(`${error.message} Decks showed: ${JSON.stringify(seen)}; file there: ${fs.existsSync(file)}; the hidden window: ${JSON.stringify(hidden)}`);
        });
        const order = asked.map(item => `${item.kind}:${item.answered && path.basename(item.answered)}`).join(', ');
        if (order !== `save:${path.basename(file)}`) throw new Error(`Decks asked for other windows than expected: ${order}`);
        if (!asked[0].extensions.includes('mp4')) throw new Error(`The Save window offered other file types: ${JSON.stringify(asked)}`);
        return `in the installed program, File > Export > Video > Create offered the video choices; with HD size and one second a slide, "Choose where to save it\u2026" opened the system's Save window (suggested "${asked[0].defaultPath}", file type: ${asked[0].extensions.join(', ')}). The test answered it with "${path.basename(file)}" in a folder of its own, and Decks made the video on this computer and wrote an MP4 file of ${video.length} bytes (it starts with an MP4 "ftyp" box). Whether it plays was not checked. The window was answered inside the program's main process, reached with --inspect, because an unattended test cannot click it.`;
      } finally {
        await main.run(inMain(restoreSystemWindows)).catch(() => {});
        main.close();
        await page.press('Escape').catch(() => {});
      }
    });
    await pause(8000);
    page.close();
    await cutPower(child);

    // ---------- Interruption at the template library's write boundaries, made on purpose while Decks is closed ----------
    const templates = path.join(profile, 'Templates');
    const complete = path.join(templates, 'Imported', template?.id || 'missing');
    const halfId = crypto.randomUUID();
    if (template && fs.existsSync(path.join(complete, 'template.json'))) {
      // What the import leaves when it is stopped before its final rename: a staging folder, half written.
      const half = path.join(templates, '.staging', halfId);
      fs.mkdirSync(half, { recursive: true });
      const bytes = fs.readFileSync(path.join(complete, 'template.pptx'));
      fs.writeFileSync(path.join(half, 'template.pptx'), bytes.subarray(0, Math.floor(bytes.length / 2)));
      fs.writeFileSync(path.join(half, 'template.json'), JSON.stringify({ ...template, id: halfId, name: `Half ${M}` }).slice(0, 60));
      // What a rename leaves when it is stopped before its own rename: a half-written "template.json.new".
      const info = fs.readFileSync(path.join(complete, 'template.json'), 'utf8');
      fs.writeFileSync(path.join(complete, 'template.json.new'), info.slice(0, Math.floor(info.length / 2)));
    }

    // ---------- Second launch: offline, same customer ----------
    ({ child, page } = await openProduct(program, profile, internet));

    await cases.check('OF-002/OF-003 reopen', 'Everything is there after a sudden stop and a restart', async () => {
      const now = await until('the earlier presentation', async () => {
        const value = await deck(page);
        return value.slides[1]?.title === words.second && value;
      }, 20);
      const all = [words.title, words.subtitle, words.second, words.body, words.notes, pictureId].every(word => JSON.stringify(now).includes(word));
      if (!all || now.slides[1].layout !== 'section-header' || now.theme !== 'midnight') throw new Error(`The presentation changed: ${JSON.stringify(now).slice(0, 400)}`);
      const pictureBack = await until('the picture data', () => page.run('id => (window.BrightdeskDeckTools.pictureAt(id) || "").length', pictureId), 15);
      const aside = (await putAside(page)).map(item => item.name);
      if (!aside.some(name => name.includes(M))) throw new Error(`The presentation opened from the PowerPoint file is not in the recent list: ${JSON.stringify(aside)}`);
      await page.run('() => { state.docs.slides.current = 0; renderSlides(); renderToolbar(); }');
      const found = await find(page, words.body);
      return `the presentation came back with both slides, its layout, theme, notes and picture (${pictureBack} characters of picture data); the presentation opened from the PowerPoint file is still in the recent list (${aside.length} put aside); Find went to slide ${found}`;
    });

    await cases.check('OF-005', 'A template import and a rename stopped half way leave the last complete template listed and opening; a new rename works', async () => {
      if (!template) throw new Error('No complete template was made (see OF-004).');
      const listed = await page.run('() => window.brightdesk.templates.list()');
      if (listed.some(item => item.id === halfId)) throw new Error('The half-written template was offered.');
      const kept1 = listed.find(item => item.id === template.id);
      if (!kept1 || kept1.name !== template.name) throw new Error(`The complete template was not offered as it was: ${JSON.stringify(listed)}`);
      const opened = await page.run('async id => JSON.stringify(await window.brightdesk.templates.open(id))', template.id);
      if (!opened.includes(words.importedBody)) throw new Error('The complete template opened without its words.');
      await page.run('async (id, name) => window.brightdesk.templates.rename(id, name)', template.id, words.renamed);
      const after = await page.run('() => window.brightdesk.templates.list()');
      if (after.find(item => item.id === template.id)?.name !== words.renamed) throw new Error(`The rename after the interruption did not work: ${JSON.stringify(after)}`);
      if (fs.existsSync(path.join(complete, 'template.json.new'))) throw new Error('The half-written rename was left behind after a new rename.');
      if ((await deck(page)).slides[1]?.title !== words.second) throw new Error('The presentation changed.');
      return `the template import stopped before its final step (a half-written staging folder) was not offered; the rename stopped half way (a half-written "template.json.new") did not change the complete template, which was listed with its name and opened with its words; a new rename then worked and replaced the half-written file. Decks keeps presentations in Chromium's local storage, whose own journal cannot be stopped at a chosen byte from outside; the sudden stop after saving is covered by the reopen case.`;
    });

    await cases.check('OF-011', 'Bundled fonts and language packs work offline; a language that is not provided only affects itself', async () => {
      const fonts = await page.run(`async () => {
        const library = await window.brightdeskFonts.call('getLibrary');
        const families = library.value?.families || [];
        const bundled = families.filter(item => item.distribution === 'bundled' && item.status === 'ready');
        const first = bundled.find(item => item.files?.length);
        const face = first && (await window.brightdeskFonts.call('loadFace', first.id, first.files[0].face.id));
        const bytes = face?.value?.byteLength ?? face?.value?.length ?? 0;
        return { bundled: bundled.length, family: first?.family, bytes, error: library.error?.message || face?.error?.message };
      }`);
      if (!fonts.bundled || !fonts.bytes) throw new Error(`Bundled fonts: ${JSON.stringify(fonts)}`);
      const languages = await page.run(`async () => {
        const packs = await window.brightdesk.listLanguagePacks();
        const code = (packs.available || []).map(pack => pack.code).find(item => !/^en/i.test(item));
        const installed = code ? await window.brightdesk.installLanguagePack(code) : null;
        const proofing = code ? await window.brightdesk.setProofingLanguage(code) : null;
        let missing;
        try { await window.brightdesk.installLanguagePack('zz-ZZ'); missing = 'accepted'; } catch (error) { missing = error.message; }
        return { offered: (packs.available || []).length, code, installed, proofing, missing };
      }`);
      if (!languages.installed?.ok) throw new Error(`Language pack: ${JSON.stringify(languages)}`);
      if (languages.missing === 'accepted') throw new Error('A language that is not provided was accepted.');
      if (!(await kept(page)).includes(words.body)) throw new Error('The presentation changed.');
      return `${fonts.bundled} bundled font families, ${fonts.family} read (${fonts.bytes} bytes); language pack ${languages.code} of ${languages.offered} installed and chosen for proofing (${JSON.stringify(languages.proofing)}); a language that is not provided gave only its own message ("${languages.missing.slice(0, 120)}")`;
    });

    await cases.check('OF-011 spelling', 'A wrong word in a text box gets corrections offline', async () => {
      const set = await page.run("() => window.brightdesk.setProofingLanguage('en-AU')");
      await page.run(`() => {
        const box = document.createElement('textarea');
        box.id = 'spelling-box';
        box.style.cssText = 'position:fixed;left:200px;top:300px;width:600px;height:60px;z-index:2147483647;font:30px sans-serif;padding:0;border:0';
        (document.querySelector('dialog[open]') || document.body).append(box);
      }`);
      let choices = [];
      // The checker of Windows starts with the first word, so type again until it answers.
      for (let i = 0; i < 12 && choices.length < 4; i += 1) {
        await page.run("() => { const box = document.getElementById('spelling-box'); document.querySelector('.bd-spelling-menu')?.hidePopover(); box.value = ''; box.focus(); }");
        for (const key of 'recieved here ') {
          await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key, text: key });
          await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key });
        }
        await new Promise(done => setTimeout(done, 1000));
        for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x: 240, y: 318, button: 'right', clickCount: 1 });
        await new Promise(done => setTimeout(done, 500));
        choices = await page.run("() => [...document.querySelectorAll('.bd-spelling-menu button')].map(button => button.textContent)");
      }
      await page.run("() => { document.querySelector('.bd-spelling-menu')?.hidePopover(); document.getElementById('spelling-box').remove(); }");
      if (!choices.includes('received')) throw new Error(`Spelling: ${JSON.stringify({ set, choices })}`);
      return `"recieved" was found wrong and "received" was offered (${set.code || 'the checker of macOS'})`;
    });

    await cases.check('OF-007', 'The update check and a font download fail cleanly offline while work goes on and saves', async () => {
      fontAskedAt = Math.min(fontAskedAt, internet.asked.length);
      const outcome = await page.run(`async words => {
        const settle = promise => Promise.race([Promise.resolve(promise).then(value => ({ settled: true, value }), error => ({ settled: true, error: String(error?.message || error) })), new Promise(done => setTimeout(() => done({ settled: false }), 30000))]);
        const library = (await window.brightdeskFonts.call('getLibrary')).value;
        const wanted = library.families.find(item => item.status === 'download-required');
        const download = wanted ? settle(window.brightdeskFonts.call('download', wanted.id)) : Promise.resolve({ settled: true, value: 'none to download' });
        const update = settle(window.brightdesk.checkForUpdates());
        // Meanwhile the person types on the slide.
        const body = document.querySelector('.deck-canvas .slide-body');
        body.focus();
        body.value = (body.value ? body.value + '\\n' : '') + words;
        body.dispatchEvent(new Event('input', { bubbles: true }));
        const [fontResult, updateResult] = await Promise.all([download, update]);
        const after = wanted && (await window.brightdeskFonts.call('getLibrary')).value.families.find(item => item.id === wanted.id);
        return { font: wanted?.family, fontId: wanted?.id, fontResult, statusAfter: after?.status, updateResult };
      }`, words.typedWhileFailing);
      if (!outcome.fontResult.settled || !outcome.updateResult.settled) throw new Error(`An optional action did not finish: ${JSON.stringify(outcome)}`);
      if (outcome.fontId && (!outcome.fontResult.value?.error || outcome.statusAfter !== 'download-required')) throw new Error(`The font download claimed to work offline or left something behind: ${JSON.stringify(outcome)}`);
      await until('the words typed meanwhile to be kept', async () => (await kept(page)).includes(words.typedWhileFailing), 15);
      report.fontTried = outcome.fontId;
      return `font "${outcome.font}" download ended with "${String(outcome.fontResult.value?.error?.message || '').slice(0, 120)}" and stayed not downloaded; update check answered ${JSON.stringify(outcome.updateResult.value || outcome.updateResult.error).slice(0, 160)}; typing on the slide meanwhile was saved`;
    });

    await cases.check('OF-008', 'After reconnecting, without a restart, the optional action works again and nothing is repeated by itself', async () => {
      internet.connected = true;
      const before = internet.asked.length;
      await pause(10000);
      const unasked = internet.asked.slice(before).filter(target => !UPDATE_HOSTS.test(target));
      if (unasked.length) throw new Error(`Requests nobody asked for after reconnecting: ${JSON.stringify(unasked)}`);
      await page.run("() => window.brightdeskFonts.call('refreshCatalogue')");
      if (!internet.reached.includes(FONT_HOST)) throw new Error('Asking for new fonts did not reach the catalogue after reconnecting.');
      const text = await kept(page);
      if (![words.body, words.notes, words.typedWhileFailing].every(word => text.includes(word))) throw new Error('The work changed after reconnecting.');
      return 'nothing was asked for in the 10 seconds after reconnecting (the failed font download was not repeated); asking for new fonts reached the catalogue again; the work was unchanged';
    });
    internet.connected = false;

    // Last in this session, with the connection cut again: starting the speech model is the heaviest step.
    await cases.check('OF-003/OF-011 dictation', 'Dictation with the bundled speech model and no internet', async () => {
      const asked = internet.asked.length;
      // The speech model can take a while to start, longer than one request to the window may wait.
      await page.run(`() => { window.__heard = (${DICTATE})().then(value => value, error => ({ error: String(error?.message || error) })); }`);
      const heard = await until('the speech model to answer', () => page.run('() => window.__heard && Promise.race([window.__heard, new Promise(done => setTimeout(() => done(false), 1000))])'), 180);
      if (heard.error) throw new Error(heard.error);
      if (!heard.started || !heard.answered) throw new Error(JSON.stringify(heard));
      if (internet.asked.length !== asked) throw new Error(`Dictation asked the internet for: ${JSON.stringify(internet.asked.slice(asked))}`);
      const said = heard.words.trim();
      return said
        ? `the bundled speech model started, processed one second of generated sound and stopped without any network request; it answered ${JSON.stringify(said.slice(0, 80))} for synthetic sound - speech recognition of real speech was not verified (the test computers have no microphone)`
        : 'the bundled speech model started, processed one second of generated sound and stopped without any network request; it produced no words from synthetic sound (expected) - speech recognition itself was not verified (the test computers have no microphone)';
    });

    page.close();
    await cutPower(child);

    // ---------- Earlier storage format: a fresh customer whose presentation is in the format before slide ids ----------
    await cases.check('OF-012', 'A presentation kept in the earlier storage format and slide model is moved to the current one offline', async () => {
      ({ child, page } = await openProduct(program, legacyProfile, internet));
      await page.run(`words => {
        localStorage.removeItem('brightdesk-docs-v3');
        localStorage.setItem('brightdesk-docs-v2', JSON.stringify({ slides: { title: 'Legacy presentation', slides: [{ title: 'Legacy slide', body: words }, { title: 'Second legacy slide', body: '' }], current: 0 } }));
      }`, words.legacy);
      await pause(4000);
      page.close();
      await cutPower(child);
      ({ child, page } = await openProduct(program, legacyProfile, internet));
      const moved = await until('the earlier presentation in the current model', () => page.run(`words => {
        const doc = state.docs.slides;
        const slide = doc.slides.find(item => String(item.body || '').includes(words));
        return slide ? { modelVersion: doc.modelVersion, ids: doc.slides.every(item => typeof item.id === 'string' && item.id), layout: slide.layout, slides: doc.slides.length, title: slide.title } : false;
      }`, words.legacy), 20);
      if (!moved.modelVersion || !moved.ids || !moved.layout || moved.slides !== 2) throw new Error(JSON.stringify(moved));
      await page.type('#doc-title', 'Legacy presentation kept');
      await page.press('Tab');
      await until('the moved presentation to be saved in the current format', async () => {
        const text = await kept(page);
        return text.includes(words.legacy) && text.includes('"modelVersion"');
      }, 15);
      page.close();
      await cutPower(child);
      return `the earlier slide "${moved.title}" came back in ${moved.slides} slides with ids, layout "${moved.layout}" and model version ${moved.modelVersion}, and was saved in the current format after an edit. A migration stopped half way was not tested: the move happens in memory and is written only by the next save.`;
    });
    page = null;
    child = null;

    // ---------- What went out ----------
    await cases.check('OF-010', 'No customer words, file names or folders were sent; only allowed places were asked for', async () => {
      const leaks = findWords(internet.carried, [M, profile, work]);
      if (leaks.length) throw new Error(`Customer words in requests: ${JSON.stringify(leaks)}`);
      const places = [...new Set(internet.asked)];
      const outside = places.filter(target => target !== FONT_HOST && !UPDATE_HOSTS.test(target));
      if (outside.length) throw new Error(`Places outside the allowlist: ${JSON.stringify(outside)}`);
      const earlyFont = internet.asked.slice(0, fontAskedAt).filter(target => target === FONT_HOST);
      if (earlyFont.length) throw new Error('The font catalogue was asked before the customer asked for a font.');
      return `${internet.carried.length} requests were inspected (start lines, headers and the start of each secure connection; the stand-in hangs up there, so nothing more could be sent); none carried the marker ${M}, the picture or PowerPoint file names, or the customer folders. Places asked for: ${places.join(', ') || 'none'}`;
    });

    report.notRun = [
      { id: 'OF-003 microphone', reason: 'The test computers have no microphone; dictation was given one second of generated sound, so speech recognition itself was not verified.' },
      { id: 'OF-007 language-resource download', reason: 'Brightdesk Decks offers no online language-resource download; its language packs are bundled.' },
      { id: 'OF-012 interrupted migration', reason: 'The move to the current slide model is done in memory and written by the next save; there is no separate migration write to interrupt.' }
    ];
  } catch (error) {
    const view = page ? await page.describe().catch(() => 'window gone') : 'no window';
    cases.record('run', 'Fail', `${error.message}\nWindow: ${view}\nProgram said: ${child?.said.slice(-1500)}`);
  } finally {
    page?.close();
    if (child) await cutPower(child);
    internet.close();
    fs.rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  }

  report.finishedAt = new Date().toISOString();
  report.cases = cases.results;
  report.addresses = [...new Set(internet.asked)];
  if (reportFile) {
    fs.mkdirSync(path.dirname(path.resolve(reportFile)), { recursive: true });
    fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));
  }
  const failed = cases.failed();
  if (failed.length) throw new Error(`${failed.length} offline acceptance case(s) failed on ${label}: ${failed.map(item => item.id).join(', ')}`);
  const open = cases.results.filter(item => item.result !== 'Pass').map(item => `${item.id} (${item.result})`);
  console.log(`No offline acceptance case failed on ${label} (${report.platform}).${open.length ? ` Not passed and recorded as such: ${open.join(', ')}.` : ''}`);
}

module.exports = { answerSystemWindows, findWords, makePicture, openProduct, restoreSystemWindows };

if (require.main === module)
  main().then(
    () => process.exit(0),
    error => {
      console.error(error.message);
      process.exit(1);
    }
  );

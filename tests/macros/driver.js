'use strict';

// Records and runs macros in a real Brightdesk Decks window with real typing and clicks, and the network off.
// Run by tests/macros.e2e.test.js; it writes what it found to BRIGHTDESK_MACROS_RESULT.

const { app, dialog, session } = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const profile = process.env.BRIGHTDESK_MACROS_PROFILE;
const resultFile = process.env.BRIGHTDESK_MACROS_RESULT;
const pictures = process.env.BRIGHTDESK_MACROS_PICTURES;
app.setPath('userData', profile);
app.setAppPath(root);
// The same language on every computer: Windows and macOS do not listen to LANG.
app.getPreferredSystemLanguages = () => ['en-AU'];
app.getSystemLocale = () => 'en-AU';
app.getLocale = () => 'en-AU';
app.getLocaleCountryCode = () => 'AU';
const terms = fs.readFileSync(path.join(root, 'TERMS_AND_CONDITIONS.txt'), 'utf8');
fs.writeFileSync(
  path.join(profile, 'terms-acceptance.json'),
  JSON.stringify({
    accepted: true,
    termsSha256: crypto.createHash('sha256').update(terms).digest('hex')
  })
);
dialog.showMessageBox = async () => ({ response: 1 });

const wait = time => new Promise(resolve => setTimeout(resolve, time));
const result = { steps: {}, problems: [], requests: [] };
const finish = code => {
  fs.writeFileSync(resultFile, JSON.stringify(result, null, 1));
  app.exit(code);
};
app.whenReady().then(() => {
  session.defaultSession.enableNetworkEmulation({ offline: true });
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (details, answer) => {
    result.requests.push(details.url);
    answer({ cancel: true });
  });
});
setTimeout(() => {
  result.error = 'The window took too long.';
  finish(1);
}, 150000).unref();

let started = false;
app.on('browser-window-created', (_event, window) => {
  if (started) return;
  started = true;
  window.webContents.on('console-message', event => {
    if (event.level === 'error') result.problems.push(event.message);
  });
  window.webContents.once('did-finish-load', () => {
    drive(window).then(
      () => finish(0),
      error => {
        result.error = String(error?.stack || error);
        finish(1);
      }
    );
  });
});

async function drive(window) {
  const contents = window.webContents;
  const page = code => contents.executeJavaScript(code, true);
  window.setContentSize(1500, 950);
  window.show();
  window.focus();
  contents.focus();
  contents.debugger.attach('1.3');
  const send = (method, params) => contents.debugger.sendCommand(method, params);
  const picture = async name => {
    if (pictures) fs.writeFileSync(path.join(pictures, `${name}.png`), (await contents.capturePage()).toPNG());
  };
  const centre = (selector, words = '') =>
    page(`(() => {
      const part = [...document.querySelectorAll(${JSON.stringify(selector)})].find(found => found.checkVisibility() &&
        (${JSON.stringify(words)} === '' || (found.getAttribute('aria-label') || found.textContent).trim() === ${JSON.stringify(words)}));
      if (!part) return null;
      part.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = part.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
  async function click(selector, words) {
    let box = null;
    for (let tries = 0; tries < 60 && !box; tries += 1) {
      box = await centre(selector, words);
      if (!box) await wait(100);
    }
    if (!box) {
      await picture('missing');
      const there = await page(
        `[...document.querySelectorAll(${JSON.stringify(selector)})].map(part => (part.getAttribute('aria-label') || part.textContent).trim()).join(' | ')`
      );
      throw new Error(`Nothing to click for ${selector} ${words || ''}. There: ${there}`);
    }
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased'])
      await send('Input.dispatchMouseEvent', {
        type,
        ...box,
        button: 'left',
        clickCount: 1
      });
    await wait(200);
  }
  const type = async words => {
    for (const letter of words) await send('Input.insertText', { text: letter });
    await wait(150);
  };
  async function press(key, keyCode, modifiers = 0, code = key) {
    // Enter only starts a new line when it types something too.
    const typed = key === 'Enter' ? { type: 'keyDown', text: '\r' } : { type: 'rawKeyDown' };
    await send('Input.dispatchKeyEvent', { ...typed, key, code, windowsVirtualKeyCode: keyCode, modifiers });
    await send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key,
      code,
      windowsVirtualKeyCode: keyCode,
      modifiers
    });
    await wait(250);
  }
  const tool = name => click('#toolbar .bd-tool', name);
  const tab = name => click('#ribbon-tabs button', name);
  const openRecorder = async (name, shortcut = '') => {
    await tab('Developer');
    await tool('Record macro');
    await page(`document.querySelector('dialog.bd-macros input[type=text]').value = ${JSON.stringify(name)};
      document.querySelector('dialog.bd-macros select').value = ${JSON.stringify(shortcut)};`);
    await picture(`record-${name}`);
    await click('dialog.bd-macros button', 'Record macro');
    await wait(400);
  };
  const stop = async () => {
    await click('.bd-macro-pill button');
    await wait(400);
  };
  const read = () =>
    page(`(() => ({
      slides: activeDoc().slides.map(({ title, body, notes, background, objects = [], textStyle }) => ({ title, body, notes, background, textStyle, objects: objects.map(({ type, text, fill }) => ({ type, text, fill })) })),
      current: activeDoc().current,
      macros: JSON.parse(localStorage.getItem('brightdesk-decks-macros') || '{"macros":[]}').macros,
      shown: document.getElementById('save-status').textContent
    }))()`);
  // Turns the Developer tab on or off under File, Options, as somebody would.
  const switchDeveloperTab = async now => {
    await click('button', 'File');
    await click('.bd-file-rail button[data-page="options"]');
    await picture('settings');
    await click('.bd-options-list button', 'Customise the ribbon');
    await click('.bd-ribbon-tree > li[data-key="developer"] .bd-ribbon-tick');
    await picture(`options-${now}`);
    await click('.bd-options-foot button', 'OK');
  };
  const tabs = () => page(`[...document.querySelectorAll('#ribbon-tabs button')].map(part => (part.getAttribute('aria-label') || part.textContent).trim())`);
  const openBlank = async () => {
    const card = `[...document.querySelectorAll('.bd-tpl-card')].find(item => item.textContent.includes('Blank presentation'))`;
    for (let tries = 0; tries < 60 && !(await page(`Boolean(${card})`)); tries += 1) await wait(200);
    await page(`${card}.click()`);
    await wait(2000);
  };
  await openBlank();

  // 0. The Developer tab is hidden at first. Once it is turned on, it is still there when the window opens again.
  result.steps.tabsAtFirst = await tabs();
  await switchDeveloperTab('Off');
  result.steps.tabsOn = await tabs();
  contents.reload();
  await new Promise(resolve => contents.once('did-finish-load', resolve));
  await openBlank();
  result.steps.tabsAfterRestart = await tabs();
  await tab('Developer');
  await picture('developer');
  result.steps.developerTools = await page(
    `[...document.querySelectorAll('#toolbar button')].filter(part => part.checkVisibility()).map(part => [(part.getAttribute('aria-label') || part.textContent).trim(), part.disabled || part.getAttribute('aria-disabled') === 'true'])`
  );

  result.steps.opened = await read();

  // 1. A new slide with a title, notes and a shape.
  await openRecorder('Slide', 'Alt+Shift+1');
  await tab('Home');
  await tool('New slide');
  await click('.slide-stage .slide-title');
  await page(`document.execCommand('selectAll')`);
  await type('Results');
  await tab('Insert');
  await tool('Text box');
  await wait(500);
  await type('Up 5%');
  await wait(300);
  await click('.slide-notes-editor').catch(() => {});
  await picture('recording');
  await stop();
  result.steps.recorded = await read();

  // 2. The shortcut makes it again, and Undo takes it back in one go.
  await page(`document.activeElement?.blur()`);
  await press('!', 49, 1 | 8, 'Digit1');
  await wait(2000);
  result.steps.ran = await read();
  await click('.bd-quick button', 'Undo');
  await wait(400);
  result.steps.undone = await read();
  await click('.bd-quick button', 'Redo');
  await wait(400);
  result.steps.redone = await read();
  await tab('Developer');
  await picture('view');
  await tool('Macros');
  await page(`document.querySelectorAll('dialog.bd-macros li')[0].querySelectorAll('button')[1].click()`);
  await wait(400);
  await picture('steps');
  result.steps.shown = await page(`[...document.querySelectorAll('dialog.bd-macros ol li > span')].map(item => item.textContent)`);

  // 3. What is done in a pause is left out.
  await page(`document.querySelector('dialog[open]')?.close()`);
  await openRecorder('Paused');
  await tab('Home');
  await tool('New slide');
  await tab('Developer');
  await tool('Pause recording');
  await picture('paused');
  await tab('Insert');
  await tool('Text box');
  await wait(500);
  await type('left out');
  await click('.slide-notes-editor');
  await tab('Developer');
  await tool('Resume recording');
  await stop();
  result.steps.paused = (await read()).macros.at(-1);

  // The tab can be turned off again. Alt+F8 still opens the list.
  await page(`document.querySelector('dialog[open]')?.close()`);
  await tab('Developer');
  await switchDeveloperTab('On');
  result.steps.tabsOff = await tabs();
  await press('F8', 119, 1);
  result.steps.listWhileHidden = await page(`document.querySelector('dialog[open].bd-macros h2, dialog[open].bd-macros h3')?.textContent || ''`);
}

require(path.join(root, 'src', 'main.js'));

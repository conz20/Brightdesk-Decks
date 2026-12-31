"use strict";

// Drives a real Brightdesk Decks window to check that a font chosen with the cursor in the slide
// title, and no words chosen, works as people expect:
//   - with the cursor between words, the font waits there and the words typed next take it;
//   - with the cursor inside a word, that word takes the font;
//   - once the cursor moves somewhere else, the waiting font is dropped;
//   - bold and a larger size picked at the cursor wait there together;
//   - the same in a text box, and a text box chosen but not typed in still changes as a whole.
// Run by tests/font-at-cursor.e2e.test.js; it writes what it found to BRIGHTDESK_CURSOR_RESULT.

const { app, dialog } = require("electron");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..", "..");
const profile = process.env.BRIGHTDESK_CURSOR_PROFILE;
const resultFile = process.env.BRIGHTDESK_CURSOR_RESULT;
app.setPath("userData", profile);
app.setAppPath(root);
const terms = fs.readFileSync(path.join(root, "TERMS_AND_CONDITIONS.txt"), "utf8");
fs.writeFileSync(
  path.join(profile, "terms-acceptance.json"),
  JSON.stringify({ accepted: true, termsSha256: crypto.createHash("sha256").update(terms).digest("hex") }),
);
// Nothing in this check should ask a question; answer "no" if anything does.
dialog.showMessageBox = async () => ({ response: 1 });

const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));
const result = { steps: [] };
const finish = (code) => {
  fs.writeFileSync(resultFile, JSON.stringify(result, null, 1));
  app.exit(code);
};

let started = false;
app.on("browser-window-created", (_event, window) => {
  if (started) return;
  started = true;
  window.webContents.once("did-finish-load", () => {
    drive(window).then(
      () => finish(0),
      (error) => {
        result.error = String(error?.stack || error);
        finish(1);
      },
    );
  });
});

async function drive(window) {
  const contents = window.webContents;
  const page = (code) => contents.executeJavaScript(code, true);
  window.setContentSize(1400, 1000);
  window.show();
  window.focus();
  contents.focus();
  contents.debugger.attach("1.3");
  const send = (method, params) => contents.debugger.sendCommand(method, params);

  async function clickAt(x, y) {
    for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) {
      await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    }
    await wait(150);
  }
  async function click(selector) {
    const box = await page(`(() => {
      const element = [...document.querySelectorAll(${JSON.stringify(selector)})].find(found => found.checkVisibility());
      if (!element) return null;
      const r = element.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    if (!box) throw new Error(`Nothing to click for ${selector}`);
    await clickAt(box.x, box.y);
  }
  const typeWords = async (words) => {
    await send("Input.insertText", { text: words });
    await wait(250);
  };
  // Puts the cursor in the title, as a click there would.
  const cursorTo = async (at) => {
    await page(`(() => {
      const box = document.querySelector('.deck-canvas .slide-title');
      box.focus();
      box.setSelectionRange(${at}, ${at});
    })()`);
    await wait(200);
  };
  // Each letter of the title, with the font it is drawn in.
  const lettersOfTitle = () =>
    page(`(() => {
      const box = document.querySelector('.deck-canvas .slide-title');
      const family = node => getComputedStyle(node).fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, '');
      const letters = [];
      const walk = node => {
        if (node.nodeType === Node.TEXT_NODE) {
          for (const letter of node.data) {
            const look = getComputedStyle(node.parentElement);
            letters.push({ letter, font: family(node.parentElement), bold: Number(look.fontWeight) >= 600, size: parseFloat(look.fontSize) });
          }
          return;
        }
        for (const kid of node.childNodes) walk(kid);
      };
      walk(box);
      return { text: box.value ?? box.textContent, letters };
    })()`);
  async function pickFont(name) {
    await click(".bd-font-menu[data-kind=font] [role=combobox]");
    await send("Input.insertText", { text: name });
    await wait(600);
    const row = await page(`(() => {
      const row = [...document.querySelectorAll(':popover-open .bd-list-row')].find(
        found => found.querySelector('.bd-list-name')?.textContent.trim() === ${JSON.stringify(name)});
      if (!row) return null;
      const r = row.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    if (!row) throw new Error(`The font list did not offer ${name}`);
    await clickAt(row.x, row.y);
    await wait(500);
  }
  const record = async (name) => result.steps.push({ name, ...(await lettersOfTitle()) });
  // Each letter of the first text box on the slide, with the font it is drawn in.
  const recordBox = async (name) =>
    result.steps.push({
      name,
      ...(await page(`(() => {
        const box = document.querySelector('.deck-canvas [data-shape-id]');
        const family = node => getComputedStyle(node).fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, '');
        const letters = [];
        const walk = node => {
          if (node.nodeType === Node.TEXT_NODE) {
            for (const letter of node.data) {
              if (letter !== '\\n') letters.push({ letter, font: family(node.parentElement), bold: Number(getComputedStyle(node.parentElement).fontWeight) >= 600 });
            }
            return;
          }
          for (const kid of node.childNodes) walk(kid);
        };
        walk(box);
        return { text: letters.map(found => found.letter).join(''), letters };
      })()`)),
    });
  async function clickButton(label) {
    const box = await page(`(() => {
      const button = [...document.querySelectorAll('button, [role=tab]')].find(found => found.checkVisibility() &&
        (found.getAttribute('aria-label') === ${JSON.stringify(label)} || found.textContent.trim() === ${JSON.stringify(label)}));
      if (!button) return null;
      const r = button.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    if (!box) throw new Error(`No button called ${label}`);
    await clickAt(box.x, box.y);
    await wait(300);
  }
  async function press(key, keyCode) {
    await send("Input.dispatchKeyEvent", { type: "rawKeyDown", key, code: key, windowsVirtualKeyCode: keyCode });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key, code: key, windowsVirtualKeyCode: keyCode });
    await wait(120);
  }

  // Decks opens on a new presentation; wait for its first slide.
  for (let tries = 0; tries < 60; tries += 1) {
    if (await page(`Boolean(document.querySelector('.deck-canvas .slide-title') && window.BrightdeskDeckTools)`)) break;
    await wait(250);
  }
  // Decks first shows where to start from; start from a blank presentation.
  for (let tries = 0; tries < 40; tries += 1) {
    if (await page(`Boolean(document.querySelector('.bd-tpl-card'))`)) break;
    await wait(250);
  }
  const blank = await page(`(() => {
    const card = [...document.querySelectorAll('.bd-tpl-card')].find(found => /Blank presentation/.test(found.textContent));
    if (!card) return null;
    const r = card.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  if (!blank) throw new Error("Decks did not offer a blank presentation");
  await clickAt(blank.x, blank.y);
  await wait(800);
  // The font box joins the ribbon once the fonts of this computer are read, which takes longer the first time.
  for (let tries = 0; tries < 120; tries += 1) {
    if (await page(`Boolean(document.querySelector('.bd-font-menu[data-kind=font] [role=combobox]')?.checkVisibility())`)) break;
    await wait(250);
  }
  await click(".deck-canvas .slide-title");
  await typeWords("Hello world");
  await record("typed");

  // A. The cursor between words: the font waits, and the next words typed take it.
  await cursorTo(5);
  await pickFont("IBM Plex Sans");
  await record("between words, font chosen");
  await typeWords(" big");
  await record("between words, typed");

  // B. The cursor inside a word: that word takes the font.
  await cursorTo(2);
  await pickFont("Open Sans");
  await record("inside a word");

  // C. The cursor moves on before typing: the waiting font goes.
  await cursorTo(0);
  await pickFont("Lora");
  await cursorTo(9);
  await typeWords("!");
  await record("moved away, typed");

  // E. Bold (the title starts bold, so this turns it off) and a larger size, picked with the cursor at the end, wait there together.
  await cursorTo(16);
  await clickButton("Bold");
  await cursorTo(16);
  await clickButton("Larger text");
  await cursorTo(16);
  await typeWords(" now");
  await record("bold off and larger at the end, typed");

  // D. A text box: the cursor between words works the same, and a text box chosen but not being
  // typed in still changes as a whole.
  await clickButton("Insert");
  await clickButton("Text box");
  await typeWords("Alpha beta");
  await press("Escape", 27);
  await clickButton("Home");
  // Type in the text box again, with the cursor after "Alpha".
  const shape = await page(`(() => {
    const r = document.querySelector('.deck-canvas [data-shape-id]').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  for (const type of ["mouseMoved", "mousePressed", "mouseReleased", "mousePressed", "mouseReleased"]) {
    await send("Input.dispatchMouseEvent", { type, x: shape.x, y: shape.y, button: "left", clickCount: type === "mouseMoved" ? 0 : 2 });
  }
  await wait(400);
  await press("End", 35);
  for (let step = 0; step < 5; step += 1) await press("ArrowLeft", 37);
  await pickFont("Lora");
  await typeWords("X");
  await press("Escape", 27);
  await recordBox("text box, between words, typed");
  // The Text Box tab has no font list of its own, so its Bold button shows the whole box changing.
  await click(".deck-canvas [data-shape-id]");
  await clickButton("Text Box");
  await clickButton("Bold");
  await recordBox("text box chosen, bold");
}

require(path.join(root, "src", "main.js"));

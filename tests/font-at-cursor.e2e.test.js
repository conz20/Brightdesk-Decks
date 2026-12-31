"use strict";

// A font picked with the cursor in the words and nothing chosen, checked in a real Brightdesk Decks
// window (tests/font-at-cursor/driver.js does the typing and clicking):
//   - with the cursor between words, the font waits and the words typed next take it;
//   - with the cursor inside a word, that word takes it;
//   - when the cursor moves before anything is typed, the waiting font is dropped;
//   - the same works in a text box, and a text box chosen but not typed in still changes as a whole.
//
// It needs a display, so it only runs when asked, with the offline acceptance:
//   BRIGHTDESK_OFFLINE_E2E=1 npm run test:offline        (Windows, macOS)
//   BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a npm run test:offline   (Linux)

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const enabled = process.env.BRIGHTDESK_OFFLINE_E2E === "1";

// The words of a step, each run of letters with the font it is drawn in: "Hello|IBM Plex Sans: big".
function runsOf(step) {
  const runs = [];
  for (const { letter, font } of step.letters) {
    const last = runs.at(-1);
    if (last?.font === font) last.words += letter;
    else runs.push({ font, words: letter });
  }
  return runs.map(({ font, words }) => `${font}:${words}`);
}

test("a font picked at the cursor goes where PowerPoint puts it", { skip: !enabled && "set BRIGHTDESK_OFFLINE_E2E=1 to run it in a real window" }, () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "decks-font-at-cursor-"));
  try {
    const profile = path.join(folder, "profile");
    fs.mkdirSync(profile);
    const resultFile = path.join(folder, "result.json");
    const args = ["--disable-gpu", path.join(__dirname, "font-at-cursor", "driver.js")];
    if (process.platform === "linux" && process.getuid?.() === 0) args.unshift("--no-sandbox");
    const run = spawnSync(require("electron"), args, {
      encoding: "utf8",
      timeout: 180000,
      env: { ...process.env, HOME: profile, BRIGHTDESK_CURSOR_PROFILE: profile, BRIGHTDESK_CURSOR_RESULT: resultFile },
    });
    assert.ok(fs.existsSync(resultFile), `Decks did not finish (exit ${run.status}, signal ${run.signal}).\n${(run.stderr || "").split("\n").slice(-15).join("\n")}`);
    const result = JSON.parse(fs.readFileSync(resultFile, "utf8"));
    assert.equal(result.error, undefined, result.error);
    const step = name => {
      const found = result.steps.find(each => each.name === name);
      assert.ok(found, `no step called ${name}`);
      return found;
    };

    assert.deepEqual(runsOf(step("typed")), ["Inter:Hello world"]);
    // Between words, nothing changes until words are typed, and then only they take the font.
    assert.deepEqual(runsOf(step("between words, font chosen")), ["Inter:Hello world"]);
    assert.deepEqual(runsOf(step("between words, typed")), ["Inter:Hello", "IBM Plex Sans: big", "Inter: world"]);
    // Inside a word, the word takes the font.
    assert.deepEqual(runsOf(step("inside a word")), ["Open Sans:Hello", "IBM Plex Sans: big", "Inter: world"]);
    // The font waiting at the start went when the cursor moved; the "!" takes the look of the letter before it.
    assert.deepEqual(runsOf(step("moved away, typed")), ["Open Sans:Hello", "IBM Plex Sans: big!", "Inter: world"]);

    // In a text box, the font waits between words the same way.
    const typed = step("text box, between words, typed");
    assert.deepEqual(runsOf(typed), ["Inter:Alpha", "Lora:X", "Inter: beta"]);
    assert.ok(typed.letters.every(letter => !letter.bold), "the text box should not start bold");
    // A text box chosen, and not typed in, still changes as a whole.
    const chosen = step("text box chosen, bold");
    assert.equal(chosen.text, "AlphaX beta");
    assert.ok(chosen.letters.every(letter => letter.bold), "every letter of the chosen text box should be bold");
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

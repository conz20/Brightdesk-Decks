"use strict";

// In Decks, the small formatting bar over chosen words offers the Home ribbon's own font and list commands, as PowerPoint does.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (file) =>
  fs
    .readFileSync(path.join(__dirname, "..", "src", file), "utf8")
    .replace(/"/g, "'");
const windowCode = read("decks-window.js");
const barCode = windowCode.slice(
  windowCode.indexOf("function startDecksMiniToolbar"),
  windowCode.indexOf("window.BrightdeskProductWindow = Object.freeze"),
);

test("the bar starts with the Decks window and watches the slide", () => {
  assert.match(
    windowCode,
    /normalizePresentation\(deck\(\)\);\s*startDecksMiniToolbar\(\);\s*frame\.start\(\{/,
  );
  assert.match(barCode, /editor: slideWrap/);
});

test("it shows only when words are chosen, placed at the mouse as in PowerPoint", () => {
  assert.match(
    barCode,
    /chosenBox: point => \(point && tools\.hasChosenWords\(\) \?/,
  );
  const tools = read("deck-tools.js");
  assert.match(
    tools,
    /hasChosenWords: \(\) => \{\s*const at = wordsChosen\(\);\s*return Boolean\(at && at\.end > at\.start\);/,
  );
});

test("its buttons are worked out as the Home ribbon font and list tools are", () => {
  const captions = [
    ...barCode.matchAll(
      /'(Larger text|Smaller text|Bold|Italic|Underline|Text colour|Bullets|Numbering)'/g,
    ),
  ].map((match) => match[1]);
  assert.deepEqual(
    [...new Set(captions)],
    [
      "Larger text",
      "Smaller text",
      "Bold",
      "Italic",
      "Underline",
      "Text colour",
      "Bullets",
      "Numbering",
    ],
  );
  // The same change as the ribbon: chosen words first, otherwise the whole title or text.
  assert.ok(
    barCode.includes(
      "const changeLook = changes => tools.styleWords(changes) || changeText(changes);",
    ),
  );
  assert.ok(
    windowCode.includes(
      "const changeLook = changes => tools.styleWords(changes) || changeText(changes);",
    ),
  );
  assert.ok(
    barCode.includes(
      "changeLook({ [name]: chosen ? !chosen.allOn(name) : !now[name] })",
    ),
  );
  assert.ok(barCode.includes("textStyle.stepSize(look.size, by)"));
  assert.ok(barCode.includes("BrightdeskDeckWords.moreColours"));
  // Lists belong to the title or text of the slide, so they are offered there only.
  assert.match(
    barCode,
    /if \(part\)\s*\[\s*\['bullet', 'bullets', 'Bullets'\]/,
  );
});

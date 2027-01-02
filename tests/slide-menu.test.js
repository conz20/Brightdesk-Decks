"use strict";

// Right-click a slide in the slide list (Connor, 2027-01-03): the slide is chosen and a menu offers
// New slide, Duplicate, Delete, Move up and Move down, leaving out what cannot be used for that slide.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const menu = require("../src/slide-menu");

const src = path.join(__dirname, "..", "src");
const read = (name) =>
  fs.readFileSync(path.join(src, name), "utf8").replace(/\r\n/g, "\n");
const captions = (list) => list.map((item) => item.caption);

// Records which command each choice runs.
const recorder = () => {
  const calls = [];
  return {
    calls,
    act: {
      add: () => calls.push("add"),
      duplicate: () => calls.push("duplicate"),
      remove: () => calls.push("remove"),
      move: (from, to) => calls.push(`move ${from}->${to}`),
    },
  };
};

test("a middle slide offers every choice", () => {
  const { act } = recorder();
  const list = menu.choices({ index: 2, count: 5, max: 200 }, act);
  assert.deepEqual(captions(list), [
    "New slide",
    "Duplicate",
    "Delete",
    "Move up",
    "Move down",
  ]);
});

test("each choice runs its own command on the right slides", () => {
  const { act, calls } = recorder();
  const list = menu.choices({ index: 2, count: 5, max: 200 }, act);
  for (const item of list) item.pick();
  assert.deepEqual(calls, [
    "add",
    "duplicate",
    "remove",
    "move 2->1",
    "move 2->3",
  ]);
});

test("the first slide cannot move up and the last cannot move down", () => {
  const { act } = recorder();
  assert.deepEqual(
    captions(menu.choices({ index: 0, count: 3, max: 200 }, act)),
    ["New slide", "Duplicate", "Delete", "Move down"],
  );
  assert.deepEqual(
    captions(menu.choices({ index: 2, count: 3, max: 200 }, act)),
    ["New slide", "Duplicate", "Delete", "Move up"],
  );
});

test("the only slide cannot be deleted or moved", () => {
  const { act } = recorder();
  assert.deepEqual(
    captions(menu.choices({ index: 0, count: 1, max: 200 }, act)),
    ["New slide", "Duplicate"],
  );
});

test("a full presentation offers no new or duplicated slide", () => {
  const { act } = recorder();
  assert.deepEqual(
    captions(menu.choices({ index: 1, count: 200, max: 200 }, act)),
    ["Delete", "Move up", "Move down"],
  );
});

test("the menu opens at the mouse", () => {
  const place = menu.at({ clientX: 140, clientY: 320 }).getBoundingClientRect();
  assert.equal(place.left, 140);
  assert.equal(place.bottom, 320);
});

test("every caption is worded in every language", () => {
  const { act } = recorder();
  const all = captions(menu.choices({ index: 1, count: 3, max: 200 }, act));
  const folder = path.join(src, "window-words");
  for (const name of fs
    .readdirSync(folder)
    .filter((file) => file.endsWith(".json"))) {
    const words = JSON.parse(fs.readFileSync(path.join(folder, name), "utf8"));
    for (const caption of all)
      assert.ok(words[caption], `${name} lacks "${caption}"`);
  }
});

test("the window loads the menu and each slide in the list opens it", () => {
  const html = read("index.html");
  assert.ok(
    html.indexOf('src="slide-menu.js"') > -1 &&
      html.indexOf('src="slide-menu.js"') < html.indexOf('src="app.js"'),
    "slide-menu.js is loaded before app.js",
  );
  const app = read("app.js");
  assert.match(
    app,
    /selectButton\.addEventListener\('contextmenu', event => openSlideMenu\(event, index\)\)/,
  );
  assert.match(
    app,
    /function openSlideMenu\(event, index\)[\s\S]*?event\.preventDefault\(\)/,
  );
  assert.match(
    app,
    /BrightdeskSlideMenu\.choices\([\s\S]*?add: addSlide, duplicate: duplicateSlide, remove: deleteSlide, move: reorderSlide/,
  );
  assert.match(app, /frame\.menu\(window\.BrightdeskSlideMenu\.at\(event\)/);
});

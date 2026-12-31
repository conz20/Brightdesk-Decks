"use strict";

// Dark slides while editing (Connor, 2026-12-30): an optional, screen-only dark view of light slides in dark mode.
// It is off until chosen, remembered on this device, never touches Midnight or dark slides, and never changes the
// saved presentation, the slide show, printing, PDF, pictures or PowerPoint files.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const darkView = require("../src/slide-dark-view");
const { items, build } = require("../src/decks-templates");
const { normalizePresentation } = require("../src/slides-service");

const src = path.join(__dirname, "..", "src");
const read = (...parts) =>
  fs.readFileSync(path.join(src, ...parts), "utf8").replace(/\r\n/g, "\n");

const memory = (start = {}) => {
  const kept = { ...start };
  return {
    kept,
    getItem: (key) => (Object.hasOwn(kept, key) ? kept[key] : null),
    setItem: (key, value) => {
      kept[key] = String(value);
    },
  };
};
const element = () => {
  const classes = new Set();
  return {
    dataset: {},
    classes,
    classList: {
      toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
      contains: (name) => classes.has(name),
    },
  };
};
// The rules in a stylesheet that put a filter on a drawn slide or its small picture.
const slideFilterRules = (css) =>
  [...css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@media[^{]*\{/g, "").matchAll(/([^{}]*)\{([^}]*)\}/g)]
    .filter(([, selector, body]) => /slide-(?:stage|thumbnail)/.test(selector) && /\bfilter\s*:/.test(body))
    .map(([, selector, body]) => ({ selector: selector.trim(), body }));

test("the dark view is off until the person turns it on, and the choice stays on this device", () => {
  assert.equal(darkView.isOn(memory()), false);
  assert.equal(darkView.isOn(memory({ [darkView.KEY]: "off" })), false);
  assert.equal(darkView.isOn(undefined), false);
  const throwing = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("full"); } };
  assert.equal(darkView.isOn(throwing), false);
  assert.doesNotThrow(() => darkView.setOn(throwing, true));
  const store = memory();
  darkView.setOn(store, true);
  assert.equal(store.kept[darkView.KEY], "on");
  assert.equal(darkView.isOn(store), true);
  darkView.setOn(store, false);
  assert.equal(store.kept[darkView.KEY], "off");
  assert.equal(darkView.isOn(store), false);
  assert.equal(darkView.KEY, "brightdesk-decks-dark-slides");
});

test("turning it on and off marks the window, and nothing else", () => {
  const html = element();
  darkView.apply(html, false);
  assert.equal(html.classes.has(darkView.CLASS_NAME), false);
  darkView.apply(html, true);
  assert.equal(html.classes.has(darkView.CLASS_NAME), true);
  darkView.apply(html, false);
  assert.equal(html.classes.has(darkView.CLASS_NAME), false);
});

test("light slides are marked light; dark slides and Midnight presentations are marked dark", () => {
  assert.equal(darkView.toneOf({ slide: {}, theme: "paper" }), "light");
  assert.equal(darkView.toneOf({ slide: {}, theme: "lavender" }), "light");
  assert.equal(darkView.toneOf({ slide: {}, theme: "unknown" }), "light");
  assert.equal(darkView.toneOf({ slide: { backdrop: { colour: "#FFF8E7" } }, theme: "paper" }), "light");
  // Slides designed dark stay as they are.
  assert.equal(darkView.toneOf({ slide: { backdrop: { colour: "#101820" } }, theme: "paper" }), "dark");
  assert.equal(darkView.toneOf({ slide: {}, master: { background: "#1B1B1F" }, theme: "paper" }), "dark");
  assert.equal(
    darkView.toneOf({ slide: { backdrop: { gradient: { kind: "line", angle: 0, stops: [[0, "#0B1026"], [100, "#1E2A4A"]] } } }, theme: "paper" }),
    "dark",
  );
  assert.equal(
    darkView.toneOf({ slide: { backdrop: { gradient: { kind: "line", angle: 0, stops: [[0, "#FFFFFF"], [100, "#EEF1FF"]] } } }, theme: "paper" }),
    "light",
  );
  // Every slide of a Midnight presentation is left alone, whatever its own background.
  assert.equal(darkView.toneOf({ slide: {}, theme: "midnight" }), "dark");
  assert.equal(darkView.toneOf({ slide: { backdrop: { colour: "#FFFFFF" } }, theme: "midnight" }), "dark");
  // A background that cannot be judged is left as designed.
  assert.equal(darkView.toneOf({ slide: { backdrop: { colour: "url(x)" } }, theme: "paper" }), "");
  const marked = element();
  darkView.mark(marked, { slide: {}, theme: "paper" });
  assert.equal(marked.dataset.tone, "light");
  darkView.mark(marked, { slide: { backdrop: { colour: "url(x)" } }, theme: "paper" });
  assert.equal(Object.hasOwn(marked.dataset, "tone"), false);
});

test("every slide of a dark template is left alone; light templates' light slides get the dark view", () => {
  for (const { id } of items) {
    const dark = build(id, { dark: true });
    for (const slide of dark.slides) assert.equal(darkView.toneOf({ slide, master: dark.master, theme: dark.theme }), "dark", id);
    const light = build(id);
    const tones = light.slides.map((slide) => darkView.toneOf({ slide, master: light.master, theme: light.theme }));
    assert.ok(tones.every((tone) => ["light", "dark", ""].includes(tone)), id);
  }
  const plain = build("business-pitch");
  assert.ok(plain.slides.some((slide) => darkView.toneOf({ slide, master: plain.master, theme: plain.theme }) === "light"));
});

test("the saved presentation is the same with the dark view on or off", () => {
  const saved = (on) => {
    const store = memory();
    darkView.setOn(store, on);
    darkView.apply(element(), darkView.isOn(store));
    const deck = JSON.parse(JSON.stringify(build("business-pitch")));
    normalizePresentation(deck);
    for (const slide of deck.slides) darkView.mark(element(), { slide, master: deck.master, theme: deck.theme });
    return JSON.stringify(deck, (key, value) => (["current", "id"].includes(key) ? undefined : value));
  };
  assert.equal(saved(true), saved(false));
  // The choice lives in the window's own store, never in what is saved, exported or shown.
  const window = read("decks-window.js");
  const readDeck = window.match(/const readDeck = [^\n]+/)[0];
  assert.doesNotMatch(readDeck, /dark/i);
  for (const file of fs.readdirSync(src).filter((name) => name.endsWith(".js") && !["slide-dark-view.js", "decks-window.js"].includes(name)))
    assert.doesNotMatch(read(file), /BrightdeskSlideDarkView|bd-dark-slide-view|brightdesk-decks-dark-slides|darkSlides/, file);
});

test("the View tab has a labelled, keyboard-usable switch that shows whether it is on", () => {
  const window = read("decks-window.js");
  assert.match(window, /large\(show, 'theme-dark', 'Dark slides while editing', toggleDarkSlides, \{\n\s+pressed: darkSlides,\n\s+hint: '[^']+'/);
  const toggle = window.match(/function toggleDarkSlides\(\) \{[\s\S]*?\n {2}\}/)[0];
  assert.match(toggle, /darkSlides = !darkSlides;/);
  assert.match(toggle, /darkView\.setOn\(localStorage, darkSlides\);/);
  assert.match(toggle, /darkView\.apply\(document\.documentElement, darkSlides\);/);
  assert.match(toggle, /renderToolbar\(\);/);
  assert.match(window, /let darkSlides = darkView\.isOn\(localStorage\);\n\s+darkView\.apply\(document\.documentElement, darkSlides\);/);
  // The ribbon's large tool is a real button with aria-pressed, so it is reached with Tab and used with Enter or Space.
  const frame = read("frame", "frame-window.js");
  assert.match(frame, /if \(pressed !== undefined\) button\.setAttribute\('aria-pressed', String\(pressed\)\);/);
  const html = read("index.html");
  assert.ok(html.indexOf('<script src="slide-dark-view.js"></script>') > html.indexOf('<script src="slide-text-style.js"></script>'));
  assert.ok(html.indexOf('<script src="slide-dark-view.js"></script>') < html.indexOf('<script src="decks-window.js"></script>'));
});

test("only the slide being edited and its small pictures are marked, never the printed slides", () => {
  const window = read("decks-window.js");
  assert.equal([...window.matchAll(/markTone\(/g)].length, 2);
  assert.ok(/function drawPreview\(preview, slide\) \{[\s\S]*?paintMaster\(preview, slide, title\);\n\s+markTone\(preview, slide\);\n {2}\}/.test(window));
  assert.ok(/function drawStage\(\) \{[\s\S]*?paintMaster\(stage, slide, title\);\n\s+markTone\(stage, slide\);/.test(window));
  const printed = window.match(/function printedSlides\([\s\S]*?\n {2}\}/)[0];
  assert.doesNotMatch(printed, /markTone|darkView|tone/);
});

test("the dark view is a screen-only rule for light slides in dark mode, with pictures and videos kept natural", () => {
  const css = read("decks-window.css");
  const rules = slideFilterRules(css);
  assert.equal(rules.length, 2);
  for (const { selector } of rules) {
    assert.match(selector, /^html\.bd-slides\.bd-dark\.bd-dark-slide-view /, selector);
    assert.match(selector, /\[data-tone="light"\]/, selector);
  }
  assert.match(rules[0].body, /filter: invert\(\.9\) hue-rotate\(180deg\);/);
  assert.match(rules[1].selector, /:is\(img, video, picture, canvas, image\)$/);
  assert.match(rules[1].body, /filter: invert\(1\) contrast\(1\.25\) hue-rotate\(180deg\);/);
  // A photo seen through both filters keeps its own brightness: the slide's invert(.9) maps y to .9 - .8y and the
  // photo's invert(1) contrast(1.25) maps x to 1.125 - 1.25x (clamped to 0..1), so together they give x back for
  // every value from .1 to .9. Hue-rotate keeps greys, so the grey ramp is enough to check this.
  const amount = (body, name) => Number(body.match(new RegExp(`${name}\\(([\\d.]+)\\)`))[1]);
  const slideInvert = amount(rules[0].body, 'invert');
  const photoInvert = amount(rules[1].body, 'invert');
  const photoContrast = amount(rules[1].body, 'contrast');
  const clamp = value => Math.min(1, Math.max(0, value));
  const invert = (p, v) => clamp(p * (1 - v) + (1 - p) * v);
  const contrast = (c, v) => clamp(c * (v - 0.5) + 0.5);
  for (let step = 1; step <= 9; step++) {
    const x = step / 10;
    const seen = invert(slideInvert, contrast(photoContrast, invert(photoInvert, x)));
    assert.ok(Math.abs(seen - x) < 1e-9, `a photo value of ${x} shows as ${seen.toFixed(3)}`);
  }
  // Inside @media screen, in a stylesheet loaded for the screen only.
  const start = css.indexOf("@media screen {\nhtml.bd-slides.bd-dark.bd-dark-slide-view");
  assert.ok(start >= 0);
  assert.ok(css.indexOf("} }", start) > css.indexOf("image) {", start));
  assert.match(read("index.html"), /<link rel="stylesheet" href="decks-window\.css" media="screen" \/>/);
});

test("printing, PDF, pictures, the slide show and the video maker never see the dark view", () => {
  for (const file of ["decks-print.css", "frame/frame-print.css", "styles.css", "deck-tools.css", "audience.css", "presenter.css", "video-maker.css"])
    assert.doesNotMatch(read(...file.split("/")), /bd-dark-slide-view|data-tone/, file);
  for (const file of ["audience.html", "presenter.html", "video-maker.html"]) {
    const page = read(file);
    assert.doesNotMatch(page, /slide-dark-view\.js|decks-window\.css/, file);
  }
  // The slide show is given the presentation and its theme, not the editing view.
  const app = read("app.js");
  const present = app.match(/async function presentSlides\(\) \{[\s\S]*?\n\}/)[0];
  assert.doesNotMatch(present, /dark/i);
  // Pictures, handouts and Slide Zoom pictures are drawn from print paper, which is never darkened.
  assert.match(read("decks-handouts-window.js"), /data = await window\.brightdesk\.printPreview\(/);
});

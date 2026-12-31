"use strict";

// Every template has a light and a dark version (Connor, 2026-12-23). The dark one opens in dark mode, the light one in
// light mode, the pictures you click on stay light, and a presentation keeps its colours once it is made.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { items, build, shadeOf } = require("../src/decks-templates");
const { normalizePresentation } = require("../src/slides-service");
const settings = require("../scripts/template-picture-settings");
const { pictureName } = require("../src/frame/template-gallery");

const read = (name) =>
  fs.readFileSync(path.join(__dirname, "..", name), "utf8");
const isHex = (value) =>
  typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
// WCAG contrast between two colours.
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5]
    .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const backgroundColours = (slide) =>
  slide.backdrop?.gradient
    ? slide.backdrop.gradient.stops.map(([, colour]) => colour)
    : [slide.backdrop?.colour || "#FFFFFF"];
const lightness = (slide) => {
  const shades = backgroundColours(slide).map((colour) => shadeOf(colour).L);
  return shades.reduce((sum, L) => sum + L, 0) / shades.length;
};
// Everything but the colours, to show both versions hold the same slides.
// A table's tone (light or dark cells) is a colour too.
const withoutColours = (deck) =>
  JSON.stringify(deck.slides, (key, value) =>
    ["colour", "fill", "stroke", "backdrop", "tone"].includes(key) ? undefined : value,
  );

test("the light version is what opens in light mode, unchanged", () => {
  for (const { id } of items) {
    assert.deepEqual(build(id, { dark: false }), build(id), id);
    assert.equal(build(id).theme, "paper", id);
  }
});

test("every template has a dark version with the same slides, words and layout", () => {
  for (const { id } of items) {
    const light = build(id);
    const dark = build(id, { dark: true });
    assert.equal(dark.theme, "midnight", id);
    assert.equal(dark.slides.length, light.slides.length, id);
    assert.equal(withoutColours(dark), withoutColours(light), id);
    // A template whose slides are all designed dark is already its own dark version.
    if (light.slides.some((slide) => lightness(slide) >= 0.7))
      assert.notDeepEqual(dark.slides, light.slides, id);
    normalizePresentation(dark);
  }
});

test("in the dark version every slide has a dark background, and light slides get light, readable words", () => {
  for (const { id } of items) {
    const light = build(id);
    const dark = build(id, { dark: true });
    dark.slides.forEach((slide, at) => {
      const where = `${id} slide ${at + 1}`;
      if (lightness(light.slides[at]) < 0.7) {
        // A slide designed dark keeps its background and its words.
        assert.deepEqual(slide.backdrop, light.slides[at].backdrop, where);
        assert.deepEqual(slide.textStyle, light.slides[at].textStyle, where);
        return;
      }
      // A light slide turns dark.
      assert.ok(lightness(slide) < 0.35, `${where} is not dark`);
      const [page] = backgroundColours(slide);
      for (const { colour } of Object.values(slide.textStyle || {}))
        if (isHex(colour))
          assert.ok(
            contrast(colour, page) >= 4.5,
            `${where} title ${colour} on ${page}`,
          );
      for (const object of slide.objects.filter(({ type }) => type === "text"))
        if (isHex(object.colour))
          assert.ok(
            contrast(object.colour, page) >= 4.5,
            `${where} words ${object.colour} on ${page}`,
          );
    });
  }
});

test("the dark version keeps the template's own colours", () => {
  for (const { id } of items) {
    const light = new Set(
      build(id).slides.flatMap((slide) =>
        slide.objects
          .map(({ fill }) => fill)
          .filter(
            (fill) =>
              isHex(fill) && shadeOf(fill).L >= 0.45 && shadeOf(fill).L < 0.8,
          ),
      ),
    );
    const dark = new Set(
      build(id, { dark: true }).slides.flatMap((slide) =>
        slide.objects.map(({ fill }) => fill),
      ),
    );
    for (const colour of light)
      assert.ok(dark.has(colour), `${id} lost its colour ${colour}`);
  }
});

test("a template or blank presentation opens in the version that matches the mode", () => {
  const window = read("src/decks-window.js");
  assert.match(
    window,
    /const isDarkMode = \(\) => document\.documentElement\.classList\.contains\('bd-dark'\);/,
  );
  assert.match(
    window,
    /build: id => window\.BrightdeskDecksTemplates\.build\(id, \{ dark: isDarkMode\(\) \}\)/,
  );
  assert.match(
    window,
    /const blankDeck = \(\) => \(\{ \.\.\.clone\(defaults\.slides\), \.\.\.\(isDarkMode\(\) \? \{ theme: 'midnight' \} : \{\}\) \}\);/,
  );
  assert.match(window, /blank: \(\) => showDeck\(blankDeck\(\)\)/);
});

test("dark mode does not recolour a presentation that is already made, on screen or in its file", () => {
  // No dark-mode filter or rule paints over the slides; they show the colours they were saved with. The one
  // exception is the screen-only "Dark slides while editing" view (Connor, 2026-12-30), which is off until the
  // person turns it on; tests/dark-slide-view.test.js checks it.
  for (const name of [
    "src/decks-window.css",
    "src/deck-tools.css",
    "src/styles.css",
    "src/index.html",
  ]) {
    // Notes in the stylesheet are taken out first, so a note naming the opt-in class cannot vouch for a rule.
    const text = read(name).replace(/\/\*[\s\S]*?\*\//g, "").replace(/<!--[\s\S]*?-->/g, "");
    for (const [rule] of text.matchAll(
      /[^{}]*bd-dark[^{]*slide-(?:stage|thumbnail)[^{]*\{[^}]*filter[^}]*\}/g,
    ))
      assert.match(rule, /\.bd-dark\.bd-dark-slide-view /, `${name}: ${rule}`);
    assert.doesNotMatch(text, /slide-tone/, name);
  }
  // What is saved is the presentation itself, read the same way in both modes.
  const window = read("src/decks-window.js");
  const readDeck = window.match(/const readDeck = [^\n]+/)[0];
  assert.doesNotMatch(readDeck, /dark|theme/i);
  const saved = (mode) => {
    globalThis.document = {
      documentElement: {
        classList: {
          contains: (name) => mode === "dark" && name === "bd-dark",
        },
      },
    };
    try {
      const deck = JSON.parse(JSON.stringify(build("business-pitch")));
      normalizePresentation(deck);
      // Each slide and shape gets a new random id when it is made, so those are left out.
      return JSON.stringify(deck, (key, value) =>
        ["current", "id"].includes(key) ? undefined : value,
      );
    } finally {
      delete globalThis.document;
    }
  };
  assert.equal(saved("dark"), saved("light"));
});

test("the pictures you click on stay light, and every template also has its dark picture", () => {
  const gallery = read("src/frame/template-gallery.js");
  assert.match(gallery, /src: FOLDER \+ pictureName\(item, \{ number \}\)/);
  assert.match(gallery, /src: FOLDER \+ pictureName\(start\)/);
  assert.deepEqual(settings.themes, ["light", "dark"]);
  assert.match(settings.theme("dark"), /bd-dark', true/);
  assert.match(settings.theme("light"), /bd-dark', false/);
  const folder = path.join(__dirname, "../src/template-pictures");
  for (const item of [...items, { id: "blank", pictures: 1 }])
    for (let number = 1; number <= (item.pictures || 1); number += 1)
      assert.ok(
        fs.existsSync(
          path.join(folder, pictureName(item, { number, dark: true })),
        ),
        `${pictureName(item, { number, dark: true })} is missing`,
      );
});

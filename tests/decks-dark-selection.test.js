"use strict";

// Chosen words stay easy to read in dark mode.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (file) =>
  fs.readFileSync(path.join(__dirname, "..", "src", file), "utf8");

function contrast(a, b) {
  const light = (colour) => {
    const part = (value) => {
      const c = value / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return (
      0.2126 * part(colour[0]) +
      0.7152 * part(colour[1]) +
      0.0722 * part(colour[2])
    );
  };
  const [high, low] = [light(a), light(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}
const hex = (value) =>
  [1, 3, 5].map((at) => parseInt(value.slice(at, at + 2), 16));

test("in dark mode chosen words are white on the deep Decks tint", () => {
  const rule = read("decks-window.css").match(
    /html\.bd-window\.bd-dark ::selection \{([^}]*)\}/,
  );
  assert.ok(rule, "dark selection rule");
  assert.match(rule[1], /color: #fff;/);
  assert.match(rule[1], /background: var\(--bd-tint\);/);
  // The tint the Decks window sets in dark mode.
  const tint = read("frame/frame-window.css").match(
    /html\.bd-window\.bd-slides\.bd-dark \{[^}]*--bd-tint: (#[0-9a-f]{6})/i,
  )[1];
  assert.ok(
    contrast([255, 255, 255], hex(tint)) >= 4.5,
    `contrast ${contrast([255, 255, 255], hex(tint)).toFixed(1)}`,
  );
});

test("light mode keeps the shared highlight", () => {
  assert.match(
    read("design-system.css"),
    /::selection \{ background: color-mix\(/,
  );
  assert.doesNotMatch(
    read("decks-window.css"),
    /html\.bd-window:not\(\.bd-dark\) ::selection/,
  );
});

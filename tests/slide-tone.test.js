"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { toneOf } = require("../src/slide-tone");

test("a white slide, or one with no colour of its own, is light", () => {
  assert.equal(toneOf("rgb(255, 255, 255)", "none"), "light");
  assert.equal(toneOf("rgba(0, 0, 0, 0)", "none"), "light");
  assert.equal(toneOf("", ""), "light");
});

test("a dark slide stays dark, so dark mode leaves it as designed", () => {
  assert.equal(toneOf("rgb(11, 46, 63)", "none"), "dark");
  assert.equal(
    toneOf(
      "rgba(0, 0, 0, 0)",
      "linear-gradient(150deg, rgb(11, 46, 63) 0%, rgb(18, 69, 90) 50%, rgb(31, 122, 140) 100%)",
    ),
    "dark",
  );
});

test("a pale gradient counts as light", () => {
  assert.equal(
    toneOf(
      "rgba(0, 0, 0, 0)",
      "linear-gradient(180deg, rgb(255, 255, 255) 0%, rgb(232, 240, 248) 100%)",
    ),
    "light",
  );
});

test("the gradient decides over the plain colour underneath it", () => {
  assert.equal(
    toneOf(
      "rgb(255, 255, 255)",
      "linear-gradient(90deg, rgb(20, 20, 30), rgb(40, 40, 60))",
    ),
    "dark",
  );
});

test("clear colours are ignored and a picture background is left alone", () => {
  assert.equal(
    toneOf(
      "rgba(0, 0, 0, 0)",
      "linear-gradient(rgba(0, 0, 0, 0), rgb(250, 250, 250))",
    ),
    "light",
  );
  assert.equal(toneOf("rgb(255, 255, 255)", 'url("file:///photo.jpg")'), "");
});

test("the brightness line sits between mid grey tones", () => {
  assert.equal(toneOf("rgb(170, 170, 170)", "none"), "light");
  assert.equal(toneOf("rgb(150, 150, 150)", "none"), "dark");
});

test("only slides marked light turn dark, only on screen, and the page loads the marker", () => {
  const css = fs.readFileSync(
    path.join(__dirname, "..", "src", "decks-window.css"),
    "utf8",
  );
  const html = fs.readFileSync(
    path.join(__dirname, "..", "src", "index.html"),
    "utf8",
  );
  const start = css.indexOf("@media screen {");
  assert.notEqual(start, -1);
  const block = css.slice(start);
  assert.match(
    block,
    /html\.bd-slides\.bd-dark :is\(\.slide-stage, \.slide-thumbnail-preview\)\[data-tone="light"\] \{ filter: invert\(\.9\) hue-rotate\(180deg\); \}/,
  );
  assert.doesNotMatch(
    css.slice(0, start),
    /slide-stage[^{]*\{[^}]*filter:\s*invert/,
  );
  assert.match(html, /<script src="slide-tone\.js"><\/script>/);
});

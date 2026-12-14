'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const easing = require('../src/vendor/deckcraft/easing');

test('DeckCraft easing preserves linear progress when no easing is requested', () => {
  for (const progress of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]) {
    assert.ok(Math.abs(easing.easePowerPointProgress(progress) - progress) < 1e-12);
  }
});

test('acceleration and deceleration ease the beginning and end of a slide animation', () => {
  assert.equal(easing.easePowerPointProgress(0.25, 0.5, 0.5), 0.125);
  assert.equal(easing.easePowerPointProgress(0.5, 0.5, 0.5), 0.5);
  assert.equal(easing.easePowerPointProgress(0.75, 0.5, 0.5), 0.875);
});

test('acceleration and deceleration are normalised when their sum exceeds one', () => {
  const value = easing.easePowerPointProgress(0.5, 0.8, 0.8);
  assert.ok(Number.isFinite(value));
  assert.ok(value >= -1 && value <= 2);
});

test('bounce reaches the endpoint early and applies diminishing hops', () => {
  assert.ok(Math.abs(easing.easePowerPointProgress(0.8, 0, 0, 0.2) - 1) < 1e-12);
  assert.ok(Math.abs(easing.easePowerPointProgress(0.9, 0, 0, 0.2) - 0.875) < 1e-12);
  assert.ok(Math.abs(easing.easePowerPointProgress(1, 0, 0, 0.2) - 1) < 1e-12);
});

test('hostile numeric inputs remain bounded and non-finite progress has a safe fallback', () => {
  assert.equal(easing.easePowerPointProgress(Number.NaN), 0);
  assert.equal(easing.easePowerPointProgress(Number.POSITIVE_INFINITY), 1);
  assert.equal(easing.easePowerPointProgress(Number.NEGATIVE_INFINITY), 0);
  assert.equal(easing.easePowerPointProgress('0.5'), 0);
  for (const args of [
    [0.5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY],
    [100, 100, 100, 100],
    [-100, -100, -100, -100]
  ]) {
    const value = easing.easePowerPointProgress(...args);
    assert.ok(Number.isFinite(value));
    assert.ok(value >= -1 && value <= 2);
  }
});

test('runtime integration exposes the helper as a frozen Brightdesk global', () => {
  const previousWindow = global.window;
  const sandboxWindow = {};
  try {
    global.window = sandboxWindow;
    delete require.cache[require.resolve('../src/vendor/deckcraft/easing')];
    require('../src/vendor/deckcraft/easing');
    assert.equal(typeof sandboxWindow.BrightdeskDeckCraftEasing.easePowerPointProgress, 'function');
    assert.equal(Object.isFrozen(sandboxWindow.BrightdeskDeckCraftEasing), true);
  } finally {
    if (previousWindow === undefined) delete global.window;
    else global.window = previousWindow;
    delete require.cache[require.resolve('../src/vendor/deckcraft/easing')];
  }
});

test('Decks loads the local easing module before app.js without adding a remote script', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const html = fs.readFileSync(path.resolve(__dirname, '../src/index.html'), 'utf8');
  const helper = html.indexOf('vendor/deckcraft/easing.js');
  const app = html.indexOf('app.js');
  assert.ok(helper >= 0 && app >= 0 && helper < app);
  assert.match(html, /connect-src 'none'/);
  assert.doesNotMatch(html, /https?:\/\/[^"']+\.js/);
});

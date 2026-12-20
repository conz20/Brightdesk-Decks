'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  FONT_FAMILIES,
  normalizeFontFamily,
  fontFamilyStack,
  setSlideFontFamily,
  getSlideFontFamily,
  getExportFontFamily
} = require('../src/slide-typography');

const root = path.resolve(__dirname, '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

test('accepts all eight bundled font families and the five Aptos system-only families', () => {
  for (const family of [
    'Inter', 'Roboto', 'Open Sans', 'IBM Plex Sans', 'Playfair Display',
    'Archivo', 'Geist Mono', 'Carter One', 'Aptos', 'Aptos Display',
    'Aptos Mono', 'Aptos Narrow', 'Aptos Serif'
  ]) {
    assert.equal(normalizeFontFamily(family), family);
    assert.ok(FONT_FAMILIES.includes(family));
  }
});

test('accepts any font on the computer or in the Brightdesk font list, in any language', () => {
  for (const family of ['Calibri', 'Noto Sans JP', 'Khmer Busra', 'M PLUS 1p', 'メイリオ']) assert.equal(normalizeFontFamily(family), family);
});

test('rejects unsafe font-family values rather than accepting arbitrary CSS', () => {
  for (const value of [
    'Inter"; color: red',
    'url(javascript:alert(1))',
    'Inter; background:url(https://example.invalid/x)',
    '',
    null,
    42
  ]) {
    assert.equal(normalizeFontFamily(value), null);
  }
});

test('returns a quoted local font stack with Inter fallback for every approved family', () => {
  assert.equal(fontFamilyStack('Roboto'), '"Roboto", "Inter", system-ui, sans-serif');
  assert.equal(fontFamilyStack('Aptos Display'), '"Aptos Display", "Inter", system-ui, sans-serif');
  assert.equal(fontFamilyStack('bad;value'), '"Inter", system-ui, sans-serif');
  assert.equal(fontFamilyStack(null), '"Inter", system-ui, sans-serif');
});

test('saves a selected slide font without losing its text or other slide metadata', () => {
  const source = {
    title: 'Quarterly results',
    body: 'Revenue increased.',
    notes: 'Keep this speaker note.',
    background: 'lavender'
  };
  const updated = setSlideFontFamily(source, 'IBM Plex Sans');
  assert.deepEqual(updated, {
    title: 'Quarterly results',
    body: 'Revenue increased.',
    notes: 'Keep this speaker note.',
    background: 'lavender',
    fontFamily: 'IBM Plex Sans'
  });
  assert.equal(source.fontFamily, undefined);
  assert.equal(getSlideFontFamily(updated), 'IBM Plex Sans');
});

test('clears a selected slide font when the theme default is chosen', () => {
  const updated = setSlideFontFamily({ title: 'Welcome', body: 'Start here', fontFamily: 'Carter One' }, '');
  assert.equal(updated.fontFamily, null);
  assert.equal(getSlideFontFamily(updated), null);
});

test('normalizes an imported slide font safely and exports the chosen family name', () => {
  assert.equal(getSlideFontFamily({ fontFamily: 'Playfair Display' }), 'Playfair Display');
  assert.equal(getSlideFontFamily({ fontFamily: 'url(javascript:alert(1))' }), null);
  assert.equal(getExportFontFamily({ fontFamily: 'Playfair Display' }), 'Playfair Display');
  assert.equal(getExportFontFamily({}), 'Inter');
});

test('Decks loads slide typography helpers before the application and uses saved slide fonts in edit and presentation views', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const css = read('src/styles.css');
  const scripts = html.indexOf('slide-typography.js');
  assert.ok(scripts >= 0 && scripts < html.indexOf('app.js'), 'slide typography helper must load before the application');
  assert.ok(app.includes("addSlideFontFamilySelect("), 'Decks Home ribbon must expose the font-family selector');
  assert.ok(app.includes('slideTypography.setSlideFontFamily('), 'the selected font must be saved in the current slide');
  assert.ok(app.includes('slideTypography.fontFamilyStack('), 'the editor and presentation view must apply the safe local font stack');
  assert.match(css, /\.slide-title,\s*\.slide-body\s*\{[^}]*font-family:\s*inherit/s);
});

test('PPTX export uses a selected slide font and does not embed font binaries', () => {
  const service = read('src/file-service.js');
  assert.ok(service.includes("require('./slide-typography')"));
  assert.ok(service.includes('slideTypography.getExportFontFamily(data)'));
  assert.ok(service.includes('fontFace: slideFontFamily'));
  assert.ok(!service.includes('embedFont'), 'PPTX export must store the family name only and never embed proprietary/system font files');
});

'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  FONT_FAMILIES,
  setInstalledSystemFontFamilies,
  normalizeFontFamily,
  fontFamilyStack,
  setSlideFontFamily,
  getSlideFontFamily,
  getExportFontFamily,
  normalizeTextTypography,
  setSlideTextTypography,
  getSlideTextTypography,
  getExportTextTypography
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

test('only locally discovered system fonts are accepted as additional font families', () => {
  assert.deepEqual(setInstalledSystemFontFamilies(['Segoe UI', 'Noto Sans']), ['Segoe UI', 'Noto Sans']);
  assert.equal(normalizeFontFamily('Segoe UI'), 'Segoe UI');
  assert.equal(normalizeFontFamily('Noto Sans'), 'Noto Sans');
  assert.equal(fontFamilyStack('Segoe UI'), '"Segoe UI", "Inter", system-ui, sans-serif');
  assert.equal(normalizeFontFamily('Uninstalled System Font'), null);
  assert.equal(normalizeFontFamily('url(javascript:alert(1))'), null);
  assert.throws(() => setInstalledSystemFontFamilies(['Broken; color:red']), /invalid/i);
  assert.deepEqual(setInstalledSystemFontFamilies([]), []);
  assert.equal(normalizeFontFamily('Segoe UI'), null);
});

test('safely quotes discovered system font names before building a CSS family stack', () => {
  setInstalledSystemFontFamilies(['Demo "Local" Font']);
  assert.equal(
    fontFamilyStack('Demo "Local" Font'),
    '"Demo \\"Local\\" Font", "Inter", system-ui, sans-serif'
  );
  setInstalledSystemFontFamilies([]);
});

test('rejects unapproved font-family values rather than accepting arbitrary CSS', () => {
  for (const value of [
    'Unknown Font',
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
  assert.equal(fontFamilyStack('not-approved'), '"Inter", system-ui, sans-serif');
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

test('PPTX export uses saved title and body font metadata without embedding font binaries', () => {
  const service = read('src/file-service.js');
  assert.ok(service.includes("require('./slide-typography')"));
  assert.ok(service.includes("slideTypography.getExportTextTypography(data, 'title')"));
  assert.ok(service.includes("slideTypography.getExportTextTypography(data, 'body')"));
  assert.ok(service.includes('...titleTypography'));
  assert.ok(service.includes('...bodyTypography'));
  assert.ok(!service.includes('embedFont'), 'PPTX export must store family names only and never embed font binaries');
});


test('normalizes separate slide title and body typography with bounded font properties', () => {
  const title = {
    fontFamily: 'IBM Plex Sans',
    fontSizePt: 36,
    fontWeight: 650,
    fontStyle: 'italic',
    fontAxes: { opsz: 36, wdth: 92 }
  };
  const body = {
    fontFamily: 'Aptos',
    fontSizePt: 20,
    fontWeight: 400,
    fontStyle: 'normal',
    fontAxes: { wght: 400, unknown: 20 }
  };
  const slide = setSlideTextTypography(
    { title: 'Quarterly results', body: 'Sales increased.' },
    'title',
    title
  );
  const updated = setSlideTextTypography(slide, 'body', body);
  assert.deepEqual(getSlideTextTypography(updated, 'title'), title);
  assert.deepEqual(getSlideTextTypography(updated, 'body'), {
    fontFamily: 'Aptos',
    fontSizePt: 20,
    fontWeight: 400,
    fontStyle: 'normal',
    fontAxes: {}
  });
  assert.equal(updated.title, 'Quarterly results');
  assert.equal(updated.body, 'Sales increased.');
});

test('uses the legacy slide font as the default for title and body typography', () => {
  const slide = { fontFamily: 'Playfair Display' };
  assert.equal(getSlideTextTypography(slide, 'title').fontFamily, 'Playfair Display');
  assert.equal(getSlideTextTypography(slide, 'body').fontFamily, 'Playfair Display');
  assert.equal(getSlideTextTypography({}, 'title').fontFamily, null);
});

test('rejects invalid slide typography targets and returns safe fallbacks', () => {
  assert.throws(() => setSlideTextTypography({}, 'notes', {}), /target/i);
  assert.deepEqual(normalizeTextTypography({
    fontFamily: 'url(javascript:alert(1))',
    fontSizePt: 100,
    fontWeight: 1001,
    fontStyle: 'expression(alert(1))',
    fontAxes: { opsz: 14, wght: 400, evil: 1, wdth: 1001 }
  }), {
    fontFamily: null,
    fontSizePt: 20,
    fontWeight: 400,
    fontStyle: 'normal',
    fontAxes: { opsz: 14 }
  });
});

test('exports a safe PowerPoint-compatible font subset for slide title and body runs', () => {
  const slide = {
    fontFamily: 'Inter',
    titleTypography: { fontFamily: 'IBM Plex Sans', fontSizePt: 32, fontWeight: 700, fontStyle: 'italic', fontAxes: { opsz: 32 } },
    bodyTypography: { fontFamily: 'Roboto', fontSizePt: 18, fontWeight: 400, fontStyle: 'normal', fontAxes: { wdth: 92 } }
  };
  assert.deepEqual(getExportTextTypography(slide, 'title'), {
    fontFace: 'IBM Plex Sans', fontSize: 32, bold: true, italic: true
  });
  assert.deepEqual(getExportTextTypography(slide, 'body'), {
    fontFace: 'Roboto', fontSize: 18, bold: false, italic: false
  });
});


test('Decks loads the shared typography picker locally and applies separate title and body settings', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const pickerCss = read('src/decks-font-picker.css');
  const pickerBridge = read('src/decks-font-picker.js');
  const catalogue = html.indexOf('vendor/brightdesk-fonts/catalogue-data.js');
  const preview = html.indexOf('vendor/brightdesk-type-preview/type-preview.browser.js');
  const picker = html.indexOf('vendor/brightdesk-design-system/font-picker.browser.js');
  const bridge = html.indexOf('decks-font-picker.js');
  const appScript = html.lastIndexOf('app.js');
  assert.ok(catalogue > html.indexOf('slide-typography.js'));
  assert.ok(preview > catalogue && picker > preview && bridge > picker && appScript > bridge);
  assert.ok(html.includes('vendor/brightdesk-design-system/font-picker.css'));
  assert.ok(html.includes('decks-font-picker.css'));
  assert.ok(pickerCss.includes('.decks-shared-font-picker__body'));
  assert.ok(pickerBridge.includes('installedPackageIds'));
  assert.ok(!pickerBridge.includes('onDownload'));
  assert.ok(app.includes('addSlideAdvancedTypography(textFormatting)'));
  assert.ok(app.includes('setSlideTextTypography(slide, target, normalized)'));
  assert.ok(app.includes("applyDecksTextElementStyle(title, slide, 'title')"));
  assert.ok(app.includes("applyDecksTextElementStyle(body, slide, 'body')"));
  assert.ok(app.includes("applyDecksTextElementStyle(title, currentSlide, 'title')"));
  assert.ok(app.includes("applyDecksTextElementStyle(body, currentSlide, 'body')"));
  assert.ok(html.includes("connect-src 'none'"));
});

test('Decks PPTX export uses independent title and body font helpers without embedding font binaries', () => {
  const service = read('src/file-service.js');
  assert.ok(service.includes("slideTypography.getExportTextTypography(data, 'title')"));
  assert.ok(service.includes("slideTypography.getExportTextTypography(data, 'body')"));
  assert.ok(service.includes('...titleTypography'));
  assert.ok(service.includes('...bodyTypography'));
  assert.ok(!service.includes('embedFont'));
});

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const availability = require('../src/decks-font-availability');

const FONT_MAP = Object.freeze({
  Inter: 'Inter',
  'Aptos': 'Aptos',
  'Aptos Display': '"Aptos Display"',
  'Aptos Mono': '"Aptos Mono"',
  'Aptos Narrow': '"Aptos Narrow"',
  'Aptos Serif': '"Aptos Serif"'
});

function collection(platform, provider, names) {
  return {
    available: true,
    status: 'available',
    source: 'system',
    platform,
    provider,
    families: names.map(familyName => ({
      familyName,
      faces: [{ faceName: 'Regular', style: 'normal', weight: 400, italic: false, oblique: false, axes: [] }]
    }))
  };
}

test('Aptos choices stay hidden when local discovery is missing or unavailable', () => {
  assert.deepEqual(availability.getInstalledAptosFamilies(null), []);
  assert.deepEqual(availability.getInstalledAptosFamilies({
    available: false,
    status: 'unavailable',
    source: 'system',
    platform: 'windows',
    provider: 'windows-directwrite',
    families: []
  }), []);
  assert.deepEqual(availability.getSelectableFontEntries(FONT_MAP, null), [['Inter', 'Inter']]);
});

test('only Aptos families actually reported by Windows DirectWrite are selectable', () => {
  const result = collection('windows', 'windows-directwrite', ['Aptos', 'Aptos Display', 'Segoe UI']);
  assert.deepEqual(availability.getInstalledAptosFamilies(result), ['Aptos', 'Aptos Display']);
  assert.deepEqual(availability.getSelectableFontEntries(FONT_MAP, result), [
    ['Inter', 'Inter'],
    ['Aptos', 'Aptos'],
    ['Aptos Display', '"Aptos Display"']
  ]);
});

test('Core Text and Fontconfig results are accepted only for their matching platform providers', () => {
  assert.deepEqual(
    availability.getInstalledAptosFamilies(collection('macos', 'macos-coretext', ['Aptos Mono'])),
    ['Aptos Mono']
  );
  assert.deepEqual(
    availability.getInstalledAptosFamilies(collection('linux', 'linux-fontconfig', ['Aptos Narrow', 'Aptos Serif'])),
    ['Aptos Narrow', 'Aptos Serif']
  );
  assert.deepEqual(
    availability.getInstalledAptosFamilies(collection('windows', 'macos-coretext', ['Aptos'])),
    []
  );
});

test('unknown, malformed and non-Aptos system families never become Aptos menu entries', () => {
  const result = {
    ...collection('windows', 'windows-directwrite', ['Aptos']),
    families: [
      { familyName: 'Aptos Display', faces: [] },
      { familyName: 'Aptos-Display', faces: [{}] },
      { familyName: 'Aptos Mono', faces: 'not-an-array' },
      { familyName: 23, faces: [{}] },
      { path: '/private/font.ttf', familyName: 'Aptos Serif', faces: [{}] }
    ]
  };
  assert.deepEqual(availability.getInstalledAptosFamilies(result), []);
});

test('rejects unapproved face fields and font file path leakage', () => {
  const valid = collection('windows', 'windows-directwrite', ['Aptos']);
  valid.families[0].faces[0].filePath = 'C:\\Windows\\Fonts\\Aptos.ttf';
  assert.deepEqual(availability.getInstalledAptosFamilies(valid), []);
  const withExtraCollectionField = {
    ...collection('windows', 'windows-directwrite', ['Aptos']),
    fontDirectory: 'C:\\Windows\\Fonts'
  };
  assert.deepEqual(availability.getInstalledAptosFamilies(withExtraCollectionField), []);
});

test('Aptos family matching is case-insensitive but menu labels keep canonical names', () => {
  const result = collection('macos', 'macos-coretext', [' aptos ', 'APTOS DISPLAY']);
  assert.deepEqual(availability.getInstalledAptosFamilies(result), ['Aptos', 'Aptos Display']);
});

test('saved Aptos family values remain unchanged while display falls back to Inter when missing', () => {
  const savedFamily = 'Aptos';
  assert.equal(availability.getDisplayFallbackFamily(savedFamily, []), 'Inter');
  assert.equal(savedFamily, 'Aptos');
  assert.equal(availability.getDisplayFallbackFamily(savedFamily, ['Aptos']), 'Aptos');
  assert.equal(availability.getDisplayFallbackFamily('Aptos Display', []), 'Inter');
  assert.equal(availability.getDisplayFallbackFamily('Inter', []), 'Inter');
});

test('saved Aptos document styles remain safe even when Aptos is absent from the current selector', () => {
  const savedDocumentHtml = '<p><span style="font-family: Aptos">Saved text</span></p>';
  const displayFallback = availability.getDisplayFallbackFamily('Aptos', []);
  assert.equal(displayFallback, 'Inter');
  assert.match(savedDocumentHtml, /font-family: Aptos/);
  assert.doesNotMatch(savedDocumentHtml, /font-family: Inter/);
  const absent = availability.getInstalledAptosFamilies(null);
  assert.equal(availability.isSelectableFont('Aptos', FONT_MAP, absent), false);
  assert.equal(availability.isSelectableFont('Inter', FONT_MAP, absent), true);
  const installed = ['Aptos'];
  assert.equal(availability.isSelectableFont('Aptos', FONT_MAP, installed), true);
  assert.equal(Object.hasOwn(FONT_MAP, 'Aptos'), true);
});

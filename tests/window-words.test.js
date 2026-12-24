'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { BUILTIN_LANGUAGES, DECKS_TRANSLATION_KEYS, validateWindowWords } = require('../src/language-service');

const src = path.join(__dirname, '..', 'src');
// Windows checkouts can end lines with \r\n; the checks below look for \n.
const read = (...parts) => fs.readFileSync(path.join(src, ...parts), 'utf8').replace(/\r\n/g, '\n');
const wordsOf = code => validateWindowWords(JSON.parse(read('window-words', `${code}.json`)));
const translated = BUILTIN_LANGUAGES.filter(language => language.code !== 'en-AU');
const blanks = text => [...text.matchAll(/\{\w+\}/g)].map(match => match[0]).sort();

function translatorFor(code) {
  const window = {};
  vm.runInNewContext(read('window-words.js'), { window, document: {}, WeakMap, Set });
  return window.BrightdeskWindowWords.makeTranslator(wordsOf(code));
}

test('every language has every word of the window, with the same blanks', () => {
  const expected = Object.keys(wordsOf('fr-FR')).sort();
  assert.ok(expected.length > 300);
  for (const { code } of translated) {
    const words = wordsOf(code);
    assert.deepEqual(Object.keys(words).sort(), expected, code);
    for (const [english, shown] of Object.entries(words)) assert.deepEqual(blanks(shown), blanks(english), `${code}: ${english}`);
  }
  assert.deepEqual(fs.readdirSync(path.join(src, 'window-words')).sort(), translated.map(language => language.file).sort());
});

test('the newer languages have every word of the language page', () => {
  for (const { code, file } of translated) {
    const { translations, direction } = JSON.parse(read('languages', file));
    // Sheets shows the English word, translated by the window, for the two the first languages lack.
    if (!['fr-FR', 'de-DE', 'es-ES'].includes(code)) assert.deepEqual(DECKS_TRANSLATION_KEYS.filter(key => !translations[key]?.trim()), [], code);
    assert.equal(direction, ['ar-SA', 'ur-PK', 'fa-IR', 'he-IL'].includes(code) ? 'rtl' : 'ltr');
  }
});

test('slide numbers and shortcuts are kept when a word is translated', () => {
  const say = translatorFor('de-DE');
  assert.equal(say('Slide 3 of 12'), 'Folie 3 von 12');
  assert.equal(say('Bold (Ctrl+B)'), 'Fett (Ctrl+B)');
});

test('messages are translated, and names in them stay as they were written', () => {
  const say = translatorFor('de-DE');
  assert.equal(say('Presentation ended'), 'Präsentation beendet');
  assert.equal(say('Found on slide 7'), 'Auf Folie 7 gefunden');
  assert.equal(say('Replaced 3 times'), '3-mal ersetzt');
  assert.equal(say('“Holiday” has the same slides as this presentation'), '„Holiday“ hat dieselben Folien wie diese Präsentation');
  assert.equal(say('Bold cannot be used here'), 'Bold kann hier nicht verwendet werden');
  assert.equal(say('Nothing to undo'), 'Nichts rückgängig zu machen');
  assert.equal(say('Downloading update: 42%'), 'Update wird heruntergeladen: 42 %');
});

test('the computer’s own small windows ask in the chosen language', () => {
  const asked = [];
  const window = { confirm: message => { asked.push(message); return true; } };
  const document = { querySelectorAll: () => [], body: {} };
  class MutationObserver { observe() {} disconnect() {} }
  vm.runInNewContext(read('window-words.js'), { window, document, WeakMap, Set, MutationObserver });
  const question = 'Export failed: disk full';
  assert.equal(window.confirm(question), true);
  window.BrightdeskWindowWords.setWords(wordsOf('ja-JP'));
  window.confirm(question);
  window.BrightdeskWindowWords.setWords({});
  window.confirm(question);
  assert.deepEqual(asked, [question, '書き出しに失敗しました: disk full', question]);
});

test('words that are not from the window stay as they are', () => {
  const say = translatorFor('de-DE');
  for (const own of ['Holiday plans', 'Slide of the week', 'constructor', 'toString']) assert.equal(say(own), own);
});

test('words from the presentation are never translated in menus and pop-up windows', () => {
  assert.match(read('window-words.js'), /if \(ownWords\.has\(node\.data\.trim\(\)\) && parent\.closest\(OPENED\)\) return;/);
  assert.match(read('app.js'), /english\[key\]\]\)\), wordsInPresentation\);/);
  assert.match(read('frame', 'frame-window.js'), /if \(own\) item\.dataset\.ownWords = '';/);
});

test('shortcuts do not depend on the language that is shown', () => {
  assert.match(read('frame', 'shortcuts.js'), /const captionOf = button => englishOf\(/);
});

test('the empty slide shows its hints in the chosen language', () => {
  const window = read('decks-window.js');
  for (const hint of ['Click to add title', 'Click to add notes']) assert.ok(window.includes(`window.BrightdeskWindowWords.say('${hint}')`), hint);
  for (const { code } of translated) assert.notEqual(wordsOf(code)['Click to add title'], 'Click to add title', code);
});

test('a button that the window translated keeps its own English name', () => {
  const window = {};
  const listeners = {};
  const text = { nodeType: 3, data: 'Data', parentElement: null };
  const button = { nodeType: 1, tagName: 'BUTTON', closest: () => null, matches: () => false, hasAttribute: () => false, getAttribute: () => null, get textContent() { return text.data; } };
  text.parentElement = button;
  const walker = () => { const nodes = [text]; return { nextNode() { this.currentNode = nodes.shift(); return Boolean(this.currentNode); } }; };
  const document = { body: {}, createTreeWalker: walker, querySelectorAll: selector => (selector === '#ribbon-tabs' ? [button] : []) };
  class MutationObserver { observe() { listeners.on = true; } disconnect() {} }
  vm.runInNewContext(read('window-words.js'), { window, document, MutationObserver, Node: { TEXT_NODE: 3, ELEMENT_NODE: 1 }, NodeFilter: { SHOW_ELEMENT: 1, SHOW_TEXT: 4 } });
  // 'Data' is the Italian word for Date, and also the English name of this tab.
  window.BrightdeskWindowWords.setWords(wordsOf('it-IT'), { Data: 'Date' });
  assert.equal(text.data, 'Dati');
  assert.equal(window.BrightdeskWindowWords.nameOf(button), 'Data');
});

test('the bottom bar, made after the language is chosen, is shown in that language', () => {
  assert.match(read('decks-window.js'), /\$\('workspace'\)\.append\(bar\);\n\s+\/\/[^\n]*\n\s+window\.BrightdeskWindowWords\.show\(bar\);/);
  for (const { code } of translated) for (const word of ['Fit', 'Background', 'Arrange']) assert.notEqual(wordsOf(code)[word] ?? word, word, `${code}: ${word}`);
});

test('hover tips are translated, and their keys and version stay the same', () => {
  const say = translatorFor('de-DE');
  assert.equal(say('Comment on this slide, or on what is chosen (Ctrl+Alt+M)'), 'Diese Folie oder die Auswahl kommentieren (Ctrl+Alt+M)');
  assert.equal(say('Choose and move things again (Esc)'), 'Wieder Objekte auswählen und verschieben (Esc)');
  assert.equal(say('Create handouts'), 'Handzettel erstellen');
  assert.equal(say('Version 0.1.0. Free and independent. Your presentations stay on this device.'), 'Version 0.1.0. Kostenlos und unabhängig. Ihre Präsentationen bleiben auf diesem Gerät.');
});

test('every tip written in the Decks window has a word in every language', () => {
  // A slide's own name and the product name are not window words.
  const notWords = new Set(['Untitled slide', 'Brightdesk Decks', 'title']);
  const tips = new Set();
  for (const file of fs.readdirSync(src).filter(name => /^(?:deck|slide)/.test(name) && name.endsWith('.js'))) {
    for (const match of read(file).matchAll(/\b(?:hint|title|tip):\s*'((?:[^'\\]|\\.)+)'/g)) {
      const text = match[1].replace(/\\'/g, "'").replace(/ \((?:Ctrl|Alt|Shift|F\d)[^)]*\)$/, '');
      if (/[a-z]/.test(text) && !notWords.has(text)) tips.add(text);
    }
  }
  assert.ok(tips.size > 40, `only ${tips.size} tips found`);
  for (const { code } of translated) {
    const words = wordsOf(code);
    assert.deepEqual([...tips].filter(tip => !Object.hasOwn(words, tip)), [], code);
  }
});

test('the start page and every template are shown in every language', () => {
  const { items } = require('../src/decks-templates.js');
  const shown = ['Start new', 'Start from nothing', 'Templates', 'More templates', 'Search for templates', 'What is inside', 'Create'];
  for (const item of items) shown.push(item.name, item.group, item.about, ...(item.inside || []));
  assert.ok(items.length > 5, `only ${items.length} templates`);
  for (const language of translated) {
    const words = wordsOf(language.code);
    for (const english of shown) if (english) assert.ok(words[english], `${language.code}: no word for ${english}`);
  }
  assert.equal(translatorFor('de-DE')('Business pitch'), 'Geschäftspräsentation');
});

test('the Print page and the File pages are shown in every language', () => {
  const shown = new Set([
    // Wording that is put together while the program runs.
    'Print all pages',
    'Print the page in the preview',
    'Type the page numbers',
    'Only print odd pages',
    'Only print even pages',
    ...['slide', 'sheet'].flatMap(word => [`Print all ${word}s`, `Print the ${word} in the preview`, `Type the ${word} numbers`, `Only print odd ${word}s`, `Only print even ${word}s`]),
    'Slides:', 'Sheets:', '1 slide', '{count} slides', 'Handouts (1 slide per page)', 'Handouts ({count} slides per page)',
    '{count} page per sheet',
    '{count} pages per sheet',
    'of {count}',
    'Top and bottom {number} cm, sides {number2} cm',
    'Show the Home page when {name} starts'
  ]);
  const settings = /frame\.start\(\{[\s\S]*?templates:/.exec(read('decks-window.js'))[0];
  const sources = [
    settings,
    read('decks-print-layouts.js'),
    ...[
      ['vendor', 'brightdesk-printing', 'desktop', 'print-page.js'],
      ['vendor', 'brightdesk-printing', 'desktop', 'print-settings.js'],
      ['frame', 'file-area.js']
    ].map(file => read(...file))
  ];
  for (const source of sources) {
    for (const [, literal] of source.matchAll(/(?:\b(?:caption|about|action|note|title|placeholder|label):|\w+: \[|\b(?:say|box|setAttribute\('aria-label',|setAttribute\('title',)\(?)\s*'((?:[^'\\]|\\.)+)'/g)) {
      const words = literal.replace(/\\'/g, "'");
      if (/^[A-Z].*[a-z]{2}/.test(words)) shown.add(words);
    }
  }
  // These papers have the same name everywhere.
  for (const paper of ['Letter', 'Legal', 'Tabloid']) shown.delete(paper);
  // This is written on the page as 'PowerPoint file'.
  shown.delete('Save as PowerPoint file…');
  assert.ok(shown.size > 60, `only ${shown.size} phrases found`);
  for (const { code } of translated) {
    const words = wordsOf(code);
    assert.deepEqual(
      [...shown].filter(english => !Object.hasOwn(words, english)),
      [],
      code
    );
  }
  const say = translatorFor('de-DE');
  assert.equal(say('1 page per sheet'), '1 Seite pro Blatt');
  assert.equal(say('21 cm x 29.7 cm'), '21 × 29.7 cm');
  assert.equal(say('Pages per sheet: 4 pages per sheet'), 'Seiten pro Blatt: 4 Seiten pro Blatt');
  assert.equal(say('Print all slides'), 'Alle Folien drucken');
  assert.equal(say('Handouts (6 slides per page)'), 'Handzettel (6 pro Seite)');
  assert.equal(say('Show the Home page when Brightdesk Decks starts'), 'Startseite anzeigen, wenn Brightdesk Decks gestartet wird');
});

test('every shape has a name in every language, and is found by it', () => {
  const library = require('../src/shape-library');
  const shapes = library.GROUPS.flatMap(group => [group, ...library.names(group)]);
  assert.ok(shapes.length > 150);
  for (const { code } of translated) {
    const words = wordsOf(code);
    assert.deepEqual(
      shapes.filter(name => !Object.hasOwn(words, name) && !/^Star with \d+ points$/.test(name)),
      [],
      code
    );
    assert.notEqual(translatorFor(code)('Star with 12 points'), 'Star with 12 points', code);
  }
  assert.match(read('deck-extras-window.js'), /`\$\{name\}\\n\$\{window\.BrightdeskWindowWords\.say\(name\)\}`/);
});

test('the Fonts window is shown in every language, and names of fonts stay as they are', () => {
  const ui = ['font-menu.mjs', 'font-preview.mjs', 'font-picker.mjs', 'shared.mjs'].map(file => read('vendor', 'brightdesk-type-preview', 'ui', file)).join('\n');
  const shown = new Set(['All fonts', 'Online fonts', 'Installed', 'In all programs on this computer', 'All categories', 'Any language', 'Sans Serif', 'Serif', 'Display', 'Handwriting', 'Monospace', 'Other', 'System Fonts', 'No fonts match these choices.']);
  for (const [, words] of ui.matchAll(/(?:\btext:|placeholder:|'aria-label':|\bbutton\(|\brow\(|title: onDownload \?|label:) '([A-Z][^']+)'/g)) shown.add(words);
  for (const [, words] of ui.matchAll(/(?:\w{4}|MONO|SOFT|WONK): '([A-Z][a-z]+(?: size)?)'/g)) shown.add(words);
  assert.ok(shown.size > 40, `only ${shown.size} phrases found`);
  for (const { code } of translated) {
    const words = wordsOf(code);
    assert.deepEqual(
      [...shown].filter(english => !Object.hasOwn(words, english)),
      [],
      code
    );
  }
  const source = read('window-words.js');
  for (const own of ['.bd-list-name', '.bd-title', '.bd-specimen', '.bd-controls option', '.bd-style-row h3', '.bd-compare-row h3']) assert.ok(source.includes(own), own);
  const say = translatorFor('de-DE');
  assert.equal(say('Sans Serif · 18 styles'), 'Serifenlos · 18 Schnitte');
  assert.equal(say('Online · Handwriting'), 'Online · Handschrift');
  assert.equal(say('2,153 fonts'), '2,153 Schriftarten');
  assert.equal(say('Sunrise, Online'), 'Sunrise, online');
  assert.equal(say('Downloading Inter Tight… 40%'), 'Inter Tight wird heruntergeladen … 40 %');
});

test('the font list and the size list are found in every language', () => {
  const [, fonts, sizes] = /data-font-menus="([^"]+)" data-size-menus="([^"]+)"/.exec(read('index.html'));
  // A label is translated, so a menu that is looked for by its label is only found in English.
  assert.equal(fonts, "select[data-font-menu='font']");
  assert.equal(sizes, "select[data-font-menu='size']");
  assert.match(read('decks-window.js'), /caption: 'Slide font',[\s\S]{0,1200}?\}\)\.dataset\.fontMenu = 'font';/);
  assert.match(read('decks-window.js'), /size\.dataset\.fontMenu = 'size';/);
  // Text boxes have their own size list.
  assert.match(read('deck-tools.js'), /function addSize[\s\S]{0,500}?\}\)\.dataset\.fontMenu = 'size';/);
});

test('in Arabic, words start next to their icon', () => {
  assert.match(read('decks-window.css'), /\[dir="rtl"\] :is\(\.bd-file-row, \.bd-print-box[^}]*text-align: right/);
});

test('menus, panels and short template lines found by the deeper German check are shown in every language', () => {
  const shown = ["Save as PowerPoint file…"];
  for (const language of translated) {
    const words = wordsOf(language.code);
    for (const english of shown) assert.ok(words[english], `${language.code}: no word for ${english}`);
  }
});

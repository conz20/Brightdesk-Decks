const test = require('node:test');
const assert = require('node:assert/strict');
const layouts = require('../src/decks-print-layouts');

// Plain objects stand in for the page, so the arrangement can be read without a window.
const make = (tag, { text = '', className = '' } = {}, children = []) => ({
  tag,
  text,
  className,
  children,
  style: {}
});
const slides = Array.from({ length: 7 }, (_, index) => ({
  title: `Slide ${index + 1}`,
  body: `Words ${index + 1}`,
  notes: `Note ${index + 1}`
}));
const build = (id, chosen = []) =>
  layouts.build({
    id,
    chosen,
    slides,
    make,
    drawSlide: index => make('slide', { text: String(index) })
  });
const all = (node, found = []) => {
  found.push(node);
  node.children.forEach(child => all(child, found));
  return found;
};
const slidesIn = page =>
  all(page)
    .filter(node => node.tag === 'slide')
    .map(node => Number(node.text));

test('the print layouts are the ones a presenter expects', () => {
  assert.deepEqual(
    layouts.list.map(layout => layout.id),
    ['full', 'notes', 'outline', 'handout-1', 'handout-2', 'handout-3', 'handout-4', 'handout-6', 'handout-9']
  );
});

test('whole slides take one sheet each', () => {
  assert.deepEqual(build('full').map(slidesIn), [[0], [1], [2], [3], [4], [5], [6]]);
});

test('notes pages carry the slide and its own note', () => {
  const pages = build('notes');
  assert.equal(pages.length, 7);
  assert.deepEqual(slidesIn(pages[2]), [2]);
  assert.ok(all(pages[2]).some(node => node.text === 'Note 3'));
  assert.equal(
    all(pages[2]).some(node => node.text === 'Note 2'),
    false
  );
});

test('handouts share the paper and lose no slide', () => {
  assert.deepEqual(build('handout-3').map(slidesIn), [[0, 1, 2], [3, 4, 5], [6]]);
  assert.deepEqual(build('handout-6').map(slidesIn), [[0, 1, 2, 3, 4, 5], [6]]);
  assert.deepEqual(build('handout-9').map(slidesIn), [[0, 1, 2, 3, 4, 5, 6]]);
});

test('the three slide handout has room to write beside each slide', () => {
  assert.equal(all(build('handout-3')[0]).filter(node => node.className === 'deck-lines').length, 3);
});

test('slide numbers and frames follow the choices', () => {
  const numbers = page =>
    all(page)
      .filter(node => node.tag === 'figcaption')
      .map(node => node.text);
  assert.deepEqual(numbers(build('handout-2', ['numbers'])[1]), ['3', '4']);
  assert.deepEqual(numbers(build('handout-2')[1]), []);
  assert.match(build('full', ['frame'])[0].className, /is-framed/);
  assert.doesNotMatch(build('full')[0].className, /is-framed/);
});

test('the outline prints the words of every slide', () => {
  const words = build('outline', ['numbers']).flatMap(page => all(page).map(node => node.text));
  assert.ok(words.includes('7. Slide 7'));
  assert.ok(words.includes('Words 7'));
});

test('a slide scaled to fit stays inside the part of the paper a home printer can reach', () => {
  const [, edge] = layouts.STYLES.match(/\.deck-paper\.is-fitted \{ padding: ([\d.]+)mm;/);
  // Usual printers leave up to 6.35 mm (a quarter of an inch) empty at an edge.
  assert.ok(Number(edge) >= 6.35, `${edge} mm`);
  // The padding must be inside the page, or every slide would need a second one.
  assert.match(layouts.STYLES, /\.deck-paper \{ box-sizing: border-box;/);
});

test('slides are scaled to fit unless the choice is taken away, and then they fill the width of the paper', () => {
  assert.equal(layouts.options.find(option => option.id === 'fit').on, true);
  assert.equal(build('full', ['fit'])[0].className, 'deck-paper is-full is-fitted');
  assert.equal(build('full')[0].className, 'deck-paper is-full');
  assert.doesNotMatch(layouts.STYLES, /\.is-full \{[^}]*padding/);
});

'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const compare = require('../src/deck-compare.js');
const { createSlide } = require('../src/slides-service.js');

const slide = (title, body = '', more = {}) => createSlide({ title, body, ...more });
const copy = value => JSON.parse(JSON.stringify(value));
const deck = () => [slide('Welcome', 'Hello everyone'), slide('Plan', 'First we build'), slide('Costs', 'It costs 400 dollars'), slide('Thanks', 'Goodbye')];
const kinds = ({ changes }) => changes.map(({ kind, mine, theirs }) => [kind, mine, theirs]);

test('the same presentation has no differences', () => {
  const mine = deck();
  assert.deepEqual(compare.compare(mine, copy(mine)).changes, []);
  // A file from PowerPoint has the same slides with other names.
  const theirs = mine.map(({ title, body }) => slide(title, body));
  assert.deepEqual(compare.compare(mine, theirs).changes, []);
});

test('changed, added, removed and moved slides are found', () => {
  const mine = deck();
  const theirs = copy(mine);
  theirs[1].body = 'First we design';
  theirs.splice(2, 1);
  theirs.push(slide('Questions', 'Any questions?'));
  assert.deepEqual(kinds(compare.compare(mine, theirs)), [
    ['changed', 1, 1],
    ['removed', 2, undefined],
    ['added', undefined, 3]
  ]);
  const moved = copy(mine);
  moved.unshift(moved.pop());
  assert.deepEqual(kinds(compare.compare(mine, moved)), [['moved', 3, 0]]);
});

test('what is different on a slide is said in words', () => {
  const mine = [
    slide('Plan', 'Text', {
      objects: [
        {
          id: 'shape-1',
          type: 'rectangle',
          x: 1,
          y: 1,
          width: 90,
          height: 90,
          label: 'Box'
        }
      ]
    })
  ];
  const theirs = copy(mine);
  theirs[0].title = 'The plan';
  theirs[0].objects[0].x = 300;
  const [change] = compare.compare(mine, theirs).changes;
  assert.deepEqual(change.words, ['Title: “Plan” is “The plan”', 'Changed: “Box”']);
});

test('only the chosen changes are taken over, and slides keep their names', () => {
  const mine = deck();
  const theirs = copy(mine);
  theirs[1].body = 'First we design';
  theirs.splice(2, 1);
  theirs.splice(2, 0, slide('Questions', 'Any questions?'));
  const found = compare.compare(mine, theirs);
  const all = compare.takeOver(mine, theirs, found, found.changes);
  assert.deepEqual(
    all.map(({ title }) => title),
    ['Welcome', 'Plan', 'Questions', 'Thanks']
  );
  assert.equal(all[1].body, 'First we design');
  assert.equal(all[1].id, mine[1].id);
  const some = compare.takeOver(
    mine,
    theirs,
    found,
    found.changes.filter(({ kind }) => kind === 'added')
  );
  assert.deepEqual(
    some.map(({ title }) => title),
    ['Welcome', 'Plan', 'Questions', 'Costs', 'Thanks']
  );
  assert.equal(some[1].body, 'First we build');
  assert.deepEqual(compare.takeOver(mine, theirs, found, []), mine);
  assert.equal(mine.length, 4);
});

test('a moved slide goes where the other presentation has it', () => {
  const mine = deck();
  const theirs = copy(mine);
  theirs.unshift(theirs.pop());
  const found = compare.compare(mine, theirs);
  assert.deepEqual(
    compare.takeOver(mine, theirs, found, found.changes).map(({ title }) => title),
    ['Thanks', 'Welcome', 'Plan', 'Costs']
  );
});

test('slides from another presentation come with new names, and links only to slides that come along', () => {
  const theirs = deck();
  const link = to => ({
    type: 'rectangle',
    x: 1,
    y: 1,
    width: 90,
    height: 90,
    label: 'Go',
    link: { to: 'slide', slide: to }
  });
  theirs[0].objects = [
    { ...link(theirs[2].id), id: 'shape-a' },
    { ...link(theirs[3].id), id: 'shape-b' }
  ];
  const [first, third] = compare.reuse(theirs, [0, 2]);
  assert.deepEqual([first.title, third.title], ['Welcome', 'Costs']);
  assert.notEqual(first.id, theirs[0].id);
  assert.equal(first.objects[0].link.slide, third.id);
  assert.equal(first.objects[1].link, undefined);
});

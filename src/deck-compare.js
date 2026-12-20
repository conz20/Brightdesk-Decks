// Compares two presentations slide by slide, takes over chosen differences, and copies slides from another presentation.
((root, factory) => {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? require('./slides-service.js') : root.BrightdeskSlidesService);
  if (isNode) module.exports = api;
  else root.BrightdeskDeckCompare = api;
})(typeof window === 'undefined' ? globalThis : window, slideService => {
  'use strict';

  const ALIKE = 0.45;
  const copy = value => JSON.parse(JSON.stringify(value));
  const wordsIn = value =>
    String(value || '')
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) || [];
  const plainItem = ({ id: _id, ...item }) => JSON.stringify(item);
  const itemWords = item => [item.text, item.label, item.words, ...(item.cells || []).flat()].filter(Boolean).join(' ');

  // How much two slides have in common: 0 is nothing and 1 is the same words and things.
  function likeness(one, two) {
    const bag = slide => [
      ...wordsIn(slide.title).map(word => `t ${word}`),
      ...wordsIn(slide.title),
      ...wordsIn(slide.body),
      ...(slide.objects || []).flatMap(item => [...wordsIn(itemWords(item)), `type ${item.type} ${item.picture || item.video || item.sound || ''}`])
    ];
    const [left, right] = [bag(one), bag(two)];
    if (!left.length && !right.length) return 0.5;
    const count = new Map();
    for (const word of left) count.set(word, (count.get(word) || 0) + 1);
    let shared = 0;
    for (const word of right) {
      if (!count.get(word)) continue;
      count.set(word, count.get(word) - 1);
      shared += 1;
    }
    return (2 * shared) / (left.length + right.length);
  }

  // Which slide of mine belongs to which slide of theirs.
  function pair(mine, theirs) {
    const pairs = new Map();
    const free = new Set(theirs.map((_, index) => index));
    const take = (index, other) => {
      pairs.set(index, other);
      free.delete(other);
    };
    mine.forEach((slide, index) => {
      const other = theirs.findIndex((one, at) => free.has(at) && slide.id && one.id === slide.id);
      if (other >= 0) take(index, other);
    });
    const scores = [];
    mine.forEach((slide, index) => {
      if (pairs.has(index)) return;
      for (const other of free) {
        const score = likeness(slide, theirs[other]);
        // Of two that are equally alike, the nearest one belongs.
        if (score >= ALIKE)
          scores.push({
            index,
            other,
            score: score - Math.abs(index - other) / 10000
          });
      }
    });
    scores.sort((a, b) => b.score - a.score);
    for (const { index, other } of scores) if (!pairs.has(index) && free.has(other)) take(index, other);
    return pairs;
  }

  const NAMES = {
    text: 'text box',
    form: 'shape',
    rectangle: 'shape',
    drawn: 'drawing',
    wordart: 'WordArt',
    ellipse: 'shape',
    line: 'line'
  };
  const nameOf = item => (item.label && item.type !== 'text' ? `“${item.label.slice(0, 60)}”` : `a ${NAMES[item.type] || item.type}`);
  // What is different on one slide, in words.
  function differences(one, two) {
    const found = [];
    const { title = '', body = '', notes = '' } = one;
    if (title !== (two.title || '')) found.push(`Title: “${title.slice(0, 80)}” is “${(two.title || '').slice(0, 80)}”`);
    if (body !== (two.body || '')) found.push('The text is different');
    if (notes !== (two.notes || '')) found.push('The notes are different');
    const left = [...(one.objects || [])];
    const right = [...(two.objects || [])];
    for (const item of [...left]) {
      const at = right.findIndex(other => plainItem(other) === plainItem(item));
      if (at < 0) continue;
      right.splice(at, 1);
      left.splice(left.indexOf(item), 1);
    }
    for (const item of [...left]) {
      const at = right.findIndex(other => other.id === item.id || (other.type === item.type && other.label === item.label));
      if (at < 0) continue;
      found.push(`Changed: ${nameOf(item)}`);
      right.splice(at, 1);
      left.splice(left.indexOf(item), 1);
    }
    for (const item of right) found.push(`Added: ${nameOf(item)}`);
    for (const item of left) found.push(`Removed: ${nameOf(item)}`);
    const rest = ({ id: _i, title: _t, body: _b, notes: _n, objects: _o, timing: _g, voice: _v, comments: _c, ...how }) =>
      JSON.stringify(Object.entries(how).sort(([a], [b]) => (a < b ? -1 : 1)));
    if (rest(one) !== rest(two)) found.push('The layout or look is different');
    if (JSON.stringify(one.comments || []) !== JSON.stringify(two.comments || [])) found.push('The comments are different');
    return found;
  }

  function compare(mine, theirs) {
    const pairs = pair(mine, theirs);
    const changes = [];
    const order = [...pairs.entries()].sort(([a], [b]) => a - b);
    // Slides that keep the longest run in the same order have not moved. The others have.
    const run = [];
    const before = [];
    order.forEach(([, other], at) => {
      let best = { length: 1, from: -1 };
      for (let i = 0; i < at; i += 1) if (order[i][1] < other && run[i] + 1 > best.length) best = { length: run[i] + 1, from: i };
      run[at] = best.length;
      before[at] = best.from;
    });
    const still = new Set();
    for (let at = run.indexOf(Math.max(0, ...run)); at >= 0; at = before[at]) still.add(order[at][0]);
    mine.forEach((slide, index) => {
      if (!pairs.has(index)) {
        changes.push({
          kind: 'removed',
          mine: index,
          words: ['This slide is not in the other presentation']
        });
        return;
      }
      const other = pairs.get(index);
      const words = differences(slide, theirs[other]);
      if (words.length) changes.push({ kind: 'changed', mine: index, theirs: other, words });
      if (!still.has(index))
        changes.push({
          kind: 'moved',
          mine: index,
          theirs: other,
          words: [`This slide is number ${other + 1} in the other presentation`]
        });
    });
    const used = new Set(pairs.values());
    theirs.forEach((_, index) => {
      if (!used.has(index))
        changes.push({
          kind: 'added',
          theirs: index,
          words: ['This slide is only in the other presentation']
        });
    });
    return { changes, pairs };
  }

  // Links between slides are given the names the slides have here. A link to a slide that is not here goes away.
  function relink(slides, names) {
    for (const slide of slides) {
      for (const item of slide.objects) {
        if (item.link?.to !== 'slide') continue;
        if (names.has(item.link.slide)) item.link = { ...item.link, slide: names.get(item.link.slide) };
        else delete item.link;
      }
    }
  }
  const freshSlide = slide => slideService.duplicateSlide(slide);
  // Answers with the slides of mine after the chosen changes. Slides that stay keep their name, so links to them go on working.
  function takeOver(mine, theirs, { pairs }, chosen) {
    const names = new Map([...pairs].map(([index, other]) => [theirs[other].id, mine[index].id]));
    const fresh = [];
    const bring = (other, id) => {
      const slide = freshSlide(theirs[other]);
      if (id) slide.id = id;
      delete slide.section;
      names.set(theirs[other].id, slide.id);
      fresh.push(slide);
      return slide;
    };
    const has = (kind, index) => chosen.some(change => change.kind === kind && (kind === 'added' ? change.theirs : change.mine) === index);
    const kept = mine
      .map((slide, index) => {
        if (has('removed', index)) return null;
        const other = pairs.get(index);
        const isNew = has('changed', index);
        return {
          other,
          moves: has('moved', index),
          slide: isNew ? { ...bring(other, slide.id), ...(slide.section ? { section: slide.section } : {}) } : copy(slide)
        };
      })
      .filter(Boolean);
    const placed = kept.filter(one => !one.moves);
    const coming = [
      ...kept.filter(one => one.moves),
      ...chosen
        .filter(({ kind }) => kind === 'added')
        .map(({ theirs: index }) => ({
          other: index,
          slide: bring(index)
        }))
    ].sort((a, b) => a.other - b.other);
    for (const one of coming) {
      // After the nearest slide that comes before it over there.
      let at = 0;
      let nearest = -1;
      placed.forEach(({ other }, index) => {
        if (other === undefined || other >= one.other || other <= nearest) return;
        nearest = other;
        at = index + 1;
      });
      placed.splice(at, 0, one);
    }
    relink(fresh, names);
    if (!placed.length) throw new Error('A presentation needs at least one slide.');
    return placed.map(({ slide }) => slide);
  }

  // Copies of chosen slides. A link to another slide stays only when that slide comes along.
  function reuse(theirs, indexes) {
    const names = new Map();
    const made = indexes.map(index => {
      const slide = freshSlide(theirs[index]);
      names.set(theirs[index].id, slide.id);
      delete slide.section;
      delete slide.comments;
      return slide;
    });
    relink(made, names);
    return made;
  }

  return Object.freeze({ likeness, compare, takeOver, reuse });
});

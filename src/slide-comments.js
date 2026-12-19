// Comments on slides, with answers. The audience never gets them.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskSlideComments = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const MOST = 500;
  const MOST_WORDS = 4000;
  const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const isName = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 100;
  const isTime = value => typeof value === 'string' && value.length <= 40 && !Number.isNaN(Date.parse(value));
  const isWords = value => typeof value === 'string' && value.trim().length > 0 && value.length <= MOST_WORDS;
  const isSaid = value => isName(value.by) && isTime(value.at) && isWords(value.text);
  const hasOnly = (value, names) => isRecord(value) && Object.keys(value).every(name => names.includes(name));

  function check(list) {
    if (list === undefined) return;
    const isOne = item =>
      hasOnly(item, ['id', 'by', 'at', 'text', 'x', 'y', 'done', 'answers']) &&
      /^comment-[\w-]{4,60}$/.test(item.id) &&
      isSaid(item) &&
      [item.x, item.y].every(Number.isFinite) &&
      item.x >= 0 &&
      item.x <= 1280 &&
      item.y >= 0 &&
      item.y <= 720 &&
      (item.done === undefined || typeof item.done === 'boolean') &&
      Array.isArray(item.answers) &&
      item.answers.length <= MOST &&
      item.answers.every(answer => hasOnly(answer, ['by', 'at', 'text']) && isSaid(answer));
    const isGood = Array.isArray(list) && list.length <= MOST && new Set(list.map(item => item?.id)).size === list.length && list.every(isOne);
    if (!isGood) throw new Error('The Brightdesk slide contains a comment that is not valid.');
  }
  const make = (by, text, at = new Date().toISOString()) => ({
    by: by.trim().slice(0, 100) || 'Author',
    at,
    text: text.trim().slice(0, MOST_WORDS)
  });

  let count = 0;
  function nextId() {
    count += 1;
    return `comment-${globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${count}`}`;
  }
  function add(slide, { by, text, x, y, at }) {
    const list = slide.comments || [];
    if (list.length >= MOST) throw new Error('This slide has no room for more comments.');
    // Comments without a place of their own go down the right side of the slide.
    const place = {
      x: x ?? 1216,
      y: y ?? Math.min(672, 24 + (list.length % 14) * 48)
    };
    const item = { id: nextId(), ...make(by, text, at), ...place, answers: [] };
    check([item]);
    slide.comments = [...list, item];
    return item;
  }
  function remove(slide, id) {
    slide.comments = (slide.comments || []).filter(item => item.id !== id);
    if (!slide.comments.length) delete slide.comments;
  }
  function answer(slide, id, { by, text, at }) {
    const item = slide.comments.find(one => one.id === id);
    item.answers.push(make(by, text, at));
    check([item]);
  }
  // Every comment of the presentation in order, with the slide it is on.
  const all = slides => slides.flatMap((slide, index) => (slide.comments || []).map(item => ({ index, item })));

  return Object.freeze({ MOST, MOST_WORDS, check, add, remove, answer, all });
});

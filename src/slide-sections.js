// Sections: named parts of a long presentation. Every slide remembers its section, and a section is always one piece.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskSlideSections = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const ID = /^section-[\w-]{4,60}$/;
  const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  let count = 0;
  function nextId() {
    count += 1;
    return `section-${globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${count}`}`;
  }
  const cleanName = name =>
    String(name ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 100) || 'Untitled section';

  function check(presentation) {
    const { sections } = presentation;
    if (sections === undefined) return;
    const isOne = item =>
      isRecord(item) &&
      ID.test(item.id) &&
      typeof item.name === 'string' &&
      item.name.length <= 100 &&
      (item.closed === undefined || typeof item.closed === 'boolean');
    const isGood =
      Array.isArray(sections) && sections.length <= 2000 && sections.every(isOne) && new Set(sections.map(item => item.id)).size === sections.length;
    if (!isGood) throw new Error('The sections of this presentation are not valid.');
  }

  // Gives every slide a section, keeps each section in one piece, and drops sections without slides.
  function tidy(presentation) {
    const { slides, sections } = presentation;
    if (!sections?.length) {
      delete presentation.sections;
      slides.forEach(slide => delete slide.section);
      return;
    }
    const known = new Map(sections.map(item => [item.id, item]));
    const order = [];
    for (const slide of slides) {
      if (known.has(slide.section) && !order.includes(slide.section)) order.push(slide.section);
      if (slide.section === order.at(-1)) continue;
      // Slides before the first known section join it.
      if (!order.length) order.push(slides.find(other => known.has(other.section))?.section || sections[0].id);
      slide.section = order.at(-1);
    }
    presentation.sections = order.map(id => known.get(id));
  }
  // Answers every section with its first slide and the number of slides.
  function list({ slides, sections }) {
    return (sections || []).map(item => ({
      ...item,
      from: slides.findIndex(slide => slide.section === item.id),
      count: slides.filter(slide => slide.section === item.id).length
    }));
  }

  // A new section starts at this slide and takes the rest of the section it was in.
  function add(presentation, index, name) {
    const { slides } = presentation;
    if (!presentation.sections?.length) {
      const first = { id: nextId(), name: 'Default section' };
      presentation.sections = index > 0 ? [first] : [];
      if (index > 0) slides.forEach(slide => (slide.section = first.id));
    }
    const old = slides[index].section;
    const made = { id: nextId(), name: cleanName(name) };
    for (let at = index; at < slides.length && slides[at].section === old; at += 1) slides[at].section = made.id;
    presentation.sections.push(made);
    tidy(presentation);
    return made;
  }
  function rename(presentation, id, name) {
    presentation.sections.find(item => item.id === id).name = cleanName(name);
  }
  // The slides join the section before, or after when it was the first one.
  function remove(presentation, id) {
    const at = presentation.sections.findIndex(item => item.id === id);
    const to = presentation.sections[at - 1] || presentation.sections[at + 1];
    presentation.slides.forEach(slide => {
      if (slide.section !== id) return;
      if (to) slide.section = to.id;
      else delete slide.section;
    });
    presentation.sections.splice(at, 1);
    tidy(presentation);
  }
  function move(presentation, id, by) {
    const order = presentation.sections.map(item => item.id);
    const at = order.indexOf(id);
    const to = at + by;
    if (to < 0 || to >= order.length) return;
    order.splice(to, 0, ...order.splice(at, 1));
    presentation.slides = order.flatMap(section => presentation.slides.filter(slide => slide.section === section));
    tidy(presentation);
  }
  // A slide that was dragged belongs to the section it landed in.
  function settle(presentation, from, to) {
    if (!presentation.sections?.length || from === to) return;
    const beside = presentation.slides[to > from ? to - 1 : to + 1];
    if (beside) presentation.slides[to].section = beside.section;
    tidy(presentation);
  }

  return Object.freeze({
    check,
    tidy,
    list,
    add,
    rename,
    remove,
    move,
    settle,
    cleanName,
    nextId
  });
});

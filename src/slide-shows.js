// Custom shows: some slides of a presentation, in an order of their own, under a name.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskSlideShows = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const MOST_SHOWS = 50;
  const MOST_SLIDES = 2000;
  let last = 0;
  const nextId = () => {
    last += 1;
    return `show-${Date.now().toString(36)}-${last}`;
  };
  const cleanName = name =>
    String(name ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 100) || 'Custom show';

  // Shows from a file, as far as they can be used.
  function read(value) {
    if (!Array.isArray(value)) return [];
    return value
      .filter(show => show && typeof show === 'object' && Array.isArray(show.slides))
      .slice(0, MOST_SHOWS)
      .map(show => ({
        id: typeof show.id === 'string' && show.id.length <= 100 && show.id ? show.id : nextId(),
        name: cleanName(show.name),
        slides: show.slides.filter(id => typeof id === 'string').slice(0, MOST_SLIDES)
      }));
  }
  // The slides of a show that are still there. The same slide may come more than once.
  const slidesOf = (presentation, show) => show.slides.map(id => presentation.slides.find(slide => slide.id === id)).filter(Boolean);
  function save(presentation, { id, name, slides }) {
    const known = read(presentation.shows);
    if (!slides.some(one => presentation.slides.some(slide => slide.id === one))) throw new Error('Add at least one slide to this show.');
    const place = known.findIndex(show => show.id === id);
    if (place < 0 && known.length >= MOST_SHOWS) throw new Error('A presentation can have 50 custom shows.');
    const made = {
      id: id || nextId(),
      name: cleanName(name),
      slides: [...slides]
    };
    if (known.some(show => show.id !== made.id && show.name.toLowerCase() === made.name.toLowerCase())) throw new Error('Another show already has this name.');
    if (place < 0) known.push(made);
    else known[place] = made;
    presentation.shows = known;
    return made;
  }
  function remove(presentation, id) {
    const left = read(presentation.shows).filter(show => show.id !== id);
    if (left.length) presentation.shows = left;
    else delete presentation.shows;
  }

  return Object.freeze({ read, slidesOf, save, remove, cleanName, nextId });
});

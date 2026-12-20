// Where a slide show goes next: round and round, into a slide and back out, and how the show was set up.
((root, factory) => {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? require('./slide-motion.js') : root.BrightdeskSlideMotion, isNode ? require('./slide-links.js') : root.BrightdeskSlideLinks);
  if (isNode) module.exports = api;
  else root.BrightdeskShowPath = api;
})(typeof window === 'undefined' ? globalThis : window, (motion, links) => {
  'use strict';

  const CHOICES = ['loop', 'still', 'reading'];
  // What the person chose for this presentation. Anything unknown is left out.
  function readSetup(given) {
    const setup = {};
    for (const name of CHOICES) if (given?.[name] === true) setup[name] = true;
    return setup;
  }

  const placeOf = item => (item && Number.isFinite(item.width) ? { x: item.x, y: item.y, width: item.width, height: item.height } : null);

  // Answers with the new place of the show. `zoom` is there only while the show goes into a slide or comes back out.
  function advance(place, slides, control, { loop = false } = {}) {
    const { current, step = 0, back = null } = place;
    const isOver = step >= motion.stepsOf(slides[current]);
    if (control?.action === 'next' && isOver && back) {
      return {
        current: back.current,
        step: back.step,
        back: null,
        zoom: back.place ? { place: back.place, out: true } : null
      };
    }
    if (control?.action === 'next' && isOver && loop && current === slides.length - 1) return { current: 0, step: 0, back: null, zoom: null };
    const next = motion.advance({ current, step }, slides, control);
    return {
      ...next,
      back: next.current === current ? back : null,
      zoom: null
    };
  }

  // A click on a thing with a link. Answers with what to do, and with the new place when the show moves.
  function follow(place, slides, index) {
    const does = links.follow(slides, place.current, index);
    if (does?.goTo === undefined) return does;
    const item = slides[place.current].objects[index];
    const from = item.link.zoom ? placeOf(item) : null;
    return {
      place: {
        current: does.goTo,
        step: 0,
        back: item.link.back && does.goTo !== place.current ? { current: place.current, step: place.step || 0, place: from } : null,
        zoom: from ? { place: from, out: false } : null
      }
    };
  }

  // Slides without transitions and effects, for a show that stands still.
  const still = slides =>
    slides.map(({ transition: _transition, ...slide }) => ({
      ...slide,
      ...(slide.objects
        ? {
            objects: slide.objects.map(({ animate: _animate, acts: _acts, ...item }) => item)
          }
        : {})
    }));

  return Object.freeze({ CHOICES, readSetup, advance, follow, still });
});

// What happens when something on a slide is clicked in the slide show.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskSlideLinks = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const MOVES = Object.freeze([
    ['next', 'Next slide'],
    ['previous', 'Previous slide'],
    ['first', 'First slide'],
    ['last', 'Last slide'],
    ['end', 'End the show']
  ]);
  // What the ready-made action buttons do when they are put on a slide.
  const BUTTONS = {
    'Button: previous': 'previous',
    'Button: next': 'next',
    'Button: first': 'first',
    'Button: last': 'last',
    'Button: home': 'first',
    'Button: return': 'previous'
  };
  const ofButton = name => (Object.hasOwn(BUTTONS, name) ? { to: BUTTONS[name] } : undefined);
  // Only web pages and email. Answers the whole address, or null.
  function readAddress(words) {
    const typed = String(words ?? '').trim();
    if (!typed || typed.length > 2000 || /[\s"<>]/.test(typed)) return null;
    const isMail = /^(?:mailto:)?[^@/:]+@[^@/:]+\.[^@/:]+$/i.test(typed);
    let full = null;
    if (/^(?:https?:\/\/|mailto:)/i.test(typed)) full = typed;
    else if (isMail) full = `mailto:${typed}`;
    else if (/^[\w-]+(?:\.[\w-]+)+(?:[/?#:]|$)/.test(typed)) full = `https://${typed}`;
    if (!full) return null;
    try {
      const url = new URL(full);
      return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.href : null;
    } catch {
      return null;
    }
  }
  // A Slide Zoom goes into the slide, and can come back out of it.
  const isZoomChoice = (link, name) => link.to === 'slide' && ['zoom', 'back'].includes(name) && link[name] === true;
  function check(link) {
    if (link === undefined) return;
    const all = link !== null && typeof link === 'object' && !Array.isArray(link) ? Object.keys(link) : [];
    const names = all.filter(name => !isZoomChoice(link, name));
    const isGood =
      (names.length === 1 && MOVES.some(([id]) => id === link.to)) ||
      (names.length === 2 && link.to === 'web' && typeof link.address === 'string' && readAddress(link.address) === link.address) ||
      (names.length === 2 && link.to === 'slide' && typeof link.slide === 'string' && link.slide.length <= 110);
    if (!isGood) throw new Error('The slide object contains a link that is not valid.');
  }
  const describe = (link, slides) => {
    if (!link) return '';
    if (link.to === 'web') return link.address.replace(/^mailto:/, '');
    if (link.to === 'slide') {
      const index = slides.findIndex(slide => slide.id === link.slide);
      return index < 0 ? 'A slide that was deleted' : `Slide ${index + 1}${slides[index].title ? `: ${slides[index].title}` : ''}`;
    }
    return MOVES.find(([id]) => id === link.to)[1];
  };
  // What a click on one thing does: go to a slide, open an address or end the show. Null when it does nothing.
  function follow(slides, current, index) {
    const link = slides[current]?.objects?.[index]?.link;
    if (!link) return null;
    if (link.to === 'web') {
      const address = readAddress(link.address);
      return address ? { open: address } : null;
    }
    if (link.to === 'end') return { end: true };
    const target =
      {
        next: current + 1,
        previous: current - 1,
        first: 0,
        last: slides.length - 1
      }[link.to] ?? slides.findIndex(slide => slide.id && slide.id === link.slide);
    return slides[target] ? { goTo: target } : null;
  }

  return Object.freeze({ MOVES, ofButton, readAddress, check, describe, follow });
});

// Dark slides while editing (Connor, 2026-12-30): in dark mode, a person can choose to see slides with a light
// background darkened on screen while they edit. It is off until they turn it on, and the choice stays on this device.
// Only the editor's screen changes: the saved presentation, its colours, the slide show, printing, PDF, pictures and
// PowerPoint files keep exactly the colours the slides were made with. Slides that are already dark, and every slide of
// a presentation with the Midnight theme, are never changed.
((root, factory) => {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? require('./slide-text-style.js') : root.BrightdeskSlideTextStyle);
  if (isNode) module.exports = api;
  else root.BrightdeskSlideDarkView = api;
})(typeof window === 'undefined' ? globalThis : window, textStyle => {
  'use strict';

  const KEY = 'brightdesk-decks-dark-slides';
  // Set on <html> while the choice is on. The darkening itself is in decks-window.css, for the screen only.
  const CLASS_NAME = 'bd-dark-slide-view';
  const DARK_THEME = 'midnight';

  const isHex = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
  // Relative brightness of a colour, 0 (black) to 1 (white).
  function brightness(hex) {
    const [r, g, b] = [1, 3, 5]
      .map(at => parseInt(hex.slice(at, at + 2), 16) / 255)
      .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  // "light" or "dark", read from the slide itself, never from the screen. "" when it cannot be judged; it is then
  // left as designed.
  function toneOf({ slide, master, theme } = {}) {
    if (theme === DARK_THEME) return 'dark';
    const backdrop = slide?.backdrop;
    const themeBackground = (textStyle?.THEMES?.[theme] || textStyle?.THEMES?.lavender)?.background;
    const colours = backdrop?.gradient
      ? (backdrop.gradient.stops || []).map(([, colour]) => colour)
      : [backdrop?.colour || master?.background || themeBackground];
    if (!colours.length || !colours.every(isHex)) return '';
    const average = colours.reduce((sum, colour) => sum + brightness(colour), 0) / colours.length;
    return average >= 0.4 ? 'light' : 'dark';
  }

  // Marks a drawn slide (the one being edited or a small picture of one) so the screen-only rule can find it.
  function mark(element, about) {
    const tone = toneOf(about);
    if (tone) element.dataset.tone = tone;
    else delete element.dataset.tone;
  }

  const isOn = storage => {
    try {
      return storage?.getItem(KEY) === 'on';
    } catch {
      return false;
    }
  };
  // The choice is kept on this device only; it is never part of a presentation.
  function setOn(storage, on) {
    try {
      storage?.setItem(KEY, on ? 'on' : 'off');
    } catch {
      // A full or blocked store only means the choice is not remembered next time.
    }
  }
  function apply(html, on) {
    html?.classList?.toggle(CLASS_NAME, Boolean(on));
  }

  return Object.freeze({ KEY, CLASS_NAME, toneOf, mark, isOn, setOn, apply, brightness });
});

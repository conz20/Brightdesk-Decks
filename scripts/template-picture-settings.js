// What to photograph for the New page of Brightdesk Decks: every slide, one by one.
'use strict';

module.exports = {
  items: require('../src/decks-templates').items,
  width: 1600,
  height: 1000,
  size: 800,
  between: 450,
  // Every template is photographed light and dark: the -dark pictures show the dark version that opens in dark mode.
  themes: ['light', 'dark'],
  // Chooses the mode the way the Appearance menu does, so the next template opens in that mode's version.
  theme: theme => `localStorage.setItem('brightdesk-window-theme', '${theme}'); document.documentElement.classList.toggle('bd-dark', ${theme === 'dark'}); 1`,
  // The dashed lines around the words are only there while someone edits.
  prepare: `(() => {
    const style = new CSSStyleSheet();
    style.replaceSync('.slide-stage * { outline-color: transparent !important; } .slide-stage :is(.slide-title, .slide-body) { border-color: transparent !important; }');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, style];
  })(); 1`,
  // The slides at the side are small copies. Choosing one shows it in the middle.
  shots: `number => {
    const small = document.querySelectorAll('.slide-thumbnail-list .slide-thumbnail');
    if (number > small.length) return null;
    small[number - 1].click();
    document.activeElement?.blur();
    const { x, y, width, height } = document.querySelector('.slide-main .slide-stage').getBoundingClientRect();
    return { x: x + 1, y: y + 1, width: width - 2, height: height - 2 };
  }`
};

// The slide master: colours, font, footer, date, slide number and logo that every slide shares.
((root, factory) => {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(
    isNode ? require('./slide-text-style.js') : root.BrightdeskSlideTextStyle,
    isNode ? require('./slide-places.js') : root.BrightdeskSlidePlaces
  );
  if (isNode) module.exports = api;
  else root.BrightdeskSlideMaster = api;
})(typeof window === 'undefined' ? globalThis : window, (textStyle, places) => {
  'use strict';

  const isColour = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
  const isSwitch = value => typeof value === 'boolean';
  const RULES = {
    background: isColour,
    titleColour: isColour,
    colour: isColour,
    font: value => typeof value === 'string' && /^[a-z0-9 ]{1,60}$/i.test(value),
    footer: value => typeof value === 'string' && value.length <= 200,
    number: isSwitch,
    date: isSwitch,
    skipTitle: isSwitch,
    logo: value => typeof value === 'string' && /^pic-[0-9a-f]{32}$/.test(value)
  };
  function check(value) {
    if (value === undefined) return;
    const isRecord = value !== null && typeof value === 'object' && !Array.isArray(value);
    const isGood = isRecord && Object.entries(value).every(([name, setting]) => Object.hasOwn(RULES, name) && RULES[name](setting));
    if (!isGood) throw new Error('The slide master of this presentation is not valid.');
  }

  // The theme, with the colours chosen in the master on top.
  function lookOf(master, theme) {
    const { background, ink } = textStyle.THEMES[theme] || textStyle.THEMES.lavender;
    const words = master?.colour || ink;
    return {
      background: master?.background || background,
      ink: words,
      titleInk: master?.titleColour || words
    };
  }
  const isBare = (master, slide) => Boolean(master?.skipTitle && slide?.layout === 'title-slide');
  function footerOf(master, slide, index, today = new Date()) {
    if (!master || isBare(master, slide)) return null;
    const words = {
      left: master.date
        ? today.toLocaleDateString(undefined, {
            day: 'numeric',
            month: 'long',
            year: 'numeric'
          })
        : '',
      middle: master.footer || '',
      right: master.number ? String(index + 1) : ''
    };
    return words.left || words.middle || words.right ? words : null;
  }

  const STYLES = `
.slide-master-layer { position: absolute; inset: 0; z-index: 0; pointer-events: none; }
.slide-master-layer > span { position: absolute; bottom: 3.6%; width: 30%; font-size: ${((12 / 72 / 13.333) * 100).toFixed(3)}cqw; line-height: 1.2; opacity: .75; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.slide-master-layer > :nth-child(1) { left: 6%; text-align: left; }
.slide-master-layer > :nth-child(2) { left: 35%; text-align: center; }
.slide-master-layer > :nth-child(3) { right: 6%; text-align: right; }
.slide-master-layer > img { position: absolute; top: 4%; right: 3%; width: 12%; height: 12%; object-fit: contain; object-position: right top; }`;
  if (typeof CSSStyleSheet === 'function') {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }

  // Used wherever a slide is drawn: the editor, small pictures, paper, PDF and the slide show.
  function paint(stage, { master, theme, slide, index, title, readPicture }) {
    const { background, ink, titleInk } = lookOf(master, theme);
    stage.querySelector(':scope > .slide-master-layer')?.remove();
    stage.style.background = slide.backdrop && places ? places.backdropCss(slide.backdrop) : background;
    stage.style.color = ink;
    stage.style.setProperty('--slide-surface', slide.backdrop?.colour || background);
    if (title && !slide.textStyle?.title?.colour) title.style.color = titleInk;
    if (master?.font && !slide.fontFamily) stage.style.fontFamily = `"${master.font}", Inter, system-ui, sans-serif`;
    const words = footerOf(master, slide, index);
    const logo = master?.logo && !isBare(master, slide) ? readPicture(master.logo) : null;
    if (!words && !logo) return;
    const layer = document.createElement('div');
    layer.className = 'slide-master-layer';
    for (const part of ['left', 'middle', 'right']) {
      const place = document.createElement('span');
      place.textContent = words?.[part] || '';
      layer.append(place);
    }
    if (logo) layer.append(Object.assign(document.createElement('img'), { src: logo, alt: '' }));
    stage.prepend(layer);
  }

  return Object.freeze({ check, lookOf, footerOf, isBare, paint });
});

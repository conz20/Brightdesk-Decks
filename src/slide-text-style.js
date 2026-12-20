// How the title and the text of a slide look: bold, size, colour, alignment and lists.
// Used by the editor, the slide show, PDF and the PowerPoint file, so all four match.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskSlideTextStyle = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const PARTS = Object.freeze(['title', 'body']);
  const SIZES = Object.freeze([10, 12, 14, 16, 18, 20, 24, 28, 30, 32, 36, 38, 40, 44, 48, 54, 60, 72, 96]);
  const FONT_NAME = /^[\p{L}\p{N}][\p{L}\p{N} .&+_-]{0,79}$/u;
  const isSwitch = value => typeof value === 'boolean';
  const RULES = {
    bold: isSwitch,
    italic: isSwitch,
    underline: isSwitch,
    size: value => typeof value === 'number' && Number.isInteger(value * 2) && value >= 8 && value <= 96,
    colour: value => typeof value === 'string' && /^#[0-9A-F]{6}$/i.test(value),
    align: value => ['left', 'center', 'right'].includes(value),
    list: value => ['bullet', 'number'].includes(value),
    font: value => typeof value === 'string' && FONT_NAME.test(value)
  };
  const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);

  function validateTextStyle(value) {
    if (value === undefined) return;
    const good =
      isRecord(value) &&
      Object.entries(value).every(
        ([part, style]) =>
          PARTS.includes(part) && isRecord(style) && Object.entries(style).every(([name, setting]) => Object.hasOwn(RULES, name) && RULES[name](setting))
      );
    if (!good) throw new Error('The Brightdesk slide contains an invalid text style.');
  }

  // What is shown: the choices made by hand on top of the slide layout.
  function readTextStyle(slide, part, layout) {
    const own = slide?.textStyle?.[part] || {};
    return {
      bold: part === 'title',
      italic: false,
      underline: false,
      size: layout.fontSize,
      colour: null,
      align: layout.align,
      list: null,
      font: null,
      ...own
    };
  }

  // A setting of null goes back to the slide layout.
  function setTextStyle(slide, part, changes) {
    const style = { ...slide.textStyle?.[part], ...changes };
    Object.keys(style).forEach(name => style[name] === null && delete style[name]);
    const next = { ...slide.textStyle, [part]: style };
    if (!Object.keys(style).length) delete next[part];
    validateTextStyle(next);
    if (Object.keys(next).length) slide.textStyle = next;
    else delete slide.textStyle;
    return slide;
  }

  const stepSize = (size, by) => (by > 0 ? SIZES.find(item => item > size) : SIZES.findLast(item => item < size)) || size;

  const SLIDE_WIDTH = 13.333;
  const SLIDE_HEIGHT = 7.5;
  const THEMES = Object.freeze({
    paper: { background: '#FFFFFF', ink: '#1F1F24' },
    lavender: { background: '#F3F2FD', ink: '#27264A' },
    midnight: { background: '#242746', ink: '#FFFFFF' }
  });
  const STYLES = `
.has-list.slide-title, .has-list.slide-body { padding-left: 1.3em; }
.slide-list-line { position: relative; display: block; padding-left: 1.3em; }
.slide-list-line::before { content: attr(data-mark); position: absolute; left: 0; }
html .slide-show-stage { position: relative; display: block; box-sizing: border-box; padding: 0; aspect-ratio: 16 / 9; container-type: inline-size; overflow: hidden; }
html .slide-show-stage .slide-show-text { position: absolute; z-index: 1; box-sizing: border-box; width: auto; max-width: none; margin: 0; line-height: 1.2; letter-spacing: 0; white-space: pre-wrap; overflow: hidden; overflow-wrap: anywhere; }`;

  function addStyles() {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }

  function place(element, { x, y, w, h, valign, hidden }) {
    Object.assign(element.style, {
      visibility: hidden ? 'hidden' : '',
      left: `${(x / SLIDE_WIDTH) * 100}%`,
      top: `${(y / SLIDE_HEIGHT) * 100}%`,
      width: `${(w / SLIDE_WIDTH) * 100}%`,
      height: `${(h / SLIDE_HEIGHT) * 100}%`,
      alignContent: valign === 'mid' ? 'center' : 'start'
    });
  }

  // Puts the words in their place. Text boxes hold their own words, so those are only styled.
  function paint(element, style, text) {
    Object.assign(element.style, {
      // Without its own font, the text follows the slide.
      fontFamily: style.font ? `"${style.font}", Inter, system-ui, sans-serif` : '',
      fontWeight: style.bold ? '700' : '400',
      fontStyle: style.italic ? 'italic' : 'normal',
      textDecoration: style.underline ? 'underline' : 'none',
      color: style.colour || 'inherit',
      textAlign: style.align,
      fontSize: `${((style.size / 72 / SLIDE_WIDTH) * 100).toFixed(3)}cqw`
    });
    if (text === undefined) {
      // Room for the bullets, which are drawn behind the box.
      element.style.paddingLeft = style.list ? '1.3em' : '0';
      return;
    }
    if (!style.list) {
      element.textContent = text;
      return;
    }
    let number = 0;
    element.replaceChildren(
      ...text.split('\n').map(words => {
        const line = document.createElement('span');
        line.className = 'slide-list-line';
        line.textContent = words || '\u200b';
        if (words.trim()) line.dataset.mark = style.list === 'number' ? `${(number += 1)}.` : '•';
        return line;
      })
    );
  }

  // One slide, drawn the same way in the editor, the small pictures, the slide show and PDF.
  function drawSlide(slide, layout, title, body, { own = false } = {}) {
    [
      [title, 'title'],
      [body, 'body']
    ].forEach(([element, part]) => {
      place(element, layout[part]);
      paint(element, readTextStyle(slide, part, layout[part]), own ? undefined : slide[part] || '');
    });
  }

  // The slide show windows.
  function drawShowSlide(stage, slide, layout, theme, title, body) {
    const { background, ink } = THEMES[theme] || THEMES.lavender;
    stage.classList.add('slide-show-stage');
    stage.style.background = background;
    stage.style.color = ink;
    [title, body].forEach(element => element.classList.add('slide-show-text'));
    drawSlide(slide, layout, title, body);
  }

  if (typeof CSSStyleSheet === 'function') addStyles();

  // The same look for the PowerPoint file writer.
  function exportText(text, style) {
    const options = {
      bold: style.bold,
      italic: style.italic,
      fontSize: style.size,
      align: style.align
    };
    if (style.font) options.fontFace = style.font;
    if (style.underline) options.underline = { style: 'sng' };
    if (style.colour) options.color = style.colour.slice(1);
    if (!style.list) return { text, options };
    const bullet = style.list === 'number' ? { type: 'number' } : true;
    const lines = text.split('\n');
    return {
      text: lines.map((words, index) => ({
        text: words,
        options: {
          ...(words.trim() ? { bullet } : {}),
          breakLine: index < lines.length - 1
        }
      })),
      options
    };
  }

  return Object.freeze({ SIZES, THEMES, validateTextStyle, readTextStyle, setTextStyle, stepSize, paint, drawSlide, drawShowSlide, exportText });
});

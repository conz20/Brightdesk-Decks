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
    font: value => typeof value === 'string' && FONT_NAME.test(value),
    // Words of the title or text with a look of their own, kept as the words of a text box are.
    runs: value => Array.isArray(value) && value.length >= 1 && value.length <= MAX_RUNS && value.every(isRun)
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

  /* ---------- words with different looks in one text box ---------- */
  // A run holds some of the words of a text box and only the parts of its look that differ from the box.
  const RUN_FIELDS = Object.freeze(['font', 'size', 'bold', 'italic', 'underline', 'colour']);
  const MAX_RUNS = 500;
  const USUAL_LOOK = { bold: false, italic: false, underline: false, colour: null };
  const lookOfBox = box => Object.fromEntries(RUN_FIELDS.map(name => [name, box[name] ?? USUAL_LOOK[name]]));
  const joined = runs => runs.map(run => run.text).join('');
  const hasRuns = (text, runs) => Array.isArray(runs) && runs.length > 0 && joined(runs) === text;
  // A run is checked as the words of a text box are. A part that is left out looks like its box.
  const RUN_RULES = {
    font: value => RULES.font(value),
    size: value => typeof value === 'number' && Number.isInteger(value * 2) && value >= 8 && value <= 120,
    bold: isSwitch,
    italic: isSwitch,
    underline: isSwitch,
    colour: value => value === null || RULES.colour(value)
  };
  const isRun = run =>
    isRecord(run) &&
    typeof run.text === 'string' &&
    run.text.length > 0 &&
    Object.entries(run).every(([field, value]) => field === 'text' || (Object.hasOwn(RUN_RULES, field) && RUN_RULES[field](value)));

  // Keeps only what differs from the box and joins neighbours that look the same.
  // Nothing is kept when the runs do not hold exactly the words of the box, or when every run looks like the box.
  function tidyRuns(text, runs, box) {
    if (!Array.isArray(runs) || !runs.every(run => typeof run?.text === 'string') || joined(runs) !== text) return undefined;
    const usual = lookOfBox(box);
    const kept = [];
    for (const run of runs) {
      if (!run.text) continue;
      const own = { text: run.text };
      for (const name of RUN_FIELDS) if (run[name] !== undefined && run[name] !== usual[name]) own[name] = run[name];
      const last = kept.at(-1);
      // A line break shows no look, so it joins the words before it and a run can go on over it.
      const isBreak = /^\n+$/.test(own.text);
      if (last && (isBreak || RUN_FIELDS.every(name => last[name] === own[name]))) last.text += own.text;
      else kept.push(own);
    }
    if (kept.length > MAX_RUNS || !kept.some(run => RUN_FIELDS.some(name => run[name] !== undefined))) return undefined;
    return kept;
  }

  // The words cut into lines, and each line into pieces with one look. A run may go over a line break.
  // `at` is the number of the run each piece came from, so typed words can find their run again.
  function piecesOf(text, runs) {
    const usable = hasRuns(text, runs);
    const lines = [[]];
    (usable ? runs : [{ text }]).forEach(({ text: words, ...look }, at) => {
      words.split('\n').forEach((part, index) => {
        if (index) lines.push([]);
        if (part) lines.at(-1).push({ text: part, look: usable ? look : {}, at });
      });
    });
    return lines;
  }

  // One piece of words as it is drawn. Sizes are in proportion to the box, so they scale with it everywhere.
  function pieceOf(piece, style) {
    const look = { ...lookOfBox(style), ...piece.look };
    const span = document.createElement('span');
    span.dataset.run = String(piece.at);
    span.textContent = piece.text;
    Object.assign(span.style, {
      fontFamily: piece.look.font ? `"${piece.look.font}", Inter, system-ui, sans-serif` : '',
      fontSize: piece.look.size && style.size ? `${(piece.look.size / style.size).toFixed(4)}em` : '',
      fontWeight: look.bold ? '700' : '400',
      fontStyle: look.italic ? 'italic' : 'normal',
      textDecoration: look.underline ? 'underline' : 'none',
      // Without a colour of its own, the words take the colour of the slide.
      color: look.colour || ''
    });
    return span;
  }
  const piecesIn = (line, style) => line.map(piece => pieceOf(piece, style));
  // The runs of a box without a list: one piece each, with the line breaks between them.
  function fillRuns(element, style, text, runs) {
    // The box takes the slide colour, so a run with no colour of its own shows in it.
    element.style.color = 'inherit';
    element.replaceChildren(...piecesOf(text, runs).flatMap((line, index) => [...(index ? [document.createTextNode('\n')] : []), ...piecesIn(line, style)]));
  }
  // Reads the runs back after typing. Words typed inside a piece join its run; words outside take the look of the box.
  // Anything else in the box means the runs cannot be trusted, so none are given.
  function readRuns(element, runs) {
    const found = [];
    for (const node of element.childNodes) {
      if (node.nodeType === 3) found.push({ text: node.data });
      else if (node.nodeName === 'BR') found.push({ text: '\n' });
      else if (node.nodeName === 'SPAN' && node.childElementCount === 0 && runs?.[Number(node.dataset.run)]) {
        const { text: _old, ...look } = runs[Number(node.dataset.run)];
        found.push({ ...look, text: node.textContent });
      } else return null;
    }
    return found;
  }

  /* ---------- a new look for some of the words ---------- */
  // The runs of a box, cut so that a run starts at each of the places given.
  // A box without runs of its own is one run with all its words.
  function cutRuns(box, runs, places) {
    const cut = [];
    let at = 0;
    for (const run of hasRuns(box.text, runs) ? runs : [{ text: box.text }]) {
      const end = at + run.text.length;
      let from = 0;
      for (const place of [...places.filter(place => place > at && place < end).map(place => place - at), run.text.length]) {
        cut.push({ ...run, text: run.text.slice(from, place) });
        from = place;
      }
      at = end;
    }
    return cut;
  }
  const within = (box, start, end) => {
    const last = box.text.length;
    const from = Math.max(0, Math.min(last, start));
    return [from, Math.max(from, Math.min(last, end))];
  };
  // The pieces of the box, each marked when it lies from start to end.
  function piecesWithin(box, runs, start, end) {
    const [from, to] = within(box, start, end);
    let at = 0;
    return cutRuns(box, runs, [from, to]).map(piece => {
      const place = at;
      at += piece.text.length;
      return { piece, inside: place >= from && at <= to && piece.text.length > 0 };
    });
  }

  // Gives the words from start to end the changes. A change to null takes the look of the box,
  // except the colour, where null is the colour of the slide.
  // Answers with the tidied runs, or undefined when every word looks like the box.
  function applyRunStyle(box, runs, start, end, changes) {
    const pieces = piecesWithin(box, runs, start, end).map(({ piece, inside }) => {
      if (!inside) return piece;
      for (const [name, value] of Object.entries(changes)) {
        if (!RUN_FIELDS.includes(name)) continue;
        if (value === null && name !== 'colour') delete piece[name];
        else piece[name] = value;
      }
      return piece;
    });
    return tidyRuns(box.text, pieces, box);
  }

  /* ---------- words with different looks in the title and text of a slide ---------- */
  // The title and text are typed in plain boxes, so the looks follow the words by where the typing was:
  // the words before and after keep their looks, and typed words take the look of the word before them.
  function typedRuns(before, after, runs, box) {
    if (!hasRuns(before, runs)) return undefined;
    const most = Math.min(before.length, after.length);
    let start = 0;
    while (start < most && before[start] === after[start]) start += 1;
    let end = 0;
    while (end < most - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end += 1;
    const gone = before.length - end;
    let at = 0;
    const placed = cutRuns({ text: before }, runs, [start, gone]).map(piece => {
      const from = at;
      at += piece.text.length;
      return { piece, from, to: at };
    });
    const near = placed.find(({ from, to }) => (start ? from < start && to >= start : to > 0));
    const { text: _words, ...look } = near?.piece || {};
    const made = [
      ...placed.filter(({ to }) => to <= start).map(({ piece }) => piece),
      { ...look, text: after.slice(start, after.length - end) },
      ...placed.filter(({ from }) => from >= gone).map(({ piece }) => piece)
    ];
    return tidyRuns(after, made, box);
  }

  // New words typed in the title or text of a slide. Words with looks of their own keep them.
  function typePart(slide, part, words, layout) {
    const runs = slide.textStyle?.[part]?.runs;
    if (runs) setTextStyle(slide, part, { runs: typedRuns(slide[part] || '', words, runs, readTextStyle(slide, part, layout)) ?? null });
    slide[part] = words;
    return slide;
  }

  // Enter in the outline cuts a title in two at the cursor. Both halves keep their looks; chosen words go.
  function splitPart(slide, part, from, to, layout) {
    const words = slide[part] || '';
    const rest = words.slice(to);
    const runs = slide.textStyle?.[part]?.runs;
    const restRuns = runs ? typedRuns(words, rest, runs, readTextStyle(slide, part, layout)) : undefined;
    typePart(slide, part, words.slice(0, from), layout);
    return { words: rest, runs: restRuns ?? undefined };
  }

  // Runs that no longer hold the words of their title or text are dropped, so the words themselves are never lost.
  // With the layout of the slide, good runs that look like their part are dropped too.
  function checkRuns(slide, layout) {
    for (const part of PARTS) {
      const own = slide?.textStyle?.[part];
      const runs = own?.runs;
      if (!Array.isArray(runs) || !runs.every(run => typeof run?.text === 'string')) continue;
      const words = typeof slide[part] === 'string' ? slide[part] : '';
      if (joined(runs) !== words) delete own.runs;
      else if (layout && RULES.runs(runs)) {
        const kept = tidyRuns(words, runs, readTextStyle(slide, part, layout[part]));
        if (kept) own.runs = kept;
        else delete own.runs;
      }
      if (!Object.keys(own).length) delete slide.textStyle[part];
    }
    if (slide?.textStyle && typeof slide.textStyle === 'object' && !Object.keys(slide.textStyle).length) delete slide.textStyle;
    return slide;
  }

  // The whole look of each piece from start to end; with nothing chosen, the look at start.
  // Line breaks show no look, so they only count when nothing else is chosen.
  function looksIn(box, runs, start, end) {
    const [from, to] = within(box, start, end);
    const lookOf = ({ text: _words, ...own }) => ({ ...lookOfBox(box), ...own });
    const all = piecesWithin(box, runs, from, Math.max(to, from + 1)).filter(({ inside }) => inside);
    const words = all.filter(({ piece }) => !/^\n+$/.test(piece.text));
    const chosen = (words.length ? words : all).map(({ piece }) => lookOf(piece));
    return chosen.length ? chosen : [lookOfBox(box)];
  }

  // The place of a point of a selection, counted in letters from the start of the box. A line break counts as one.
  const lengthOf = node => (node.nodeType === 3 ? node.data.length : node.nodeName === 'BR' ? 1 : [...node.childNodes].reduce((sum, kid) => sum + lengthOf(kid), 0));
  function pointIn(root, container, offset) {
    let count = 0;
    const walk = node => {
      if (node === container) {
        if (node.nodeType === 3) count += offset;
        else count += [...node.childNodes].slice(0, offset).reduce((sum, kid) => sum + lengthOf(kid), 0);
        return true;
      }
      if (node.nodeType === 3 || node.nodeName === 'BR') {
        count += lengthOf(node);
        return false;
      }
      return [...node.childNodes].some(walk);
    };
    return walk(root) ? count : null;
  }
  // The words chosen inside the box, from start to end. Nothing when no words are chosen,
  // or when the selection goes outside the box.
  // Ctrl+B, Ctrl+I and Ctrl+U (Cmd on a Mac) switch bold, italics and underline, as in PowerPoint.
  const SHORTCUTS = { b: 'bold', i: 'italic', u: 'underline' };
  function shortcutLook(event) {
    if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return null;
    return SHORTCUTS[String(event.key).toLowerCase()] || null;
  }

  function wordsAt(root, range) {
    if (!range || range.collapsed) return null;
    const start = pointIn(root, range.startContainer, range.startOffset);
    const end = pointIn(root, range.endContainer, range.endOffset);
    return start === null || end === null || end <= start ? null : { start, end };
  }
  // The place of the cursor inside the box, when no words are chosen. Nothing when words are chosen,
  // or when the cursor is outside the box.
  function cursorAt(root, range) {
    if (!range?.collapsed) return null;
    return pointIn(root, range.startContainer, range.startOffset);
  }

  /* ---------- a look picked with the cursor and no words chosen, as in PowerPoint ---------- */
  // Letters, numbers and the marks on them make up a word.
  const isLetter = letter => typeof letter === 'string' && /^[\p{L}\p{N}\p{M}]$/u.test(letter);
  // With the cursor inside a word, the word from its first letter to its last. Nothing when the cursor
  // is at the start or end of a word, or between words, where the look waits for the words typed next.
  function wordAround(text, at) {
    if (!(at > 0 && at < text.length && isLetter(text[at - 1]) && isLetter(text[at]))) return null;
    let start = at;
    let end = at;
    while (start > 0 && isLetter(text[start - 1])) start -= 1;
    while (end < text.length && isLetter(text[end])) end += 1;
    return { start, end };
  }
  // How many letters were typed at the place given, when the words before and after differ only by them.
  // Nothing typed there, or other words changed, answers 0.
  function typedAt(before, after, at) {
    const added = after.length - before.length;
    if (added <= 0 || at < 0 || at > before.length) return 0;
    return after.slice(0, at) === before.slice(0, at) && after.slice(at + added) === before.slice(at) ? added : 0;
  }

  // The other way round: the text node, and the place in it, for a count of letters.
  function placeIn(root, at) {
    let count = 0;
    let found = null;
    const walk = node => {
      if (node.nodeType === 3) {
        if (at <= count + node.data.length) found = { node, offset: at - count };
        else count += node.data.length;
        return Boolean(found);
      }
      if (node.nodeName === 'BR') {
        count += 1;
        return false;
      }
      return [...node.childNodes].some(walk);
    };
    walk(root);
    return found || { node: root, offset: root.childNodes.length };
  }

  // Puts the words in their place. Text boxes hold their own words, so those are only styled.
  function paint(element, style, text, runs) {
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
    const withRuns = hasRuns(text, runs);
    if (!style.list) {
      if (withRuns) fillRuns(element, style, text, runs);
      else element.textContent = text;
      return;
    }
    if (withRuns) element.style.color = 'inherit';
    let number = 0;
    const lines = withRuns ? piecesOf(text, runs) : text.split('\n').map(words => [{ text: words, look: {}, at: 0 }]);
    element.replaceChildren(
      ...lines.map(pieces => {
        const words = pieces.map(piece => piece.text).join('');
        const line = document.createElement('span');
        line.className = 'slide-list-line';
        if (withRuns && words) line.replaceChildren(...piecesIn(pieces, style));
        else line.textContent = words || '\u200b';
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
      const style = readTextStyle(slide, part, layout[part]);
      paint(element, style, own ? undefined : slide[part] || '', style.runs);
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
    const bullet = style.list === 'number' ? { type: 'number' } : true;
    if (hasRuns(text, style.runs)) return exportRuns(text, style, bullet);
    if (!style.list) return { text, options };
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

  // Words with different looks for the PowerPoint file writer. Each run carries its whole look, because the
  // writer only fills in what a run leaves empty, so a run that is not bold in a bold box would come out bold.
  function exportRuns(text, style, bullet) {
    const lines = piecesOf(text, style.runs);
    const runs = lines.flatMap((line, index) => {
      const pieces = line.length ? line : [{ text: '', look: {} }];
      const words = pieces.map(piece => piece.text).join('');
      return pieces.map((piece, at) => {
        const look = { ...lookOfBox(style), ...piece.look };
        const options = { bold: look.bold, italic: look.italic, fontSize: look.size };
        if (look.font) options.fontFace = look.font;
        if (look.underline) options.underline = { style: 'sng' };
        if (look.colour) options.color = look.colour.slice(1);
        // The bullet belongs to a line, so it goes on its first run.
        if (at === 0 && style.list && words.trim()) options.bullet = bullet;
        if (at === pieces.length - 1 && index < lines.length - 1) options.breakLine = true;
        return { text: piece.text, options };
      });
    });
    return { text: runs, options: { align: style.align } };
  }

  return Object.freeze({
    SIZES,
    THEMES,
    RUN_FIELDS,
    MAX_RUNS,
    validateTextStyle,
    readTextStyle,
    setTextStyle,
    stepSize,
    paint,
    drawSlide,
    drawShowSlide,
    exportText,
    tidyRuns,
    hasRuns,
    typedRuns,
    typePart,
    splitPart,
    checkRuns,
    piecesOf,
    fillRuns,
    readRuns,
    applyRunStyle,
    looksIn,
    wordsAt,
    cursorAt,
    wordAround,
    typedAt,
    placeIn,
    shortcutLook
  });
});

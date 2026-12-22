// The title and text of a slide, typed straight into the words as they look, as a text box is.
// The box answers as a plain text box does (value, selectionStart, selectionEnd, setSelectionRange and
// placeholder), counting letters over its words with one for each line break, so the rest of Decks is unchanged.
((root, factory) => {
  const api = factory(root.BrightdeskSlideTextStyle || (typeof require === 'function' ? require('./slide-text-style.js') : null));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskSlidePartEditor = api;
})(typeof window === 'undefined' ? globalThis : window, textStyle => {
  'use strict';

  const TYPING_PAUSE = 700;
  const MOST_STEPS = 100;
  const hasClass = (node, name) => String(node.className || '').split(/\s+/).includes(name);
  const setClass = (node, name, on) => {
    const names = String(node.className || '').split(/\s+/).filter(item => item && item !== name);
    node.className = (on ? [...names, name] : names).join(' ');
  };
  // A line of its own: a line of a list, or a block the typing made.
  const isLine = node => node.nodeType === 1 && (node.nodeName === 'DIV' || node.nodeName === 'P' || hasClass(node, 'slide-list-line'));
  const kidsOf = node => [...(node.childNodes || [])];

  // The words in the box, read as they are shown: a line break, or a new line of a list, counts as one letter.
  // `points` are places in the box ({ node, offset }), answered as counts of letters in the same order.
  function walk(box, points = []) {
    let words = '';
    const at = points.map(() => null);
    const mark = (node, offset) =>
      points.forEach((point, index) => {
        if (at[index] === null && point.node === node && point.offset === offset) at[index] = words.length;
      });
    const visit = node => {
      if (node.nodeType === 3) {
        points.forEach((point, index) => {
          if (at[index] === null && point.node === node) at[index] = words.length + Math.min(point.offset, node.data.length);
        });
        words += node.data;
        return;
      }
      if (node.nodeName === 'BR') {
        words += '\n';
        return;
      }
      if (node.nodeType !== 1) return;
      if (isLine(node) && words && !words.endsWith('\n')) words += '\n';
      visitKids(node);
    };
    const visitKids = node => {
      const kids = kidsOf(node);
      kids.forEach((kid, index) => {
        mark(node, index);
        visit(kid);
      });
      mark(node, kids.length);
    };
    visitKids(box);
    return { words, at };
  }

  // A box that ends with a line break shows one more, so the empty last line can be typed on.
  const textOf = box => walk(box).words.replace(/\n$/, '');

  // The count of letters before a place in the box.
  function offsetIn(box, node, offset) {
    const most = textOf(box).length;
    return Math.min(walk(box, [{ node, offset }]).at[0] ?? most, most);
  }

  const holds = (box, node) => box === node || kidsOf(box).some(kid => holds(kid, node));
  const hasWords = node => (node.nodeType === 3 ? node.data.length > 0 : kidsOf(node).some(hasWords));

  // The other way round: the place in the box for a count of letters. Between two looks, the place is
  // at the end of the words before, so typed words take their look, as the runs do. The start of chosen
  // words is at the start of the words after, so the chosen words begin where they are seen.
  function placeAt(box, count, after = false) {
    let words = '';
    let found = null;
    const visit = node => {
      if (found) return;
      if (node.nodeType === 3) {
        const end = words.length + node.data.length;
        if (count < end || (count === end && !after)) found = { node, offset: Math.max(0, count - words.length) };
        words += node.data;
        return;
      }
      if (node.nodeName === 'BR') {
        words += '\n';
        return;
      }
      if (node.nodeType !== 1) return;
      if (isLine(node) && words && !words.endsWith('\n')) words += '\n';
      if (!hasWords(node) && count === words.length) {
        found = { node, offset: 0 };
        return;
      }
      kidsOf(node).forEach(visit);
    };
    kidsOf(box).forEach(visit);
    if (!found && after) return placeAt(box, count);
    return found || { node: box, offset: kidsOf(box).length };
  }

  // The words of the box drawn with their looks, the same way as in the slide show. Only the words are
  // changed, so the place, size and colour of the box stay as the slide drew them.
  function fill(box, style, text) {
    const drawn = document.createElement('div');
    textStyle.paint(drawn, style, text, style.runs);
    let kids = text ? kidsOf(drawn) : [];
    if (style.list) {
      // An empty line holds a line break rather than a hidden letter, so every letter is a real one.
      kids.forEach(line => {
        if (line.textContent === '\u200b') line.replaceChildren(document.createElement('br'));
      });
    } else if (text.endsWith('\n')) {
      const last = kids.at(-1);
      const words = last.nodeType === 3 ? last.data : '';
      kids = [...kids.slice(0, words ? -1 : undefined), document.createTextNode(`${words}\n`)];
    }
    box.replaceChildren(...kids);
    // The bullets are part of the lines, so the box needs no room for them.
    box.style.paddingLeft = '0';
    setClass(box, 'is-empty', !text);
  }

  // What the box holds, to tell whether it still shows its words as they are kept.
  const shapeOf = node =>
    node.nodeType === 3
      ? `"${node.data}"`
      : `<${node.nodeName}.${node.className || ''}[${node.dataset?.run ?? ''}|${node.dataset?.mark ?? ''}|${typeof node.style?.cssText === 'string' ? node.style.cssText : ''}]${kidsOf(node).map(shapeOf).join('')}>`;
  const shapesIn = box => kidsOf(box).map(shapeOf).join('');

  const selectionOf = () => (typeof document.getSelection === 'function' ? document.getSelection() : null);

  // Makes the title or text of a slide typable with its looks.
  // read() answers { style, text }: the whole look of the part, with its runs, and its words.
  // type(words) keeps typed words, so the runs follow the typing; set(words, runs) puts back words and runs.
  function makePart(box, { read, type, set }) {
    box.contentEditable = 'plaintext-only';
    box.setAttribute('role', 'textbox');
    box.setAttribute('aria-multiline', 'true');
    box.spellcheck = true;
    const focusBox = typeof box.focus === 'function' ? box.focus.bind(box) : () => {};
    let chosen = [0, 0];
    let shown = null;
    const past = [];
    const future = [];
    let lastTyped = 0;

    // The chosen words, when the selection is in the box.
    const live = () => {
      const selection = selectionOf();
      if (!selection?.rangeCount) return null;
      const range = selection.getRangeAt(0);
      if (!holds(box, range.startContainer) || !holds(box, range.endContainer)) return null;
      const { at } = walk(box, [
        { node: range.startContainer, offset: range.startOffset },
        { node: range.endContainer, offset: range.endOffset }
      ]);
      const most = textOf(box).length;
      return at.map(count => Math.min(count ?? most, most));
    };
    const remember = () => {
      chosen = live() || chosen;
      return chosen;
    };
    function choose(start, end = start) {
      const most = textOf(box).length;
      const from = Math.max(0, Math.min(most, start));
      chosen = [from, Math.max(from, Math.min(most, end))];
      const selection = selectionOf();
      if (document.activeElement !== box || !selection) return;
      const first = placeAt(box, chosen[0], chosen[0] < chosen[1]);
      const last = placeAt(box, chosen[1]);
      const range = document.createRange();
      range.setStart(first.node, first.offset);
      range.setEnd(last.node, last.offset);
      selection.removeAllRanges();
      selection.addRange(range);
    }

    const kept = () => {
      const { style, text } = read();
      return { text, runs: style.runs, at: [...chosen] };
    };
    function redraw() {
      const at = live();
      const { style, text } = read();
      fill(box, style, text);
      if (at) choose(...at);
      shown = kept();
    }
    // Draws the words again only when the box no longer shows them as they are kept, so typing is left alone.
    function tidy() {
      const { style, text } = read();
      const fresh = document.createElement('div');
      fill(fresh, style, text);
      const at = remember();
      if (shapesIn(fresh) !== shapesIn(box)) {
        fill(box, style, text);
        choose(...at);
      }
      setClass(box, 'is-empty', !text);
      shown = kept();
    }
    // Quick typing is one step to take back, as in a plain text box. Taking it back puts the cursor
    // where it was before the typing.
    function keep(words, at) {
      if (words === read().text) return;
      const now = Date.now();
      if (now - lastTyped > TYPING_PAUSE || !past.length) past.push({ ...shown, at });
      if (past.length > MOST_STEPS) past.shift();
      lastTyped = now;
      future.length = 0;
      type(words);
    }
    function typed() {
      const before = [...chosen];
      remember();
      keep(textOf(box), before);
      tidy();
    }
    function step(from, to) {
      if (!from.length) return;
      to.push(kept());
      const back = from.pop();
      set(back.text, back.runs);
      redraw();
      choose(...back.at);
      shown = kept();
      lastTyped = 0;
    }
    // Words put in the box are plain words, which take the look of the words before them.
    function putWords(words) {
      const [start, end] = remember();
      const text = textOf(box);
      keep(text.slice(0, start) + words + text.slice(end), [start, end]);
      redraw();
      choose(start + words.length);
      shown = kept();
    }

    box.addEventListener('input', event => {
      if (!event.isComposing) typed();
    });
    box.addEventListener('compositionend', typed);
    box.addEventListener('paste', event => {
      const words = event.clipboardData?.getData('text/plain');
      // Pictures are put on the slide instead.
      if (!words) return;
      event.preventDefault();
      putWords(words.replace(/\r\n?/g, '\n'));
    });
    // Undo and Redo take back the typing in this box, as they do in a plain text box.
    box.addEventListener('keydown', event => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = String(event.key).toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      event.preventDefault();
      event.stopPropagation();
      if (key === 'z' && !event.shiftKey) step(past, future);
      else step(future, past);
    });
    box.addEventListener('beforeinput', event => {
      if (event.inputType !== 'historyUndo' && event.inputType !== 'historyRedo') return;
      event.preventDefault();
      if (event.inputType === 'historyUndo') step(past, future);
      else step(future, past);
    });

    Object.defineProperties(box, {
      value: {
        configurable: true,
        get: () => textOf(box),
        // As in a plain text box, the words are shown and the cursor goes after them. Typing keeps them.
        set: words => {
          const text = String(words ?? '');
          fill(box, read().style, text);
          choose(text.length);
        }
      },
      selectionStart: { configurable: true, get: () => remember()[0] },
      selectionEnd: { configurable: true, get: () => remember()[1] },
      placeholder: {
        configurable: true,
        get: () => box.dataset.placeholder || '',
        set: words => {
          box.dataset.placeholder = String(words ?? '');
        }
      },
      setSelectionRange: { configurable: true, value: (start, end) => choose(start, end ?? start) },
      redraw: { configurable: true, value: redraw },
      // As a plain text box does, the box chooses again the words chosen in it before.
      focus: {
        configurable: true,
        value: options => {
          const at = [...chosen];
          focusBox(options);
          choose(...at);
        }
      }
    });
    redraw();
    return box;
  }

  // The chosen words of the box being typed in are remembered, as a plain text box remembers them.
  if (typeof document === 'object' && typeof document?.addEventListener === 'function')
    document.addEventListener('selectionchange', () => {
      const box = document.activeElement;
      if (box && Object.hasOwn(box, 'redraw')) void box.selectionStart;
    });

  return Object.freeze({ makePart, textOf, placeAt, offsetIn, fill });
});

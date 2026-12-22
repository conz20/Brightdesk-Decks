const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const textStyle = require('../src/slide-text-style.js');
const slidesService = require('../src/slides-service.js');
const partEditor = require('../src/slide-part-editor.js');

// Just enough of a page for the title and text of a slide: nodes, events and one selection.
function fakePage() {
  const page = { activeElement: null };
  const selection = {
    ranges: [],
    get rangeCount() {
      return this.ranges.length;
    },
    getRangeAt(index) {
      return this.ranges[index];
    },
    removeAllRanges() {
      this.ranges = [];
    },
    addRange(range) {
      this.ranges.push(range);
    }
  };
  const node = nodeName => ({
    nodeName,
    nodeType: 1,
    style: {},
    dataset: {},
    className: '',
    childNodes: [],
    attributes: {},
    listeners: {},
    replaceChildren(...children) {
      this.childNodes = children;
    },
    get textContent() {
      return this.childNodes.map(child => (child.nodeType === 3 ? child.data : child.textContent)).join('');
    },
    set textContent(words) {
      this.childNodes = String(words) ? [text(String(words))] : [];
    },
    setAttribute(name, value) {
      this.attributes[name] = String(value);
    },
    getAttribute(name) {
      return this.attributes[name] ?? null;
    },
    addEventListener(type, listener) {
      (this.listeners[type] ||= []).push(listener);
    },
    dispatch(type, fields = {}) {
      const event = {
        type,
        defaultPrevented: false,
        stopped: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
        stopPropagation() {
          this.stopped = true;
        },
        ...fields
      };
      (this.listeners[type] || []).forEach(listener => listener(event));
      return event;
    },
    focus() {
      page.activeElement = this;
    }
  });
  const text = data => ({ nodeType: 3, nodeName: '#text', data });
  return Object.assign(page, {
    selection,
    createElement: name => node(name.toUpperCase()),
    createTextNode: text,
    getSelection: () => selection,
    createRange: () => ({
      setStart(container, offset) {
        Object.assign(this, { startContainer: container, startOffset: offset });
      },
      setEnd(container, offset) {
        Object.assign(this, { endContainer: container, endOffset: offset });
      }
    })
  });
}

function withPage(work) {
  const before = globalThis.document;
  globalThis.document = fakePage();
  try {
    return work(globalThis.document);
  } finally {
    globalThis.document = before;
  }
}

// The title or text of a slide, made as the editor makes it.
function partOf(slide, part) {
  const layout = () => slidesService.getLayoutOf(slide)[part];
  const kept = [];
  const box = partEditor.makePart(document.createElement('div'), {
    read: () => ({ style: textStyle.readTextStyle(slide, part, layout()), text: slide[part] || '' }),
    type: words => {
      textStyle.typePart(slide, part, words, layout());
      kept.push(words);
    },
    set: (words, runs) => {
      slide[part] = words;
      textStyle.setTextStyle(slide, part, { runs: runs ?? null });
    }
  });
  box.focus();
  return { box, kept };
}
const textsIn = node => (node.nodeType === 3 ? [node] : node.childNodes.flatMap(textsIn));
// Types as the window does: the words go into the text node with the cursor, then the box hears of it.
function typeAt(box, words) {
  const range = document.getSelection().getRangeAt(0);
  const node = range.startContainer;
  node.data = node.data.slice(0, range.startOffset) + words + node.data.slice(range.endOffset);
  const range2 = document.createRange();
  range2.setStart(node, range.startOffset + words.length);
  range2.setEnd(node, range.startOffset + words.length);
  document.getSelection().removeAllRanges();
  document.getSelection().addRange(range2);
  box.dispatch('input', { inputType: 'insertText' });
}

test('the title answers as a plain text box: its words, and the chosen words, over line breaks', () =>
  withPage(() => {
    const slide = { layout: 'title-and-content', title: 'One\ntwo\n', body: '' };
    const { box } = partOf(slide, 'title');
    assert.equal(box.value, 'One\ntwo\n');
    // The empty last line has a line break of its own, so it can be typed on.
    assert.deepEqual(
      textsIn(box).map(node => node.data),
      ['One\ntwo\n\n']
    );
    for (const [start, end] of [
      [0, 0],
      [2, 6],
      [4, 4],
      [8, 8],
      [0, 8]
    ]) {
      box.setSelectionRange(start, end);
      assert.deepEqual([box.selectionStart, box.selectionEnd], [start, end], `${start}-${end}`);
    }
    // A place past the words is the end, as in a plain text box.
    box.setSelectionRange(3, 99);
    assert.deepEqual([box.selectionStart, box.selectionEnd], [3, 8]);
    assert.equal(partEditor.textOf(box), box.value);
    // The box is typed in as rich text, keeps plain words when pasted and has its own name.
    assert.equal(box.contentEditable, 'plaintext-only');
    assert.equal(box.getAttribute('role'), 'textbox');
    box.placeholder = 'Click to add title';
    assert.equal(box.dataset.placeholder, 'Click to add title');
    assert.equal(box.placeholder, 'Click to add title');
  }));

test('words with looks of their own are drawn in the box itself, and the chosen words sit on them', () =>
  withPage(() => {
    const slide = { layout: 'title-and-content', title: 'Hello big world', body: '' };
    const box = { ...textStyle.readTextStyle(slide, 'title', slidesService.getLayoutOf(slide).title), text: slide.title };
    textStyle.setTextStyle(slide, 'title', { runs: textStyle.applyRunStyle(box, undefined, 6, 9, { size: 60 }) });
    const { box: title } = partOf(slide, 'title');
    const [hello, big, world] = title.childNodes;
    assert.deepEqual(
      [hello.textContent, big.textContent, world.textContent],
      ['Hello ', 'big', ' world']
    );
    assert.equal(big.style.fontSize, '2.0000em');
    assert.equal(hello.style.fontSize, '');
    // Choosing "big" chooses exactly the words of its piece, so the highlight is on the big word.
    title.setSelectionRange(6, 9);
    const range = document.getSelection().getRangeAt(0);
    assert.equal(range.startContainer, big.childNodes[0]);
    assert.equal(range.startOffset, 0);
    assert.equal(range.endContainer, big.childNodes[0]);
    assert.equal(range.endOffset, 3);
    assert.deepEqual([title.selectionStart, title.selectionEnd], [6, 9]);
  }));

test('typed words keep the looks of the words around them, and the box is only drawn again when it must be', () =>
  withPage(() => {
    const slide = {
      layout: 'title-and-content',
      title: 'Hello big world',
      body: '',
      textStyle: { title: { runs: [{ text: 'Hello ' }, { text: 'big', size: 60 }, { text: ' world' }] } }
    };
    const { box, kept } = partOf(slide, 'title');
    const big = box.childNodes[1];
    box.setSelectionRange(9, 9);
    typeAt(box, 'ger');
    assert.deepEqual(kept, ['Hello bigger world']);
    assert.equal(slide.title, 'Hello bigger world');
    assert.deepEqual(slide.textStyle.title.runs, [{ text: 'Hello ' }, { text: 'bigger', size: 60 }, { text: ' world' }]);
    // What was typed already shows its look, so the box is left as it is, cursor and all.
    assert.equal(box.childNodes[1], big);
    assert.deepEqual([box.selectionStart, box.selectionEnd], [12, 12]);

    // Undo takes the typing back, in the box itself.
    const undo = box.dispatch('keydown', { key: 'z', ctrlKey: true });
    assert.equal(undo.defaultPrevented, true);
    assert.equal(undo.stopped, true);
    assert.equal(slide.title, 'Hello big world');
    assert.deepEqual(slide.textStyle.title.runs, [{ text: 'Hello ' }, { text: 'big', size: 60 }, { text: ' world' }]);
    assert.equal(box.value, 'Hello big world');
    assert.deepEqual([box.selectionStart, box.selectionEnd], [9, 9]);
    box.dispatch('keydown', { key: 'y', ctrlKey: true });
    assert.equal(slide.title, 'Hello bigger world');
    assert.equal(box.childNodes[1].textContent, 'bigger');
  }));

test('the text keeps a bullet for each line, and a new line made by Enter becomes a line of its own', () =>
  withPage(() => {
    const slide = { layout: 'title-and-content', title: '', body: 'One\n\nTwo', textStyle: { body: { list: 'bullet' } } };
    const { box } = partOf(slide, 'body');
    assert.deepEqual(
      box.childNodes.map(line => [line.className, line.dataset.mark, line.childNodes.map(kid => kid.nodeName)]),
      [
        ['slide-list-line', '•', ['#text']],
        // An empty line holds a line break, not a hidden letter, so the count of letters is right.
        ['slide-list-line', undefined, ['BR']],
        ['slide-list-line', '•', ['#text']]
      ]
    );
    assert.equal(box.value, 'One\n\nTwo');
    assert.equal(box.style.paddingLeft, '0');
    for (const at of [0, 3, 4, 5, 8]) {
      box.setSelectionRange(at, at);
      assert.equal(box.selectionStart, at, `at ${at}`);
    }
    // The empty line is chosen on its own line.
    box.setSelectionRange(4, 4);
    assert.equal(document.getSelection().getRangeAt(0).startContainer, box.childNodes[1]);

    // Enter in the middle of a line: the window puts a line break in the words, and the box makes two lines of them.
    box.setSelectionRange(1, 1);
    typeAt(box, '\n');
    assert.equal(slide.body, 'O\nne\n\nTwo');
    assert.deepEqual(
      box.childNodes.map(line => [line.dataset.mark, line.textContent]),
      [
        ['•', 'O'],
        ['•', 'ne'],
        [undefined, ''],
        ['•', 'Two']
      ]
    );
    // The cursor stays at the start of the new line.
    assert.deepEqual([box.selectionStart, box.selectionEnd], [2, 2]);
    assert.equal(document.getSelection().getRangeAt(0).startContainer, box.childNodes[1].childNodes[0]);
  }));

test('pasted words are plain words: their looks are left behind and they take the look of the words before them', () =>
  withPage(() => {
    const slide = {
      layout: 'title-and-content',
      title: 'Big news',
      body: '',
      textStyle: { title: { runs: [{ text: 'Big', italic: true }, { text: ' news' }] } }
    };
    const { box } = partOf(slide, 'title');
    box.setSelectionRange(3, 3);
    const formats = [];
    const paste = box.dispatch('paste', {
      clipboardData: {
        getData: format => {
          formats.push(format);
          return format === 'text/plain' ? 'gest\r\nhere' : '<b>gest</b>';
        }
      }
    });
    assert.equal(paste.defaultPrevented, true);
    assert.deepEqual(formats, ['text/plain']);
    assert.equal(slide.title, 'Biggest\nhere news');
    assert.deepEqual(slide.textStyle.title.runs, [{ text: 'Biggest\nhere', italic: true }, { text: ' news' }]);
    assert.equal(box.value, 'Biggest\nhere news');
    assert.deepEqual([box.selectionStart, box.selectionEnd], [12, 12]);
    // With no words to paste, a picture is put on the slide instead, as before.
    assert.equal(box.dispatch('paste', { clipboardData: { getData: () => '' } }).defaultPrevented, false);
  }));

test('a slide without runs shows and types its words as before', () =>
  withPage(() => {
    const slide = { layout: 'title-and-content', title: 'Plain title', body: '' };
    const { box, kept } = partOf(slide, 'title');
    assert.deepEqual(box.childNodes, [{ nodeType: 3, nodeName: '#text', data: 'Plain title' }]);
    box.setSelectionRange(5, 5);
    typeAt(box, 'er');
    assert.deepEqual(kept, ['Plainer title']);
    assert.equal(slide.title, 'Plainer title');
    assert.equal(slide.textStyle, undefined);
    assert.equal(box.childNodes.length, 1);
    // Taking every word away shows the box as empty, for its placeholder.
    box.setSelectionRange(0, 13);
    const range = document.getSelection().getRangeAt(0);
    range.startContainer.data = '';
    range.setEnd(range.startContainer, 0);
    box.dispatch('input', { inputType: 'deleteContentBackward' });
    assert.equal(slide.title, '');
    assert.match(box.className, /\bis-empty\b/);
    // Words set as the value of a plain text box are shown, and typing keeps them.
    box.value = 'Set';
    assert.equal(box.value, 'Set');
    assert.equal(slide.title, '');
    box.dispatch('input', { inputType: 'insertText' });
    assert.equal(slide.title, 'Set');
    assert.doesNotMatch(box.className, /\bis-empty\b/);
  }));

test('the window makes the title and text with the rich-text box, with no copy behind them', () => {
  const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');
  const app = read('app.js');
  assert.doesNotMatch(app, /createElement\('textarea'\);\s*title\.className/);
  assert.match(app, /BrightdeskSlidePartEditor\.makePart\(box/);
  assert.match(app, /slidePart\('title', 'Slide title'\)/);
  assert.match(app, /slidePart\('body', 'Slide text'\)/);
  const page = read('index.html');
  assert.ok(page.indexOf('slide-text-style.js') < page.indexOf('slide-part-editor.js'));
  assert.ok(page.indexOf('slide-part-editor.js') < page.indexOf('src="app.js"') || !page.includes('src="app.js"'));
  const window = read('decks-window.js') + read('deck-rulers.js');
  assert.doesNotMatch(window, /deck-marks|drawMarks|text-fill-color/);
  assert.match(read('decks-window.js'), /title\.redraw\(\);\s*body\.redraw\(\);/);
});

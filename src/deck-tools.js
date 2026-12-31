// Puts pictures, text boxes, tables, charts and videos on slides and changes them, and finds and replaces words.
/* global state, activeDoc, persist, renderSlides, renderToolbar, slideObjectsService, selectedSlideObject, updateSelectedSlideShape */
(() => {
  'use strict';

  const content = window.BrightdeskSlideContent;
  const library = window.BrightdeskDeckPictures;
  const charts = window.BrightdeskSheetCharts;
  const frame = () => window.BrightdeskFrame;
  const say = words => frame().showMessage(words);
  const deck = () => activeDoc();
  const slideNow = () => deck().slides[deck().current];
  let pictures = null;
  let editing = null;

  /* ---------- pictures of this and other presentations ---------- */
  const usedPictures = () => [...content.picturesOf(state.docs.slides.slides), state.docs.slides.master?.logo].filter(Boolean);
  const collect = () => (pictures ? pictures.collect(usedPictures()) : {});

  async function begin(shelfName) {
    const store = library.open();
    const aside = await window.BrightdeskDocumentShelf.openStore(shelfName).all();
    await store.begin([JSON.stringify(state.docs), ...aside.map(item => item.data)]);
    pictures = store;
    window.BrightdeskSlideContentView.readPicturesFrom(id => pictures.get(id));
    if (usedPictures().length) renderSlides();
  }
  // Opened files bring their own pictures.
  async function takePictures(given) {
    if (given && Object.keys(given).length) await pictures.take(content.checkPictures(given));
  }

  /* ---------- putting things on the slide ---------- */
  function choose(id) {
    state.selectedSlideObjectId = id;
    state.selectedSlideObjectIds = id ? [id] : [];
    state.selectedSlideObjectSlideId = slideNow().id;
  }
  function put(type, given = {}) {
    try {
      const made = slideObjectsService.createSlideObject(slideNow(), type, given);
      choose(made.id);
      state.ribbonTab = 'shape';
      persist();
      renderSlides();
      renderToolbar();
      return made;
    } catch (error) {
      say(error.message);
      return null;
    }
  }
  // The largest size with room on the slide, without changing the shape of the picture.
  function sizeFor(width, height, most = { width: 760, height: 480 }) {
    const scale = Math.min(1, most.width / width, most.height / height);
    return {
      width: Math.max(24, Math.round(width * scale)),
      height: Math.max(24, Math.round(height * scale))
    };
  }
  function pickFiles(accept, several = false) {
    return new Promise(resolve => {
      const input = frame().make('input', {
        type: 'file',
        accept,
        multiple: several
      });
      input.addEventListener('change', () => resolve([...input.files]));
      input.addEventListener('cancel', () => resolve([]));
      input.click();
    });
  }
  const hasRoom = data => pictures.sizeOf(usedPictures()) + data.length <= content.MAX_PICTURE_TEXT;
  const FULL = 'This presentation has no room for more pictures, videos or sounds. Remove one, or use a smaller one.';
  async function readPicture(file) {
    const ready = await library.preparePicture(file);
    if (!hasRoom(ready.data)) throw new Error(FULL);
    return { ...ready, id: await pictures.add(ready.data) };
  }
  async function addPictures(files) {
    for (const file of files) {
      try {
        const { id, width, height } = await readPicture(file);
        const label = file.name?.replace(/\.[a-z0-9]+$/i, '').slice(0, 200) || 'Picture';
        put('picture', { picture: id, label, ...sizeFor(width, height) });
      } catch (error) {
        say(error.message);
      }
    }
  }
  const PICTURE_FILES = 'image/png,image/jpeg,image/gif,image/webp,image/bmp,image/svg+xml';
  const insertPictures = async () => addPictures(await pickFiles(PICTURE_FILES, true));
  async function replacePicture() {
    const item = selectedSlideObject();
    const [file] = await pickFiles(PICTURE_FILES);
    if (!file || !item) return;
    try {
      const { id, width, height } = await readPicture(file);
      updateSelectedSlideShape(item.id, {
        picture: id,
        crop: undefined,
        ...sizeFor(width, height, item)
      });
    } catch (error) {
      say(error.message);
    }
  }
  async function insertVideo() {
    const [file] = await pickFiles('video/mp4,video/webm');
    if (file) await addVideo(file);
  }
  async function addVideo(file) {
    say('Reading the video…');
    try {
      const { data, poster, width, height } = await library.prepareVideo(file);
      if (!hasRoom(data + poster)) throw new Error(FULL);
      put('video', {
        video: await pictures.add(data),
        poster: await pictures.add(poster),
        label: file.name.slice(0, 200),
        ...sizeFor(width, height)
      });
      say('The video plays when this slide is shown');
    } catch (error) {
      say(error.message);
    }
  }
  function insertTextBox() {
    const made = put('text');
    if (made) startEditing(made.id);
  }

  /* ---------- small tables to type in ---------- */
  function cellsDialog({ title, cells, action, extra = [], done }) {
    const { make } = frame();
    const table = make('table', { className: 'deck-cells' });
    const readCells = () => [...table.rows].map(row => [...row.cells].map(cell => cell.firstChild.value));
    const draw = next => {
      table.replaceChildren(
        ...next.map((row, r) =>
          make(
            'tr',
            {},
            row.map((value, c) => {
              const input = make('input', { type: 'text', value });
              input.setAttribute('aria-label', `Row ${r + 1}, column ${c + 1}`);
              return make('td', {}, [input]);
            })
          )
        )
      );
    };
    draw(cells);
    let last = { row: cells.length - 1, column: cells[0].length - 1 };
    table.addEventListener('focusin', event => {
      const cell = event.target.closest('td');
      last = { row: cell.parentElement.rowIndex, column: cell.cellIndex };
    });
    // Cells copied from a spreadsheet land in their own boxes.
    table.addEventListener('paste', event => {
      const words = event.clipboardData.getData('text/plain').replace(/\r/g, '').replace(/\n$/, '');
      if (!/[\t\n]/.test(words)) return;
      event.preventDefault();
      const { row, column } = last;
      const next = readCells();
      words.split('\n').forEach((line, r) =>
        line.split('\t').forEach((value, c) => {
          if (row + r >= content.MAX_ROWS || column + c >= content.MAX_COLUMNS) return;
          while (next.length <= row + r) next.push(next[0].map(() => ''));
          if (next[0].length <= column + c) next.forEach(item => item.push(''));
          next[row + r][column + c] = value;
        })
      );
      draw(next);
    });
    const change = (kind, way) => () => {
      const next = readCells();
      const count = kind === 'row' ? next.length : next[0].length;
      const at = Math.min(last[kind], count - 1);
      if (way === 'insert' && count >= (kind === 'row' ? content.MAX_ROWS : content.MAX_COLUMNS)) return;
      try {
        draw(content.changeLines(next, way, kind, way === 'insert' ? at + 1 : at));
      } catch (error) {
        say(error.message);
      }
    };
    const button = (text, work) => {
      const item = make('button', { type: 'button', text });
      item.addEventListener('mousedown', event => event.preventDefault());
      item.addEventListener('click', work);
      return item;
    };
    const buttons = make('div', { className: 'deck-cells-buttons' }, [
      button('Add row', change('row', 'insert')),
      button('Add column', change('column', 'insert')),
      button('Delete row', change('row', 'delete')),
      button('Delete column', change('column', 'delete'))
    ]);
    const box = frame().dialog({
      title,
      content: [...extra, make('div', { className: 'deck-cells-place' }, [table]), buttons],
      action,
      onAction: () => done(readCells())
    });
    box.classList.add('deck-cells-dialog');
    return box;
  }
  const field = (caption, input) => frame().make('label', {}, [caption, input]);
  function chartDialog(item) {
    const { make } = frame();
    const kind = make(
      'select',
      {},
      charts.TYPES.map(([value, text]) => make('option', { value, text }))
    );
    const title = make('input', {
      type: 'text',
      maxLength: 200,
      value: item?.title || ''
    });
    kind.value = item?.kind || 'column';
    cellsDialog({
      title: item ? 'Chart data' : 'Insert a chart',
      cells: item?.cells || content.begin('chart', {}).cells,
      action: item ? 'Update' : 'Insert',
      extra: [field('Kind of chart', kind), field('Title', title)],
      done: cells => {
        if (!content.chartData({ cells }).series.length) return 'Type some numbers for the chart to draw.';
        const changes = { kind: kind.value, title: title.value.trim(), cells };
        if (item) updateSelectedSlideShape(item.id, changes);
        else put('chart', changes);
        return undefined;
      }
    });
  }
  function tableDialog() {
    const { make } = frame();
    const number = (value, max) => make('input', { type: 'number', min: 1, max, value, required: true });
    const columns = number(5, content.MAX_COLUMNS);
    const rows = number(3, content.MAX_ROWS);
    frame().dialog({
      title: 'Insert a table',
      content: [field('Columns', columns), field('Rows', rows)],
      action: 'Insert',
      onAction: () => {
        const cells = Array.from({ length: Number(rows.value) }, () => Array(Number(columns.value)).fill(''));
        const made = put('table', {
          cells,
          height: Math.min(640, cells.length * 44),
          // A table in a dark presentation has dark cells with light words.
          ...(deck().theme === 'midnight' ? { tone: 'dark' } : {})
        });
        if (made) setTimeout(() => startEditing(made.id));
      }
    });
  }

  /* ---------- typing on the slide ---------- */
  const placeOf = id => document.querySelector(`.deck-canvas [data-shape-id="${id}"]`);
  const wordsIn = element => element.innerText.replace(/\n$/, '');
  // Anything typed is kept before the slide is drawn again.
  function finishEditing() {
    const done = editing;
    editing = null;
    done?.();
  }

  /* ---------- a new look for the chosen words of a text box ---------- */
  const runStyle = window.BrightdeskSlideTextStyle;
  // Lists, menus and colour boxes of the ribbon. While one of them is used, the words chosen before stay chosen.
  // The shared font and size boxes stand beside their hidden list, with their own list inside them.
  const RIBBON = '.bd-select, .bd-font-menu, .bd-menu, .bd-tool, input[type="color"]';
  // The words chosen in the text box being typed in, and how to choose them again after it is drawn again.
  let wordsHere = null;
  let chooseWords = null;
  // The words that were chosen when a list or menu of the ribbon took the focus.
  let chosen = null;
  // The cursor when no words are chosen, kept the same way.
  let cursorKept = null;
  document.addEventListener(
    'pointerdown',
    event => {
      if (event.target.closest?.(RIBBON)) return;
      chosen = null;
      cursorKept = null;
    },
    true
  );
  // The title and text of the slide are typed in plain boxes, which tell the chosen words themselves.
  const PART_BOX = '.deck-canvas :is(.slide-title, .slide-body)';
  function partWords(box) {
    if (!box?.matches?.(PART_BOX) || !(box.selectionEnd > box.selectionStart)) return null;
    const part = box.matches('.slide-title') ? 'title' : 'body';
    return { part, start: box.selectionStart, end: box.selectionEnd, text: slideNow()[part] || '' };
  }
  // The title or text with its whole look, as the box its chosen words are in.
  const partBox = part => ({
    ...runStyle.readTextStyle(slideNow(), part, window.BrightdeskSlidesService.getLayoutOf(slideNow())[part]),
    text: slideNow()[part] || ''
  });
  // A list or menu of the ribbon keeps the words chosen in the title or text, as it does for a text box.
  document.addEventListener(
    'focusout',
    event => {
      // Only the title or text leaving for the ribbon counts, not focus moving within the ribbon.
      if (!event.relatedTarget?.closest?.(RIBBON) || !event.target.matches?.(PART_BOX)) return;
      const found = partWords(event.target);
      if (found) chosen = found;
      else cursorKept = partCursor(event.target);
    },
    true
  );
  const wordsChosen = () => wordsHere?.() || partWords(document.activeElement) || chosen;

  /* ---------- a look picked with the cursor and no words chosen, as in PowerPoint ---------- */
  // With the cursor in a word, the word takes the look. Between words, the look waits at the cursor
  // for the words typed next. With a text box chosen and not typed in, the whole box takes it, as before.
  // The cursor in the title or text of the slide, when no words are chosen there.
  function partCursor(box) {
    if (!box?.matches?.(PART_BOX) || box.selectionEnd !== box.selectionStart) return null;
    const part = box.matches('.slide-title') ? 'title' : 'body';
    return { slide: slideNow().id, part, at: box.selectionStart, text: slideNow()[part] || '' };
  }
  // The cursor in the text box being typed in, told by the box itself.
  let cursorHere = null;
  const cursorNow = () => cursorHere?.() || partCursor(document.activeElement) || cursorKept;
  // The look waiting at the cursor, and where it waits.
  let waiting = null;
  const sameSpot = (one, two) =>
    Boolean(one && two) && one.slide === two.slide && one.part === two.part && one.id === two.id && one.at === two.at && one.text === two.text;
  // The look goes once the cursor goes somewhere else, or words are chosen.
  document.addEventListener(
    'selectionchange',
    () => {
      if (!waiting) return;
      const here = cursorHere?.() || partCursor(document.activeElement);
      if (here ? !sameSpot(here, waiting) : wordsHere?.() || partWords(document.activeElement)) waiting = null;
    },
    true
  );
  // The box the cursor is in, with its words and their looks.
  function boxAt(spot) {
    if (spot.part) return spot.slide === slideNow().id ? partBox(spot.part) : null;
    const item = slideNow().objects.find(object => object.id === spot.id);
    return item?.type === 'text' ? { ...item, text: spot.text, runs: spot.runs ?? item.runs } : null;
  }
  // The look at the cursor for the ribbon: the word it is in, or the word before it, with the look waiting there.
  function lookAtCursor(spot) {
    const box = boxAt(spot);
    if (!box || box.text !== spot.text) return null;
    const word = runStyle.wordAround(spot.text, spot.at);
    const [from, to] = word ? [word.start, word.end] : spot.at > 0 ? [spot.at - 1, spot.at] : [0, 1];
    const looks = runStyle.looksIn(box, box.runs, from, to);
    const extra = !word && sameSpot(spot, waiting) ? waiting.changes : {};
    const shown = Object.fromEntries(Object.entries(extra).filter(([, value]) => value !== null));
    return { look: { ...looks[0], ...shown }, allOn: name => (name in extra ? Boolean(extra[name]) : looks.every(look => look[name])) };
  }
  // Puts the cursor back where it was, after the ribbon was used.
  function cursorBack(spot) {
    if (spot.part) {
      const again = document.querySelector(`.deck-canvas .slide-${spot.part}`);
      again?.focus({ preventScroll: true });
      again?.setSelectionRange(spot.at, spot.at);
      return;
    }
    finishEditing();
    startEditing(spot.id);
    chooseWords?.(spot.at, spot.at);
  }
  // A look picked with the cursor and no words chosen. Answers false when the cursor is in no box,
  // so the change is for the whole box or slide as before.
  function styleAtCursor(changes) {
    const spot = cursorNow();
    cursorKept = null;
    if (!spot || !boxAt(spot)) return false;
    const word = runStyle.wordAround(spot.text, spot.at);
    if (word) {
      if (!styleRange({ ...spot, start: word.start, end: word.end }, changes)) return false;
    } else {
      const { runs: _runs, ...place } = spot;
      waiting = { ...place, changes: { ...(sameSpot(spot, waiting) ? waiting.changes : {}), ...changes } };
    }
    cursorBack(spot);
    renderToolbar();
    return true;
  }
  // Words typed in the title or text take the look waiting where they were typed.
  function lookForTyped(part, before, after) {
    if (!waiting?.part || waiting.part !== part || waiting.slide !== slideNow().id || waiting.text !== before) return;
    const { at, changes } = waiting;
    waiting = null;
    const added = runStyle.typedAt(before, after, at);
    if (!added) return;
    const box = partBox(part);
    const runs = runStyle.applyRunStyle(box, box.runs, at, at + added, changes);
    runStyle.setTextStyle(slideNow(), part, { runs: runs ?? null });
  }
  // The ribbon shows the look of the words chosen in the title or text.
  let partShown = 'null';
  document.addEventListener(
    'selectionchange',
    () => {
      if (!document.activeElement?.matches?.(PART_BOX)) return;
      const look = JSON.stringify(chosenWords()?.look ?? null);
      if (look === partShown) return;
      partShown = look;
      renderToolbar();
    },
    true
  );
  // The look of the first chosen word, for the ribbon, and whether every chosen word has a look switched on.
  function chosenWords() {
    const at = wordsChosen();
    if (!at) {
      const spot = cursorNow();
      return spot ? lookAtCursor(spot) : null;
    }
    if (at.part) {
      const box = partBox(at.part);
      if (box.text !== at.text) return null;
      const looks = runStyle.looksIn(box, box.runs, at.start, at.end);
      return { look: looks[0], allOn: name => looks.every(look => look[name]) };
    }
    const item = at && slideNow().objects.find(object => object.id === at.id);
    if (item?.type !== 'text') return null;
    const looks = runStyle.looksIn({ ...item, text: at.text }, at.runs, at.start, at.end);
    return { look: looks[0], allOn: name => looks.every(look => look[name]) };
  }
  // Gives only the chosen words of the title or text the changes, and chooses them again.
  function stylePartWords(at, changes) {
    const box = partBox(at.part);
    if (box.text !== at.text) return false;
    const runs = runStyle.applyRunStyle(box, box.runs, at.start, at.end, changes);
    runStyle.setTextStyle(slideNow(), at.part, { runs: runs ?? null });
    persist();
    renderSlides();
    const again = document.querySelector(`.deck-canvas .slide-${at.part}`);
    again?.focus({ preventScroll: true });
    again?.setSelectionRange(at.start, at.end);
    renderToolbar();
    return true;
  }
  // Gives only the chosen words the changes, as PowerPoint does, and chooses them again so more changes can follow.
  // Answers false when no words are chosen, so the change is for the whole box or slide as before.
  function styleWords(changes) {
    const at = wordsChosen();
    if (!at) return styleAtCursor(changes);
    chosen = null;
    cursorKept = null;
    waiting = null;
    return styleRange(at, changes);
  }
  // Gives the words from start to end of a box the changes.
  function styleRange(at, changes) {
    if (at.part) return stylePartWords(at, changes);
    // What was typed is kept first, so the words and their places match.
    finishEditing();
    const item = slideNow().objects.find(object => object.id === at.id);
    if (item?.type !== 'text') return false;
    const runs = runStyle.applyRunStyle(item, item.runs, at.start, at.end, changes);
    if (JSON.stringify(runs) !== JSON.stringify(item.runs)) updateSelectedSlideShape(item.id, { runs });
    startEditing(item.id);
    chooseWords?.(at.start, at.end);
    renderToolbar();
    return true;
  }
  function removeEmpty(id) {
    slideObjectsService.deleteSlideObject(slideNow(), id);
    choose(null);
    persist();
    renderSlides();
    renderToolbar();
  }
  function startEditing(id, cellAt = 0) {
    finishEditing();
    const item = slideNow().objects.find(object => object.id === id);
    if (item?.type === 'wordart' || item?.type === 'equation') {
      window.BrightdeskDeckWords.edit(item);
      return;
    }
    if (item?.type === 'chart' || item?.type === 'diagram') {
      if (item.type === 'chart') chartDialog(item);
      else window.BrightdeskDeckDiagrams.openDialog(item);
      return;
    }
    const group = item && placeOf(id);
    if (!group || !['text', 'table', 'form', 'drawn'].includes(item.type) || item.open) return;
    const isForm = ['form', 'drawn'].includes(item.type);
    const isText = item.type !== 'table';
    // The handles wait until the typing is finished.
    [...group.children].slice(1).forEach(part => part.remove());
    const whole = group.querySelector(isForm ? '.slide-form-text' : isText ? '.slide-text-box' : 'table');
    const places = isText ? [whole] : [...group.querySelectorAll('td')];
    const textStyle = window.BrightdeskSlideTextStyle;
    // Words with looks of their own keep them while they are typed.
    const hasRuns = !isForm && Array.isArray(item.runs);
    // The looks of the words as they are typed. A look waiting at the cursor can give the box looks of its own.
    let liveRuns = hasRuns ? item.runs : undefined;
    if (isText) {
      if (hasRuns) textStyle.fillRuns(whole, item, item.text, item.runs);
      else whole.textContent = item.text;
      whole.style.outline = '1px dashed #9a9aa5';
    }
    // The looks of the typed words, read from the box. If the box holds anything unexpected,
    // the words are kept with one look rather than risk mixing them up.
    const typedRuns = text => {
      if (!liveRuns) return undefined;
      const found = textStyle.readRuns(whole, liveRuns);
      if (!found) return undefined;
      const all = found.map(run => run.text).join('');
      // The box may end with a line break of its own, as the words read from it do not.
      if (all !== text && all === `${text}\n`) {
        const last = found.findLast(run => run.text);
        last.text = last.text.slice(0, -1);
      }
      return textStyle.tidyRuns(text, found, item);
    };
    // The words chosen in a text box, with the words and their looks as they are now.
    const isBox = item.type === 'text';
    const chosenHere = () => {
      if (!isBox || editing !== commit || !getSelection().rangeCount) return null;
      const at = textStyle.wordsAt(whole, getSelection().getRangeAt(0));
      if (!at) return null;
      const text = wordsIn(whole);
      return { id, ...at, text, runs: typedRuns(text) };
    };
    // The cursor in a text box, when no words are chosen.
    const cursorOfHere = () => {
      if (!isBox || editing !== commit || !getSelection().rangeCount) return null;
      const at = textStyle.cursorAt(whole, getSelection().getRangeAt(0));
      if (at === null) return null;
      const text = wordsIn(whole);
      return { id, at, text, runs: typedRuns(text) };
    };
    // Words typed where a look waits take it. The box is drawn again with them and the cursor goes after them.
    let lastWords = isText ? wordsIn(whole) : '';
    const lookTyped = () => {
      const now = wordsIn(whole);
      const before = lastWords;
      lastWords = now;
      if (!isBox || !waiting || waiting.id !== id || waiting.text !== before) return;
      const { at, changes } = waiting;
      waiting = null;
      const added = textStyle.typedAt(before, now, at);
      if (!added) return;
      const runs = textStyle.applyRunStyle({ ...item, text: now }, typedRuns(now), at, at + added, changes);
      liveRuns = runs;
      if (runs) textStyle.fillRuns(whole, item, now, runs);
      else whole.textContent = now;
      const place = textStyle.placeIn(whole, at + added);
      const range = document.createRange();
      range.setStart(place.node, place.offset);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
    };
    if (isBox) {
      whole.addEventListener('input', event => {
        if (!event.isComposing) lookTyped();
      });
      whole.addEventListener('compositionend', lookTyped);
    }
    places.forEach(place => {
      place.contentEditable = 'plaintext-only';
      place.setAttribute('role', 'textbox');
      place.setAttribute('aria-label', item.label || content.nameOf(item.type));
      place.lang = state.proofingLanguage;
    });
    const focusOn = index => {
      places[index].focus({ preventScroll: true });
      const range = document.createRange();
      range.selectNodeContents(places[index]);
      if (isText) range.collapse(false);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
    };
    const readTable = () => [...whole.rows].map(row => [...row.cells].map(wordsIn));
    const commit = () => {
      if (!isText) {
        const cells = readTable();
        if (JSON.stringify(cells) !== JSON.stringify(item.cells)) updateSelectedSlideShape(id, { cells });
        else renderSlides();
        return;
      }
      const text = wordsIn(whole);
      if (isForm) {
        if (text !== item.text) updateSelectedSlideShape(id, { text: text.slice(0, 2000) });
        else renderSlides();
        return;
      }
      // An empty text box goes away by itself.
      if (!text.trim()) {
        removeEmpty(id);
        return;
      }
      const runs = typedRuns(text);
      whole.style.height = 'auto';
      const height = Math.max(24, Math.min(720 - item.y, Math.max(item.height, Math.ceil(whole.scrollHeight) + 2)));
      if (text !== item.text || height !== item.height || JSON.stringify(runs) !== JSON.stringify(item.runs)) updateSelectedSlideShape(id, { text, height, runs });
      else renderSlides();
    };
    editing = commit;
    if (isBox) {
      wordsHere = chosenHere;
      cursorHere = cursorOfHere;
      chooseWords = (start, end) => {
        const [from, to] = [textStyle.placeIn(whole, start), textStyle.placeIn(whole, end)];
        const range = document.createRange();
        range.setStart(from.node, from.offset);
        range.setEnd(to.node, to.offset);
        getSelection().removeAllRanges();
        getSelection().addRange(range);
      };
      // The ribbon shows the look of the chosen words.
      let shown = 'null';
      const follow = () => {
        if (editing !== commit) {
          document.removeEventListener('selectionchange', follow);
          return;
        }
        const look = JSON.stringify(chosenWords()?.look ?? null);
        if (look === shown) return;
        shown = look;
        renderToolbar();
      };
      document.addEventListener('selectionchange', follow);
    }
    whole.addEventListener('focusout', event => {
      if (editing !== commit || whole.contains(event.relatedTarget)) return;
      // A list or menu of the ribbon keeps the chosen words for what is picked in it.
      const toRibbon = event.relatedTarget?.closest?.(RIBBON);
      chosen = toRibbon ? chosenHere() : null;
      cursorKept = toRibbon && !chosen ? cursorOfHere() : null;
      finishEditing();
    });
    whole.addEventListener('pointerdown', event => event.stopPropagation());
    whole.addEventListener('keydown', event => {
      event.stopPropagation();
      if (event.key === 'Escape') {
        event.preventDefault();
        finishEditing();
        return;
      }
      const shortcut = isText && runStyle.shortcutLook(event);
      if (shortcut) {
        event.preventDefault();
        const words = chosenWords();
        if (words) styleWords({ [shortcut]: !words.allOn(shortcut) });
        return;
      }
      if (event.key !== 'Tab' || isText) return;
      event.preventDefault();
      const next = places.indexOf(event.target) + (event.shiftKey ? -1 : 1);
      if (places[next]) focusOn(next);
      else if (next >= places.length && item.cells.length < content.MAX_ROWS) {
        // Tab in the last cell makes a new row, as it does in other programs.
        const cells = readTable();
        const height = Math.min(720 - item.y, (item.height / cells.length) * (cells.length + 1));
        editing = null;
        updateSelectedSlideShape(id, {
          cells: [...cells, cells[0].map(() => '')],
          height
        });
        startEditing(id, next);
      }
    });
    focusOn(Math.min(cellAt, places.length - 1));
  }

  /* ---------- pasting and dropping pictures ---------- */
  const isTyping = target => Boolean(target?.closest?.('input, textarea, select, [contenteditable]'));
  const pictureFiles = list => [...(list || [])].filter(file => file.type.startsWith('image/'));
  function listen(place) {
    document.addEventListener('paste', event => {
      const files = pictureFiles(event.clipboardData?.files);
      if (!files.length || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      void addPictures(files);
    });
    place.addEventListener('dragover', event => {
      if ([...event.dataTransfer.items].some(item => item.kind === 'file')) event.preventDefault();
    });
    place.addEventListener('drop', event => {
      if (!event.dataTransfer.files.length) return;
      event.preventDefault();
      const files = pictureFiles(event.dataTransfer.files);
      if (files.length) void addPictures(files);
      else say('Only pictures can be dropped on a slide.');
    });
  }

  /* ---------- find and replace ---------- */
  function replaceDialog() {
    const { make } = frame();
    const find = make('input', { type: 'text', required: true });
    const instead = make('input', { type: 'text' });
    const matchCase = make('input', { type: 'checkbox' });
    const wholeWord = make('input', { type: 'checkbox' });
    const tick = (input, caption) => make('label', { className: 'deck-tick' }, [input, caption]);
    frame().dialog({
      title: 'Find and replace',
      content: [
        field('Find', find),
        field('Replace with', instead),
        tick(matchCase, 'Match capital letters'),
        tick(wholeWord, 'Whole words only'),
        make('p', {
          text: 'Looks in titles, text, notes, text boxes, tables and charts on every slide.'
        })
      ],
      action: 'Replace all',
      onAction: () => {
        const count = content.replaceWords(deck().slides, find.value, instead.value, { matchCase: matchCase.checked, wholeWord: wholeWord.checked });
        if (!count) return 'Nothing matches that.';
        persist();
        renderSlides();
        say(`Replaced ${count} ${count === 1 ? 'time' : 'times'}`);
        return undefined;
      }
    });
    find.focus();
  }

  /* ---------- the ribbon for what is chosen ---------- */
  const COLOURS = [
    ['Amber', '#B24A00'],
    ['Violet', '#7C50C0'],
    ['Blue', '#2B52C0'],
    ['Green', '#1F7A4D'],
    ['Teal', '#0A665E'],
    ['Red', '#B3261E'],
    ['Navy', '#22304A'],
    ['Grey', '#5C5C66'],
    ['White', '#FFFFFF']
  ];
  const SOFT = [
    ['Soft yellow', '#FFF4CE'],
    ['Soft blue', '#DCE9FA'],
    ['Soft green', '#DDF1E4']
  ];
  const SIZES = [10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 54, 60, 72, 96];
  const set = given => {
    // A plain colour takes the place of a gradient.
    const changes = 'fill' in given && selectedSlideObject()?.gradient ? { ...given, gradient: undefined } : given;
    updateSelectedSlideShape(state.selectedSlideObjectId, changes);
    renderToolbar();
  };
  // A text box may give the change to its chosen words, and show their colour.
  function colourMenu(button, caption, key, none, change = set, item = selectedSlideObject()) {
    const choices = [...(none ? [[none, null]] : []), ...COLOURS, ...(key === 'fill' ? SOFT : [['Black', '#1F1F24']])];
    frame().menu(button, caption, [
      ...choices.map(([name, value]) => ({
        caption: name,
        swatch: value || '',
        current: item[key] === value,
        pick: () => change({ [key]: value })
      })),
      ...window.BrightdeskDeckWords.moreColours(value => change({ [key]: value }), item[key])
    ]);
  }
  function addSize(place, item, change = set) {
    frame().choice(place, {
      caption: 'Text size',
      width: 58,
      value: String(item.size),
      choices: [...new Set([...SIZES, item.size])].sort((a, b) => a - b).map(size => [String(size), String(size)]),
      pick: size => change({ size: Number(size) })
    }).dataset.fontMenu = 'size';
  }
  async function describe() {
    const item = selectedSlideObject();
    const words = await frame().ask('Describe this for people who cannot see it', item.label, { lines: 3 });
    if (words !== null) updateSelectedSlideShape(item.id, { label: words.trim().slice(0, 500) });
  }
  const addDescribe = toolbar => frame().large(frame().group(toolbar, 'Accessibility'), 'accessibility', 'Describe', () => void describe());
  const fillSlide = place => frame().large(place, 'zoomFit', 'Fill the slide', () => set({ x: 0, y: 0, width: 1280, height: 720, rotation: 0 }));

  const WEIGHTS = [0, 1, 2, 3, 4, 6, 8, 12];
  const weightMenu = (button, item) =>
    frame().menu(
      button,
      'Outline width',
      WEIGHTS.map(strokeWidth => ({
        caption: strokeWidth ? `${strokeWidth}` : 'No outline',
        current: item.strokeWidth === strokeWidth,
        pick: () => set({ strokeWidth })
      }))
    );
  const tabs = {
    form(toolbar, item) {
      const { group, stack, tool, large } = frame();
      const extras = window.BrightdeskDeckExtras;
      const isDrawn = item.type === 'drawn';
      const words = group(toolbar, 'Text');
      large(words, 'rename', 'Edit text', () => startEditing(item.id), { disabled: item.open === true });
      const font = stack(words, 'bd-rows');
      const top = stack(font, 'bd-row');
      addSize(top, item);
      const looks = stack(font, 'bd-row');
      [
        ['bold', 'B', 'Bold'],
        ['italic', 'I', 'Italic']
      ].forEach(([name, mark, caption]) =>
        tool(looks, { mark, markClass: `is-${name}`, caption, pressed: item[name], action: () => set({ [name]: !item[name] }) })
      );
      tool(looks, {
        mark: 'A',
        markClass: 'is-coloured',
        caption: 'Text colour',
        menu: true,
        action: button => colourMenu(button, 'Text colour', 'colour', 'Automatic')
      });
      const styles = group(toolbar, 'Shape styles');
      const pens = stack(styles);
      tool(pens, { icon: 'fill', caption: 'Shape fill', size: 'small', menu: true, action: button => colourMenu(button, 'Shape fill', 'fill', 'No colour') });
      tool(pens, { icon: 'rectangle', caption: 'Shape outline', size: 'small', menu: true, action: button => colourMenu(button, 'Shape outline', 'stroke') });
      tool(pens, { icon: 'lineSpacing', caption: 'Outline width', size: 'small', menu: true, action: button => weightMenu(button, item) });
      if (isDrawn) return;
      large(styles, 'star', 'Change shape', () =>
        extras.openShapes({
          title: 'Change shape',
          groups: window.BrightdeskShapeLibrary.GROUPS.filter(name => name !== 'Lines'),
          pick: form => set({ form, ...(item.label === item.form ? { label: form } : {}) })
        })
      );
    },
    drawn: (toolbar, item) => tabs.form(toolbar, item),
    connector(toolbar, item) {
      const { group, stack, tool, large } = frame();
      const kinds = group(toolbar, 'Kind of line');
      [
        [undefined, 'line', 'Straight'],
        ['elbow', 'elbow', 'Elbow'],
        ['curve', 'curve', 'Curved']
      ].forEach(([kind, icon, caption]) =>
        large(kinds, icon, caption, () => set({ kind }), { pressed: (item.kind === 'straight' ? undefined : item.kind) === kind })
      );
      const styles = stack(group(toolbar, 'Line styles'));
      tool(styles, { icon: 'fill', caption: 'Colour', size: 'small', menu: true, action: button => colourMenu(button, 'Line colour', 'stroke') });
      tool(styles, { icon: 'lineSpacing', caption: 'Width', size: 'small', menu: true, action: button => weightMenu(button, item) });
      const ends = stack(group(toolbar, 'Arrows'));
      tool(ends, {
        icon: 'backward',
        caption: 'At the start',
        size: 'small',
        pressed: item.startArrow === true,
        action: () => set({ startArrow: item.startArrow ? undefined : true })
      });
      tool(ends, { icon: 'forward', caption: 'At the end', size: 'small', pressed: item.endArrow === true, action: () => set({ endArrow: !item.endArrow }) });
    },
    picture(toolbar, item) {
      const change = frame().group(toolbar, 'Picture');
      frame().large(change, 'picture', 'Change picture', () => void replacePicture());
      frame().large(change, 'crop', 'Crop', window.BrightdeskDeckExtras.cropDialog, { hint: 'Cut off parts of the picture, or put it in a shape' });
      frame().large(change, 'cutout', 'Remove background', () => void window.BrightdeskDeckPicturesWindow.cutoutDialog(item), {
        hint: 'Take out what is behind a person or thing, on this computer'
      });
      fillSlide(change);
      addDescribe(toolbar);
    },
    video(toolbar, item) {
      window.BrightdeskDeckFilm.trimTool(toolbar, item);
      fillSlide(frame().group(toolbar, 'Video'));
      addDescribe(toolbar);
    },
    diagram(toolbar, item) {
      window.BrightdeskDeckDiagrams.diagramTab(toolbar, item, colourMenu);
      addDescribe(toolbar);
    },
    wordart(toolbar, item) {
      window.BrightdeskDeckWords.wordArtTab(toolbar, item, { colourMenu, weightMenu, addSize });
    },
    equation(toolbar, item) {
      window.BrightdeskDeckWords.equationTab(toolbar, item, { colourMenu, addSize });
      addDescribe(toolbar);
    },
    camera(toolbar, item) {
      window.BrightdeskDeckFilm.cameraTab(toolbar, item);
      fillSlide(frame().group(toolbar, 'Place'));
    },
    sound(toolbar, item) {
      window.BrightdeskDeckMedia.soundTab(toolbar, item);
      window.BrightdeskDeckFilm.trimTool(toolbar, item);
      addDescribe(toolbar);
    },
    text(toolbar, item) {
      const { group, stack, tool, large } = frame();
      // With words chosen while typing, the font tools are for those words only.
      const look = { ...item, ...chosenWords()?.look };
      const change = changes => styleWords(changes) || set(changes);
      large(group(toolbar, 'Text'), 'rename', 'Edit text', () => startEditing(item.id));
      const font = stack(group(toolbar, 'Font'), 'bd-rows');
      const top = stack(font, 'bd-row');
      addSize(top, look, change);
      tool(top, {
        mark: 'A',
        markClass: 'is-coloured',
        caption: 'Text colour',
        menu: true,
        action: button => colourMenu(button, 'Text colour', 'colour', 'Theme colour', change, look)
      });
      tool(top, {
        icon: 'fill',
        caption: 'Box colour',
        menu: true,
        action: button => colourMenu(button, 'Box colour', 'fill', 'No colour')
      });
      const looks = stack(font, 'bd-row');
      [
        ['bold', 'B', 'Bold'],
        ['italic', 'I', 'Italic'],
        ['underline', 'U', 'Underline']
      ].forEach(([name, mark, caption]) =>
        tool(looks, {
          mark,
          markClass: `is-${name}`,
          caption,
          pressed: look[name],
          // Chosen words are switched on unless every one of them is on already.
          action: () => {
            const words = chosenWords();
            change({ [name]: words ? !words.allOn(name) : !item[name] });
          }
        })
      );
      const paragraph = stack(group(toolbar, 'Paragraph'), 'bd-rows');
      const lists = stack(paragraph, 'bd-row');
      [
        ['bullet', 'bullets', 'Bullets'],
        ['number', 'numbering', 'Numbering']
      ].forEach(([list, icon, caption]) =>
        tool(lists, {
          icon,
          caption,
          pressed: item.list === list,
          action: () => set({ list: item.list === list ? null : list })
        })
      );
      const sides = stack(paragraph, 'bd-row');
      [
        ['left', 'alignLeft', 'Align left'],
        ['center', 'alignCentre', 'Centre'],
        ['right', 'alignRight', 'Align right']
      ].forEach(([align, icon, caption]) =>
        tool(sides, {
          icon,
          caption,
          pressed: item.align === align,
          action: () => set({ align })
        })
      );
    },
    table(toolbar, item) {
      const { group, stack, tool, large } = frame();
      large(group(toolbar, 'Text'), 'rename', 'Edit cells', () => startEditing(item.id));
      const change = (way, kind, at) => () => {
        const cells = content.changeLines(item.cells, way, kind, at);
        const height = Math.max(24, Math.min(720 - item.y, (item.height / item.cells.length) * cells.length));
        set({ cells, height });
      };
      const lines = group(toolbar, 'Rows and columns');
      const [rows, columns] = [item.cells.length, item.cells[0].length];
      large(lines, 'rowAdd', 'Add row', change('insert', 'row', rows), {
        disabled: rows >= content.MAX_ROWS
      });
      large(lines, 'columnAdd', 'Add column', change('insert', 'column', columns), { disabled: columns >= content.MAX_COLUMNS });
      const less = stack(lines);
      tool(less, {
        icon: 'trash',
        caption: 'Delete last row',
        size: 'small',
        disabled: rows < 2,
        action: change('delete', 'row', rows - 1)
      });
      tool(less, {
        icon: 'trash',
        caption: 'Delete last column',
        size: 'small',
        disabled: columns < 2,
        action: change('delete', 'column', columns - 1)
      });
      const style = group(toolbar, 'Table style');
      large(style, 'table', 'Header row', () => set({ header: !item.header }), {
        pressed: item.header
      });
      large(style, 'fill', 'Colour', button => colourMenu(button, 'Table colour', 'accent'), { menu: true });
      addSize(style, item);
    },
    chart(toolbar, item) {
      const { group, large, menu } = frame();
      const data = group(toolbar, 'Chart');
      large(data, 'table', 'Edit data', () => chartDialog(item));
      const kinds = button =>
        menu(
          button,
          'Kind of chart',
          charts.TYPES.map(([kind, caption]) => ({
            caption,
            current: item.kind === kind,
            pick: () => set({ kind })
          }))
        );
      large(data, 'chart', 'Kind of chart', kinds, { menu: true });
      addDescribe(toolbar);
    }
  };

  const NAMES = {
    picture: 'Picture Format',
    video: 'Video Format',
    sound: 'Sound Format',
    camera: 'Camera',
    text: 'Text Box',
    table: 'Table Design',
    chart: 'Chart Design',
    diagram: 'Diagram Design',
    wordart: 'WordArt',
    equation: 'Equation',
    connector: 'Line Format'
  };

  function addInsertTools(toolbar) {
    const { group, large } = frame();
    large(group(toolbar, 'Tables'), 'table', 'Table', tableDialog);
    const images = group(toolbar, 'Images');
    large(
      images,
      'picture',
      'Pictures',
      button =>
        frame().menu(button, 'Pictures', [
          { caption: 'From this computer…', pick: () => void insertPictures() },
          { caption: 'Photo album…', pick: () => window.BrightdeskDeckPicturesWindow.albumDialog() }
        ]),
      { menu: true }
    );
    const drawn = group(toolbar, 'Charts and diagrams');
    large(drawn, 'chart', 'Chart', () => chartDialog(null));
    large(drawn, 'groupItems', 'Diagram', () => window.BrightdeskDeckDiagrams.openDialog(null), {
      hint: 'Steps, cycles, organisation charts and more, made from a list'
    });
    const words = group(toolbar, 'Text');
    large(words, 'textBox', 'Text box', insertTextBox);
    window.BrightdeskDeckWords.addInsertTools(words, images);
    const linked = group(toolbar, 'Links');
    window.BrightdeskDeckZoom.addInsertTool(linked);
    window.BrightdeskDeckExtras.addLinkTool(linked);
    large(group(toolbar, 'Comments'), 'comment', 'Comment', window.BrightdeskDeckExtras.startComment);
    const media = group(toolbar, 'Media');
    large(
      media,
      'play',
      'Video',
      button =>
        frame().menu(button, 'Video', [
          { caption: 'Video from this computer…', pick: () => void insertVideo() },
          { caption: 'Record the screen…', pick: () => void window.BrightdeskDeckFilm.recordScreen() }
        ]),
      { menu: true }
    );
    large(
      media,
      'speak',
      'Sound',
      button =>
        frame().menu(button, 'Sound', [
          { caption: 'Sound from this computer…', pick: () => void window.BrightdeskDeckMedia.insertSound() },
          { caption: 'Record a sound…', pick: () => void window.BrightdeskDeckMedia.recordSound() }
        ]),
      { menu: true }
    );
    large(media, 'camera', 'Camera', () => void put('camera'), { hint: 'Shows your camera on this slide while you present' });
  }

  window.BrightdeskDeckTools = Object.freeze({
    begin,
    pictureAt: id => pictures?.get(id),
    listen,
    collect,
    takePictures,
    tabs,
    readPicture,
    tabName: item => NAMES[item?.type] || 'Shape Format',
    addInsertTools,
    addPictures,
    addVideo,
    put,
    pickFiles,
    // Puts the data of a sound away and answers with its name.
    keepData: async data => {
      if (!hasRoom(data)) throw new Error(FULL);
      return pictures.add(data);
    },
    pickPicture: async () => {
      const [file] = await pickFiles(PICTURE_FILES);
      return file ? (await readPicture(file)).id : null;
    },
    startEditing,
    finishEditing,
    chosenWords,
    // Whether words are chosen (not only the cursor placed) in the title, text or a text box.
    hasChosenWords: () => {
      const at = wordsChosen();
      return Boolean(at && at.end > at.start);
    },
    styleWords,
    lookForTyped,
    replaceDialog,
    isTyping
  });
})();

// Pictures, text boxes, tables, charts and videos on a slide: what each one may hold.
((root, factory) => {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(
    isNode ? require('./sheet-charts.js') : root.BrightdeskSheetCharts,
    isNode ? require('./shape-library.js') : root.BrightdeskShapeLibrary,
    isNode ? require('./slide-diagrams.js') : root.BrightdeskSlideDiagrams,
    isNode ? require('./slide-outlines.js') : root.BrightdeskSlideOutlines,
    isNode ? require('./slide-looks.js') : root.BrightdeskSlideLooks,
    isNode ? require('./slide-word-art.js') : root.BrightdeskSlideWordArt,
    isNode ? require('./equations.js') : root.BrightdeskEquations
  );
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskSlideContent = api;
})(typeof window === 'undefined' ? globalThis : window, (charts, shapes, diagrams, outlines, looks, wordArt, equations) => {
  'use strict';

  const MAX_ROWS = 60;
  const MAX_COLUMNS = 20;
  const MAX_PICTURE_TEXT = 36 * 1024 * 1024;
  const PICTURE_ID = /^pic-[0-9a-f]{32}$/;
  const PICTURE_DATA = /^data:(?:image\/(?:png|jpeg|gif)|video\/(?:mp4|webm)|audio\/(?:mpeg|mp4|wav|ogg|webm));base64,[A-Za-z0-9+/]/;
  const isColour = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
  const isMaybeColour = value => value === null || isColour(value);
  const isSwitch = value => typeof value === 'boolean';
  // Seconds left out at the start or the end of a sound or video.
  const isSeconds = value => typeof value === 'number' && value >= 0 && value <= 86400;
  const isPicture = value => typeof value === 'string' && PICTURE_ID.test(value);
  const isFont = value => typeof value === 'string' && /^[\p{L}\p{N}][\p{L}\p{N} .&+_-]{0,79}$/u.test(value);
  const isSize = value => typeof value === 'number' && Number.isInteger(value * 2) && value >= 8 && value <= 120;
  const isWords = most => value => typeof value === 'string' && value.length <= most;
  const isCells = value =>
    Array.isArray(value) &&
    value.length >= 1 &&
    value.length <= MAX_ROWS &&
    value.every(row => Array.isArray(row) && row.length >= 1 && row.length <= MAX_COLUMNS && row.length === value[0].length && row.every(isWords(2000)));

  // How much of each side of a picture is cut away.
  const isCrop = value =>
    value !== null &&
    typeof value === 'object' &&
    Object.keys(value).length === 4 &&
    ['left', 'top', 'right', 'bottom'].every(side => typeof value[side] === 'number' && value[side] >= 0 && value[side] < 1) &&
    value.left + value.right <= 0.98 &&
    value.top + value.bottom <= 0.98;
  const isForm = value => typeof value === 'string' && shapes.has(value);
  // Words in a text box with a look of their own. A part that is left out looks like the box.
  const MAX_RUNS = 500;
  const RUN_RULES = { font: isFont, size: isSize, bold: isSwitch, italic: isSwitch, underline: isSwitch, colour: isMaybeColour };
  const isRun = run =>
    run !== null &&
    typeof run === 'object' &&
    !Array.isArray(run) &&
    typeof run.text === 'string' &&
    run.text.length > 0 &&
    Object.entries(run).every(([field, value]) => field === 'text' || (Object.hasOwn(RUN_RULES, field) && RUN_RULES[field](value)));
  const isRuns = value => Array.isArray(value) && value.length >= 1 && value.length <= MAX_RUNS && value.every(isRun);

  const SHAPE_RULES = {
    fill: isMaybeColour,
    stroke: isColour,
    strokeWidth: value => typeof value === 'number' && value >= 0 && value <= 24,
    text: isWords(2000),
    size: isSize,
    bold: isSwitch,
    italic: isSwitch,
    colour: isMaybeColour,
    font: isFont,
    gradient: looks.RULES.gradient,
    clear: looks.RULES.clear
  };
  const KINDS = {
    form: {
      name: 'Shape',
      size: [280, 180],
      start: { fill: '#F4C25D', stroke: '#39366E', strokeWidth: 3, text: '', size: 18, bold: false, italic: false, colour: null },
      rules: { form: isForm, ...SHAPE_RULES }
    },
    // An outline of its own: drawn by hand, or made by merging shapes. An open one is only a line.
    drawn: {
      name: 'Drawing',
      size: [280, 180],
      start: { open: false, fill: null, stroke: '#39366E', strokeWidth: 3, text: '', size: 18, bold: false, italic: false, colour: null },
      rules: { way: outlines.isWay, open: isSwitch, ...SHAPE_RULES }
    },
    picture: {
      name: 'Picture',
      size: [480, 320],
      start: {},
      rules: { picture: isPicture, crop: isCrop, mask: isForm }
    },
    video: {
      name: 'Video',
      size: [640, 360],
      start: {},
      rules: { video: isPicture, poster: isPicture, skip: isSeconds, cut: isSeconds }
    },
    sound: {
      name: 'Sound',
      size: [90, 90],
      // auto: starts with its slide. across: goes on over the next slides. hide: no loudspeaker in the show.
      start: { auto: true, loop: false, across: false, hide: false },
      rules: { sound: isPicture, auto: isSwitch, loop: isSwitch, across: isSwitch, hide: isSwitch, skip: isSeconds, cut: isSeconds }
    },
    // The live camera. Only the show opens it, and nothing of it is kept.
    camera: {
      name: 'Camera',
      size: [300, 300],
      start: { mask: 'Oval', mirror: true },
      rules: { mask: isForm, mirror: isSwitch }
    },
    text: {
      name: 'Text box',
      size: [420, 90],
      start: {
        text: '',
        size: 18,
        bold: false,
        italic: false,
        underline: false,
        colour: null,
        fill: null,
        align: 'left',
        list: null
      },
      rules: {
        text: isWords(20000),
        size: isSize,
        bold: isSwitch,
        italic: isSwitch,
        underline: isSwitch,
        colour: isMaybeColour,
        fill: isMaybeColour,
        align: value => ['left', 'center', 'right'].includes(value),
        list: value => [null, 'bullet', 'number'].includes(value),
        // Only a text box whose font differs from its slide has one.
        font: isFont,
        runs: isRuns
      }
    },
    wordart: {
      name: 'WordArt',
      size: [700, 180],
      start: { text: '', size: 60, bold: true, italic: false, fill: '#B24A00', stroke: '#1F1F24', strokeWidth: 0, bend: 'none' },
      rules: { ...SHAPE_RULES, size: value => typeof value === 'number' && value >= 8 && value <= 200, bend: wordArt.isBend }
    },
    equation: {
      name: 'Equation',
      size: [560, 150],
      start: { size: 32, colour: null },
      rules: { words: equations.isGood, size: isSize, colour: isMaybeColour }
    },
    table: {
      name: 'Table',
      size: [760, 200],
      start: {
        cells: [
          ['', '', ''],
          ['', '', ''],
          ['', '', '']
        ],
        header: true,
        accent: '#B24A00',
        size: 16
      },
      rules: {
        cells: isCells,
        header: isSwitch,
        accent: isColour,
        size: isSize
      }
    },
    diagram: {
      name: 'Diagram',
      size: [900, 420],
      start: { kind: 'process', text: diagrams.startOf('process'), accent: '#B24A00', colours: 'one' },
      rules: { kind: diagrams.has, text: diagrams.check, accent: isColour, colours: value => ['one', 'many'].includes(value) }
    },
    chart: {
      name: 'Chart',
      size: [680, 400],
      start: {
        kind: 'column',
        title: '',
        cells: [
          ['', 'Series 1', 'Series 2', 'Series 3'],
          ['Category 1', '4.3', '2.4', '2'],
          ['Category 2', '2.5', '4.4', '2'],
          ['Category 3', '3.5', '1.8', '3'],
          ['Category 4', '4.5', '2.8', '5']
        ]
      },
      rules: {
        kind: value => charts.TYPES.some(([id]) => id === value),
        title: isWords(200),
        cells: isCells
      }
    }
  };
  const TYPES = Object.freeze(Object.keys(KINDS));
  const isContent = type => Object.hasOwn(KINDS, type);
  const fieldsOf = type => Object.keys(KINDS[type].rules);
  const needed = { form: ['form'], drawn: ['way'], picture: ['picture'], video: ['video'], sound: ['sound'], equation: ['words'] };

  function check(object) {
    const { name, rules, start } = KINDS[object.type];
    // Runs that no longer hold the words of their box are dropped, so the words themselves are never lost.
    const { runs } = object;
    if (object.type === 'text' && Array.isArray(runs) && runs.every(run => typeof run?.text === 'string') && runs.map(run => run.text).join('') !== object.text)
      delete object.runs;
    for (const field of [...Object.keys(start), ...(needed[object.type] || [])]) {
      if (object[field] === undefined) throw new Error(`The ${name.toLowerCase()} on this slide is not complete.`);
    }
    for (const [field, isGood] of Object.entries(rules)) {
      if (object[field] !== undefined && !isGood(object[field])) throw new Error(`The ${name.toLowerCase()} on this slide is not valid: ${field}.`);
    }
  }

  // What a new one looks like, in the middle of the slide.
  function begin(type, given, offset = 0) {
    const { name, size, start } = KINDS[type];
    const width = given.width ?? size[0];
    const height = given.height ?? size[1];
    const shift = offset % 120;
    return {
      x: Math.max(0, Math.min(1280 - width, Math.round((1280 - width) / 2) + shift)),
      y: Math.max(0, Math.min(720 - height, Math.round((720 - height) / 2) + shift)),
      width,
      height,
      rotation: 0,
      label: name,
      ...JSON.parse(JSON.stringify(start)),
      ...given
    };
  }

  function changeLines(cells, change, kind, at) {
    if (kind === 'row') {
      if (change === 'delete' && cells.length === 1) throw new Error('A table needs at least one row.');
      const next = cells.map(row => [...row]);
      if (change === 'insert')
        next.splice(
          at,
          0,
          cells[0].map(() => '')
        );
      else next.splice(at, 1);
      return next;
    }
    if (change === 'delete' && cells[0].length === 1) throw new Error('A table needs at least one column.');
    return cells.map(row => (change === 'insert' ? row.toSpliced(at, 0, '') : row.toSpliced(at, 1)));
  }

  const readNumber = words => {
    const plain = words.trim().replace(/^[$£€]|[,\s]/g, '');
    if (/^-?(?:\d+\.?\d*|\.\d+)%$/.test(plain)) return Number(plain.slice(0, -1)) / 100;
    return /^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(plain) ? Number(plain) : words;
  };
  const chartRange = cells => ({
    top: 0,
    left: 0,
    bottom: cells.length - 1,
    right: cells[0].length - 1
  });
  const chartData = ({ cells }) => {
    const { categories, series } = charts.readData(chartRange(cells), (row, col) => readNumber(cells[row][col]));
    return { categories, series };
  };

  /* ---------- pictures ---------- */
  // Slides hold a short name for each picture. The pictures themselves are kept once, beside the slides.
  function checkPictures(value) {
    if (value === undefined) return {};
    const isRecord = value !== null && typeof value === 'object' && !Array.isArray(value);
    const entries = isRecord ? Object.entries(value) : [];
    const isGood = isRecord && entries.every(([id, data]) => PICTURE_ID.test(id) && typeof data === 'string' && PICTURE_DATA.test(data.slice(0, 60)));
    if (!isGood) throw new Error('This presentation holds a picture that Brightdesk cannot use.');
    if (entries.reduce((total, [, data]) => total + data.length, 0) > MAX_PICTURE_TEXT)
      throw new Error('The pictures, videos and sounds in this presentation are too large together.');
    return Object.fromEntries(entries);
  }
  const picturesOf = slides => [
    ...new Set(
      slides.flatMap(slide => [slide.voice, ...(slide.objects || []).flatMap(item => [item.picture, item.video, item.poster, item.sound])].filter(Boolean))
    )
  ];

  /* ---------- find and replace ---------- */
  function replaceWords(slides, find, put, { matchCase = false, wholeWord = false } = {}) {
    if (!find) return 0;
    const exact = find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(wholeWord ? `(?<![\\p{L}\\p{N}_])${exact}(?![\\p{L}\\p{N}_])` : exact, matchCase ? 'gu' : 'giu');
    let count = 0;
    const swap = words =>
      words.replace(pattern, () => {
        count += 1;
        return put;
      });
    // Words of a box with different looks keep their looks. New words take the look of the first word they
    // replace, as in PowerPoint, so the runs always hold the box's words.
    const swapRuns = item => {
      const starts = [];
      let at = 0;
      for (const run of item.runs) {
        starts.push(at);
        at += run.text.length;
      }
      const lookAt = place => {
        let index = item.runs.length - 1;
        while (index > 0 && starts[index] > place) index -= 1;
        return index;
      };
      const pieces = [];
      const add = (words, index) => {
        if (!words) return;
        const last = pieces[pieces.length - 1];
        if (last && last.index === index) last.text += words;
        else pieces.push({ index, text: words });
      };
      const copy = (from, to) => {
        for (let place = from; place < to; ) {
          const index = lookAt(place);
          const end = Math.min(to, starts[index] + item.runs[index].text.length);
          add(item.text.slice(place, end), index);
          place = end;
        }
      };
      let done = 0;
      for (const match of item.text.matchAll(pattern)) {
        copy(done, match.index);
        count += 1;
        add(put, lookAt(match.index));
        done = match.index + match[0].length;
      }
      copy(done, item.text.length);
      item.runs = pieces.map(piece => ({ ...item.runs[piece.index], text: piece.text }));
      item.text = item.runs.map(run => run.text).join('');
    };
    for (const slide of slides) {
      for (const part of ['title', 'body', 'notes']) {
        if (!slide[part]) continue;
        const style = slide.textStyle?.[part];
        const runs = style?.runs;
        if (Array.isArray(runs) && runs.map(run => run.text).join('') === slide[part]) {
          // The title and body keep their word looks the same way a text box does.
          const words = { text: slide[part], runs };
          swapRuns(words);
          slide[part] = words.text;
          style.runs = words.runs;
          continue;
        }
        const before = slide[part];
        slide[part] = swap(slide[part]);
        // Looks that did not hold these words cannot be kept, so the part goes back to one look.
        if (style && 'runs' in style && slide[part] !== before) delete style.runs;
      }
      for (const item of slide.objects || []) {
        if (item.text && Array.isArray(item.runs) && item.runs.map(run => run.text).join('') === item.text) swapRuns(item);
        else if (item.text) {
          const before = item.text;
          item.text = swap(item.text);
          // Runs that did not hold the box's words cannot be kept, so the box goes back to one look.
          if (item.text !== before) delete item.runs;
        }
        if (item.type === 'chart' && item.title) item.title = swap(item.title);
        if (item.cells) item.cells = item.cells.map(row => row.map(swap));
      }
    }
    return count;
  }
  const wordsOf = item => {
    if (['text', 'form', 'drawn', 'diagram', 'wordart'].includes(item.type)) return item.text;
    if (item.type === 'equation') return item.words;
    if (item.cells) return [item.title, ...item.cells.map(row => row.join('\t'))].filter(Boolean).join('\n');
    return '';
  };

  return Object.freeze({
    TYPES,
    MAX_ROWS,
    MAX_COLUMNS,
    MAX_PICTURE_TEXT,
    MAX_RUNS,
    PICTURE_ID,
    nameOf: type => KINDS[type].name,
    isContent,
    fieldsOf,
    check,
    begin,
    changeLines,
    chartData,
    checkPictures,
    picturesOf,
    replaceWords,
    wordsOf
  });
});

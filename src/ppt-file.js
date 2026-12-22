// Opens PowerPoint files from 1997 to 2003 (.ppt and .pps): words, looks, shapes, lines, drawings, pictures and notes.
'use strict';

const { openOldOfficeFile } = require('./old-office-file.js');
const { formOfPreset } = require('./deck-pptx-extras.js');
const { nameOf } = require('./deck-pptx.js');
const outlines = require('./slide-outlines.js');
const slideObjects = require('./slide-objects-service.js');
const slidesService = require('./slides-service.js');
const slideTypography = require('./slide-typography.js');
const textStyle = require('./slide-text-style.js');

const TYPES = {
  document: 0x03e8,
  documentAtom: 0x03e9,
  slide: 0x03ee,
  slideAtom: 0x03ef,
  notes: 0x03f0,
  environment: 0x03f2,
  slidePersist: 0x03f3,
  fonts: 0x07d5,
  colours: 0x07f0,
  drawingGroup: 0x040b,
  drawing: 0x040c,
  placeholder: 0x0bc3,
  textRef: 0x0f9e,
  textHeader: 0x0f9f,
  textChars: 0x0fa0,
  textStyle: 0x0fa1,
  textBytes: 0x0fa8,
  font: 0x0fb7,
  slideList: 0x0ff0,
  userEdit: 0x0ff5,
  persist: 0x1772
};
const ART = {
  store: 0xf001,
  group: 0xf003,
  shape: 0xf004,
  picture: 0xf007,
  groupBox: 0xf009,
  about: 0xf00a,
  looks: 0xf00b,
  words: 0xf00d,
  child: 0xf00f,
  place: 0xf010,
  data: 0xf011,
  moreLooks: 0xf122
};
// The numbers of the shapes, with PowerPoint's later names for them.
const PRESETS = Object.fromEntries(
  '1=rect;2=roundRect;3=ellipse;4=diamond;5=triangle;6=rtTriangle;7=parallelogram;8=trapezoid;9=hexagon;10=octagon;11=plus;12=star5;13=rightArrow;15=homePlate;16=cube;21=plaque;22=can;23=donut;53=ribbon;54=ribbon2;55=chevron;56=pentagon;57=noSmoking;58=star8;59=star16;60=star32;61=wedgeRectCallout;62=wedgeRoundRectCallout;63=wedgeEllipseCallout;64=wave;65=foldedCorner;66=leftArrow;67=downArrow;68=upArrow;69=leftRightArrow;70=upDownArrow;71=irregularSeal1;72=irregularSeal2;73=lightningBolt;74=heart;76=quadArrow;77=leftArrowCallout;78=rightArrowCallout;79=upArrowCallout;80=downArrowCallout;81=leftRightArrowCallout;84=bevel;85=leftBracket;86=rightBracket;87=leftBrace;88=rightBrace;89=leftUpArrow;90=bentUpArrow;91=bentArrow;92=star24;93=stripedRightArrow;94=notchedRightArrow;95=blockArc;96=smileyFace;97=verticalScroll;98=horizontalScroll;99=circularArrow;101=uturnArrow;102=curvedRightArrow;103=curvedLeftArrow;104=curvedUpArrow;105=curvedDownArrow;106=cloudCallout;107=ellipseRibbon;108=ellipseRibbon2;109=flowChartProcess;110=flowChartDecision;111=flowChartInputOutput;112=flowChartPredefinedProcess;113=flowChartInternalStorage;114=flowChartDocument;115=flowChartMultidocument;116=flowChartTerminator;117=flowChartPreparation;118=flowChartManualInput;119=flowChartManualOperation;120=flowChartConnector;121=flowChartPunchedCard;122=flowChartPunchedTape;123=flowChartSummingJunction;124=flowChartOr;125=flowChartCollate;126=flowChartSort;127=flowChartExtract;128=flowChartMerge;130=flowChartOnlineStorage;131=flowChartMagneticTape;132=flowChartMagneticDisk;133=flowChartMagneticDrum;134=flowChartDisplay;135=flowChartDelay;176=flowChartAlternateProcess;177=flowChartOffpageConnector;182=leftRightUpArrow;183=sun;184=moon;185=bracketPair;186=bracePair;187=star4;188=doubleWave;189=actionButtonBlank;190=actionButtonHome;191=actionButtonHelp;192=actionButtonInformation;193=actionButtonForwardNext;194=actionButtonBackPrevious;195=actionButtonEnd;196=actionButtonBeginning;197=actionButtonReturn;198=actionButtonDocument;199=actionButtonSound;200=actionButtonMovie'
    .split(';')
    .map(pair => pair.split('='))
);
const isLineNumber = number => number === 20 || (number >= 32 && number <= 40);
const PICTURES = {
  0xf01d: 'image/jpeg',
  0xf02a: 'image/jpeg',
  0xf01e: 'image/png'
};
const MOST_RECORDS = 400_000;

/* ---------- records ---------- */
function* recordsIn(data, from = 0, to = data.length) {
  let at = from;
  let count = 0;
  while (at + 8 <= to) {
    count += 1;
    if (count > MOST_RECORDS) throw new Error('This presentation has too many parts to open.');
    const head = data.readUInt16LE(at);
    const size = data.readUInt32LE(at + 4);
    const start = at + 8;
    const end = Math.min(to, start + size);
    yield {
      instance: head >> 4,
      isHolder: (head & 15) === 15,
      type: data.readUInt16LE(at + 2),
      start,
      end,
      body: data.subarray(start, end)
    };
    at = start + size;
  }
}
const inside = (record, ...types) => {
  let now = record;
  for (const type of types) {
    now = now && [...recordsIn(now.body)].find(one => one.type === type);
  }
  return now;
};

/* ---------- words ---------- */
// What is said about a run of words, as far as Decks can show it.
// The look of the box is the look of its first words. Every run of words is answered too,
// with the number of letters it covers and its own look.
function readStyle(data, length, { fonts, colourOf }) {
  let at = 0;
  const take = size => {
    const value = size === 2 ? data.readUInt16LE(at) : data.readUInt32LE(at);
    at += size;
    return value;
  };
  const look = {};
  const runs = [];
  try {
    for (let seen = 0; seen < length + 1;) {
      const isFirst = seen === 0;
      seen += take(4);
      at += 2;
      const mask = take(4);
      const bullets = mask & 15 ? take(2) : 0;
      if (mask & 0x80) at += 2;
      if (mask & 0x10) at += 2;
      if (mask & 0x40) at += 2;
      if (mask & 0x20) at += 4;
      const align = mask & 0x800 ? take(2) : null;
      for (const bit of [0x1000, 0x2000, 0x4000, 0x100, 0x400, 0x8000]) if (mask & bit) at += 2;
      if (mask & 0x100000) at += take(2) * 4;
      for (const bits of [0x10000, 0xe0000, 0x200000]) if (mask & bits) at += 2;
      if (isFirst) {
        if (mask & 1 && bullets & 1) look.list = 'bullet';
        if ([0, 1, 2].includes(align)) look.align = ['left', 'center', 'right'][align];
      }
    }
    for (let seen = 0; seen < length + 1;) {
      const count = take(4);
      const mask = take(4);
      const flags = mask & 0xffff ? take(2) : 0;
      const face = mask & 0x10000 ? take(2) : null;
      for (const bit of [0x200000, 0x400000, 0x800000]) if (mask & bit) at += 2;
      const size = mask & 0x20000 ? take(2) : 0;
      const colour = mask & 0x40000 ? take(4) : null;
      if (mask & 0x80000) at += 2;
      const own = {};
      if (mask & 1) own.bold = (flags & 1) !== 0;
      if (mask & 2) own.italic = (flags & 2) !== 0;
      if (mask & 4) own.underline = (flags & 4) !== 0;
      if (size >= 1) own.size = Math.max(8, Math.min(120, size));
      const font = face !== null && slideTypography.normalizeFontFamily(fonts[face]);
      if (font) own.font = font;
      if (colour !== null) own.colour = colourOf(colour >>> 24 === 0xfe ? colour & 0xffffff : ((colour >>> 24) | 0x08000000) >>> 0);
      if (seen === 0) {
        const { underline, ...rest } = own;
        Object.assign(look, rest, underline ? { underline } : {});
      }
      runs.push({ count, look: own });
      if (!count) break;
      seen += count;
    }
  } catch {
    // A style that ends too early says as much as was read.
  }
  return { look, runs };
}

// Paragraphs end with a return, and a vertical tab is a new line in the same one.
const tidyWords = words => words.replace(/[\r\v]/g, '\n').replace(/[^\t\n\u0020-\ud7ff\ue000-\ufffd\ud800-\udfff]/g, '');
// The words cut where their look changes and tidied as the whole text is.
// Words after the last run that was read look like their box.
function cutWords(raw, runs) {
  const pieces = [];
  let from = 0;
  for (const { count, look } of runs) {
    if (from >= raw.length) break;
    pieces.push({ ...look, text: raw.slice(from, from + count) });
    from += count;
  }
  if (pieces.length && from < raw.length) pieces.push({ text: raw.slice(from) });
  for (const piece of pieces) piece.text = tidyWords(piece.text);
  // The returns at the end are left out, as they are from the words.
  for (let index = pieces.length - 1; index >= 0; index -= 1) {
    pieces[index].text = pieces[index].text.replace(/\n+$/, '');
    if (pieces[index].text) break;
  }
  return pieces.filter(piece => piece.text);
}
function readTexts(records, about) {
  const texts = [];
  let now = null;
  for (const { type, body } of records) {
    if (type === TYPES.textHeader) {
      now = {
        kind: body.length >= 4 ? body.readUInt32LE(0) : 4,
        text: '',
        look: {}
      };
      texts.push(now);
    } else if (now && type === TYPES.textChars) now.text = body.toString('utf16le');
    else if (now && type === TYPES.textBytes) now.text = body.toString('latin1');
    else if (now && type === TYPES.textStyle) ({ look: now.look, runs: now.runs } = readStyle(body, now.text.length, about));
  }
  for (const one of texts) {
    if (one.runs) one.runs = cutWords(one.text, one.runs);
    one.text = tidyWords(one.text).replace(/\n+$/, '');
  }
  return texts;
}

/* ---------- shapes ---------- */
const LISTS = new Set([0x145, 0x146, 0x151, 0x155, 0x156, 0x157, 0x197, 0x1cf]);
function readLooks(record) {
  const looks = new Map();
  if (!record) return looks;
  const { body, instance } = record;
  let extra = instance * 6;
  for (let index = 0; index < instance && index * 6 + 6 <= body.length; index += 1) {
    const id = body.readUInt16LE(index * 6);
    const value = body.readUInt32LE(index * 6 + 2);
    const isLong = (id & 0x8000) !== 0;
    let size = isLong ? value : 0;
    // The size of a list is sometimes given without the six bytes at its start.
    if (size && LISTS.has(id & 0x3fff) && extra + 6 <= body.length) {
      const each = body.readUInt16LE(extra + 4);
      if (body.readUInt16LE(extra) * (each === 0xfff0 ? 4 : each) === size) size += 6;
    }
    looks.set(id & 0x3fff, isLong ? body.subarray(extra, extra + size) : value);
    extra += size;
  }
  return looks;
}
const isSet = (value, bit, usual) => (typeof value === 'number' && value & (bit << 16) ? (value & bit) !== 0 : usual);
// The sums behind an outline, worked out only when one is asked for.
const DEGREES = 65536 * (180 / Math.PI);
const SUMS = [
  (a, b, c) => a + b - c,
  (a, b, c) => (a * b) / c,
  (a, b) => (a + b) / 2,
  a => Math.abs(a),
  (a, b) => Math.min(a, b),
  (a, b) => Math.max(a, b),
  (a, b, c) => (a > 0 ? b : c),
  (a, b, c) => Math.hypot(a, b, c),
  (a, b) => Math.atan2(b, a) * DEGREES,
  (a, b) => a * Math.sin(b / DEGREES),
  (a, b) => a * Math.cos(b / DEGREES),
  (a, b, c) => a * Math.cos(Math.atan2(c, b)),
  (a, b, c) => a * Math.sin(Math.atan2(c, b)),
  a => Math.sqrt(a),
  (a, b, c) => a + b * 65536 - c * 65536,
  (a, b, c) => c * Math.sqrt(1 - (a / b) ** 2),
  (a, b) => a * Math.tan(b / DEGREES)
];
function workOut(looks, edges) {
  const list = looks.get(0x156);
  const count = Buffer.isBuffer(list) && list.length >= 6 ? Math.min(128, list.readUInt16LE(0)) : 0;
  const answers = new Map();
  const valueOf = name => {
    if (name >= 0x140 && name <= 0x143) return edges[name - 0x140] || (name > 0x141 ? 21600 : 0);
    if (name >= 0x147 && name <= 0x14e) return looks.has(name) ? looks.get(name) | 0 : NaN;
    return name >= 0x400 && name < 0x480 ? answer(name - 0x400) : NaN;
  };
  function answer(index) {
    if (answers.has(index)) return answers.get(index);
    // A sum that needs itself has no answer.
    answers.set(index, NaN);
    const at = 6 + index * 8;
    if (index >= count || at + 8 > list.length) return NaN;
    const what = list.readUInt16LE(at);
    const values = [0, 1, 2].map(place => {
      const value = list.readUInt16LE(at + 2 + place * 2);
      return what & (0x2000 << place) ? valueOf(value) : list.readInt16LE(at + 2 + place * 2);
    });
    answers.set(index, SUMS[what & 0x1fff]?.(...values) ?? NaN);
    return answers.get(index);
  }
  return answer;
}
// An outline of its own, as points and steps.
function readOutline(looks) {
  const [points, steps] = [looks.get(0x145), looks.get(0x146)];
  if (!Buffer.isBuffer(points) || points.length < 6) return null;
  const isSmall = points.readUInt16LE(4) === 0xfff0;
  const count = points.readUInt16LE(0);
  const size = isSmall ? 4 : 8;
  if (6 + count * size > points.length) return null;
  const spots = Array.from({ length: count }, (_, index) => {
    const at = 6 + index * size;
    return isSmall ? [points.readInt16LE(at), points.readInt16LE(at + 2)] : [points.readInt32LE(at), points.readInt32LE(at + 4)];
  });
  const given = [0x140, 0x141, 0x142, 0x143].map(id => (typeof looks.get(id) === 'number' ? looks.get(id) | 0 : null));
  if (!spots.length) return null;
  // A point can also be the answer of a sum.
  const sums = workOut(looks, given);
  for (const spot of spots)
    for (const axis of [0, 1]) {
      if (spot[axis] >= -0x7fffff00 || spot[axis] < -0x80000000) continue;
      spot[axis] = sums(spot[axis] + 0x80000000);
      if (!Number.isFinite(spot[axis])) return null;
    }
  const [xs, ys] = [0, 1].map(axis => spots.map(spot => spot[axis]));
  const edge = (list, pick) => list.reduce((one, two) => pick(one, two));
  // Without edges of its own, the outline fills its box.
  const isGiven = given[2] !== null && given[3] !== null && given[2] > (given[0] || 0) && given[3] > (given[1] || 0);
  const [left, top, right, bottom] = isGiven
    ? [given[0] || 0, given[1] || 0, given[2], given[3]]
    : [edge(xs, Math.min), edge(ys, Math.min), edge(xs, Math.max), edge(ys, Math.max)];
  if (right <= left || bottom <= top) return null;
  const part = (value, low, high) => Math.round(((value - low) / (high - low)) * 100000) / 1000;
  const list = spots.map(([x, y]) => `${part(x, left, right)} ${part(y, top, bottom)}`);
  let way = '';
  let next = 0;
  const go = (letter, many) => {
    if (next + many > list.length) return;
    way += `${letter}${list.slice(next, next + many).join(' ')}`;
    next += many;
  };
  if (Buffer.isBuffer(steps) && steps.length > 6)
    for (let at = 6; at + 2 <= steps.length; at += 2) {
      const step = steps.readUInt16LE(at);
      const times = step & 0x1fff;
      if (step >> 13 === 0) for (let time = 0; time < Math.max(1, times); time += 1) go('L', 1);
      if (step >> 13 === 1) for (let time = 0; time < Math.max(1, times); time += 1) go('C', 3);
      if (step >> 13 === 2) go('M', 1);
      if (step >> 13 === 3) way += 'Z';
    }
  else way = list.map((point, index) => `${index ? 'L' : 'M'}${point}`).join('') + 'Z';
  return outlines.isWay(way) ? { way, open: !way.includes('Z') } : null;
}

function readShapes(drawing, slide) {
  const found = [];
  let skipped = 0;
  const unit = [slide.width / 1280, slide.height / 720];
  const keep = (value, most) => Math.max(0, Math.min(most, Math.round(value * 100) / 100));

  function readOne(record, fit) {
    const parts = [...recordsIn(record.body)];
    const find = type => parts.find(part => part.type === type);
    const about = find(ART.about);
    if (!about || about.body.length < 8) return;
    const flags = about.body.readUInt32LE(4);
    if (flags & 0x0c) return;
    const [own, small] = [find(ART.place)?.body, find(ART.child)?.body];
    let box = null;
    if (small?.length >= 16) box = [0, 4, 8, 12].map(at => small.readInt32LE(at));
    else if (own?.length >= 16) box = [4, 0, 8, 12].map(at => own.readInt32LE(at));
    else if (own?.length >= 8) box = [2, 0, 4, 6].map(at => own.readInt16LE(at));
    if (!box) return;
    const looks = new Map([...readLooks(find(ART.moreLooks)), ...readLooks(find(ART.looks))]);
    const turn = ((((looks.get(4) | 0) / 65536) % 360) + 360) % 360;
    let [left, top, right, bottom] = fit(box);
    // The box of something that stands on its side is written as if it lay down.
    if ((turn >= 45 && turn < 135) || (turn >= 225 && turn < 315)) {
      const [cx, cy, w, h] = [(left + right) / 2, (top + bottom) / 2, right - left, bottom - top];
      [left, top, right, bottom] = [cx - h / 2, cy - w / 2, cx + h / 2, cy + w / 2];
    }
    const number = about.instance;
    const words = find(ART.words);
    const inner = words ? [...recordsIn(words.body)] : [];
    const data = find(ART.data);
    const holder = data && [...recordsIn(data.body)].find(one => one.type === TYPES.placeholder);
    const ref = inner.find(one => one.type === TYPES.textRef);
    const stored = ref && slide.texts[ref.body.readUInt32LE(0)];
    const text = stored || readTexts(inner, slide)[0] || null;
    const line = typeof looks.get(0x1cb) === 'number' ? looks.get(0x1cb) / 9525 : 1;
    const kind = isLineNumber(number) ? 'line' : number === 75 || looks.has(0x104) ? 'picture' : 'shape';
    found.push({
      kind,
      number,
      text,
      place: holder ? holder.body[4] : 0,
      isBox: number === 202,
      flip: [(flags & 0x40) !== 0, (flags & 0x80) !== 0],
      // PowerPoint 97 fills and draws everything that does not say otherwise.
      fill: isSet(looks.get(0x1bf), 0x10, number !== 202 && !holder) ? slide.colourOf(looks.get(0x181) ?? 0x08000004) || '#FFFFFF' : null,
      stroke: slide.colourOf(looks.get(0x1c0) ?? 0x08000001) || '#000000',
      strokeWidth: isSet(looks.get(0x1ff), 0x8, number !== 202 && !holder && kind !== 'picture') ? Math.max(0.5, Math.min(24, Math.round(line * 2) / 2)) : 0,
      arrows: [0x1d0, 0x1d1].map(id => (looks.get(id) || 0) > 0),
      picture: looks.get(0x104) || 0,
      outline: PRESETS[number] || number === 202 ? null : readOutline(looks),
      art: Buffer.isBuffer(looks.get(0xc0)) ? looks.get(0xc0).toString('utf16le').replace(/\0.*$/s, '') : '',
      box: [left, top, right, bottom],
      at: {
        x: keep(left / unit[0], 1279),
        y: keep(top / unit[1], 719),
        rotation: Math.round((turn > 180 ? turn - 360 : turn) * 100) / 100
      }
    });
    const item = found.at(-1);
    item.at.width = Math.max(1, Math.min(1280 - item.at.x, Math.round(((right - left) / unit[0]) * 100) / 100));
    item.at.height = Math.max(1, Math.min(720 - item.at.y, Math.round(((bottom - top) / unit[1]) * 100) / 100));
  }
  function readGroup(record, fit, depth) {
    if (depth > 20) return;
    const parts = [...recordsIn(record.body)];
    let within = fit;
    const [first] = parts;
    if (first?.type === ART.shape) {
      const own = [...recordsIn(first.body)];
      const inner = own.find(part => part.type === ART.groupBox)?.body;
      const place = own.find(part => [ART.place, ART.child].includes(part.type));
      if (inner?.length >= 16 && place && depth) {
        const from = [0, 4, 8, 12].map(at => inner.readInt32LE(at));
        const to = fit(
          place.type === ART.child
            ? [0, 4, 8, 12].map(at => place.body.readInt32LE(at))
            : place.body.length >= 16
              ? [4, 0, 8, 12].map(at => place.body.readInt32LE(at))
              : [2, 0, 4, 6].map(at => place.body.readInt16LE(at))
        );
        const scale = [(to[2] - to[0]) / (from[2] - from[0] || 1), (to[3] - to[1]) / (from[3] - from[1] || 1)];
        within = box => box.map((value, side) => to[side % 2] + (value - from[side % 2]) * scale[side % 2]);
      }
    }
    for (const part of parts.slice(first?.type === ART.shape ? 1 : 0)) {
      if (part.type === ART.group) readGroup(part, within, depth + 1);
      else if (part.type === ART.shape) readOne(part, within);
    }
  }
  const art = drawing && [...recordsIn(drawing.body)].find(one => one.isHolder);
  for (const part of art ? recordsIn(art.body) : []) if (part.type === ART.group) readGroup(part, box => box, 0);
  return { found, skipped };
}

/* ---------- the whole file ---------- */
function openPpt(data) {
  const file = openOldOfficeFile(data);
  const main = file.stream('PowerPoint Document');
  const user = file.stream('Current User');
  if (!main || !user || user.length < 20) throw new Error('This is not a PowerPoint presentation that Brightdesk can open.');
  if (file.names.some(name => /^Encrypt/i.test(name)) || user.readUInt32LE(12) === 0xf3d1c4df)
    throw new Error('This presentation is protected with a password. Save it without one in PowerPoint first.');

  // A quick save adds only what changed at the end, so the newest place of every part counts.
  const places = new Map();
  let documentId = null;
  const edits = new Set();
  for (let at = user.readUInt32LE(16); at && !edits.has(at) && at + 36 <= main.length;) {
    edits.add(at);
    const [edit] = recordsIn(main, at);
    if (edit?.type !== TYPES.userEdit) throw new Error('This presentation is damaged, so Brightdesk cannot open it.');
    documentId ??= edit.body.readUInt32LE(16);
    const [list] = recordsIn(main, edit.body.readUInt32LE(12));
    for (let spot = 0; list?.type === TYPES.persist && spot + 4 <= list.body.length;) {
      const head = list.body.readUInt32LE(spot);
      spot += 4;
      for (let index = 0; index < head >>> 20 && spot + 4 <= list.body.length; index += 1, spot += 4) {
        const id = (head & 0xfffff) + index;
        if (!places.has(id)) places.set(id, list.body.readUInt32LE(spot));
      }
    }
    at = edit.body.readUInt32LE(8);
  }
  const partAt = id => (places.has(id) && places.get(id) < main.length ? recordsIn(main, places.get(id)).next().value : undefined);
  const whole = partAt(documentId);
  if (whole?.type !== TYPES.document) throw new Error('This presentation is damaged, so Brightdesk cannot open it.');

  const about = inside(whole, TYPES.documentAtom)?.body;
  const size = {
    width: about?.readInt32LE(0) || 5760,
    height: about?.readInt32LE(4) || 4320
  };
  const fonts = [];
  for (const { type, instance, body } of recordsIn(inside(whole, TYPES.environment, TYPES.fonts)?.body || Buffer.alloc(0)))
    if (type === TYPES.font) fonts[instance] = body.toString('utf16le', 0, 64).replace(/\0.*$/s, '');

  /* pictures */
  const store = file.stream('Pictures');
  const blips = [];
  const group = inside(whole, TYPES.drawingGroup);
  const art = group && [...recordsIn(group.body)].find(one => one.isHolder);
  for (const { type, body } of recordsIn(inside(art, ART.store)?.body || Buffer.alloc(0)))
    if (type === ART.picture) blips.push(body.length >= 36 ? { place: body.readUInt32LE(28), inner: body.subarray(36) } : null);
  const pictures = {};
  function readPicture(number) {
    const blip = blips[number - 1];
    if (!blip) return null;
    const source = blip.inner.length > 8 ? blip.inner : store?.subarray(blip.place);
    const record = source && recordsIn(source).next().value;
    const kind = PICTURES[record?.type];
    if (!kind) return null;
    // One or two fingerprints and a marker come before the picture.
    const picture = record.body.subarray((record.instance & 1 ? 32 : 16) + 1);
    const text = `data:${kind};base64,${picture.toString('base64')}`;
    const name = nameOf(text);
    pictures[name] = text;
    return name;
  }

  /* slides */
  const lists = [...recordsIn(whole.body)].filter(one => one.type === TYPES.slideList);
  const readList = instance => {
    const items = [];
    for (const record of recordsIn(lists.find(one => one.instance === instance)?.body || Buffer.alloc(0))) {
      if (record.type === TYPES.slidePersist)
        items.push({
          part: partAt(record.body.readUInt32LE(0)),
          id: record.body.readUInt32LE(12),
          records: []
        });
      else items.at(-1)?.records.push(record);
    }
    return items;
  };
  const masters = new Map(readList(1).map(item => [item.id, item.part]));
  const notes = new Map(readList(2).map(item => [item.id, item]));
  const schemeOf = part => part && [...recordsIn(part.body)].find(one => one.type === TYPES.colours && one.instance === 1)?.body;
  const aboutSlide = (item, part) => {
    const atom = inside(part, TYPES.slideAtom)?.body;
    const usesMaster = !atom || (atom.length >= 22 && (atom.readUInt16LE(20) & 2) !== 0);
    const master = atom && masters.get(atom.readUInt32LE(12));
    const scheme = (usesMaster && schemeOf(master)) || schemeOf(part) || schemeOf(master);
    const hex = (r, g, b) =>
      `#${[r, g, b]
        .map(value => value.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase()}`;
    const colourOf = value => {
      if (typeof value !== 'number') return null;
      if (value >>> 24 === 0x08) {
        const at = (value & 0xff) * 4;
        return scheme && at + 3 <= scheme.length ? hex(scheme[at], scheme[at + 1], scheme[at + 2]) : null;
      }
      return (value >>> 24) & 0xf9 ? null : hex(value & 255, (value >> 8) & 255, (value >> 16) & 255);
    };
    const made = {
      ...size,
      fonts,
      colourOf,
      notesId: atom ? atom.readUInt32LE(16) : 0,
      isOpening: atom?.readUInt32LE(0) === 0
    };
    return { ...made, texts: readTexts(item.records, made) };
  };

  const warnings = [];
  const slides = readList(0).map((item, index) => {
    const made = {
      title: '',
      body: '',
      notes: '',
      layout: 'blank',
      objects: []
    };
    if (!item.part) return made;
    const slide = aboutSlide(item, item.part);
    const { found } = readShapes(inside(item.part, TYPES.drawing), slide);
    let skipped = 0;
    const style = {};
    const wordRuns = {};
    const bodies = [];
    for (const one of found) {
      const words = one.text?.text || one.art;
      const kind = one.text?.kind;
      if (one.place && (kind === 0 || kind === 6) && !made.title) {
        made.title = words || '';
        if (kind === 6 || slide.isOpening) made.layout = 'title-slide';
        else if (made.layout === 'blank') made.layout = 'title-only';
        style.title = one.text.look;
        if (words === one.text.text) wordRuns.title = one.text.runs;
        continue;
      }
      if (one.place && [1, 5, 7, 8].includes(kind) && !bodies.length) {
        bodies.push(words || '');
        style.body = one.text.look;
        if (words === one.text.text) wordRuns.body = one.text.runs;
        continue;
      }
      if ([8, 9, 7].includes(one.place) && !words?.trim()) continue;
      try {
        if (made.objects.length >= slideObjects.MAX_SLIDE_OBJECTS) throw new Error('full');
        addThing(made, one, words, { readPicture, slide });
      } catch {
        skipped += 1;
      }
    }
    if (bodies.length) {
      [made.body] = bodies;
      if (made.layout !== 'title-slide') made.layout = 'title-and-content';
    }
    const known = slidesService.getSlideLayoutDefinition(made.layout);
    const own = {};
    for (const [part, look] of Object.entries(style)) {
      if (known[part].hidden) continue;
      const { list, ...rest } = look;
      // The colour of the words belongs to the old background, which Decks does not have.
      delete rest.colour;
      const given = Object.fromEntries(Object.entries({ ...rest, ...(list ? { list } : {}) }).filter(([name, value]) => value !== false || name === 'bold'));
      if (given.size) given.size = Math.max(8, Math.min(96, given.size));
      // Words that look different from their title or text keep a look of their own, without the colour.
      const shown = textStyle.readTextStyle({ textStyle: { [part]: given } }, part, known[part]);
      const words = wordRuns[part]?.map(({ colour: _colour, ...run }) => (run.size ? { ...run, size: Math.min(96, run.size) } : run));
      const runs = words && textStyle.tidyRuns(made[part], words, shown);
      if (runs) given.runs = runs;
      if (Object.keys(given).length) own[part] = given;
    }
    if (Object.keys(own).length) made.textStyle = own;
    const page = notes.get(slide.notesId);
    if (page?.part) {
      const about = aboutSlide(page, page.part);
      made.notes = readShapes(inside(page.part, TYPES.drawing), about)
        .found.filter(one => one.text?.kind === 2)
        .map(one => one.text.text)
        .join('\n');
    }
    if (skipped) warnings.push(`Slide ${index + 1}: ${skipped} thing${skipped === 1 ? '' : 's'} from the old file could not be shown.`);
    return made;
  });
  if (!slides.length) throw new Error('This presentation has no slides.');
  return { slides, pictures, warnings };
}

// Puts one shape, line, text box or picture on the slide.
// Another font can be wider, so a text box gets the height its words need.
function roomFor(words, size, width) {
  const letters = Math.max(1, (width - 20) / (size * 0.72));
  const lines = words.split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / letters)), 0);
  return Math.round(lines * size * 1.75 + 12);
}
function addThing(made, one, words, { readPicture }) {
  const { x, y, width, height, rotation } = one.at;
  const place = { x, y, width, height, rotation };
  const look = one.text?.look || {};
  const letters = {
    ...(look.size ? { size: look.size } : {}),
    ...(look.bold ? { bold: true } : {}),
    ...(look.italic ? { italic: true } : {}),
    ...(look.font ? { font: look.font } : {})
  };
  if (one.kind === 'line') {
    const [flipX, flipY] = one.flip;
    const [left, right] = [x, Math.min(1280, x + (width > 1 ? width : 0))];
    const [top, bottom] = [y, Math.min(720, y + (height > 1 ? height : 0))];
    const number = one.number;
    slideObjects.createSlideConnector(made, {
      startX: flipX ? right : left,
      endX: flipX ? left : right,
      startY: flipY ? bottom : top,
      endY: flipY ? top : bottom,
      stroke: one.stroke,
      strokeWidth: one.strokeWidth || 1,
      ...(one.arrows[0] ? { startArrow: true } : {}),
      endArrow: one.arrows[1],
      ...(number >= 33 && number <= 36 ? { kind: 'elbow' } : number >= 37 && number <= 40 ? { kind: 'curve' } : {}),
      label: 'Line'
    });
    return;
  }
  if (one.kind === 'picture') {
    const picture = readPicture(one.picture);
    if (!picture) throw new Error('unknown picture');
    slideObjects.createSlideObject(made, 'picture', {
      ...place,
      picture,
      label: 'Picture'
    });
    return;
  }
  const isPlain = one.isBox || (one.number === 1 && !one.fill && !one.strokeWidth);
  if (isPlain) {
    if (!words?.trim()) return;
    const text = words.slice(0, 20000);
    const box = { size: 18, ...letters, ...(look.underline ? { underline: true } : {}), ...(one.fill && look.colour ? { colour: look.colour } : {}) };
    // Words that look different from their box keep a look of their own. A colour needs the box's own fill, as the box's colour does.
    const own = text === one.text?.text && one.text.runs?.map(({ colour, ...run }) => (one.fill && colour ? { ...run, colour } : run));
    const runs = own && textStyle.tidyRuns(text, own, box);
    slideObjects.createSlideObject(made, 'text', {
      ...place,
      height: Math.min(720 - y, Math.max(height, roomFor(words, look.size || 18, width))),
      text,
      size: 18,
      ...letters,
      ...(look.underline ? { underline: true } : {}),
      ...(look.align ? { align: look.align } : {}),
      ...(look.list ? { list: look.list } : {}),
      ...(runs ? { runs } : {}),
      fill: one.fill,
      ...(one.fill && look.colour ? { colour: look.colour } : {}),
      label: 'Text box'
    });
    return;
  }
  const shared = {
    ...place,
    fill: one.fill,
    stroke: one.stroke,
    strokeWidth: one.strokeWidth,
    text: (words || '').slice(0, 2000),
    ...letters,
    ...(one.fill && look.colour ? { colour: look.colour } : {})
  };
  if (one.outline) {
    slideObjects.createSlideObject(made, 'drawn', {
      ...shared,
      ...one.outline,
      label: 'Drawing'
    });
    return;
  }
  const form = formOfPreset(PRESETS[one.number] || 'rect') || 'Rectangle';
  slideObjects.createSlideObject(made, 'form', {
    ...shared,
    form,
    label: form
  });
}

module.exports = { openPpt, readStyle };

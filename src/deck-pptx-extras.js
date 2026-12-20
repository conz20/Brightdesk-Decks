// Writes ready-made shapes, joined lines, cropped pictures, links, comments and sections into a PowerPoint file, and reads them back.
'use strict';

const path = require('node:path');
const connectors = require('./slide-connectors.js');
const diagrams = require('./slide-diagrams.js');
const library = require('./shape-library.js');
const outlines = require('./slide-outlines.js');
const links = require('./slide-links.js');
const wordArt = require('./slide-word-art.js');
const equations = require('./equations.js');
const looks = require('./slide-looks.js');
const commentRules = require('./slide-comments.js');
const sectionRules = require('./slide-sections.js');
const showRules = require('./slide-shows.js');
const { readSetup } = require('./show-path.js');

const SAFE = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;'
};
const safe = words =>
  String(words)
    .replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '')
    .replace(/[&<>"']/g, sign => SAFE[sign]);
const at = (value, ...names) => names.reduce((now, name) => now?.[name], value);
const EMU = 9525;
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

/* ---------- shapes ---------- */
// PowerPoint's names for shapes that look like ours.
const PRESETS = Object.fromEntries(
  `roundRect=Rounded rectangle;snip1Rect=One corner cut;snip2SameRect=Top corners cut;snip2DiagRect=Opposite corners cut;snipRoundRect=One corner cut, one round;round1Rect=One corner round;round2SameRect=Top corners round;round2DiagRect=Opposite corners round;rtTriangle=Right-angled triangle;parallelogram=Parallelogram;trapezoid=Trapezium;diamond=Diamond;heptagon=Heptagon;pie=Pie with a slice out;chord=Chord;teardrop=Teardrop;frame=Frame;halfFrame=Half frame;corner=L shape;diagStripe=Slanted stripe;plus=Cross;plaque=Plaque;can=Can;cube=Cube;bevel=Bevel;donut=Ring;noSmoking=Not allowed;blockArc=Half ring;foldedCorner=Folded corner;smileyFace=Smiling face;heart=Heart;lightningBolt=Lightning bolt;sun=Sun;moon=Moon;cloud=Cloud;arc=Arc;bracketPair=Pair of brackets;bracePair=Pair of braces;leftBracket=Left bracket;rightBracket=Right bracket;leftBrace=Left brace;rightBrace=Right brace;rightArrow=Right arrow;leftArrow=Left arrow;upArrow=Up arrow;downArrow=Down arrow;leftRightArrow=Left and right arrow;upDownArrow=Up and down arrow;quadArrow=Arrow four ways;leftRightUpArrow=Arrow three ways;bentArrow=Bent arrow;uturnArrow=Turn-back arrow;leftUpArrow=Left and up arrow;bentUpArrow=Corner arrow up;curvedDownArrow=Curved arrow down;curvedUpArrow=Curved arrow up;curvedLeftArrow=Curved arrow left;curvedRightArrow=Curved arrow right;stripedRightArrow=Striped arrow;notchedRightArrow=Notched arrow;homePlate=Pointed box;chevron=Chevron;rightArrowCallout=Box with right arrow;leftArrowCallout=Box with left arrow;downArrowCallout=Box with down arrow;upArrowCallout=Box with up arrow;leftRightArrowCallout=Box with two arrows;circularArrow=Round arrow;mathPlus=Plus;mathMinus=Minus;mathMultiply=Times;mathDivide=Divide;mathEqual=Equals;mathNotEqual=Not equal;flowChartProcess=Process;flowChartAlternateProcess=Other process;flowChartDecision=Decision;flowChartInputOutput=Data;flowChartPredefinedProcess=Ready-made process;flowChartInternalStorage=Internal storage;flowChartDocument=Document;flowChartMultidocument=Many documents;flowChartTerminator=Start or end;flowChartPreparation=Preparation;flowChartManualInput=Typed by hand;flowChartManualOperation=Done by hand;flowChartConnector=Connector;flowChartOffpageConnector=Connector to another page;flowChartPunchedCard=Card;flowChartPunchedTape=Punched tape;flowChartSummingJunction=Summing junction;flowChartOr=Either or;flowChartCollate=Collate;flowChartSort=Sort;flowChartExtract=Extract;flowChartMerge=Merge;flowChartOnlineStorage=Stored data;flowChartDelay=Delay;flowChartMagneticTape=Tape storage;flowChartMagneticDisk=Magnetic disk;flowChartMagneticDrum=Direct storage;flowChartDisplay=Display;irregularSeal1=Burst with few points;irregularSeal2=Burst with many points;star4=Star with 4 points;star5=Star with 5 points;star6=Star with 6 points;star7=Star with 7 points;star8=Star with 8 points;star10=Star with 10 points;star12=Star with 12 points;star16=Star with 16 points;star24=Star with 24 points;star32=Star with 32 points;ribbon=Ribbon down;ribbon2=Ribbon up;ellipseRibbon=Banner with a curve down;ellipseRibbon2=Banner with a curve up;verticalScroll=Tall scroll;horizontalScroll=Wide scroll;wave=Wave;doubleWave=Double wave;wedgeRectCallout=Speech box;wedgeRoundRectCallout=Rounded speech box;wedgeEllipseCallout=Speech bubble;cloudCallout=Thought bubble;borderCallout1=Box with a line;borderCallout2=Box with a line, one bend;borderCallout3=Box with a line, two bends;actionButtonBackPrevious=Button: previous;actionButtonForwardNext=Button: next;actionButtonBeginning=Button: first;actionButtonEnd=Button: last;actionButtonHome=Button: home;actionButtonReturn=Button: return;actionButtonInformation=Button: information;actionButtonHelp=Button: help;actionButtonDocument=Button: document;actionButtonSound=Button: sound;actionButtonMovie=Button: video;actionButtonBlank=Button: blank;ellipse=Oval;triangle=Triangle;rect=Rectangle;pentagon=Pentagon;hexagon=Hexagon;octagon=Octagon;decagon=Decagon;dodecagon=Dodecagon`
    .split(';')
    .map(pair => pair.split('='))
);
const formOfPreset = preset => (Object.hasOwn(PRESETS, preset) && library.has(PRESETS[preset]) ? PRESETS[preset] : null);
const FORM_NAME = 'Shape: ';
const formOfName = name => (name.startsWith(FORM_NAME) && library.has(name.slice(FORM_NAME.length)) ? name.slice(FORM_NAME.length) : null);
const MASK_NAME = 'Picture in shape: ';

// The outline of a shape in PowerPoint's own drawing language, with a place for a line on every side.
function outline(form, way, isLine = false) {
  const shape = way ? { d: way, open: isLine } : library.get(form);
  const draw = (d, isOpen) => {
    const steps = [...d.matchAll(/([MLCZ])([^MLCZ]*)/g)].map(([, step, words]) => {
      const numbers = words.trim()
        ? words
            .trim()
            .split(/[\s,]+/)
            .map(value => Math.round(Number(value) * 1000))
        : [];
      const points = [];
      for (let index = 0; index < numbers.length; index += 2) points.push(`<a:pt x="${numbers[index]}" y="${numbers[index + 1]}"/>`);
      if (step === 'Z') return '<a:close/>';
      if (step === 'C') return points.map((_, index) => (index % 3 ? '' : `<a:cubicBezTo>${points.slice(index, index + 3).join('')}</a:cubicBezTo>`)).join('');
      return points.map((point, index) => (step === 'M' && !index ? `<a:moveTo>${point}</a:moveTo>` : `<a:lnTo>${point}</a:lnTo>`)).join('');
    });
    return `<a:path w="100000" h="100000"${isOpen ? ' fill="none"' : ''}>${steps.join('')}</a:path>`;
  };
  const sites = [
    ['16200000', 'hc', 't'],
    ['10800000', 'l', 'vc'],
    ['5400000', 'hc', 'b'],
    ['0', 'r', 'vc']
  ].map(([turn, x, y]) => `<a:cxn ang="${turn}"><a:pos x="${x}" y="${y}"/></a:cxn>`);
  return `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst>${sites.join('')}</a:cxnLst><a:rect l="0" t="0" r="r" b="b"/><a:pathLst>${draw(shape.d, shape.open)}${shape.more ? draw(shape.more, true) : ''}</a:pathLst></a:custGeom>`;
}

// Reads an outline that a file holds in PowerPoint's drawing language. Null when it uses sums that are not worked out here.
const numbersIn = (xml, ...names) => {
  const values = names.map(name => Number(new RegExp(`\\s${name}="(-?\\d+)"`).exec(xml)?.[1] ?? NaN));
  return values.every(Number.isFinite) ? values : null;
};
function readOutline(xml) {
  const list = /<a:pathLst>([^]*?)<\/a:pathLst>/.exec(xml)?.[1];
  if (!list) return null;
  const [cx = 0, cy = 0] = numbersIn(/<a:ext [^>]*>/.exec(xml)?.[0] || '', 'cx', 'cy') || [];
  const parts = [];
  for (const [, about, steps] of list.matchAll(/<a:path\b([^>]*[^/>]|)>([^]*?)<\/a:path>/g)) {
    const [wide, high] = numbersIn(about, 'w', 'h') || [cx, cy];
    if (!(wide > 0 && high > 0)) return null;
    const put = ([x, y]) => `${Math.round((x / wide) * 100000) / 1000} ${Math.round((y / high) * 100000) / 1000}`;
    let d = '';
    let now = [0, 0];
    for (const [, name, inside, turn] of steps.matchAll(/<a:(moveTo|lnTo|cubicBezTo|quadBezTo)>([^]*?)<\/a:\1>|<a:arcTo\b([^>]*)\/?>|<a:close\/>/g)) {
      if (turn !== undefined) {
        const arc = numbersIn(turn, 'wR', 'hR', 'stAng', 'swAng');
        if (!arc) return null;
        const [rx, ry, from, sweep] = [arc[0], arc[1], (arc[2] / 60000) * (Math.PI / 180), (arc[3] / 60000) * (Math.PI / 180)];
        const [ox, oy] = [now[0] - rx * Math.cos(from), now[1] - ry * Math.sin(from)];
        const count = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2)));
        const step = sweep / count;
        const pull = (4 / 3) * Math.tan(step / 4);
        for (let index = 0; index < count; index += 1) {
          const [a, b] = [from + step * index, from + step * (index + 1)];
          const one = [ox + rx * (Math.cos(a) - pull * Math.sin(a)), oy + ry * (Math.sin(a) + pull * Math.cos(a))];
          const two = [ox + rx * (Math.cos(b) + pull * Math.sin(b)), oy + ry * (Math.sin(b) - pull * Math.cos(b))];
          now = [ox + rx * Math.cos(b), oy + ry * Math.sin(b)];
          d += `C${[one, two, now].map(put).join(' ')}`;
        }
        continue;
      }
      if (!name) {
        d += 'Z';
        continue;
      }
      const points = [...inside.matchAll(/<a:pt\b[^>]*>/g)].map(([tag]) => numbersIn(tag, 'x', 'y'));
      if (!points.length || points.some(point => !point)) return null;
      if (name === 'quadBezTo') {
        const [middle, end] = points;
        const third = (from, to) => [from[0] + ((to[0] - from[0]) * 2) / 3, from[1] + ((to[1] - from[1]) * 2) / 3];
        d += `C${[third(now, middle), third(end, middle), end].map(put).join(' ')}`;
      } else d += `${{ moveTo: 'M', lnTo: 'L', cubicBezTo: 'C' }[name]}${points.map(put).join(' ')}`;
      now = points.at(-1);
    }
    parts.push({ d, isLine: /fill="none"/.test(about) || !d.includes('Z') });
  }
  const filled = parts.filter(part => !part.isLine);
  const way = (filled.length ? filled : parts).map(part => part.d).join('');
  return outlines.isWay(way) ? { way, open: !filled.length } : null;
}

/* ---------- gradients, effects, locks and hidden things ---------- */
const LOCKS = [
  ['p:cNvGrpSpPr', 'a:grpSpLocks'],
  ['p:cNvCxnSpPr', 'a:cxnSpLocks'],
  ['p:cNvPicPr', 'a:picLocks'],
  ['p:cNvGraphicFramePr', 'a:graphicFrameLocks'],
  ['p:cNvSpPr', 'a:spLocks']
];
function writeLock(part) {
  const [holder, lock] = LOCKS.find(([name]) => part.includes(`<${name}`));
  const marks = 'noMove="1" noResize="1"';
  if (part.includes(`<${lock}`)) return part.replace(`<${lock}`, `<${lock} ${marks}`);
  return part.replace(new RegExp(`<${holder}([^>]*?)(/?)>`), (_, about, isClosed) => `<${holder}${about}><${lock} ${marks}/>${isClosed ? `</${holder}>` : ''}`);
}
const FILLED = ['form', 'drawn', 'rectangle', 'ellipse', 'polygon', 'star'];
/* ---------- WordArt and equations ---------- */
const EQUATION_NAME = 'Equation: ';
function writeWordArt(part, item) {
  const pen = item.strokeWidth
    ? `<a:ln w="${Math.round(item.strokeWidth * 9525)}"><a:solidFill><a:srgbClr val="${item.stroke.slice(1).toUpperCase()}"/></a:solidFill></a:ln>`
    : '<a:ln><a:noFill/></a:ln>';
  const look = pen + looks.fillXml(item) + (looks.effectsXml(item) || '');
  return part
    .replace(
      /<a:bodyPr([^>]*?)(?:\/>|>[^]*?<\/a:bodyPr>)/,
      (_, how) => `<a:bodyPr${how}><a:prstTxWarp prst="${wordArt.presetOf(item.bend)}"><a:avLst/></a:prstTxWarp></a:bodyPr>`
    )
    .replace(/(<a:rPr[^>]*>)<a:solidFill>[^]*?<\/a:solidFill>/g, (_, start) => start + look);
}
// PowerPoint 2010 and later show the real equation. Older ones show its words.
function writeEquation(part, item) {
  const [, look = ''] = /<a:rPr[^>]*>(<a:solidFill>[^]*?<\/a:solidFill>)/.exec(part) || [];
  const omml = equations
    .toOmml(item.words)
    .replaceAll('<a:rPr lang="en-AU" i=', `<a:rPr lang="en-AU" sz="${item.size * 100}" i=`)
    .replaceAll('<a:latin ', `${look}<a:latin `);
  const real = part.replace(/<a:r>[^]*?<\/a:r>/, () => `<a14:m>${omml}</a14:m>`);
  return `<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice xmlns:a14="http://schemas.microsoft.com/office/drawing/2010/main" Requires="a14">${real}</mc:Choice><mc:Fallback>${part}</mc:Fallback></mc:AlternateContent>`;
}
// Words are WordArt when their letters bend, have an edge, or are filled with many colours.
function readWordArt(body, words, colourOf) {
  const run = asList(body?.['a:p'])
    .flatMap(line => asList(line?.['a:r']))
    .find(item => item?.['a:rPr'])?.['a:rPr'];
  const preset = at(body, 'a:bodyPr', 'a:prstTxWarp', '@_prst');
  const edge = run?.['a:ln'];
  const hasEdge = edge !== undefined && edge['a:noFill'] === undefined && colourOf(edge['a:solidFill']);
  if (!words.trim() || !(preset || hasEdge || run?.['a:gradFill'] !== undefined)) return null;
  const look = run ? looks.readXml(run, colourOf) : {};
  const hasNoFill = run?.['a:noFill'] !== undefined;
  return {
    text: words.slice(0, 2000),
    size: Math.max(8, Math.min(200, Number(run?.['@_sz'] || 4000) / 100)),
    bold: isOn(run?.['@_b']),
    italic: isOn(run?.['@_i']),
    fill: hasNoFill ? null : colourOf(run?.['a:solidFill']) || look.gradient?.stops[0][1] || '#1F1F24',
    stroke: hasEdge || '#1F1F24',
    strokeWidth: hasEdge ? Math.max(0.5, Math.min(24, Math.round(Number(edge['@_w'] || 9525) / 4762.5) / 2)) : 0,
    bend: wordArt.bendOf(preset),
    ...look
  };
}

function writeLook(part, item) {
  if (item.type === 'wordart' || item.type === 'equation') {
    // Their shadow and glow belong to the letters.
    const { shadow: _shadow, glow: _glow, gradient: _gradient, clear: _clear, ...rest } = item;
    return writeLook(item.type === 'wordart' ? writeWordArt(part, item) : part, { ...rest, type: '' });
  }
  let next = part;
  if (FILLED.includes(item.type) && (item.gradient || item.clear || item.open)) {
    const fill = item.open ? '<a:noFill/>' : looks.fillXml(item);
    next = next.replace(/(<\/a:(?:cust|prst)Geom>)(?:<a:solidFill>[^]*?<\/a:solidFill>|<a:noFill\/>)?/, (_, end) => `${end}${fill}`);
    if (item.open && item.clear)
      next = next.replace(
        /(<a:ln[^>]*><a:solidFill><a:srgbClr val="[0-9A-F]{6}")(?:\/>|>[^]*?<\/a:srgbClr>)/i,
        (_, start) => `${start}><a:alpha val="${(100 - item.clear) * 1000}"/></a:srgbClr>`
      );
  }
  const effects = looks.effectsXml(item);
  if (effects) next = next.replace('</p:spPr>', () => `${effects}</p:spPr>`);
  if (item.hidden) next = next.replace(/<p:cNvPr /, '<p:cNvPr hidden="1" ');
  return item.locked ? writeLock(next) : next;
}
const isOn = value => ['1', 'true'].includes(value);
// What a thing looks like beside its colour, and whether it is locked or hidden.
function readLook(node, colourOf) {
  const about = Object.values(node).find(part => part?.['p:cNvPr']) || {};
  const locks = LOCKS.map(([holder, lock]) => at(about, holder, lock)).find(Boolean);
  return {
    ...looks.readXml(node['p:spPr'], colourOf),
    ...(isOn(about['p:cNvPr']?.['@_hidden']) ? { hidden: true } : {}),
    ...(isOn(locks?.['@_noMove']) ? { locked: true } : {})
  };
}

/* ---------- lines ---------- */
// A line that goes up or down first is a level one that was turned.
function placeLine(line) {
  const [dx, dy] = [line.endX - line.startX, line.endY - line.startY];
  const { first, last } = connectors.wayOf(line);
  const isPlain = !line.kind || line.kind === 'straight' || !dx || !dy;
  const [wide, high] = [Math.abs(dx), Math.abs(dy)];
  const [x, y] = [Math.min(line.startX, line.endX), Math.min(line.startY, line.endY)];
  const preset = isPlain
    ? line.from || line.to
      ? 'straightConnector1'
      : 'line'
    : `${line.kind === 'elbow' ? 'bent' : 'curved'}Connector${first === last ? 3 : 2}`;
  if (isPlain || !first)
    return {
      x,
      y,
      wide,
      high,
      preset,
      about: `${dx < 0 ? ' flipH="1"' : ''}${dy < 0 ? ' flipV="1"' : ''}`
    };
  const isDown = dy > 0;
  const isFlipped = dx > 0 === isDown;
  return {
    x: x + wide / 2 - high / 2,
    y: y + high / 2 - wide / 2,
    wide: high,
    high: wide,
    preset,
    about: ` rot="${isDown ? 5400000 : 16200000}"${isFlipped ? ' flipV="1"' : ''}`
  };
}
const ROUND = { n: 0, w: 2, s: 4, e: 6 };
function siteNumber(item, side) {
  if (item.type === 'ellipse') return ROUND[side];
  if (item.type === 'polygon' && item.sides === 3) return { n: 0, w: 1, s: 3, e: 5 }[side];
  return connectors.SIDES.indexOf(side);
}
function writeLine(line, id, idOf, objects) {
  const { x, y, wide, high, about, preset } = placeLine(line);
  const unit = value => Math.round(value * EMU);
  const joint = (tag, value) => {
    const item = value && objects.find(one => one.id === value.id);
    const number = item && idOf(item);
    return number ? `<a:${tag} id="${number}" idx="${siteNumber(item, value.side)}"/>` : '';
  };
  const weight = line.strokeWidth ? `<a:solidFill><a:srgbClr val="${line.stroke.slice(1)}"/></a:solidFill>` : '<a:noFill/>';
  return [
    `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${id}" name="${safe(line.label || 'Connector')}"/><p:cNvCxnSpPr>${joint('stCxn', line.from)}${joint('endCxn', line.to)}</p:cNvCxnSpPr><p:nvPr/></p:nvCxnSpPr>`,
    `<p:spPr><a:xfrm${about}><a:off x="${unit(x)}" y="${unit(y)}"/><a:ext cx="${unit(wide)}" cy="${unit(high)}"/></a:xfrm><a:prstGeom prst="${preset}"><a:avLst/></a:prstGeom>`,
    `<a:ln w="${Math.round(line.strokeWidth * EMU)}">${weight}<a:round/>${line.startArrow ? '<a:headEnd type="triangle"/>' : ''}${line.endArrow ? '<a:tailEnd type="triangle"/>' : ''}</a:ln></p:spPr></p:cxnSp>`
  ].join('');
}
// Answers with the ends, kind and arrows of a line, or null when it has no length.
function readLine(node, slideSize) {
  const place = at(node, 'p:spPr', 'a:xfrm');
  const number = (value, name) => Number(value?.[`@_${name}`]) || 0;
  const [x, y] = [number(place?.['a:off'], 'x'), number(place?.['a:off'], 'y')];
  const [w, h] = [number(place?.['a:ext'], 'cx'), number(place?.['a:ext'], 'cy')];
  const isOn = name => ['1', 'true'].includes(place?.[`@_${name}`]);
  const turn = (number(place, 'rot') / 60000) * (Math.PI / 180);
  const keep = (value, whole, most) => Math.max(0, Math.min(most, Math.round((value / whole) * most * 100) / 100));
  const put = (u, v) => {
    const [a, b] = [(isOn('flipH') ? -u : u) * w, (isOn('flipV') ? -v : v) * h];
    const [px, py] = [x + w / 2 + a * Math.cos(turn) - b * Math.sin(turn), y + h / 2 + a * Math.sin(turn) + b * Math.cos(turn)];
    return [keep(px, slideSize.width, 1280), keep(py, slideSize.height, 720)];
  };
  const [startX, startY] = put(-0.5, -0.5);
  const [endX, endY] = put(0.5, 0.5);
  if (startX === endX && startY === endY) return null;
  const preset = at(node, 'p:spPr', 'a:prstGeom', '@_prst') || '';
  const line = at(node, 'p:spPr', 'a:ln');
  const hasEnd = name => line?.[name] !== undefined && (line[name]['@_type'] || 'none') !== 'none';
  const kind = /^bent/.test(preset) ? { kind: 'elbow' } : /^curved/.test(preset) ? { kind: 'curve' } : {};
  return {
    startX,
    startY,
    endX,
    endY,
    endArrow: hasEnd('a:tailEnd'),
    ...(hasEnd('a:headEnd') ? { startArrow: true } : {}),
    ...kind
  };
}
// Joins the lines of a slide again. `linesRead` holds the line, and the numbers PowerPoint gave to what it joins.
function joinLines(linesRead, itemOf) {
  for (const { line, from, to } of linesRead) {
    for (const [joint, number, x, y] of [
      ['from', from, 'startX', 'startY'],
      ['to', to, 'endX', 'endY']
    ]) {
      const item = number && itemOf(number);
      if (!item || item.type === 'connector') continue;
      const best = connectors.nearest([item], [line[x], line[y]], 12);
      if (best) line[joint] = { id: item.id, side: best.side };
    }
  }
}

/* ---------- diagrams ---------- */
const DIAGRAM_NAME = 'Brightdesk diagram: ';
const isDark = colour => [1, 3, 5].reduce((sum, start, index) => sum + parseInt(colour.slice(start, start + 2), 16) * [0.299, 0.587, 0.114][index], 0) < 140;
const place = ({ x, y, width, height, rotation = 0 }, more = '') =>
  `<a:xfrm${rotation ? ` rot="${Math.round(((rotation + 360) % 360) * 60000)}"` : ''}><a:off x="${Math.round(x * EMU)}" y="${Math.round(y * EMU)}"/><a:ext cx="${Math.round(width * EMU)}" cy="${Math.round(height * EMU)}"/>${more}</a:xfrm>`;

// One group of ordinary shapes. Its name and second description carry what is needed to make it a diagram again.
function writeDiagram(item, id) {
  const parts = diagrams.partsOf(item).map((part, index) => {
    const fill = `<a:solidFill><a:srgbClr val="${part.fill.slice(1)}">${part.seeThrough ? `<a:alpha val="${part.seeThrough * 100000}"/>` : ''}</a:srgbClr></a:solidFill>`;
    const line = part.stroke
      ? `<a:ln w="${part.strokeWidth * EMU}"><a:solidFill><a:srgbClr val="${part.stroke.slice(1)}"/></a:solidFill></a:ln>`
      : '<a:ln><a:noFill/></a:ln>';
    const ink = isDark(part.fill) ? 'FFFFFF' : '1F1F24';
    const side = Math.round((part.inset + 8) * EMU);
    const words = part.text
      .split('\n')
      .map(
        text =>
          `<a:p><a:pPr algn="${part.align === 'left' ? 'l' : 'ctr'}"/>${text ? `<a:r><a:rPr lang="en-AU" sz="${(part.size || 18) * 100}"><a:solidFill><a:srgbClr val="${ink}"/></a:solidFill></a:rPr><a:t>${safe(text)}</a:t></a:r>` : ''}</a:p>`
      )
      .join('');
    const at = { ...part, x: item.x + part.x, y: item.y + part.y };
    return `<p:sp><p:nvSpPr><p:cNvPr id="${id * 1000 + index}" name="Part ${index + 1}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${place(at)}${outline(part.form, diagrams.wayOf(part))}${fill}${line}</p:spPr><p:txBody><a:bodyPr wrap="square" lIns="${side}" tIns="38100" rIns="${side}" bIns="38100" anchor="${part.isLow ? 'b' : 'ctr'}"><a:normAutofit/></a:bodyPr><a:lstStyle/>${words}</p:txBody></p:sp>`;
  });
  const inner = `<a:chOff x="${Math.round(item.x * EMU)}" y="${Math.round(item.y * EMU)}"/><a:chExt cx="${Math.round(item.width * EMU)}" cy="${Math.round(item.height * EMU)}"/>`;
  const about = `${item.kind} | ${item.colours} | ${item.accent} | ${item.width} | ${item.height}`;
  const lines = safe(item.text.replaceAll('\t', '\u2192').replaceAll('\n', '\u00b6'));
  return `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="${id}" name="${DIAGRAM_NAME}${about}" descr="${safe(item.label)}" title="${lines}"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr>${place(item, inner)}</p:grpSpPr>${parts.join('')}</p:grpSp>`;
}
function readDiagram(group, linesOf) {
  const { '@_name': name = '', '@_title': title = '', '@_descr': label = '' } = at(group, 'p:nvGrpSpPr', 'p:cNvPr') || {};
  if (!name.startsWith(DIAGRAM_NAME)) return null;
  const [kind, colours, accent, width, height] = name.slice(DIAGRAM_NAME.length).split(' | ');
  const text = title.replaceAll('\u00b6', '\n').replaceAll('\u2192', '\t');
  const known = { kind, colours, accent, text, width: Number(width), height: Number(height) };
  if (!diagrams.has(kind) || !diagrams.check(text) || !/^#[0-9A-F]{6}$/i.test(accent) || !(known.width > 0 && known.height > 0)) return null;
  const words = (group['p:sp'] || []).map(shape => linesOf(shape['p:txBody'])).filter(part => part.trim());
  const now = diagrams.takeWords(known, words);
  return now && { kind, colours: colours === 'many' ? 'many' : 'one', accent, text: now, label: label || 'Diagram' };
}

/* ---------- one slide ---------- */
const TAGS = ['p:sp', 'p:pic', 'p:graphicFrame', 'p:cxnSp'];
// Changes the part of the file that holds one thing.
function changeThing(xml, id, change) {
  const spot = xml.indexOf(`<p:cNvPr id="${id}"`);
  if (spot < 0) return xml;
  const [tag, start] = TAGS.map(name => [name, xml.lastIndexOf(`<${name}>`, spot)]).reduce((one, two) => (two[1] > one[1] ? two : one));
  if (start < 0) return xml;
  const end = xml.indexOf(`</${tag}>`, spot) + tag.length + 3;
  return xml.slice(0, start) + change(xml.slice(start, end)) + xml.slice(end);
}
const GEOMETRY = /<a:prstGeom[^>]*>[^]*?<\/a:prstGeom>/;
function writeThings(xml, { slide, slides, idOf, relate }) {
  const objects = slide.objects || [];
  let out = xml;
  for (const item of objects) {
    const id = idOf(item);
    if (!id) continue;
    out = changeThing(out, id, part => {
      let next = part;
      if (item.type === 'diagram') next = writeDiagram(item, id);
      if (item.type === 'connector') next = writeLine(item, id, idOf, objects);
      if (item.type === 'form') next = next.replace(GEOMETRY, () => outline(item.form));
      if (item.type === 'drawn') next = next.replace(GEOMETRY, () => outline(null, item.way, item.open));
      if (item.type === 'picture' && item.crop) {
        const { left, top, right, bottom } = item.crop;
        const share = value => Math.round(value * 100000);
        next = next
          .replace(/<a:srcRect[^>]*\/>/g, '')
          .replace(/<a:stretch>/, `<a:srcRect l="${share(left)}" t="${share(top)}" r="${share(right)}" b="${share(bottom)}"/><a:stretch>`);
      }
      if (item.type === 'picture' && item.mask)
        next = next
          .replace(GEOMETRY, () => outline(item.mask))
          .replace(/(<p:cNvPr id="\d+" name=")[^"]*"/, (_, start) => `${start}${MASK_NAME}${safe(item.mask)}"`);
      next = writeLook(next, item);
      const click = writeLink(item.link, slides, relate);
      if (click) next = next.replace(/<p:cNvPr [^>]*?(\/?)>/, (tag, isClosed) => (isClosed ? `${tag.slice(0, -2)}>${click}</p:cNvPr>` : `${tag}${click}`));
      return item.type === 'equation' ? writeEquation(next, item) : next;
    });
  }
  return out;
}
const JUMPS = {
  next: 'nextslide',
  previous: 'previousslide',
  first: 'firstslide',
  last: 'lastslide',
  end: 'endshow'
};
// A Slide Zoom is an ordinary link to a slide in PowerPoint. These words tell Decks that it is one.
const ZOOM_IN = 'Slide Zoom';
const ZOOM_BACK = 'Slide Zoom, and back';
function writeLink(link, slides, relate) {
  if (!link) return '';
  if (link.to === 'web') return `<a:hlinkClick xmlns:r="${REL}" r:id="${relate('hyperlink', link.address, true)}"/>`;
  if (link.to !== 'slide') return `<a:hlinkClick xmlns:r="${REL}" r:id="" action="ppaction://hlinkshowjump?jump=${JUMPS[link.to]}"/>`;
  const index = slides.findIndex(slide => slide.id === link.slide);
  return index < 0
    ? ''
    : `<a:hlinkClick xmlns:r="${REL}" r:id="${relate('slide', `slide${index + 1}.xml`)}" action="ppaction://hlinksldjump"${link.zoom ? ` tooltip="${link.back ? ZOOM_BACK : ZOOM_IN}"` : ''}/>`;
}
// Links to other slides are known by their file until every slide has been read.
function readLink(about, targets) {
  const click = about?.['a:hlinkClick'];
  if (!click) return undefined;
  const action = click['@_action'] || '';
  const jump = /hlinkshowjump\?jump=(\w+)/.exec(action)?.[1];
  if (jump) {
    const to = Object.keys(JUMPS).find(name => JUMPS[name] === jump);
    return to && { to };
  }
  const target = targets.get(click['@_r:id']);
  if (/hlinksldjump/.test(action)) {
    const words = click['@_tooltip'];
    const isZoom = [ZOOM_IN, ZOOM_BACK].includes(words);
    return target && { to: 'slide', part: target.target, ...(isZoom ? { zoom: true } : {}), ...(words === ZOOM_BACK ? { back: true } : {}) };
  }
  const address = target?.isOutside && links.readAddress(target.target);
  return address ? { to: 'web', address } : undefined;
}

/* ---------- relations between the parts of the file ---------- */
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const relsOf = part => `${path.posix.dirname(part)}/_rels/${path.posix.basename(part)}.rels`;
async function openRels(zip, part) {
  const file = zip.file(relsOf(part));
  const empty = `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`;
  let xml = file ? await file.async('string') : empty;
  let last = Math.max(0, ...[...xml.matchAll(/Id="rId(\d+)"/g)].map(([, number]) => Number(number)));
  return {
    add(type, target, isOutside = false) {
      last += 1;
      const one = `<Relationship Id="rId${last}" Type="${REL}/${type}" Target="${safe(target)}"${isOutside ? ' TargetMode="External"' : ''}/>`;
      xml = xml.replace('</Relationships>', () => `${one}</Relationships>`);
      return `rId${last}`;
    },
    save: () => zip.file(relsOf(part), xml)
  };
}

/* ---------- comments ---------- */
const THREAD = 'http://schemas.microsoft.com/office/powerpoint/2012/main';
// PowerPoint counts 576 for every inch here, and a slide has 96.
const toPlace = value => Math.round(value * 6);
function writeComments(slides) {
  const authors = [];
  const numberOf = name => {
    let author = authors.find(one => one.name === name);
    if (!author) {
      author = { name, id: authors.length, last: 0 };
      authors.push(author);
    }
    author.last += 1;
    return { author: author.id, number: author.last };
  };
  const one = ({ by, at: when, text }, place, parent) => {
    const { author, number } = numberOf(by);
    const more = parent
      ? `<p:extLst><p:ext uri="{C676402C-5697-4E1C-873F-D02D1690AC5C}"><p15:threadingInfo xmlns:p15="${THREAD}" timeZoneBias="0"><p15:parentCm authorId="${parent.author}" idx="${parent.number}"/></p15:threadingInfo></p:ext></p:extLst>`
      : '';
    const time = new Date(when).toISOString().replace('Z', '');
    const xml = `<p:cm authorId="${author}" dt="${time}" idx="${number}"><p:pos x="${toPlace(place.x)}" y="${toPlace(place.y)}"/><p:text>${safe(text)}</p:text>${more}</p:cm>`;
    return { xml, author, number };
  };
  const files = slides.map(slide =>
    (slide.comments || []).flatMap(item => {
      const first = one(item, item);
      return [first.xml, ...item.answers.map(answer => one(answer, item, first).xml)];
    })
  );
  return { authors, files };
}
const initialsOf = name =>
  name
    .split(/\s+/)
    .map(word => [...word][0] || '')
    .join('')
    .slice(0, 4)
    .toUpperCase() || 'A';
async function addComments(zip, slides) {
  const { authors, files } = writeComments(slides);
  if (!authors.length) return;
  const names = `xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${REL}" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"`;
  const people = authors.map(
    ({ name, id, last }) => `<p:cmAuthor id="${id}" name="${safe(name)}" initials="${safe(initialsOf(name))}" lastIdx="${last}" clrIdx="${id % 10}"/>`
  );
  zip.file('ppt/commentAuthors.xml', `${HEAD}<p:cmAuthorLst ${names}>${people.join('')}</p:cmAuthorLst>`);
  const type = 'application/vnd.openxmlformats-officedocument.presentationml';
  let types = `<Override PartName="/ppt/commentAuthors.xml" ContentType="${type}.commentAuthors+xml"/>`;
  const main = await openRels(zip, 'ppt/presentation.xml');
  main.add('commentAuthors', 'commentAuthors.xml');
  main.save();
  for (const [index, list] of files.entries()) {
    if (!list.length) continue;
    zip.file(`ppt/comments/comment${index + 1}.xml`, `${HEAD}<p:cmLst ${names}>${list.join('')}</p:cmLst>`);
    types += `<Override PartName="/ppt/comments/comment${index + 1}.xml" ContentType="${type}.comments+xml"/>`;
    const rels = await openRels(zip, `ppt/slides/slide${index + 1}.xml`);
    rels.add('comments', `../comments/comment${index + 1}.xml`);
    rels.save();
  }
  const list = await zip.file('[Content_Types].xml').async('string');
  zip.file('[Content_Types].xml', list.replace('</Types>', `${types}</Types>`));
}

const asList = value => (value === undefined ? [] : Array.isArray(value) ? value : [value]);
const plain = value => String(typeof value === 'object' ? (value?.['#text'] ?? '') : (value ?? ''));
async function readAuthors(zip, parse) {
  const names = new Map();
  for (const [file, list, one] of [
    ['ppt/commentAuthors.xml', 'p:cmAuthorLst', 'p:cmAuthor'],
    ['ppt/authors.xml', 'p188:authorLst', 'p188:author']
  ]) {
    if (!zip.file(file)) continue;
    for (const author of asList(at(parse(await zip.file(file).async('string')), list, one))) names.set(String(author['@_id']), author['@_name'] || 'Author');
  }
  return names;
}
async function readComments(zip, targets, names, parse) {
  const slide = {};
  const timeOf = words => {
    const when = new Date(/(?:Z|[+-]\d\d:\d\d)$/.test(words) ? words : `${words}Z`);
    return (Number.isNaN(when.getTime()) ? new Date(0) : when).toISOString();
  };
  const keep = (value, most) => (Number.isFinite(value) ? Math.max(0, Math.min(most, value)) : undefined);
  const add = (said, x, y) => {
    try {
      return said.text.trim()
        ? commentRules.add(slide, {
            ...said,
            x: keep(x, 1280),
            y: keep(y, 720)
          })
        : null;
    } catch {
      return null;
    }
  };
  const linesOf = body =>
    asList(body?.['a:p'])
      .map(line =>
        asList(line?.['a:r'])
          .map(run => plain(run['a:t']))
          .join('')
      )
      .join('\n');
  const said = (item, time, text) => ({
    by: names.get(String(item['@_authorId'])) || 'Author',
    at: timeOf(item[time] || ''),
    text: text.slice(0, commentRules.MOST_WORDS)
  });
  for (const { target } of targets.values()) {
    const file = /\/comments\//.test(target) && zip.file(target);
    if (!file || (file._data?.uncompressedSize || 0) > 4 * 1024 * 1024) continue;
    const tree = parse(await file.async('string'));
    const made = new Map();
    for (const item of asList(at(tree, 'p:cmLst', 'p:cm'))) {
      const words = said(item, '@_dt', plain(item['p:text']));
      const parent = asList(at(item, 'p:extLst', 'p:ext'))
        .map(more => at(more, 'p15:threadingInfo', 'p15:parentCm'))
        .find(Boolean);
      const first = parent && made.get(`${parent['@_authorId']}/${parent['@_idx']}`);
      if (first && words.text.trim()) commentRules.answer(slide, first.id, words);
      else made.set(`${item['@_authorId']}/${item['@_idx']}`, add(words, Number(at(item, 'p:pos', '@_x')) / 6, Number(at(item, 'p:pos', '@_y')) / 6));
    }
    // Newer versions of PowerPoint keep comments in another way.
    for (const item of asList(at(tree, 'p188:cmLst', 'p188:cm'))) {
      const first = add(said(item, '@_created', linesOf(item['p188:txBody'])));
      if (!first) continue;
      if (item['@_status'] === 'resolved') first.done = true;
      for (const answer of asList(at(item, 'p188:replyLst', 'p188:reply'))) {
        const words = said(answer, '@_created', linesOf(answer['p188:txBody']));
        if (words.text.trim()) commentRules.answer(slide, first.id, words);
      }
    }
  }
  return slide.comments;
}

/* ---------- sections ---------- */
const P14 = 'http://schemas.microsoft.com/office/powerpoint/2010/main';
const SECTIONS = '{521415D9-36F7-43E2-AB2F-B90AF26B5E84}';
async function addSections(zip, slides, sections) {
  if (!sections?.length) return;
  const name = 'ppt/presentation.xml';
  const xml = await zip.file(name).async('string');
  const ids = [...xml.matchAll(/<p:sldId id="(\d+)"/g)].map(([, id]) => id);
  const guid = index => `{B1D0DE5C-0000-4000-8000-${String(index + 1).padStart(12, '0')}}`;
  const list = sections.map((section, index) => {
    const inside = ids.filter((_, place) => slides[place]?.section === section.id).map(id => `<p14:sldId id="${id}"/>`);
    return `<p14:section name="${safe(section.name)}" id="${guid(index)}"><p14:sldIdLst>${inside.join('')}</p14:sldIdLst></p14:section>`;
  });
  const more = `<p:ext uri="${SECTIONS}"><p14:sectionLst xmlns:p14="${P14}">${list.join('')}</p14:sectionLst></p:ext>`;
  const end = /<\/p:extLst>\s*<\/p:presentation>/;
  const isListed = end.test(xml);
  zip.file(
    name,
    xml.replace(isListed ? end : '</p:presentation>', () => `${isListed ? '' : '<p:extLst>'}${more}</p:extLst></p:presentation>`)
  );
}
// Puts the sections on the slides that were read. `names` are the files of the slides, in the same order.
async function readSections(zip, names, slides, { parse, readTargets }) {
  const file = zip.file('ppt/presentation.xml');
  const xml = file ? await file.async('string') : '';
  if (!xml.includes(SECTIONS)) return undefined;
  const tree = parse(xml)['p:presentation'];
  const targets = await readTargets(zip, 'ppt/presentation.xml');
  const partOf = new Map(asList(at(tree, 'p:sldIdLst', 'p:sldId')).map(item => [item['@_id'], targets.get(item['@_r:id'])?.target]));
  const list = asList(at(tree, 'p:extLst', 'p:ext'))
    .map(item => at(item, 'p14:sectionLst', 'p14:section'))
    .find(Boolean);
  const presentation = { slides, sections: [] };
  for (const section of asList(list).slice(0, 2000)) {
    const made = {
      id: sectionRules.nextId(),
      name: sectionRules.cleanName(section['@_name'])
    };
    presentation.sections.push(made);
    for (const item of asList(at(section, 'p14:sldIdLst', 'p14:sldId'))) {
      const slide = slides[names.indexOf(partOf.get(item['@_id']))];
      if (slide) slide.section = made.id;
    }
  }
  sectionRules.tidy(presentation);
  return presentation.sections;
}

/* ---------- custom shows ---------- */
async function addShows(zip, slides, shows) {
  const known = showRules.read(shows);
  if (!known.length) return;
  const name = 'ppt/presentation.xml';
  const xml = await zip.file(name).async('string');
  const parts = [...xml.matchAll(/<p:sldId id="\d+" r:id="([^"]+)"/g)].map(([, id]) => id);
  const list = known.map((show, index) => {
    const inside = show.slides.map(id => parts[slides.findIndex(slide => slide.id === id)]).filter(Boolean);
    return `<p:custShow name="${safe(show.name)}" id="${index}"><p:sldLst>${inside.map(id => `<p:sld r:id="${id}"/>`).join('')}</p:sldLst></p:custShow>`;
  });
  zip.file(
    name,
    xml.replace(/<p:notesSz[^>]*\/>/, size => `${size}<p:custShowLst>${list.join('')}</p:custShowLst>`)
  );
}
async function readShows(zip, names, slides, { parse, readTargets }) {
  const file = zip.file('ppt/presentation.xml');
  const xml = file ? await file.async('string') : '';
  if (!xml.includes('<p:custShowLst')) return undefined;
  const targets = await readTargets(zip, 'ppt/presentation.xml');
  const shows = asList(at(parse(xml), 'p:presentation', 'p:custShowLst', 'p:custShow')).map(show => ({
    name: show['@_name'],
    slides: asList(at(show, 'p:sldLst', 'p:sld'))
      .map(item => slides[names.indexOf(targets.get(item['@_r:id'])?.target)]?.id)
      .filter(Boolean)
  }));
  return showRules.read(shows.filter(show => show.slides.length));
}

/* ---------- how the show runs ---------- */
async function addSetup(zip, given) {
  const setup = readSetup(given);
  const file = zip.file('ppt/presProps.xml');
  if (!file || !Object.keys(setup).length) return;
  const xml = await file.async('string');
  const show = `<p:showPr${setup.loop ? ' loop="1"' : ''}${setup.still ? ' showAnimation="0"' : ''}>${setup.reading ? '<p:browse showScrollbar="0"/>' : '<p:present/>'}<p:sldAll/></p:showPr>`;
  const bare = xml.replace(/<p:showPr\b[^]*?<\/p:showPr>/, '').replace(/<p:presentationPr([^>]*)\/>/, '<p:presentationPr$1></p:presentationPr>');
  zip.file(
    'ppt/presProps.xml',
    bare.replace(/(<p:presentationPr[^>]*>)/, (_, start) => start + show)
  );
}
async function readShowSetup(zip, { parse }) {
  const file = zip.file('ppt/presProps.xml');
  const show = file && at(parse(await file.async('string')), 'p:presentationPr', 'p:showPr');
  if (!show) return undefined;
  const isOn = value => value === '1' || value === 'true';
  return readSetup({ loop: isOn(show['@_loop']), still: ['0', 'false'].includes(show['@_showAnimation']), reading: 'p:browse' in show });
}

module.exports = {
  EQUATION_NAME,
  readWordArt,
  addSetup,
  readShowSetup,
  addShows,
  readShows,
  safe,
  formOfPreset,
  formOfName,
  FORM_NAME,
  readDiagram,
  MASK_NAME,
  outline,
  readOutline,
  readLook,
  writeThings,
  readLine,
  joinLines,
  readLink,
  openRels,
  addComments,
  readAuthors,
  readComments,
  addSections,
  readSections
};

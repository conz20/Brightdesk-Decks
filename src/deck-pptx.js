// Writes pictures, text boxes, tables, charts and videos into a PowerPoint file, and reads them back.
'use strict';

const crypto = require('node:crypto');
const path = require('node:path');
const JSZip = require('jszip');
const { XMLParser } = require('fast-xml-parser');
const charts = require('./sheet-charts.js');
const content = require('./slide-content.js');
const deckMotion = require('./deck-pptx-motion.js');
const slideMaster = require('./slide-master.js');
const slidesService = require('./slides-service.js');
const slideTypography = require('./slide-typography.js');
const textStyle = require('./slide-text-style.js');

const nameOf = data => `pic-${crypto.createHash('sha256').update(data).digest('hex').slice(0, 32)}`;
const inches = value => value / 96;
const hex = colour => colour.slice(1);

/* ---------- writing ---------- */
const PART_NAMES = { title: 'Slide title', body: 'Slide text' };
const partName = (part, layout) => `${PART_NAMES[part]} (${layout})`;

function addChart(slide, pptx, item, place, { ink, fontFace }) {
  const { categories, series } = content.chartData(item);
  const isRound = ['pie', 'doughnut'].includes(item.kind);
  const isNumeric = categories.every(name => name.trim() && Number.isFinite(Number(name)));
  const kind = { column: 'bar', stacked: 'bar', bar: 'bar' }[item.kind] || item.kind;
  const shown = isRound ? series.slice(0, 1) : series;
  const data =
    item.kind === 'scatter'
      ? [
          {
            name: 'X',
            values: categories.map((name, index) => (isNumeric ? Number(name) : index + 1))
          },
          ...shown.map(({ name, values }) => ({ name, values }))
        ]
      : shown.map(({ name, values }) => ({ name, labels: categories, values }));
  slide.addChart(pptx.charts[kind.toUpperCase()], data, {
    ...place,
    altText: item.label,
    barDir: item.kind === 'bar' ? 'bar' : 'col',
    barGrouping: item.kind === 'stacked' ? 'stacked' : 'clustered',
    barGapWidthPct: 60,
    chartColors: charts.COLOURS.map(hex),
    ...(item.kind === 'area' ? { chartColorsOpacity: 35 } : {}),
    showTitle: Boolean(item.title),
    title: item.title,
    titleColor: ink,
    titleFontFace: fontFace,
    titleFontSize: 14,
    showLegend: isRound || series.length > 1,
    legendPos: 'b',
    legendColor: ink,
    catAxisLabelColor: ink,
    valAxisLabelColor: ink,
    catAxisLabelFontSize: 11,
    valAxisLabelFontSize: 11,
    valGridLine: { color: 'C8C8C8', size: 0.5 },
    ...(item.kind === 'bar' ? { catAxisOrientation: 'maxMin' } : {}),
    ...(isRound ? { showPercent: true, dataLabelColor: 'FFFFFF', holeSize: 58 } : { showValue: false }),
    ...(item.kind === 'scatter' ? { lineSize: 0, lineDataSymbolSize: 8 } : { lineSize: 2 })
  });
}

const WRITE = {
  picture(slide, pptx, item, place, { pictures }) {
    if (!pictures[item.picture]) return false;
    slide.addImage({
        data: pictures[item.picture],
        ...place,
        rotate: item.rotation,
        altText: item.label });
    return true;
  },
  video(slide, pptx, item, place, { pictures }) {
    if (!pictures[item.video]) return false;
    slide.addMedia({
      type: 'video',
      data: pictures[item.video],
      ...place,
      objectName: item.label,
      ...(pictures[item.poster] ? { cover: pictures[item.poster] } : {}) });
    return true;
  },
  text(slide, pptx, item, place, { ink, fontFace }) {
    const { text, options } = textStyle.exportText(item.text, item);
    slide.addText(text, {
      ...place,
      rotate: item.rotation,
      fontFace,
      color: ink,
      valign: 'top',
      margin: [4, 8, 4, 8],
      objectName: item.label,
      ...(item.fill ? { fill: { color: hex(item.fill) } } : {}),
      ...options
    });
  },
  table(slide, pptx, item, place, { fontFace }) {
    const tint = share =>
      [1, 3, 5]
        .map(at =>
          Math.round(255 - (255 - parseInt(item.accent.slice(at, at + 2), 16)) * share)
            .toString(16)
            .padStart(2, '0')
        )
        .join('')
        .toUpperCase();
    const rows = item.cells.map((row, index) => {
      const isHead = item.header && index === 0;
      const options = {
        color: isHead ? 'FFFFFF' : '1F1F24',
        bold: isHead,
        fill: {
          color: isHead ? hex(item.accent) : tint(index % 2 ? 0.2 : 0.09)
        }
      };
      return row.map(text => ({ text, options }));
    });
    slide.addTable(rows, {
      ...place,
      colW: item.cells[0].map(() => place.w / item.cells[0].length),
      rowH: item.cells.map(() => place.h / item.cells.length),
      fontFace,
      fontSize: item.size,
      valign: 'middle',
      border: { type: 'solid', pt: 1, color: 'FFFFFF' },
      objectName: `${item.label} ${item.accent}${item.header ? ' header' : ''}`
    });
  },
  chart: addChart
};
function addContent(slide, pptx, item, look) {
  const place = {
    x: inches(item.x),
    y: inches(item.y),
    w: inches(item.width),
    h: inches(item.height)
  };
  return WRITE[item.type](slide, pptx, item, place, look) !== false;
}

// PptxGenJS leaves an empty value where a chart has a gap, and PowerPoint asks to repair that.
// Transitions and effects are added here too, because PptxGenJS has neither.
async function finish(data, written = []) {
  const zip = await JSZip.loadAsync(data);
  for (const name of Object.keys(zip.files).filter(item => /^ppt\/charts\/chart\d+\.xml$/.test(item))) {
    const xml = await zip.file(name).async('string');
    zip.file(name, xml.replace(/<c:pt idx="\d+"><c:v><\/c:v><\/c:pt>/g, ''));
  }
  for (const [index, { slide, parts, objects }] of written.entries()) {
    const name = `ppt/slides/slide${index + 1}.xml`;
    // The slide itself is number 1, then come its title and text.
    zip.file(name, deckMotion.finishSlide(await zip.file(name).async('string'), slide, 2 + parts, objects));
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

/* ---------- reading ---------- */
const MANY = new Set(['p:sp', 'p:pic', 'p:graphicFrame', 'p:cxnSp', 'p:grpSp', 'a:p', 'a:r', 'a:fld', 'a:tr', 'a:tc', 'c:ser', 'c:pt', 'Relationship']);
const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: false,
  parseTagValue: false,
  parseAttributeValue: false,
  isArray: name => MANY.has(name)
});
const at = (value, ...names) => names.reduce((now, name) => now?.[name], value);
// A line break inside a paragraph becomes words of its own, so it keeps its place.
const parse = xml => parser.parse(xml.replace(/<a:br\s*\/>|<a:br>[^]*?<\/a:br>/g, '<a:r><a:t>\n</a:t></a:r>'));
const plain = value => String(typeof value === 'object' ? (value?.['#text'] ?? '') : (value ?? ''));
const lineOf = paragraph => (paragraph?.['a:r'] || []).map(run => plain(run['a:t'])).join('');
const linesOf = body => (body?.['a:p'] || []).map(lineOf).join('\n');
const colourOf = fill => {
  const value = at(fill, 'a:srgbClr', '@_val');
  return /^[0-9a-f]{6}$/i.test(value || '') ? `#${value.toUpperCase()}` : null;
};

function lookOf(body) {
  const paragraph = (body?.['a:p'] || []).find(item => item?.['a:r']?.length) || {};
  const run = at(paragraph, 'a:r', 0, 'a:rPr') || {};
  const lines = paragraph['a:pPr'] || {};
  const look = {};
  if (run['@_sz']) look.size = Math.max(8, Math.min(96, Math.round(Number(run['@_sz']) / 50) / 2));
  for (const [name, key] of [
    ['bold', '@_b'],
    ['italic', '@_i']
  ])
    if (run[key] !== undefined) look[name] = ['1', 'true'].includes(run[key]);
  if (run['@_u'] && run['@_u'] !== 'none') look.underline = true;
  const colour = colourOf(run['a:solidFill']);
  if (colour) look.colour = colour;
  const align = { l: 'left', ctr: 'center', r: 'right' }[lines['@_algn']];
  if (align) look.align = align;
  if (lines['a:buAutoNum']) look.list = 'number';
  else if (lines['a:buChar']) look.list = 'bullet';
  return look;
}
// Only what differs from the slide layout is kept with a slide.
function ownLook(look, part, layout, { background, ink, titleInk }) {
  const usual = textStyle.readTextStyle({}, part, slidesService.getSlideLayoutDefinition(layout)[part]);
  const usualInk = part === 'title' ? titleInk : ink;
  const isOwn = ([name, value]) => value !== usual[name] && !(name === 'colour' && (value === usualInk || !deckMotion.canBeRead(value, background)));
  return Object.fromEntries(Object.entries(look).filter(isOwn));
}

// PowerPoint keeps three fonts for the same words: one for Latin letters, one for Chinese, Japanese
// and Korean, and one for scripts such as Arabic, Hebrew, Hindi and Thai. The words decide which is used.
const EAST_ASIAN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Bopomofo}]/u;
const COMPLEX =
  /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Gujarati}\p{Script=Oriya}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Sinhala}\p{Script=Thai}\p{Script=Lao}\p{Script=Tibetan}\p{Script=Myanmar}\p{Script=Khmer}]/u;
const ROLES = { title: 'title', ctrTitle: 'title', body: 'body', subTitle: 'body', obj: 'body' };
const firstLevel = style => at(style, 'a:lvl1pPr', 'a:defRPr');

// The choice nearest to the words wins: the words, their box, the slide layout, the master, then the theme.
function fontOf(body, design, role) {
  const run = (body?.['a:p'] || []).flatMap(item => item?.['a:r'] || []).find(item => plain(item['a:t']).trim());
  const words = plain(run?.['a:t']);
  const places = [run?.['a:rPr'], firstLevel(body?.['a:lstStyle']), ...(design.styles[role] || [])];
  const find = script => {
    const chosen = places.map(place => at(place, `a:${script}`, '@_typeface')).find(Boolean) || (role === 'title' ? '+mj' : '+mn');
    const [, part] = /^\+(mj|mn)/.exec(chosen) || [];
    return part ? at(design.fonts, part === 'mj' ? 'a:majorFont' : 'a:minorFont', `a:${script}`, '@_typeface') : chosen;
  };
  const own = EAST_ASIAN.test(words) ? find('ea') : COMPLEX.test(words) ? find('cs') : null;
  return slideTypography.normalizeFontFamily(own || find('latin'));
}

// The fonts a slide takes from its layout, master and theme. Slides share these, so each is read once for a file.
const designsRead = new WeakMap();
async function readFontDesign(zip, links) {
  if (!designsRead.has(zip)) designsRead.set(zip, new Map());
  const known = designsRead.get(zip);
  const linked = (from, folder) => [...from.values()].find(target => target.includes(`/${folder}/`));
  const open = async part => {
    const file = part && zip.file(part);
    return file && (file._data?.uncompressedSize || 0) <= 4 * 1024 * 1024 ? parse(await file.async('string')) : {};
  };
  const layout = linked(links, 'slideLayouts') || '';
  if (!known.has(layout)) {
    const master = layout ? linked(await readLinks(zip, layout), 'slideMasters') : '';
    const theme = master ? linked(await readLinks(zip, master), 'theme') : '';
    const layoutXml = at(await open(layout), 'p:sldLayout');
    const masterXml = at(await open(master), 'p:sldMaster');
    const boxIn = (xml, role) =>
      (at(xml, 'p:cSld', 'p:spTree', 'p:sp') || []).find(shape => {
        const holder = at(shape, 'p:nvSpPr', 'p:nvPr', 'p:ph');
        return holder !== undefined && ROLES[holder['@_type'] || 'body'] === role;
      });
    const stylesFor = role => [
      ...[layoutXml, masterXml].map(xml => firstLevel(at(boxIn(xml, role), 'p:txBody', 'a:lstStyle'))),
      firstLevel(at(masterXml, 'p:txStyles', `p:${role}Style`))
    ];
    known.set(layout, {
      fonts: at(await open(theme), 'a:theme', 'a:themeElements', 'a:fontScheme'),
      styles: { title: stylesFor('title'), body: stylesFor('body') }
    });
  }
  return known.get(layout);
}

async function readLinks(zip, part) {
  const file = zip.file(`${path.posix.dirname(part)}/_rels/${path.posix.basename(part)}.rels`);
  const links = new Map();
  if (!file) return links;
  for (const item of at(parse(await file.async('string')), 'Relationships', 'Relationship') || []) {
    if (item['@_TargetMode'] === 'External') continue;
    const target = item['@_Target'] || '';
    links.set(item['@_Id'], target.startsWith('/') ? target.slice(1) : path.posix.normalize(path.posix.join(path.posix.dirname(part), target)));
  }
  return links;
}

const MEDIA = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm'
};
async function readMedia(zip, part, pictures) {
  const kind = MEDIA[path.posix.extname(part || '').toLowerCase()];
  const file = kind && zip.file(part);
  if (!file || (file._data?.uncompressedSize || 0) > 30 * 1024 * 1024) return null;
  const data = `data:${kind};base64,${await file.async('base64')}`;
  const name = nameOf(data);
  pictures[name] = data;
  return name;
}

async function readChart(zip, part) {
  const file = zip.file(part || '');
  if (!file) return null;
  const xml = await file.async('string');
  const area = at(parse(xml), 'c:chartSpace', 'c:chart', 'c:plotArea');
  const name = ['barChart', 'lineChart', 'areaChart', 'pieChart', 'doughnutChart', 'scatterChart'].find(item => area?.[`c:${item}`]);
  if (!name) return null;
  const plot = area[`c:${name}`];
  let kind = name.replace('Chart', '');
  if (kind === 'bar' && at(plot, 'c:barDir', '@_val') !== 'bar') kind = /stacked/i.test(at(plot, 'c:grouping', '@_val') || '') ? 'stacked' : 'column';
  const read = source => {
    const cache =
      at(source, 'c:strRef', 'c:strCache') ||
      at(source, 'c:numRef', 'c:numCache') ||
      source?.['c:strLit'] ||
      source?.['c:numLit'] ||
      at(source, 'c:multiLvlStrRef', 'c:multiLvlStrCache', 'c:lvl');
    const values = [];
    for (const point of cache?.['c:pt'] || []) values[Number(point['@_idx'])] = plain(point['c:v']);
    return values;
  };
  const series = (plot['c:ser'] || []).slice(0, charts.MAX_SERIES);
  if (!series.length) return null;
  const [across, up] = kind === 'scatter' ? ['c:xVal', 'c:yVal'] : ['c:cat', 'c:val'];
  const groups = read(series[0][across]);
  const values = series.map(item => read(item[up]));
  const count = Math.min(content.MAX_ROWS - 1, Math.max(groups.length, ...values.map(list => list.length)));
  if (!count) return null;
  const cells = [['', ...series.map((item, index) => read(item['c:tx'])[0] ?? `Series ${index + 1}`)]];
  for (let row = 0; row < count; row += 1) cells.push([groups[row] ?? String(row + 1), ...values.map(list => list[row] ?? '')]);
  const title = /<c:title>[^]*?<\/c:title>/.exec(xml.split('<c:plotArea')[0])?.[0] || '';
  return {
    kind,
    title: [...title.matchAll(/<a:t>([^<]*)<\/a:t>/g)]
      .map(([, words]) => plain(at(parse(`<x>${words}</x>`), 'x')))
      .join('')
      .slice(0, 200),
    cells
  };
}

function readTable(table, name) {
  const rows = (table['a:tr'] || []).slice(0, content.MAX_ROWS).map(row => (row['a:tc'] || []).slice(0, content.MAX_COLUMNS));
  const wide = Math.max(0, ...rows.map(row => row.length));
  if (!wide) return null;
  const cells = rows.map(row => Array.from({ length: wide }, (_, index) => linesOf(row[index]?.['a:txBody']).slice(0, 2000)));
  const own = /^(.*) (#[0-9A-F]{6})( header)?$/i.exec(name);
  const filled = colourOf(at(rows[0][0], 'a:tcPr', 'a:solidFill'));
  const size = lookOf(
    rows
      .flat()
      .map(cell => cell['a:txBody'])
      .find(body => body && linesOf(body))
  ).size;
  return {
    cells,
    header: own ? Boolean(own[3]) : at(table, 'a:tblPr', '@_firstRow') === '1' || Boolean(filled),
    accent: own?.[2] || filled || '#B24A00',
    size: size || 16,
    label: own?.[1] || 'Table'
  };
}

// Newer effects come with a plain version for other programs, which is the one used here.
const withoutExtras = xml =>
  xml.replace(/<mc:AlternateContent[^]*?<\/mc:AlternateContent>/g, block => /<mc:Fallback[^>]*>([^]*?)<\/mc:Fallback>/.exec(block)?.[1] || '');

// Gives each thing its place in the file. The numbers PowerPoint gives them are not always different.
function numberThings(tree, xml) {
  let depth = 0;
  const spots = { 'p:sp': [], 'p:pic': [], 'p:graphicFrame': [], 'p:cxnSp': [] };
  for (const { 0: tag, 1: close, 2: name, index } of xml.matchAll(/<(\/?)(p:grpSp|p:sp|p:pic|p:graphicFrame|p:cxnSp)(?=[\s>])[^>]*>/g)) {
    if (name === 'p:grpSp') depth += close ? -1 : 1;
    else if (!close && !depth && !tag.endsWith('/>')) spots[name].push(index);
  }
  for (const [name, list] of Object.entries(spots)) {
    (tree[name] || []).forEach((item, index) => {
      const about = Object.values(item).find(part => part?.['p:cNvPr']);
      if (!about) return;
      about['p:cNvPr'].number = about['p:cNvPr']['@_id'];
      about['p:cNvPr']['@_id'] = String(list[index] ?? 0);
    });
  }
}

// Answers with the words, layout and things of one slide, or null when its title and text cannot be told apart.
async function readSlide({ zip, part, xml: given, slideSize, pictures, design, readTransform, readShapes }) {
  const xml = withoutExtras(given);
  const tree = at(parse(xml), 'p:sld', 'p:cSld', 'p:spTree') || {};
  numberThings(tree, xml);
  const look = slideMaster.lookOf(design?.master, design?.theme || 'paper');
  const effects = deckMotion.readEffects(given);
  const effectAt = new Map();
  for (const kind of ['p:sp', 'p:pic', 'p:graphicFrame', 'p:cxnSp']) {
    for (const item of tree[kind] || []) {
      const about = Object.values(item).find(value => value?.['p:cNvPr'])?.['p:cNvPr'];
      if (effects.has(about?.number)) effectAt.set(about['@_id'], effects.get(about.number));
    }
  }
  const links = await readLinks(zip, part);
  const fontDesign = await readFontDesign(zip, links);
  const fonts = {};
  const found = [];
  let skipped = 0;
  const places = {};
  const shapesOnly = [];
  let isKnown = false;
  let layout = null;
  const add = (id, type, transform, given) => {
    if (!transform) {
      skipped += 1;
      return;
    }
    const { x, y, width, height, rotation } = transform;
    found.push({
      id,
      type,
      given: { x, y, width, height, rotation, ...given }
    });
  };

  for (const shape of tree['p:sp'] || []) {
    const about = shape['p:nvSpPr'] || {};
    const { '@_id': id, '@_name': name = '' } = about['p:cNvPr'] || {};
    const holder = at(about, 'p:nvPr', 'p:ph');
    const body = shape['p:txBody'];
    const own = /^(Slide title|Slide text) \(([a-z-]+)\)$/.exec(name);
    if (own || holder !== undefined) {
      const kind = holder?.['@_type'] || 'body';
      const role = own
        ? own[1] === PART_NAMES.title
          ? 'title'
          : 'body'
        : ROLES[kind];
      isKnown = true;
      if (own) layout = own[2];
      else if (kind === 'ctrTitle') layout = 'title-slide';
      if (!role) continue;
      const words = linesOf(body);
      if (words.trim()) fonts[role] ??= fontOf(body, fontDesign, role);
      places[role] = places[role] ? { ...places[role], words: `${places[role].words}\n${words}` } : { words, look: lookOf(body) };
      continue;
    }
    const words = linesOf(body);
    const isBox = ['1', 'true'].includes(at(about, 'p:cNvSpPr', '@_txBox'));
    const fill = colourOf(at(shape, 'p:spPr', 'a:solidFill'));
    const form = at(shape, 'p:spPr', 'a:prstGeom', '@_prst');
    if (!words.trim() || (!isBox && form && form !== 'rect')) {
      const { 'p:txBody': _words, ...bare } = shape;
      if (!isBox) shapesOnly.push(bare);
    }
    if (!words.trim()) continue;
    const font = fontOf(body, fontDesign, 'box');
    fonts.box ??= font;
    const wordLook = lookOf(body);
    if (wordLook.colour && (wordLook.colour === look.ink || !deckMotion.canBeRead(wordLook.colour, fill || look.background))) delete wordLook.colour;
    add(id, 'text', readTransform(shape['p:spPr'], slideSize), {
      text: words.slice(0, 20000),
      size: 18,
      ...wordLook,
      ...(font ? { font } : {}),
      fill: !isBox && form && form !== 'rect' ? null : fill,
      label: name || 'Text box'
    });
  }

  for (const item of tree['p:pic'] || []) {
    const { '@_id': id, '@_name': name = '', '@_descr': words = '' } = at(item, 'p:nvPicPr', 'p:cNvPr') || {};
    const image = await readMedia(zip, links.get(at(item, 'p:blipFill', 'a:blip', '@_r:embed')), pictures);
    const video = await readMedia(zip, links.get(at(item, 'p:nvPicPr', 'p:nvPr', 'a:videoFile', '@_r:link')), pictures);
    const transform = readTransform(item['p:spPr'], slideSize);
    if (video)
      add(id, 'video', transform, {
        video,
        ...(image ? { poster: image } : {}),
        label: name || 'Video'
      });
    else if (image)
      add(id, 'picture', transform, {
        picture: image,
        label: (words || name || 'Picture').slice(0, 500)
      });
    else skipped += 1;
  }

  for (const item of tree['p:graphicFrame'] || []) {
    const { '@_id': id, '@_name': name = '', '@_descr': words = '' } = at(item, 'p:nvGraphicFramePr', 'p:cNvPr') || {};
    const inside = at(item, 'a:graphic', 'a:graphicData') || {};
    const transform = readTransform({ 'a:xfrm': item['p:xfrm'] }, slideSize);
    const table = inside['a:tbl'] && readTable(inside['a:tbl'], name);
    const chart = inside['c:chart'] && (await readChart(zip, links.get(inside['c:chart']['@_r:id'])));
    if (table) add(id, 'table', transform, table);
    else if (chart)
      add(id, 'chart', transform, {
        ...chart,
        label: (words || 'Chart').slice(0, 500)
      });
    else skipped += 1;
  }

  skipped += (tree['p:grpSp'] || []).length;
  const shapes = readShapes(
    {
      'p:cSld': {
        'p:spTree': { 'p:sp': shapesOnly, 'p:cxnSp': tree['p:cxnSp'] }
      }
    },
    slideSize
  );
  skipped += shapes.skipped;
  shapes.objects.forEach((item, index) => found.push({ id: shapes.ids[index], shape: item }));

  // Things keep the order they are stacked in.
  found.sort((one, two) => Number(one.id) - Number(two.id) || (one.shape ? -1 : 0) - (two.shape ? -1 : 0));
  for (const item of found) if (effectAt.has(item.id)) item.animate = effectAt.get(item.id);
  const transition = deckMotion.readTransition(given);
  // A slide with no words at all is simply blank.
  if (!isKnown && found.length && !/<a:t>/.test(xml.replace(/<p:graphicFrame>[^]*?<\/p:graphicFrame>/g, ''))) isKnown = true;
  if (!isKnown && /<p:spTree>/.test(xml) && !(tree['p:sp'] || []).length && !found.length) isKnown = true;

  // The slide takes the font of its main text. A title or text box with another font keeps its own.
  // What the slide would show anyway is left out, so it still follows the slide master.
  const font = fonts.body || fonts.title || fonts.box || null;
  const fontFamily = font === (design?.master?.font || 'Inter') ? null : font;
  for (const item of found) if (item.type === 'text' && item.given.font === font) delete item.given.font;

  if (!isKnown) return { found, skipped, isKnown, fontFamily };
  if (!slidesService.SLIDE_LAYOUTS.includes(layout)) layout = places.body ? 'title-and-content' : places.title ? 'title-only' : 'blank';
  const style = {};
  for (const role of ['title', 'body']) {
    if (!places[role]) continue;
    const own = ownLook(places[role].look, role, layout, look);
    if (fonts[role] && fonts[role] !== font) own.font = fonts[role];
    if (Object.keys(own).length) style[role] = own;
  }
  return {
    found,
    skipped,
    isKnown,
    layout,
    fontFamily,
    title: places.title?.words || '',
    body: places.body?.words || '', ...(transition ? { transition } : {}), ...(Object.keys(style).length ? { textStyle: style } : {})
  };
}

const readDesign = (zip, names, pictures) => deckMotion.readDesign({ zip, names, pictures, readLinks, readMedia, parse, linesOf });

module.exports = { nameOf, partName, addContent, finish, readSlide, readDesign };

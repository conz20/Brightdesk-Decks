// Writes pictures, text boxes, tables, charts and videos into a PowerPoint file, and reads them back.
'use strict';

const crypto = require('node:crypto');
const path = require('node:path');
const JSZip = require('jszip');
const { XMLParser } = require('fast-xml-parser');
const charts = require('./sheet-charts.js');
const content = require('./slide-content.js');
const deckMotion = require('./deck-pptx-motion.js');
const soundPicture = require('./sound-picture.js');
const extras = require('./deck-pptx-extras.js');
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

const equations = require('./equations.js');
const slidePlaces = require('./slide-places.js');
const slideLooks = require('./slide-looks.js');
const plainWords = words => words.replace(/&(lt|gt|quot|apos|amp);/g, (_, name) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[name]);
const isDark = colour => [1, 3, 5].reduce((sum, place, index) => sum + parseInt(colour.slice(place, place + 2), 16) * [0.299, 0.587, 0.114][index], 0) < 140;
const WRITE = {
  // Only its place is written here. The diagram itself is put there when the file is finished.
  diagram(slide, pptx, item, place) {
    slide.addShape(pptx.ShapeType.rect, { ...place, objectName: 'Diagram' });
  },
  form(slide, pptx, item, place, { ink, fontFace }) {
    const options = {
      ...place,
      rotate: item.rotation,
      objectName: item.type === 'drawn' ? item.label : `${extras.FORM_NAME}${item.form}`,
      ...(item.fill ? { fill: { color: hex(item.fill) } } : {}),
      line: item.strokeWidth ? { color: hex(item.stroke), width: item.strokeWidth * 0.75 } : { color: hex(item.stroke), width: 0.1, transparency: 100 }
    };
    if (!item.text) slide.addShape(pptx.ShapeType.rect, options);
    else
      slide.addText(
        item.text.split('\n').map((text, index, all) => ({ text, options: { breakLine: index < all.length - 1 } })),
        {
          ...options,
          shape: pptx.ShapeType.rect,
          align: 'center',
          valign: 'middle',
          margin: [4, 8, 4, 8],
          fontFace: item.font || fontFace,
          fontSize: item.size,
          bold: item.bold,
          italic: item.italic,
          color: item.colour ? hex(item.colour) : item.fill ? (isDark(item.fill) ? 'FFFFFF' : '1F1F24') : ink
        }
      );
  },
  drawn: (...given) => WRITE.form(...given),
  // The bends, colours and edges of the letters are written when the file is finished.
  wordart(slide, pptx, item, place, { fontFace }) {
    slide.addText(
      item.text.split('\n').map((text, index, all) => ({ text, options: { breakLine: index < all.length - 1 } })),
      {
        ...place,
        rotate: item.rotation,
        objectName: item.label,
        align: 'center',
        valign: 'middle',
        margin: 0,
        fontFace: item.font || fontFace,
        fontSize: item.size,
        bold: item.bold,
        italic: item.italic,
        color: hex(item.fill || item.stroke)
      }
    );
  },
  equation(slide, pptx, item, place, { ink }) {
    slide.addText(item.words, {
      ...place,
      rotate: item.rotation,
      objectName: `${extras.EQUATION_NAME}${item.words}`,
      altText: item.label,
      align: 'center',
      valign: 'middle',
      margin: 0,
      fontFace: 'Cambria Math',
      fontSize: item.size,
      color: item.colour ? hex(item.colour) : ink
    });
  },
  // PowerPoint keeps its camera in a way of its own, so its place stays empty there.
  camera: () => false,
  picture(slide, pptx, item, place, { pictures }) {
    if (!pictures[item.picture]) return false;
    slide.addImage({
      data: pictures[item.picture],
      ...place,
      rotate: item.rotation,
      altText: item.label
    });
    return true;
  },
  video(slide, pptx, item, place, { pictures }) {
    if (!pictures[item.video]) return false;
    slide.addMedia({
      type: 'video',
      data: pictures[item.video],
      ...place,
      objectName: item.label,
      ...(pictures[item.poster] ? { cover: pictures[item.poster] } : {})
    });
    return true;
  },
  sound(slide, pptx, item, place, { pictures }) {
    const extn = endingOf(pictures[item.sound] || '');
    if (!extn) return false;
    slide.addMedia({ type: 'audio', data: pictures[item.sound], extn, ...place, objectName: item.label, cover: soundPicture });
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
    // The same colours as on the slide, light or dark.
    const colours = content.tableColours(item);
    const rows = item.cells.map((row, index) => {
      const isHead = item.header && index === 0;
      const options = {
        color: hex(isHead ? colours.headerInk : colours.ink),
        bold: isHead,
        fill: {
          color: hex(isHead ? colours.header : index % 2 ? colours.even : colours.odd)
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
      border: { type: 'solid', pt: 1, color: hex(colours.line) },
      objectName: `${item.label} ${item.accent}${item.header ? ' header' : ''}${item.tone === 'dark' ? ' dark' : ''}`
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

// PptxGenJS writes a sound as if it were a video.
const nameSounds = (xml, ids) =>
  xml.replace(/<p:pic>[^]*?<\/p:pic>/g, picture =>
    ids.has(/<p:cNvPr id="(\d+)"/.exec(picture)?.[1]) ? picture.replace('<a:videoFile', '<a:audioFile') : picture
  );

// How much is left out at the start and the end, in thousandths of a second.
const writeParts = (xml, objects, idOf) => {
  const cuts = new Map(objects.filter(item => item.skip || item.cut).map(item => [String(idOf(item)), item]));
  if (!cuts.size) return xml;
  return xml.replace(/<p:pic>[^]*?<\/p:pic>/g, picture => {
    const item = cuts.get(/<p:cNvPr id="(\d+)"/.exec(picture)?.[1]);
    if (!item) return picture;
    const names = [item.skip ? ` st="${Math.round(item.skip * 1000)}"` : '', item.cut ? ` end="${Math.round(item.cut * 1000)}"` : ''].join('');
    return picture.replace(/<p14:media ([^>]*)\/>/, (_, about) => `<p14:media ${about}><p14:trim${names}/></p14:media>`);
  });
};
// Every picture with a part left out, by its number.
function readParts(xml) {
  const found = new Map();
  for (const [picture] of xml.matchAll(/<p:pic>[^]*?<\/p:pic>/g)) {
    const [, about] = /<p14:trim\b([^>]*)>/.exec(picture) || [];
    if (about === undefined) continue;
    const read = name => Number(new RegExp(`\\b${name}="([\\d.]+)"`).exec(about)?.[1] || 0) / 1000;
    const part = { ...(read('st') ? { skip: read('st') } : {}), ...(read('end') ? { cut: read('end') } : {}) };
    found.set(/<p:cNvPr id="(\d+)"/.exec(picture)?.[1], part);
  }
  return found;
}

// PptxGenJS writes the line settings again before every run of a line, after the first run.
// Only the first belongs there: PowerPoint wants them at the start, and the bullet is lost otherwise.
const lineSettingsFirst = xml =>
  xml.replace(/<a:p>([^]*?)<\/a:p>/g, (whole, inside) => {
    const firstRun = inside.indexOf('<a:r>');
    if (firstRun < 0) return whole;
    const rest = inside.slice(firstRun).replace(/<a:pPr\b[^>]*?(?:\/>|>[^]*?<\/a:pPr>)/g, '');
    return `<a:p>${inside.slice(0, firstRun)}${rest}</a:p>`;
  });

// PptxGenJS leaves an empty value where a chart has a gap, and PowerPoint asks to repair that.
// Transitions and effects are added here too, because PptxGenJS has neither.
async function finish(data, written = [], sections = undefined, shows = undefined, setup = undefined) {
  const zip = await JSZip.loadAsync(data);
  const types = await zip.file('[Content_Types].xml').async('string');
  zip.file('[Content_Types].xml', types.replaceAll('"audio/mp3"', '"audio/mpeg"').replaceAll('"audio/m4a"', '"audio/mp4"'));
  for (const name of Object.keys(zip.files).filter(item => /^ppt\/charts\/chart\d+\.xml$/.test(item))) {
    const xml = await zip.file(name).async('string');
    zip.file(name, xml.replace(/<c:pt idx="\d+"><c:v><\/c:v><\/c:pt>/g, ''));
  }
  for (const [index, { slide, parts, objects }] of written.entries()) {
    const name = `ppt/slides/slide${index + 1}.xml`;
    // The slide itself is number 1, then come its title and text.
    const xml = deckMotion.finishSlide(lineSettingsFirst(await zip.file(name).async('string')), slide, 2 + parts, objects);
    const rels = await extras.openRels(zip, name);
    const idOf = item => (objects.includes(item.id) ? 2 + parts + objects.indexOf(item.id) : null);
    const slides = written.map(one => one.slide);
    const sounds = new Set([...(slide.objects || []).filter(item => item.type === 'sound').map(idOf), idOf({ id: 'voice' })].map(String));
    const own = slide.backdrop?.gradient;
    const ready = own ? xml.replace(/<p:bg>[^]*?<\/p:bg>/, () => `<p:bg><p:bgPr>${slideLooks.fillXml({ gradient: own })}<a:effectLst/></p:bgPr></p:bg>`) : xml;
    zip.file(name, extras.writeThings(writeParts(nameSounds(ready, sounds), slide.objects || [], idOf), { slide, slides, idOf, relate: rels.add }));
    rels.save();
  }
  await extras.addComments(
    zip,
    written.map(one => one.slide)
  );
  await extras.addSections(
    zip,
    written.map(one => one.slide),
    sections
  );
  await extras.addShows(
    zip,
    written.map(one => one.slide),
    shows
  );
  await extras.addSetup(zip, setup);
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
// A slide can have a background of its own: one colour, or colours that go over into each other.
function readBackdrop(xml, usual) {
  const [, inside] = /<p:bgPr[^>]*>([^]*?)<\/p:bgPr>/.exec(xml) || [];
  if (!inside) return null;
  const parts = parse(`<bg xmlns:a="a">${inside}</bg>`).bg;
  const { gradient } = slideLooks.readXml(parts, colourOf);
  if (gradient) return { gradient };
  const colour = colourOf(parts['a:solidFill']);
  return colour && colour.toUpperCase() !== usual.toUpperCase() ? { colour: colour.toUpperCase() } : null;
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
// A run may be given, for the font of those words only; otherwise the first words decide.
function fontOf(body, design, role, run = (body?.['a:p'] || []).flatMap(item => item?.['a:r'] || []).find(item => plain(item['a:t']).trim())) {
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

// The words of a text box with the look of each run, as far as it differs from the box.
// Paragraphs and line breaks become "\n", as they do in linesOf, so the runs hold exactly the words of the box.
// For the title or text of a slide, the part is given: what a run leaves out is then the look of the part,
// and the runs are answered whole, to be joined with the other boxes of the part and tidied afterwards.
function readRuns(body, design, box, isPlainColour, part = null) {
  const runs = [];
  const own = (value, read) => (value === undefined && part ? undefined : read);
  (body?.['a:p'] || []).forEach((paragraph, index) => {
    if (index) runs.push({ text: '\n' });
    for (const run of paragraph?.['a:r'] || []) {
      const text = plain(run['a:t']);
      if (!text || text === '\n') {
        runs.push({ text });
        continue;
      }
      const look = at(run, 'a:rPr') || {};
      const colour = colourOf(look['a:solidFill']);
      runs.push({
        text,
        // What a run leaves out is what PowerPoint shows when nothing is chosen.
        size: look['@_sz'] ? Math.max(8, Math.min(96, Math.round(Number(look['@_sz']) / 50) / 2)) : part ? undefined : 18,
        bold: own(look['@_b'], ['1', 'true'].includes(look['@_b'])),
        italic: own(look['@_i'], ['1', 'true'].includes(look['@_i'])),
        underline: own(look['@_u'], Boolean(look['@_u'] && look['@_u'] !== 'none')),
        colour: colour && !isPlainColour(colour) ? colour : null,
        font: fontOf(body, design, part || 'box', run) || box.font
      });
    }
  });
  return part ? runs : textStyle.tidyRuns(runs.map(run => run.text).join(''), runs, box);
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

// Every part this one points at, also addresses outside the file.
async function readTargets(zip, part) {
  const file = zip.file(`${path.posix.dirname(part)}/_rels/${path.posix.basename(part)}.rels`);
  const targets = new Map();
  for (const item of (file && at(parse(await file.async('string')), 'Relationships', 'Relationship')) || []) {
    const target = item['@_Target'] || '';
    const isOutside = item['@_TargetMode'] === 'External';
    const inside = target.startsWith('/') ? target.slice(1) : path.posix.normalize(path.posix.join(path.posix.dirname(part), target));
    targets.set(item['@_Id'], { target: isOutside ? target : inside, isOutside });
  }
  return targets;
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

const SOUND_ENDINGS = { mpeg: 'mp3', mp4: 'm4a', wav: 'wav', ogg: 'ogg', webm: 'webm' };
const endingOf = data => SOUND_ENDINGS[/^data:audio\/(\w+)/.exec(data)?.[1]];

const MEDIA = {
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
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
  const own = /^(.*) (#[0-9A-F]{6})( header)?( dark)?$/i.exec(name);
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
    label: own?.[1] || 'Table',
    // A dark table written by Brightdesk opens dark again.
    ...(own?.[4] ? { tone: 'dark' } : {})
  };
}

// Newer effects come with a plain version for other programs, which is the one used here.
const withoutExtras = xml =>
  xml.replace(/<mc:AlternateContent[^]*?<\/mc:AlternateContent>/g, block => /<mc:Fallback[^>]*>([^]*?)<\/mc:Fallback>/.exec(block)?.[1] || '');

// Gives each thing its place in the file. The numbers PowerPoint gives them are not always different.
function numberThings(tree, xml) {
  let depth = 0;
  const spots = { 'p:sp': [], 'p:pic': [], 'p:graphicFrame': [], 'p:cxnSp': [], 'p:grpSp': [] };
  for (const { 0: tag, 1: close, 2: name, index } of xml.matchAll(/<(\/?)(p:grpSp|p:sp|p:pic|p:graphicFrame|p:cxnSp)(?=[\s>])[^>]*>/g)) {
    if (name === 'p:grpSp') {
      if (!close && !depth) spots[name].push(index);
      depth += close ? -1 : 1;
    } else if (!close && !depth && !tag.endsWith('/>')) spots[name].push(index);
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

// The shapes Brightdesk already had before the ready-made ones.
const KNOWN_SHAPES = new Set([
  'rect',
  'ellipse',
  'triangle',
  'pentagon',
  'hexagon',
  'octagon',
  'decagon',
  'dodecagon',
  'star5',
  'line',
  'lineInv',
  'straightConnector1'
]);
// What is cut off a picture, and the shape it is in.
function cutOf(item, name) {
  const cut = at(item, 'p:blipFill', 'a:srcRect') || {};
  const side = key => Math.max(0, Math.min(0.97, (Number(cut[`@_${key}`]) || 0) / 100000));
  const crop = { left: side('l'), top: side('t'), right: side('r'), bottom: side('b') };
  const isCut = Object.values(crop).some(Boolean) && crop.left + crop.right <= 0.98 && crop.top + crop.bottom <= 0.98;
  const preset = at(item, 'p:spPr', 'a:prstGeom', '@_prst');
  const mask = extras.formOfName(name.replace(extras.MASK_NAME, extras.FORM_NAME)) || (preset !== 'rect' && extras.formOfPreset(preset));
  return { ...(isCut ? { crop } : {}), ...(mask ? { mask } : {}) };
}

// Answers with the words, layout and things of one slide, or null when its title and text cannot be told apart.
async function readSlide({ zip, part, xml: given, slideSize, pictures, design, readTransform, readShapes }) {
  const xml = withoutExtras(given);
  const tree = at(parse(xml), 'p:sld', 'p:cSld', 'p:spTree') || {};
  numberThings(tree, xml);
  const look = slideMaster.lookOf(design?.master, design?.theme || 'paper');
  const effects = deckMotion.readEffects(given);
  const sounds = deckMotion.readSounds(given);
  const parts = readParts(given);
  const timing = deckMotion.readTiming(given);
  let voice = null;
  const effectAt = new Map();
  const lookAt = new Map();
  const clicks = [];
  for (const kind of ['p:sp', 'p:pic', 'p:graphicFrame', 'p:cxnSp', 'p:grpSp']) {
    for (const item of tree[kind] || []) {
      const about = Object.values(item).find(value => value?.['p:cNvPr'])?.['p:cNvPr'];
      if (about?.number) clicks.push(about);
      if (effects.has(about?.number)) effectAt.set(about['@_id'], effects.get(about.number));
      if (about) lookAt.set(about['@_id'], extras.readLook(item, colourOf));
    }
  }
  const links = await readLinks(zip, part);
  const targets = await readTargets(zip, part);
  const linkOf = new Map();
  const numberOf = new Map();
  const fontDesign = await readFontDesign(zip, links);
  const fonts = {};
  const found = [];
  let skipped = 0;
  const places = {};
  const spots = {};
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
      const role = own ? (own[1] === PART_NAMES.title ? 'title' : 'body') : ROLES[kind];
      isKnown = true;
      if (own) layout = own[2];
      else if (kind === 'ctrTitle') layout = 'title-slide';
      if (!role) continue;
      const words = linesOf(body);
      if (words.trim() && !spots[role] && at(shape, 'p:spPr', 'a:xfrm', 'a:off') !== undefined) spots[role] = readTransform(shape['p:spPr'], slideSize);
      if (words.trim()) fonts[role] ??= fontOf(body, fontDesign, role);
      // Words with a look of their own are kept, as in a text box. The colour the part has anyway is no look of its own.
      const isPlainColour = colour => colour === (role === 'title' ? look.titleInk : look.ink) || !deckMotion.canBeRead(colour, look.background);
      const runs = readRuns(body, fontDesign, {}, isPlainColour, role);
      places[role] = places[role]
        ? { ...places[role], words: `${places[role].words}\n${words}`, runs: [...places[role].runs, { text: '\n' }, ...runs] }
        : { words, look: lookOf(body), runs };
      continue;
    }
    const words = linesOf(body);
    const equation = name.startsWith(extras.EQUATION_NAME) && plainWords(name.slice(extras.EQUATION_NAME.length));
    if (equation && equations.isGood(equation)) {
      const { size = 32, colour = null } = lookOf(body);
      add(id, 'equation', readTransform(shape['p:spPr'], slideSize), { words: equation, size, colour: colour === look.ink ? null : colour, label: 'Equation' });
      continue;
    }
    const art = extras.readWordArt(body, words, colourOf);
    if (art) {
      const font = fontOf(body, fontDesign, 'box');
      add(id, 'wordart', readTransform(shape['p:spPr'], slideSize), { ...art, ...(font ? { font } : {}), label: name || 'WordArt' });
      continue;
    }
    const preset = at(shape, 'p:spPr', 'a:prstGeom', '@_prst');
    const ready = extras.formOfName(name) || (words.trim() || !KNOWN_SHAPES.has(preset) ? extras.formOfPreset(preset) : null);
    // The spot of a shape in the file is its number here, so its outline can be read in the right order.
    const drawn =
      !ready && at(shape, 'p:spPr', 'a:custGeom') !== undefined ? extras.readOutline(xml.slice(Number(id), xml.indexOf('</p:sp>', Number(id)))) : null;
    if (drawn || (ready && !(preset === 'rect' && !extras.formOfName(name)))) {
      const line = at(shape, 'p:spPr', 'a:ln');
      const wordLook = lookOf(body);
      const inside = colourOf(at(shape, 'p:spPr', 'a:solidFill'));
      const { size = 18, bold = false, italic = false, colour = null } = wordLook;
      const pen = at(line, 'a:solidFill', 'a:srgbClr', 'a:alpha', '@_val');
      const isHidden = !line || line['a:noFill'] !== undefined || (pen !== undefined && Number(pen) < 1000);
      const font = words.trim() ? fontOf(body, fontDesign, 'box') : null;
      if (font) fonts.box ??= font;
      const weight = Math.round(Number(line?.['@_w'] || 9525) / 9525);
      const shown =
        (colour &&
          colour !== look.ink &&
          !(inside && colour === (isDark(inside) ? '#FFFFFF' : '#1F1F24')) &&
          deckMotion.canBeRead(colour, inside || look.background) &&
          colour) ||
        null;
      const hasFill = at(shape, 'p:spPr', 'a:noFill') === undefined && !extras.formOfName(name);
      add(id, drawn ? 'drawn' : 'form', readTransform(shape['p:spPr'], slideSize), {
        ...(drawn || { form: ready }),
        ...(drawn?.open && pen !== undefined && !isHidden ? { clear: 100 - Number(pen) / 1000 } : {}),
        fill: inside || (hasFill && !drawn?.open ? '#F4C25D' : null),
        stroke: colourOf(line?.['a:solidFill']) || '#39366E',
        strokeWidth: isHidden ? 0 : Math.max(1, Math.min(24, weight)),
        text: words.slice(0, 2000),
        size,
        bold,
        italic,
        colour: shown,
        ...(font ? { font } : {}),
        label: ready || name.slice(0, 500) || 'Drawing'
      });
      continue;
    }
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
    const isPlainColour = colour => colour === look.ink || !deckMotion.canBeRead(colour, fill || look.background);
    if (wordLook.colour && isPlainColour(wordLook.colour)) delete wordLook.colour;
    const text = words.slice(0, 20000);
    const runs = text === words ? readRuns(body, fontDesign, { size: 18, ...wordLook, font }, isPlainColour) : undefined;
    add(id, 'text', readTransform(shape['p:spPr'], slideSize), {
      text,
      size: 18,
      ...wordLook,
      ...(font ? { font } : {}),
      ...(runs ? { runs } : {}),
      fill: !isBox && form && form !== 'rect' ? null : fill,
      label: name || 'Text box'
    });
  }

  for (const item of tree['p:pic'] || []) {
    const { '@_id': id, '@_name': name = '', '@_descr': words = '' } = at(item, 'p:nvPicPr', 'p:cNvPr') || {};
    const image = await readMedia(zip, links.get(at(item, 'p:blipFill', 'a:blip', '@_r:embed')), pictures);
    const video = await readMedia(zip, links.get(at(item, 'p:nvPicPr', 'p:nvPr', 'a:videoFile', '@_r:link')), pictures);
    const transform = readTransform(item['p:spPr'], slideSize);
    const about = at(item, 'p:nvPicPr', 'p:nvPr') || {};
    const sound = await readMedia(zip, links.get(at(about, 'a:audioFile', '@_r:link') || at(about, 'a:wavAudioFile', '@_r:embed')), pictures);
    if (sound) {
      const { isVoice, ...how } = sounds.get(at(item, 'p:nvPicPr', 'p:cNvPr').number) || { auto: false };
      if (isVoice) voice = sound;
      else
        add(id, 'sound', transform, {
          sound,
          auto: false,
          loop: false,
          across: false,
          hide: false,
          ...how,
          ...parts.get(at(item, 'p:nvPicPr', 'p:cNvPr').number),
          label: (words || name || 'Sound').slice(0, 500)
        });
    } else if (video)
      add(id, 'video', transform, {
        video,
        ...parts.get(at(item, 'p:nvPicPr', 'p:cNvPr').number),
        ...(image ? { poster: image } : {}),
        label: name || 'Video'
      });
    else if (image)
      add(id, 'picture', transform, {
        picture: image,
        ...cutOf(item, name),
        label: (words || (name.startsWith(extras.MASK_NAME) ? '' : name) || 'Picture').slice(0, 500)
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

  for (const group of tree['p:grpSp'] || []) {
    const diagram = extras.readDiagram(group, linesOf);
    if (diagram) add(at(group, 'p:nvGrpSpPr', 'p:cNvPr', '@_id'), 'diagram', readTransform(group['p:grpSpPr'], slideSize), diagram);
    else skipped += 1;
  }
  const shapes = readShapes(
    {
      'p:cSld': {
        'p:spTree': { 'p:sp': shapesOnly }
      }
    },
    slideSize
  );
  skipped += shapes.skipped;
  shapes.objects.forEach((item, index) => found.push({ id: shapes.ids[index], shape: item }));

  for (const node of tree['p:cxnSp'] || []) {
    const about = at(node, 'p:nvCxnSpPr', 'p:cNvPr') || {};
    const line = extras.readLine(node, slideSize);
    if (!line) {
      skipped += 1;
      continue;
    }
    const pen = at(node, 'p:spPr', 'a:ln');
    const weight = Math.round((Number(pen?.['@_w'] || 9525) / 9525) * 100) / 100;
    found.push({
      id: about['@_id'],
      line: {
        ...line,
        stroke: colourOf(pen?.['a:solidFill']) || '#39366E',
        strokeWidth: pen?.['a:noFill'] === undefined ? Math.max(0, Math.min(24, weight)) : 0,
        label: (about['@_name'] || 'Connector').slice(0, 120)
      },
      from: at(node, 'p:nvCxnSpPr', 'p:cNvCxnSpPr', 'a:stCxn', '@_id'),
      to: at(node, 'p:nvCxnSpPr', 'p:cNvCxnSpPr', 'a:endCxn', '@_id')
    });
  }
  for (const about of clicks) {
    numberOf.set(about['@_id'], about.number);
    const link = extras.readLink(about, targets);
    if (link) linkOf.set(about['@_id'], link);
  }

  // Things keep the order they are stacked in.
  found.sort((one, two) => Number(one.id) - Number(two.id) || (one.shape ? -1 : 0) - (two.shape ? -1 : 0));
  for (const item of found) {
    if (effectAt.has(item.id)) Object.assign(item, effectAt.get(item.id));
    item.look = lookAt.get(item.id) || {};
    if (linkOf.has(item.id)) item.link = linkOf.get(item.id);
    item.number = numberOf.get(item.id);
  }
  const comments = await extras.readComments(zip, targets, design?.authors || new Map(), parse);
  const transition = deckMotion.readTransition(given);
  // A slide with no words at all is simply blank.
  if (!isKnown && found.length && !/<a:t>/.test(xml.replace(/<p:graphicFrame>[^]*?<\/p:graphicFrame>/g, ''))) isKnown = true;
  if (!isKnown && /<p:spTree>/.test(xml) && !(tree['p:sp'] || []).length && !found.length) isKnown = true;
  // A slide of free text boxes only, as LibreOffice and other programs write them, keeps each box
  // where it is and in its own font, as PowerPoint shows it. Groups still fall back, so no words are lost.
  if (!isKnown && !skipped && !(tree['p:grpSp'] || []).length && found.some(item => item.type === 'text')) isKnown = true;

  // The slide takes the font of its main text. A title or text box with another font keeps its own.
  // What the slide would show anyway is left out, so it still follows the slide master.
  const font = fonts.body || fonts.title || fonts.box || null;
  const fontFamily = font === (design?.master?.font || 'Inter') ? null : font;
  for (const item of found) if (['text', 'form'].includes(item.type) && item.given.font === font) delete item.given.font;
  // A run in the font its box shows anyway needs no font of its own.
  for (const item of found.filter(one => one.given?.runs)) {
    const shown = item.given.font ?? font;
    const runs = textStyle.tidyRuns(
      item.given.text,
      item.given.runs.map(({ font: own, ...run }) => (own && own !== shown ? { ...run, font: own } : run)),
      item.given
    );
    if (runs) item.given.runs = runs;
    else delete item.given.runs;
  }

  const pace = { ...(timing ? { timing } : {}), ...(voice ? { voice } : {}) };
  if (!isKnown) return { found, skipped, isKnown, fontFamily, comments, pace };
  if (!slidesService.SLIDE_LAYOUTS.includes(layout)) layout = places.body ? 'title-and-content' : places.title ? 'title-only' : 'blank';
  const style = {};
  const ownPlaces = {};
  const backdrop = readBackdrop(xml, look.background);
  for (const role of ['title', 'body']) {
    if (!places[role]) continue;
    const spot = spots[role] && slidePlaces.placeOf({ x: spots[role].x / 96, y: spots[role].y / 96, w: spots[role].width / 96, h: spots[role].height / 96 });
    const usual = slidesService.getSlideLayoutDefinition(layout)[role];
    if (spot && !usual.hidden && slidePlaces.isPlace(spot) && !slidePlaces.isSame(spot, slidePlaces.placeOf(usual))) ownPlaces[role] = spot;
    const own = ownLook(places[role].look, role, layout, look);
    if (fonts[role] && fonts[role] !== font) own.font = fonts[role];
    // Only the words that look different from their title or text keep a look of their own.
    const shown = { ...textStyle.readTextStyle({ textStyle: { [role]: own } }, role, usual), font: own.font ?? font };
    const runs = textStyle.tidyRuns(
      places[role].words,
      places[role].runs.map(({ font: inFont, ...run }) => (inFont && inFont !== shown.font ? { ...run, font: inFont } : run)),
      shown
    );
    if (runs) own.runs = runs;
    if (Object.keys(own).length) style[role] = own;
  }
  return {
    found,
    skipped,
    isKnown,
    layout,
    fontFamily,
    comments,
    pace,
    title: places.title?.words || '',
    body: places.body?.words || '',
    ...(transition ? { transition } : {}),
    ...(Object.keys(ownPlaces).length ? { places: ownPlaces } : {}),
    ...(backdrop ? { backdrop } : {}),
    ...(Object.keys(style).length ? { textStyle: style } : {})
  };
}

const readDesign = async (zip, names, pictures) => ({
  ...(await deckMotion.readDesign({ zip, names, pictures, readLinks, readMedia, parse, linesOf })),
  authors: await extras.readAuthors(zip, parse)
});
const readSections = (zip, names, slides) => extras.readSections(zip, names, slides, { parse, readTargets });

const readShows = (zip, names, slides) => extras.readShows(zip, names, slides, { parse, readTargets });

const readShowSetup = zip => extras.readShowSetup(zip, { parse });

// The voice recorded for a slide. It lies in the corner, out of sight in the show.
function addVoice(slide, pptx, voice, pictures) {
  return WRITE.sound(slide, pptx, { sound: voice, label: 'Brightdesk recording' }, { x: 12.75, y: 6.95, w: 0.45, h: 0.45 }, { pictures });
}

module.exports = { nameOf, partName, addContent, addVoice, finish, readSlide, readDesign, readSections, readShows, readShowSetup, joinLines: extras.joinLines };

const fs = require('node:fs/promises');
const path = require('node:path');
const { TextDecoder } = require('node:util');
const appCatalog = require('./app-catalog');
const slideTypography = require('./slide-typography');
const slidesService = require('./slides-service');
const slideObjectsService = require('./slide-objects-service');
const shapeGeometry = require('./vendor/brightdesk-common-libs/shape-geometry');

const MAX_PROJECT_BYTES = 50 * 1024 * 1024;
const MAX_DOCUMENT_TEXT_BYTES = 10 * 1024 * 1024;
const MAX_SHEET_CELLS = 250_000;
const MAX_SLIDES = slidesService.MAX_SLIDES;
const MAX_PRESENTATION_NOTES_BYTES = slidesService.MAX_SPEAKER_NOTES_BYTES;
const KNOWN_APP_IDS = new Set(appCatalog.map(app => app.id));
const EXCLUDED_APP_IDS = new Set(['teams', 'outlook', 'onedrive']);

/*
 * Load format-specific libraries only when the corresponding format is used.
 * This keeps lightweight project/CSV operations and unit tests usable before
 * the full desktop dependency set has been installed. Every package remains
 * declared in package.json for normal application installs and release builds.
 */

function decodeUtf8(buffer, errorMessage) {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(buffer);
  } catch {
    throw new Error(errorMessage);
  }
}

function assertDocumentTextLimit(byteLength) {
  if (byteLength > MAX_DOCUMENT_TEXT_BYTES) {
    throw new Error('The imported document exceeds the 10 MB text limit.');
  }
}

function assertSheetDimensions(rowCount, columnCount) {
  if (!Number.isSafeInteger(rowCount) || !Number.isSafeInteger(columnCount) || rowCount < 0 || columnCount < 0) {
    throw new Error('The imported spreadsheet has invalid worksheet dimensions.');
  }
  const boundedRows = Math.max(1, rowCount);
  const boundedColumns = Math.max(1, columnCount);
  if (boundedRows > Math.floor(MAX_SHEET_CELLS / boundedColumns)) {
    throw new Error('The imported spreadsheet exceeds the 250,000-cell limit.');
  }
}

function assertSheetCellLimit(rows) {
  let cellCount = 0;
  for (const row of rows) {
    if (!Array.isArray(row)) continue;
    cellCount += row.length;
    if (cellCount > MAX_SHEET_CELLS) {
      throw new Error('The imported spreadsheet exceeds the 250,000-cell limit.');
    }
  }
}

function assertPresentationSlideLimit(slideCount) {
  if (slideCount > MAX_SLIDES) {
    throw new Error('The imported presentation exceeds the 2,000-slide limit.');
  }
}

function isPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function validateProject(project) {
  if (!isPlainObject(project)) throw new Error('This Brightdesk project is not a valid project object.');
  if (project.docs !== undefined && !isPlainObject(project.docs)) throw new Error('This Brightdesk project has an invalid document collection.');
  const docs = project.docs || {};
  for (const [appId, doc] of Object.entries(docs)) {
    if (EXCLUDED_APP_IDS.has(appId) || !KNOWN_APP_IDS.has(appId)) throw new Error(`This project contains an unsupported app module: ${appId}.`);
    if (!isPlainObject(doc)) throw new Error(`The ${appId} document is not valid.`);
    if (doc.title !== undefined && (typeof doc.title !== 'string' || Buffer.byteLength(doc.title, 'utf8') > 1000)) {
      throw new Error(`The ${appId} document has an invalid title.`);
    }
    if (appId === 'pages' && doc.html !== undefined && (typeof doc.html !== 'string' || Buffer.byteLength(doc.html, 'utf8') > MAX_DOCUMENT_TEXT_BYTES)) {
      throw new Error('The Brightdesk Pages document content is invalid or exceeds the 10 MB limit.');
    }
    if (appId === 'notes' && doc.text !== undefined && (typeof doc.text !== 'string' || Buffer.byteLength(doc.text, 'utf8') > MAX_DOCUMENT_TEXT_BYTES)) {
      throw new Error('The Brightdesk Notes content is invalid or exceeds the 10 MB limit.');
    }
    if (appId === 'sheets' && doc.cells !== undefined) {
      if (!Array.isArray(doc.cells)) throw new Error('The Brightdesk Sheets workbook has an invalid cell grid.');
      let cellCount = 0;
      for (const row of doc.cells) {
        if (!Array.isArray(row)) throw new Error('The Brightdesk Sheets workbook contains an invalid row.');
        cellCount += row.length;
        if (cellCount > MAX_SHEET_CELLS) throw new Error('The Brightdesk Sheets workbook exceeds the 250,000-cell project limit.');
        if (row.some(cell => cell !== null && !['string', 'number', 'boolean'].includes(typeof cell))) {
          throw new Error('The Brightdesk Sheets workbook contains an unsupported cell value.');
        }
      }
    }
    if (appId === 'slides' && doc.slides !== undefined) {
      if (!Array.isArray(doc.slides) || doc.slides.length > MAX_SLIDES) throw new Error('The Brightdesk Decks presentation has an invalid slide collection.');
      slidesService.normalizePresentation(doc, { strictSelection: true });
      assertPresentationNotesLimit(doc.slides);
    }
  }
  let serialized;
  try { serialized = JSON.stringify(project); } catch { throw new Error('This Brightdesk project cannot be saved as JSON.'); }
  if (Buffer.byteLength(serialized, 'utf8') > MAX_PROJECT_BYTES) throw new Error('This Brightdesk project exceeds the 50 MB size limit.');
  return project;
}

function addSlideShapeToPptx(slide, pptx, shape) {
  slideObjectsService.validateSlideObject(shape);
  if (shape.type === 'connector') {
    const deltaX = shape.endX - shape.startX;
    const deltaY = shape.endY - shape.startY;
    const x = Math.min(shape.startX, shape.endX) / 96;
    const y = Math.min(shape.startY, shape.endY) / 96;
    const w = Math.max(Math.abs(deltaX) / 96, 0.001);
    const h = Math.max(Math.abs(deltaY) / 96, 0.001);
    const lineType = pptx.ShapeType?.line || 'line';
    slide.addShape(lineType, {
      x, y, w, h,
      flipV: deltaX * deltaY < 0,
      line: {
        color: shape.stroke.slice(1),
        width: shape.strokeWidth * 0.75,
        ...(shape.endArrow ? { endArrowType: 'triangle' } : {})
      }
    });
    return 'connector';
  }
  const presetByShape = {
    rectangle: 'rect',
    ellipse: 'ellipse',
    polygon: ({
      3: 'triangle',
      5: 'pentagon',
      6: 'hexagon',
      8: 'octagon',
      10: 'decagon',
      12: 'dodecagon'
    })[shape.sides],
    star: shape.points === 5 && shape.depth === 0.45 ? 'star5' : null
  };
  const hasRoundedCorners = Number(shape.cornerRadius || 0) > 0;
  const isDefaultStar = shape.type === 'star' && shape.points === 5 && shape.depth === 0.45;
  const presetName = hasRoundedCorners ? null : (shape.type === 'star' ? (isDefaultStar ? 'star5' : null) : presetByShape[shape.type]);
  const preset = presetName && pptx.ShapeType ? pptx.ShapeType[presetName] : null;
  const options = {
    x: shape.x / 96,
    y: shape.y / 96,
    w: shape.width / 96,
    h: shape.height / 96,
    rotate: shape.rotation || 0,
    fill: { color: shape.fill.slice(1) },
    line: shape.strokeWidth === 0
      ? { color: shape.stroke.slice(1), width: 0.1, transparency: 100 }
      : { color: shape.stroke.slice(1), width: shape.strokeWidth * 0.75 }
  };

  if (preset) {
    slide.addShape(preset, options);
    return 'native';
  }

  const pathData = shapeGeometry.createShapePath({
    type: shape.type,
    width: shape.width,
    height: shape.height,
    sides: shape.sides,
    points: shape.points,
    depth: shape.depth,
    cornerRadius: shape.cornerRadius
  });
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg"',
    ` width="${shape.width}" height="${shape.height}" viewBox="0 0 ${shape.width} ${shape.height}">`,
    `<path d="${pathData}" fill="${shape.fill}" stroke="${shape.stroke}" stroke-width="${shape.strokeWidth}" stroke-linejoin="round"/></svg>`
  ].join('');
  slide.addImage({
    data: `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`,
    x: options.x, y: options.y, w: options.w, h: options.h, rotate: options.rotate
  });
  return 'svg';
}

function cleanFileName(value) {
  return String(value || 'Brightdesk file').replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').slice(0, 120) || 'Brightdesk file';
}
function parseDelimited(text, delimiter) {
  const rows = [];
  let row = [], cell = '', quoted = false, quoteClosed = false, fieldStarted = false, cellCount = 0;
  const pushCell = () => {
    cellCount++;
    if (cellCount > MAX_SHEET_CELLS) {
      throw new Error('The imported spreadsheet exceeds the 250,000-cell limit.');
    }
    row.push(cell);
    cell = '';
    quoteClosed = false;
    fieldStarted = false;
  };
  const rejectMalformedQuotes = () => {
    throw new Error('This delimited file contains invalid quotation marks.');
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const isNewline = ch === '\n' || ch === '\r';

    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; }
        else { quoted = false; quoteClosed = true; }
      } else cell += ch;
      continue;
    }

    if (quoteClosed) {
      if (ch === delimiter) { pushCell(); continue; }
      if (isNewline) {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        pushCell();
        rows.push(row);
        row = [];
        continue;
      }
      rejectMalformedQuotes();
    }

    if (ch === '"') {
      if (fieldStarted) rejectMalformedQuotes();
      quoted = true;
      fieldStarted = true;
    } else if (ch === delimiter) {
      pushCell();
    } else if (isNewline) {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      pushCell();
      rows.push(row);
      row = [];
    } else {
      cell += ch;
      fieldStarted = true;
    }
  }

  if (quoted) rejectMalformedQuotes();
  if (fieldStarted || row.length) {
    pushCell();
    rows.push(row);
  }
  return rows;
}
function parseCsv(text) { return parseDelimited(text, ','); }
function parseTsv(text) { return parseDelimited(text, '\t'); }
function ensureExtension(filePath, defaultExtension) {
  const extension = String(defaultExtension || '').replace(/^\./, '');
  if (!extension) return filePath;
  const currentExtension = path.extname(filePath);
  if (currentExtension && currentExtension !== '.') return filePath;
  const basePath = currentExtension === '.' ? filePath.slice(0, -1) : filePath;
  return `${basePath}.${extension}`;
}

function collectXmlText(value, output = []) {
  if (Array.isArray(value)) value.forEach(item => collectXmlText(item, output));
  else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (key === 'a:t' || key === 't') {
        if (Array.isArray(child)) child.forEach(v => output.push(String(v)));
        else if (child !== undefined && typeof child !== 'object') output.push(String(child));
      } else collectXmlText(child, output);
    }
  }
  return output;
}

function xmlArray(value) {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

async function findPowerPointNotesPart(zip, slidePart) {
  const relationshipsPart = path.posix.join(
    path.posix.dirname(slidePart),
    '_rels',
    path.posix.basename(slidePart) + '.rels'
  );
  const relationshipsFile = zip.file(relationshipsPart);
  if (!relationshipsFile) return null;

  const { XMLParser } = require('fast-xml-parser');
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    removeNSPrefix: true
  });
  let parsed;
  try {
    parsed = parser.parse(await relationshipsFile.async('string'));
  } catch {
    return null;
  }

  const relationships = xmlArray(parsed.Relationships?.Relationship);
  const notesRelationship = relationships.find(item =>
    String(item?.['@_Type'] || '').endsWith('/notesSlide')
  );
  if (!notesRelationship || String(notesRelationship['@_TargetMode'] || '').toLowerCase() === 'external') return null;

  let target = String(notesRelationship['@_Target'] || '').trim();
  if (!target || /^[a-z][a-z0-9+.-]*:/i.test(target) || /[?#]/.test(target)) return null;
  try {
    target = decodeURIComponent(target);
  } catch {
    return null;
  }

  target = target.replace(/\\/g, '/');
  const resolved = target.startsWith('/')
    ? path.posix.normalize(target.replace(/^\/+/, ''))
    : path.posix.normalize(path.posix.join(path.posix.dirname(slidePart), target));
  if (!resolved.startsWith('ppt/notesSlides/') || resolved.endsWith('/')) return null;
  return resolved;
}

async function readPowerPointSpeakerNotes(zip, slidePart) {
  const notesPart = await findPowerPointNotesPart(zip, slidePart);
  if (!notesPart) return '';
  const notesFile = zip.file(notesPart);
  if (!notesFile) return '';
  if ((notesFile._data?.uncompressedSize || 0) > MAX_PRESENTATION_NOTES_BYTES * 2) {
    throw new Error('A PowerPoint speaker-notes XML part exceeds the 2 MB safety limit.');
  }

  const { XMLParser } = require('fast-xml-parser');
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    removeNSPrefix: true,
    trimValues: false
  });
  let parsed;
  try {
    parsed = parser.parse(await notesFile.async('string'));
  } catch {
    throw new Error('The PowerPoint presentation contains invalid speaker-notes XML.');
  }

  const notesRoot = parsed.notes || parsed;
  const shapes = xmlArray(notesRoot.cSld?.spTree?.sp);
  const bodyPlaceholder = shapes.find(shape => shape?.nvSpPr?.nvPr?.ph?.['@_type'] === 'body');
  if (!bodyPlaceholder) return '';

  const paragraphs = xmlArray(bodyPlaceholder.txBody?.p);
  const notes = paragraphs
    .map(paragraph => collectXmlText(paragraph).join(''))
    .join('\n')
    .replace(/\r\n/g, '\n')
    .trimEnd();
  if (Buffer.byteLength(notes, 'utf8') > MAX_PRESENTATION_NOTES_BYTES) {
    throw new Error('A PowerPoint speaker-notes page exceeds the 1 MB limit.');
  }
  return notes;
}

function assertPresentationNotesLimit(slides) {
  let totalBytes = 0;
  for (const slide of slides) {
    const notes = slide.notes === undefined ? '' : slide.notes;
    if (typeof notes !== 'string') {
      throw new Error('The Brightdesk slide contains invalid speaker notes.');
    }
    const noteBytes = Buffer.byteLength(notes, 'utf8');
    if (noteBytes > MAX_PRESENTATION_NOTES_BYTES) {
      throw new Error('The Brightdesk slide speaker notes exceed the 1 MB limit.');
    }
    totalBytes += noteBytes;
    if (totalBytes > MAX_PRESENTATION_NOTES_BYTES) {
      throw new Error('The Brightdesk presentation speaker notes exceed the 1 MB total limit.');
    }
  }
}

async function openOfficeFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const stat = await fs.stat(filePath);
  if (stat.size > 50 * 1024 * 1024) throw new Error('This file is over the 50 MB import limit.');
  const buffer = await fs.readFile(filePath);
  if (ext === '.docx') {
    const mammoth = require('mammoth');
    const result = await mammoth.convertToHtml({ buffer });
    assertDocumentTextLimit(Buffer.byteLength(result.value, 'utf8'));
    return { kind: 'pages', title: path.basename(filePath, ext), html: result.value, warnings: result.messages.map(m => m.message) };
  }
  if (ext === '.xlsx' || ext === '.xlsm') {
    const ExcelJS = require('exceljs');
    const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(buffer);
    const sheet = workbook.worksheets[0];
    if (!sheet) return { kind: 'sheets', title: path.basename(filePath, ext), cells: [[]] };
    assertSheetDimensions(sheet.rowCount, sheet.columnCount);
    const rows = [];
    sheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
      rows[rowNumber - 1] = [];
      row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        rows[rowNumber - 1][colNumber - 1] = cell.formula ? `=${cell.formula}` : (cell.value?.result ?? cell.value ?? '');
      });
    });
    assertSheetCellLimit(rows);
    return { kind: 'sheets', title: path.basename(filePath, ext), cells: rows };
  }
  if (ext === '.csv' || ext === '.tsv') {
    const text = decodeUtf8(buffer, 'This imported file is not valid UTF-8 text.').replace(/^\uFEFF/, '');
    const rows = ext === '.tsv' ? parseTsv(text) : parseCsv(text);
    assertSheetCellLimit(rows);
    return { kind: 'sheets', title: path.basename(filePath, ext), cells: rows };
  }
  if (ext === '.pptx') {
    const JSZip = require('jszip');
    const { XMLParser } = require('fast-xml-parser');
    const zip = await JSZip.loadAsync(buffer);
    const slideEntries = Object.values(zip.files).filter(entry => /^ppt\/slides\/slide\d+\.xml$/.test(entry.name));
    const totalSlideBytes = slideEntries.reduce((total, entry) => total + (entry._data?.uncompressedSize || 0), 0);
    if (totalSlideBytes > 50 * 1024 * 1024) throw new Error('The presentation contains too much uncompressed slide XML to import safely.');
    const names = Object.keys(zip.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b) => Number(a.match(/slide(\d+)/)[1]) - Number(b.match(/slide(\d+)/)[1]));
    assertPresentationSlideLimit(names.length);
    const parser = new XMLParser({ ignoreAttributes: true, removeNSPrefix: false });
    const slides = [];
    let totalNotesBytes = 0;
    for (const name of names) {
      const xml = await zip.files[name].async('string');
      const texts = collectXmlText(parser.parse(xml)).filter(Boolean);
      const notes = await readPowerPointSpeakerNotes(zip, name);
      totalNotesBytes += Buffer.byteLength(notes, 'utf8');
      if (totalNotesBytes > MAX_PRESENTATION_NOTES_BYTES) {
        throw new Error('The imported presentation speaker notes exceed the 1 MB total limit.');
      }
      slides.push({ title: texts[0] || ('Slide ' + (slides.length + 1)), body: texts.slice(1).join('\n'), notes, layout: slidesService.DEFAULT_SLIDE_LAYOUT, objects: [] });
    }
    return { kind: 'slides', title: path.basename(filePath, ext), slides: slides.length ? slides : [{ title: 'Imported presentation', body: '', notes: '', layout: slidesService.DEFAULT_SLIDE_LAYOUT, objects: [] }] };
  }
  if (ext === '.txt' || ext === '.md' || ext === '.html') {
    assertDocumentTextLimit(buffer.byteLength);
    const text = decodeUtf8(buffer, 'This imported file is not valid UTF-8 text.');
    return { kind: ext === '.txt' ? 'notes' : 'pages', title: path.basename(filePath, ext), text, html: ext === '.html' ? text : undefined };
  }
  if (ext === '.bdesk') {
    const jsonText = decodeUtf8(buffer, 'This Brightdesk project file is not valid UTF-8 JSON.');
    let project;
    try { project = JSON.parse(jsonText); }
    catch { throw new Error('This Brightdesk project file is not valid JSON.'); }
    return validateProject(project);
  }
  throw new Error(`Brightdesk cannot open ${ext || 'this file type'} yet. Supported: DOCX, XLSX, CSV, PPTX, TXT, MD, HTML and BDESK.`);
}
function htmlToBlocks(html) {
  const stripped = String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|h[1-6]|li)>/gi, '\n');
  const noTags = stripped.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
  return noTags.split(/\n+/).map(text => text.trim()).filter(Boolean);
}
async function exportOfficeFile(payload, filePath) {
  const kind = payload.kind;
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.bdesk') {
    const project = validateProject(payload.project);
    await fs.writeFile(filePath, JSON.stringify(project, null, 2));
    return;
  }
  if (kind === 'pages' && ext === '.docx') {
    const { Document, Packer, Paragraph, TextRun, HeadingLevel } = require('docx');
    const blocks = payload.blocks?.length ? payload.blocks : htmlToBlocks(payload.html).map(text => ({ text, type: 'paragraph' }));
    const children = blocks.map(block => new Paragraph({
      heading: block.type === 'h1' ? HeadingLevel.HEADING_1 : block.type === 'h2' ? HeadingLevel.HEADING_2 : undefined,
      bullet: block.type === 'li' ? { indent: 360 } : undefined,
      children: [new TextRun({ text: block.text || '', bold: !!block.bold, italics: !!block.italic, underline: block.underline ? {} : undefined })]
    }));
    const doc = new Document({ sections: [{ children }] });
    await fs.writeFile(filePath, await Packer.toBuffer(doc)); return;
  }
  if (kind === 'sheets' && (ext === '.xlsx' || ext === '.xlsm')) {
    const ExcelJS = require('exceljs');
    const workbook = new ExcelJS.Workbook(); const sheet = workbook.addWorksheet(payload.title || 'Sheet 1');
    (payload.rows || []).forEach((row, r) => row.forEach((value, c) => {
      const cell = sheet.getCell(r + 1, c + 1);
      if (typeof value === 'string' && value.startsWith('=')) cell.value = { formula: value.slice(1) };
      else cell.value = value === '' || value == null ? null : (Number.isFinite(Number(value)) && String(value).trim() !== '' ? Number(value) : value);
    }));
    sheet.views = [{ state: 'frozen', ySplit: 1, xSplit: 1 }];
    sheet.columns.forEach(col => { col.width = 16; });
    await workbook.xlsx.writeFile(filePath); return;
  }
  if (kind === 'sheets' && ext === '.csv') {
    const csv = (payload.rows || []).map(row => row.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    await fs.writeFile(filePath, '\uFEFF' + csv, 'utf8'); return;
  }
  if (kind === 'slides' && ext === '.pptx') {
    const PptxGenJS = require('pptxgenjs');
    const pptx = new PptxGenJS(); pptx.layout = 'LAYOUT_WIDE'; pptx.author = 'Brightdesk'; pptx.subject = 'Brightdesk presentation';
    for (const data of (payload.slides || [])) {
      const slide = pptx.addSlide(); slide.background = { color: 'F6F5FF' };
      const slideFontFamily = slideTypography.getExportFontFamily(data);
      const layout = slidesService.getSlideLayoutDefinition(data.layout || slidesService.DEFAULT_SLIDE_LAYOUT);
      slide.addText(data.title || '', { ...layout.title, fontFace: slideFontFamily, bold: true, color: '38356F' });
      slide.addText(data.body || '', { ...layout.body, fontFace: slideFontFamily, color: '55566B', breakLine: false });
      const objects = data.objects === undefined ? [] : data.objects;
      if (!Array.isArray(objects) || objects.length > slideObjectsService.MAX_SLIDE_OBJECTS) throw new Error('This slide contains an invalid shape collection.');
      for (const shape of objects) addSlideShapeToPptx(slide, pptx, shape);
      const speakerNotes = data.notes === undefined ? '' : data.notes;
      if (typeof speakerNotes !== 'string') throw new Error('This slide contains invalid speaker notes.');
      if (speakerNotes.length) slide.addNotes(speakerNotes);
    }
    assertPresentationNotesLimit(payload.slides || []);
    await pptx.writeFile({ fileName: filePath }); return;
  }
  if (kind === 'pages' && ext === '.html') { await fs.writeFile(filePath, payload.html || '', 'utf8'); return; }
  if (kind === 'notes' && (ext === '.md' || ext === '.txt')) { await fs.writeFile(filePath, payload.text || '', 'utf8'); return; }
  throw new Error(`This export format is not available for ${kind}.`);
}
module.exports = { cleanFileName, parseCsv, parseTsv, ensureExtension, openOfficeFile, exportOfficeFile, validateProject, assertSheetDimensions, addSlideShapeToPptx };

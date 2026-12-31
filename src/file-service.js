const fs = require('node:fs/promises');
const path = require('node:path');
const { writeFileSafely } = require('./safe-save');
const { TextDecoder } = require('node:util');
const appCatalog = require('./app-catalog');
const slideTypography = require('./slide-typography');
const slidesService = require('./slides-service');
const slideTextStyle = require('./slide-text-style');
const slideObjectsService = require('./slide-objects-service');
const slideContent = require('./slide-content');
const deckPptx = require('./deck-pptx');
const officePassword = require('./office-password');
const deckMotion = require('./deck-pptx-motion');
const slideMaster = require('./slide-master');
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
      slideContent.checkPictures(doc.pictures);
    }
  }
  let serialized;
  try {
    serialized = JSON.stringify(project);
  } catch {
    throw new Error('This Brightdesk project cannot be saved as JSON.');
  }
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
      x,
      y,
      w,
      h,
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
    polygon: {
      3: 'triangle',
      5: 'pentagon',
      6: 'hexagon',
      8: 'octagon',
      10: 'decagon',
      12: 'dodecagon'
    }[shape.sides],
    star: shape.points === 5 && shape.depth === 0.45 ? 'star5' : null
  };
  const hasRoundedCorners = Number(shape.cornerRadius || 0) > 0;
  const isDefaultStar = shape.type === 'star' && shape.points === 5 && shape.depth === 0.45;
  const presetName = hasRoundedCorners ? null : shape.type === 'star' ? (isDefaultStar ? 'star5' : null) : presetByShape[shape.type];
  const preset = presetName && pptx.ShapeType ? pptx.ShapeType[presetName] : null;
  const options = {
    x: shape.x / 96,
    y: shape.y / 96,
    w: shape.width / 96,
    h: shape.height / 96,
    rotate: shape.rotation || 0,
    fill: { color: shape.fill.slice(1) },
    line:
      shape.strokeWidth === 0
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
    x: options.x,
    y: options.y,
    w: options.w,
    h: options.h,
    rotate: options.rotate
  });
  return 'svg';
}

function cleanFileName(value) {
  return (
    String(value || 'Brightdesk file')
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
      .slice(0, 120) || 'Brightdesk file'
  );
}
function parseDelimited(text, delimiter) {
  const rows = [];
  let row = [],
    cell = '',
    quoted = false,
    quoteClosed = false,
    fieldStarted = false,
    cellCount = 0;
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
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
          quoteClosed = true;
        }
      } else cell += ch;
      continue;
    }

    if (quoteClosed) {
      if (ch === delimiter) {
        pushCell();
        continue;
      }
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
function parseCsv(text) {
  return parseDelimited(text, ',');
}
function parseTsv(text) {
  return parseDelimited(text, '\t');
}
function ensureExtension(filePath, defaultExtension) {
  const extension = String(defaultExtension || '').replace(/^\./, '');
  if (!extension) return filePath;
  const currentExtension = path.extname(filePath);
  if (currentExtension && currentExtension !== '.') return filePath;
  const basePath = currentExtension === '.' ? filePath.slice(0, -1) : filePath;
  return `${basePath}.${extension}`;
}

const POWERPOINT_DEFAULT_SLIDE_SIZE = Object.freeze({ width: 12192000, height: 6858000 });
const POWERPOINT_THEME_COLOURS = Object.freeze({
  dk1: '#000000',
  lt1: '#FFFFFF',
  dk2: '#44546A',
  lt2: '#E7E6E6',
  accent1: '#4472C4',
  accent2: '#ED7D31',
  accent3: '#A5A5A5',
  accent4: '#FFC000',
  accent5: '#5B9BD5',
  accent6: '#70AD47',
  hlink: '#0563C1',
  folHlink: '#954F72',
  tx1: '#000000',
  bg1: '#FFFFFF',
  tx2: '#44546A',
  bg2: '#E7E6E6'
});

function xmlNodeArray(value) {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function xmlAttribute(node, name) {
  if (!node || typeof node !== 'object') return undefined;
  return node['@_' + name];
}

function xmlNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

async function readPowerPointSlideSize(zip, parser) {
  const file = zip.file('ppt/presentation.xml');
  if (!file) return POWERPOINT_DEFAULT_SLIDE_SIZE;
  try {
    const parsed = parser.parse(await file.async('string'));
    const root = parsed['p:presentation'] || parsed;
    const slideSize = root['p:sldSz'];
    const width = xmlNumber(xmlAttribute(slideSize, 'cx'));
    const height = xmlNumber(xmlAttribute(slideSize, 'cy'));
    if (width > 0 && height > 0) return { width, height };
  } catch {
    // A missing or malformed presentation size falls back to the standard widescreen canvas.
  }
  return POWERPOINT_DEFAULT_SLIDE_SIZE;
}

function powerPointColour(fill, fallback) {
  if (!fill || typeof fill !== 'object') return fallback;
  if (fill['a:noFill'] !== undefined) return fallback;
  const srgb = fill['a:srgbClr'];
  const rgb = xmlAttribute(srgb, 'val');
  if (typeof rgb === 'string' && /^[0-9a-f]{6}$/i.test(rgb)) return '#' + rgb.toUpperCase();
  const scheme = fill['a:schemeClr'];
  const schemeName = xmlAttribute(scheme, 'val');
  if (typeof schemeName === 'string' && POWERPOINT_THEME_COLOURS[schemeName]) return POWERPOINT_THEME_COLOURS[schemeName];
  const system = fill['a:sysClr'];
  const systemRgb = xmlAttribute(system, 'lastClr');
  if (typeof systemRgb === 'string' && /^[0-9a-f]{6}$/i.test(systemRgb)) return '#' + systemRgb.toUpperCase();
  return fallback;
}

function powerPointLineStyle(properties) {
  const line = properties && properties['a:ln'];
  if (!line || line['a:noFill'] !== undefined) {
    return { stroke: '#39366E', strokeWidth: 0 };
  }
  const fill = line['a:solidFill'];
  const stroke = powerPointColour(fill, '#39366E');
  const emuWidth = xmlNumber(xmlAttribute(line, 'w'));
  const strokeWidth = emuWidth === null ? 2 : Math.max(0, Math.min(24, emuWidth / 9525));
  return { stroke, strokeWidth };
}

function powerPointPreset(preset) {
  const map = {
    rect: { type: 'rectangle' },
    roundRect: { type: 'rectangle', cornerRadius: 18 },
    ellipse: { type: 'ellipse' },
    triangle: { type: 'polygon', sides: 3 },
    line: { type: 'connector' },
    lineInv: { type: 'connector' },
    pentagon: { type: 'polygon', sides: 5 },
    hexagon: { type: 'polygon', sides: 6 },
    heptagon: { type: 'polygon', sides: 7 },
    octagon: { type: 'polygon', sides: 8 },
    decagon: { type: 'polygon', sides: 10 },
    dodecagon: { type: 'polygon', sides: 12 },
    star4: { type: 'star', points: 4, depth: 0.45 },
    star5: { type: 'star', points: 5, depth: 0.45 },
    star6: { type: 'star', points: 6, depth: 0.45 },
    star8: { type: 'star', points: 8, depth: 0.45 },
    star10: { type: 'star', points: 10, depth: 0.45 },
    star12: { type: 'star', points: 12, depth: 0.45 }
  };
  return map[preset] || null;
}

function pptxPosition(value, total, slideUnits) {
  return Math.round((value / total) * slideUnits * 100) / 100;
}

function readPowerPointTransform(properties, slideSize, allowZeroHeight = false) {
  const transform = properties && properties['a:xfrm'];
  const offset = transform && transform['a:off'];
  const extent = transform && transform['a:ext'];
  if (!offset || !extent) return null;
  const x = xmlNumber(xmlAttribute(offset, 'x'));
  const y = xmlNumber(xmlAttribute(offset, 'y'));
  const cx = xmlNumber(xmlAttribute(extent, 'cx'));
  const cy = xmlNumber(xmlAttribute(extent, 'cy'));
  if ([x, y, cx, cy].some(value => value === null) || cx < 0 || cy < 0 || (allowZeroHeight ? cx <= 0 && cy <= 0 : cx <= 0 || cy <= 0)) return null;
  const left = Math.max(0, Math.min(1280, pptxPosition(x, slideSize.width, 1280)));
  const top = Math.max(0, Math.min(720, pptxPosition(y, slideSize.height, 720)));
  const width = Math.max(0, Math.min(1280 - left, pptxPosition(cx, slideSize.width, 1280)));
  const height = Math.max(0, Math.min(720 - top, pptxPosition(cy, slideSize.height, 720)));
  if ((!allowZeroHeight && (width <= 0 || height <= 0)) || (allowZeroHeight && width <= 0 && height <= 0)) return null;
  const rawRotation = xmlNumber(xmlAttribute(transform, 'rot')) || 0;
  const degrees = ((((rawRotation / 60000) % 360) + 540) % 360) - 180;
  return {
    x: left,
    y: top,
    width,
    height,
    rotation: Math.round(degrees * 100) / 100,
    flipH: ['1', 'true'].includes(String(xmlAttribute(transform, 'flipH')).toLowerCase()),
    flipV: ['1', 'true'].includes(String(xmlAttribute(transform, 'flipV')).toLowerCase())
  };
}

function hasPowerPointShapeText(shape) {
  // Skip every editable PowerPoint text box, even an empty one. Text stays in
  // the extracted slide title/body instead of being misclassified as a blank rectangle.
  return !!(shape && shape['p:txBody']);
}

function powerPointConnectorHasArrow(properties) {
  const line = properties && properties['a:ln'];
  if (!line) return false;
  return ['a:tailEnd', 'a:headEnd'].some(key => {
    const end = line[key];
    if (!end) return false;
    const type = xmlAttribute(end, 'type');
    return type !== undefined && String(type).toLowerCase() !== 'none';
  });
}

function extractPowerPointSlideObjects(parsedSlide, slideSize = POWERPOINT_DEFAULT_SLIDE_SIZE) {
  const root = parsedSlide && (parsedSlide['p:sld'] || parsedSlide);
  const tree = root && root['p:cSld'] && root['p:cSld']['p:spTree'];
  if (!tree || typeof tree !== 'object') return { objects: [], ids: [], skipped: 0 };
  const objects = [];
  // The number PowerPoint gives each thing, to keep the order they are stacked in.
  const ids = [];
  let skipped = 0;

  for (const shape of xmlNodeArray(tree['p:sp'])) {
    if (hasPowerPointShapeText(shape)) continue;
    const properties = shape && shape['p:spPr'];
    const geometry = properties && properties['a:prstGeom'];
    const presetName = xmlAttribute(geometry, 'prst');
    const preset = powerPointPreset(presetName);
    const transform = readPowerPointTransform(properties, slideSize, preset?.type === 'connector');
    if (!preset || !transform || (preset.type !== 'connector' && (transform.flipH || transform.flipV))) {
      if (properties || geometry) skipped += 1;
      continue;
    }
    if (objects.length >= slideObjectsService.MAX_SLIDE_OBJECTS) {
      skipped += 1;
      continue;
    }
    const line = powerPointLineStyle(properties);
    try {
      if (preset.type === 'connector') {
        let startX = transform.x;
        let startY = transform.y;
        let endX = Math.min(1280, transform.x + transform.width);
        let endY = Math.min(720, transform.y + transform.height);
        if (transform.flipH) [startX, endX] = [endX, startX];
        if (transform.flipV || presetName === 'lineInv') [startY, endY] = [endY, startY];
        if (startX === endX && startY === endY) {
          skipped += 1;
          continue;
        }
        slideObjectsService.createSlideConnector(
          { objects },
          {
            startX,
            startY,
            endX,
            endY,
            stroke: line.stroke,
            strokeWidth: line.strokeWidth,
            endArrow: powerPointConnectorHasArrow(properties)
          }
        );
        ids.push(xmlAttribute(shape['p:nvSpPr']?.['p:cNvPr'], 'id'));
        continue;
      }
      const fill = powerPointColour(properties['a:solidFill'], '#F4C25D');
      const shapeOptions = {
        ...transform,
        ...preset,
        fill,
        stroke: line.stroke,
        strokeWidth: line.strokeWidth,
        label: preset.type === 'polygon' ? 'Polygon' : preset.type[0].toUpperCase() + preset.type.slice(1)
      };
      slideObjectsService.createSlideObject({ objects }, preset.type, shapeOptions);
      ids.push(xmlAttribute(shape['p:nvSpPr']?.['p:cNvPr'], 'id'));
    } catch {
      skipped += 1;
    }
  }

  for (const connector of xmlNodeArray(tree['p:cxnSp'])) {
    const properties = connector && connector['p:spPr'];
    const transform = readPowerPointTransform(properties, slideSize, true);
    if (!transform) {
      skipped += 1;
      continue;
    }
    if (objects.length >= slideObjectsService.MAX_SLIDE_OBJECTS) {
      skipped += 1;
      continue;
    }
    let startX = transform.x;
    let startY = transform.y;
    let endX = Math.min(1280, transform.x + transform.width);
    let endY = Math.min(720, transform.y + transform.height);
    if (transform.flipH) [startX, endX] = [endX, startX];
    if (transform.flipV) [startY, endY] = [endY, startY];
    if (startX === endX && startY === endY) {
      skipped += 1;
      continue;
    }
    const line = powerPointLineStyle(properties);
    const lineProperties = properties && properties['a:ln'];
    const arrow =
      lineProperties &&
      ((lineProperties['a:tailEnd'] && xmlAttribute(lineProperties['a:tailEnd'], 'type') !== 'none') ||
        (lineProperties['a:headEnd'] && xmlAttribute(lineProperties['a:headEnd'], 'type') !== 'none'));
    try {
      slideObjectsService.createSlideConnector(
        { objects },
        {
          startX,
          startY,
          endX,
          endY,
          stroke: line.stroke,
          strokeWidth: line.strokeWidth,
          endArrow: !!arrow
        }
      );
      ids.push(xmlAttribute(connector['p:nvCxnSpPr']?.['p:cNvPr'], 'id'));
    } catch {
      skipped += 1;
    }
  }

  skipped += xmlNodeArray(tree['p:pic']).length;
  skipped += xmlNodeArray(tree['p:grpSp']).length;
  return { objects, ids, skipped };
}

function collectXmlText(value, output = []) {
  if (Array.isArray(value)) value.forEach(item => collectXmlText(item, output));
  else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (key === 'a:t' || key === 't') {
        const values = Array.isArray(child) ? child : [child];
        for (const item of values) {
          if (item && typeof item === 'object' && item['#text'] !== undefined) output.push(String(item['#text']));
          else if (item !== undefined && item !== null && typeof item !== 'object') output.push(String(item));
        }
      } else if (key !== '#text' && !key.startsWith('@_')) {
        collectXmlText(child, output);
      }
    }
  }
  return output;
}

function xmlArray(value) {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

async function findPowerPointNotesPart(zip, slidePart) {
  const relationshipsPart = path.posix.join(path.posix.dirname(slidePart), '_rels', path.posix.basename(slidePart) + '.rels');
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
  const notesRelationship = relationships.find(item => String(item?.['@_Type'] || '').endsWith('/notesSlide'));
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

async function openOfficeFile(filePath, { password } = {}) {
  const ext = path.extname(filePath).toLowerCase();
  const stat = await fs.stat(filePath);
  if (stat.size > 50 * 1024 * 1024) throw new Error('This file is over the 50 MB import limit.');
  let buffer = await fs.readFile(filePath);
  if (officePassword.isLocked(buffer)) buffer = officePassword.unlock(buffer, password);

  let deckcraftNativeImport = null;
  let deckcraftNativeImportError = null;
  if (path.extname(filePath).toLowerCase() === '.pptx') {
    try {
      deckcraftNativeImport = require('./deckcraft-native-service').importPptx(buffer);
    } catch (error) {
      deckcraftNativeImportError = error;
    }
  }
  if (ext === '.docx') {
    const mammoth = require('mammoth');
    const result = await mammoth.convertToHtml({ buffer });
    assertDocumentTextLimit(Buffer.byteLength(result.value, 'utf8'));
    return { kind: 'pages', title: path.basename(filePath, ext), html: result.value, warnings: result.messages.map(m => m.message) };
  }
  if (ext === '.xlsx' || ext === '.xlsm') {
    const ExcelJS = require('exceljs');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);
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
  if (ext === '.ppt' || ext === '.pps') {
    const { slides, pictures, warnings } = require('./ppt-file').openPpt(buffer);
    assertPresentationSlideLimit(slides.length);
    assertPresentationNotesLimit(slides);
    return {
      kind: 'slides',
      title: path.basename(filePath, ext),
      slides,
      theme: 'paper',
      ...(Object.keys(pictures).length ? { pictures: slideContent.checkPictures(pictures) } : {}),
      warnings
    };
  }
  if (ext === '.pptx') {
    const JSZip = require('jszip');
    const { XMLParser } = require('fast-xml-parser');
    const zip = await JSZip.loadAsync(buffer);
    const slideEntries = Object.values(zip.files).filter(entry => /^ppt\/slides\/slide\d+\.xml$/.test(entry.name));
    const totalSlideBytes = slideEntries.reduce((total, entry) => total + (entry._data?.uncompressedSize || 0), 0);
    if (totalSlideBytes > 50 * 1024 * 1024) throw new Error('The presentation contains too much uncompressed slide XML to import safely.');
    const names = Object.keys(zip.files)
      .filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n))
      .sort((a, b) => Number(a.match(/slide(\d+)/)[1]) - Number(b.match(/slide(\d+)/)[1]));
    assertPresentationSlideLimit(names.length);
    const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_', removeNSPrefix: false });
    const slideSize = await readPowerPointSlideSize(zip, parser);
    const fallbackSlides = [];
    const pictures = {};
    const warnings = [];
    let totalNotesBytes = 0;
    const known = [];
    const design = await deckPptx.readDesign(zip, names, pictures);
    const clicksRead = [];
    for (const name of names) {
      const xml = await zip.files[name].async('string');
      const read = await deckPptx.readSlide({
        zip,
        part: name,
        xml,
        slideSize,
        pictures,
        design,
        readTransform: readPowerPointTransform,
        readShapes: extractPowerPointSlideObjects
      });
      const importedObjects = { objects: [] };
      const linesRead = [];
      const numbered = new Map();
      let skipped = read.skipped;
      for (const item of read.found) {
        // When the slide could not be read box by box, its words stay together in the title and text.
        if (item.type === 'text' && !read.isKnown) continue;
        try {
          if (item.shape && importedObjects.objects.length < slideObjectsService.MAX_SLIDE_OBJECTS) importedObjects.objects.push(item.shape);
          else if (item.line) linesRead.push({ line: slideObjectsService.createSlideConnector(importedObjects, item.line), from: item.from, to: item.to });
          else slideObjectsService.createSlideObject(importedObjects, item.type, item.given);
          const made = importedObjects.objects.at(-1);
          slideObjectsService.addLook(made, item.look);
          if (item.animate) made.animate = item.animate;
          if (item.acts) made.acts = item.acts;
          if (item.link) clicksRead.push({ made, link: item.link });
          if (item.number) numbered.set(item.number, made);
        } catch {
          skipped += 1;
        }
      }
      deckPptx.joinLines(linesRead, number => numbered.get(number));
      if (skipped > 0) warnings.push('Slide ' + (fallbackSlides.length + 1) + ': ' + skipped + ' unsupported PowerPoint visual object(s) were skipped.');
      const notes = await readPowerPointSpeakerNotes(zip, name);
      totalNotesBytes += Buffer.byteLength(notes, 'utf8');
      if (totalNotesBytes > MAX_PRESENTATION_NOTES_BYTES) throw new Error('The imported presentation speaker notes exceed the 1 MB total limit.');
      const ownFont = read.fontFamily ? { fontFamily: read.fontFamily } : {};
      if (read.isKnown) {
        const { title, body, layout, textStyle, transition, places, backdrop } = read;
        fallbackSlides.push({
          title,
          body,
          notes,
          layout,
          objects: importedObjects.objects,
          ...ownFont,
          ...(textStyle ? { textStyle } : {}),
          ...(places ? { places } : {}),
          ...(backdrop ? { backdrop } : {}),
          ...(transition ? { transition } : {}),
          ...read.pace,
          ...(read.comments ? { comments: read.comments } : {})
        });
      } else {
        const texts = collectXmlText(parser.parse(xml.replace(/<p:graphicFrame>[^]*?<\/p:graphicFrame>/g, ''))).filter(Boolean);
        fallbackSlides.push({
          title: texts[0] || 'Slide ' + (fallbackSlides.length + 1),
          body: texts.slice(1).join('\n'),
          notes,
          layout: slidesService.DEFAULT_SLIDE_LAYOUT,
          objects: importedObjects.objects,
          ...ownFont,
          ...read.pace,
          ...(read.comments ? { comments: read.comments } : {})
        });
      }
      known.push(read.isKnown);
    }
    // A link to another slide can only be made once every slide is there.
    fallbackSlides.forEach(slide => (slide.id ||= slidesService.createSlideId()));
    for (const { made, link } of clicksRead) {
      const target = link.to === 'slide' && fallbackSlides[names.indexOf(link.part)];
      if (link.to !== 'slide') made.link = link;
      else if (target) {
        const { part: _part, ...kept } = link;
        made.link = { ...kept, slide: target.id };
      }
    }
    const sections = await deckPptx.readSections(zip, names, fallbackSlides);
    const shows = await deckPptx.readShows(zip, names, fallbackSlides);
    const showSetup = await deckPptx.readShowSetup(zip);
    let slides = fallbackSlides.length
      ? fallbackSlides
      : [{ title: 'Imported presentation', body: '', notes: '', layout: slidesService.DEFAULT_SLIDE_LAYOUT, objects: [] }];
    let nativePayload = {};
    if (deckcraftNativeImport && Array.isArray(deckcraftNativeImport.slides) && typeof deckcraftNativeImport.presentationJson === 'string') {
      try {
        const adapter = require('./deckcraft-presentation-adapter');
        // The title and text were read apart from the text boxes here, so those words are used.
        if (deckcraftNativeImport.slides.length === slides.length) {
          deckcraftNativeImport.slides = deckcraftNativeImport.slides.map((summary, index) =>
            known[index] ? { ...summary, title: slides[index].title, body: slides[index].body } : summary
          );
        }
        slides = adapter.mapNativeSlideSummaries(deckcraftNativeImport.slides, slides);
        if (adapter.isCompleteNativeImport(deckcraftNativeImport) && deckcraftNativeImport.slides.length === slides.length) {
          nativePayload = {
            nativeSlideSummaries: deckcraftNativeImport.slides,
            deckcraftModelJson: deckcraftNativeImport.presentationJson,
            deckcraftSourceSnapshot: adapter.createNativeSourceSnapshot(slides, design)
          };
        } else {
          warnings.push(
            'DeckCraft reported an incomplete or limited import. Brightdesk will use its editable compatibility exporter rather than re-exporting a partial native model.'
          );
        }
      } catch (error) {
        console.warn('The Rust presentation model was not used.', error.message);
        deckcraftNativeImport = null;
      }
    }
    if (deckcraftNativeImport?.warnings?.length) warnings.push(...deckcraftNativeImport.warnings.map(message => 'DeckCraft: ' + message));
    if (deckcraftNativeImport?.missingSlides?.length)
      warnings.push(
        'DeckCraft reported ' +
          deckcraftNativeImport.missingSlides.length +
          ' slide part(s) it could not fully reconstruct; the original source model is retained for unchanged export.'
      );
    // The JavaScript importer has read the presentation, so there is nothing to tell the customer.
    if (deckcraftNativeImportError) console.warn('The Rust presentation import was not used.', deckcraftNativeImportError.message);
    return {
      ...nativePayload,
      kind: 'slides',
      title: path.basename(filePath, ext),
      slides,
      theme: design.theme,
      ...(design.master ? { master: design.master } : {}),
      ...(sections?.length ? { sections } : {}),
      ...(shows?.length ? { shows } : {}),
      ...(Object.keys(showSetup || {}).length ? { showSetup } : {}),
      ...(Object.keys(pictures).length ? { pictures: slideContent.checkPictures(pictures) } : {}),
      warnings
    };
  }
  if (ext === '.txt' || ext === '.md' || ext === '.html') {
    assertDocumentTextLimit(buffer.byteLength);
    const text = decodeUtf8(buffer, 'This imported file is not valid UTF-8 text.');
    return { kind: ext === '.txt' ? 'notes' : 'pages', title: path.basename(filePath, ext), text, html: ext === '.html' ? text : undefined };
  }
  if (ext === '.bdesk') {
    const jsonText = decodeUtf8(buffer, 'This Brightdesk project file is not valid UTF-8 JSON.');
    let project;
    try {
      project = JSON.parse(jsonText);
    } catch {
      throw new Error('This Brightdesk project file is not valid JSON.');
    }
    return validateProject(project);
  }
  throw new Error(`Brightdesk cannot open ${ext || 'this file type'} yet. Supported: DOCX, XLSX, CSV, PPTX, PPT, TXT, MD, HTML and BDESK.`);
}
function htmlToBlocks(html) {
  const stripped = String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li)>/gi, '\n');
  const noTags = stripped
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"');
  return noTags
    .split(/\n+/)
    .map(text => text.trim())
    .filter(Boolean);
}
async function exportOfficeFile(payload, filePath, { password } = {}) {
  // With a password, only the locked file is ever written to the disk.
  const put = data => writeFileSafely(filePath, password ? officePassword.lock(Buffer.from(data), password) : data);
  const kind = payload.kind;
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.bdesk') {
    const project = validateProject(payload.project);
    await put(JSON.stringify(project, null, 2));
    return;
  }
  if (kind === 'pages' && ext === '.docx') {
    const { Document, Packer, Paragraph, TextRun, HeadingLevel } = require('docx');
    const blocks = payload.blocks?.length ? payload.blocks : htmlToBlocks(payload.html).map(text => ({ text, type: 'paragraph' }));
    const children = blocks.map(
      block =>
        new Paragraph({
          heading: block.type === 'h1' ? HeadingLevel.HEADING_1 : block.type === 'h2' ? HeadingLevel.HEADING_2 : undefined,
          bullet: block.type === 'li' ? { indent: 360 } : undefined,
          children: [new TextRun({ text: block.text || '', bold: !!block.bold, italics: !!block.italic, underline: block.underline ? {} : undefined })]
        })
    );
    const doc = new Document({ sections: [{ children }] });
    await writeFileSafely(filePath, await Packer.toBuffer(doc));
    return;
  }
  if (kind === 'sheets' && (ext === '.xlsx' || ext === '.xlsm')) {
    const ExcelJS = require('exceljs');
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(payload.title || 'Sheet 1');
    (payload.rows || []).forEach((row, r) =>
      row.forEach((value, c) => {
        const cell = sheet.getCell(r + 1, c + 1);
        if (typeof value === 'string' && value.startsWith('=')) cell.value = { formula: value.slice(1) };
        else cell.value = value === '' || value == null ? null : Number.isFinite(Number(value)) && String(value).trim() !== '' ? Number(value) : value;
      })
    );
    sheet.views = [{ state: 'frozen', ySplit: 1, xSplit: 1 }];
    sheet.columns.forEach(col => {
      col.width = 16;
    });
    await writeFileSafely(filePath, Buffer.from(await workbook.xlsx.writeBuffer()));
    return;
  }
  if (kind === 'sheets' && ext === '.csv') {
    const csv = (payload.rows || []).map(row => row.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    await writeFileSafely(filePath, '\uFEFF' + csv);
    return;
  }
  if (kind === 'slides' && ext === '.pptx') {
    const nativePresentation = require('./deckcraft-presentation-adapter').getUnchangedNativePresentation(payload);
    if (nativePresentation) {
      let nativeBytes = null;
      try {
        nativeBytes = require('./deckcraft-native-service').exportPptx(nativePresentation);
      } catch (error) {
        // JavaScript writes the presentation below instead.
        console.warn('The Rust presentation export was not used.', error.message);
      }
      if (nativeBytes) {
        await put(nativeBytes);
        return;
      }
    }
    const pictures = slideContent.checkPictures(payload.pictures);
    const PptxGenJS = require('pptxgenjs');
    const pptx = new PptxGenJS();
    pptx.layout = 'LAYOUT_WIDE';
    pptx.author = 'Brightdesk';
    pptx.subject = 'Brightdesk presentation';
    slideMaster.check(payload.master);
    const themeName = slideTextStyle.THEMES[payload.theme] ? payload.theme : 'paper';
    const look = slideMaster.lookOf(payload.master, themeName);
    const ink = look.ink.slice(1);
    const masterFor = deckMotion.defineMasters(pptx, { master: payload.master, theme: themeName, pictures });
    const written = [];
    for (const data of payload.slides || []) {
      const slide = pptx.addSlide({ masterName: masterFor(data) });
      slide.background = { color: (data.backdrop?.colour || look.background).slice(1) };
      const slideFontFamily = (!data.fontFamily && payload.master?.font) || slideTypography.getExportFontFamily(data);
      const objectsWritten = [];
      let partsWritten = 0;
      const layout = slidesService.getLayoutOf(data);
      for (const part of ['title', 'body']) {
        const { hidden, ...place } = layout[part];
        if (hidden) continue;
        partsWritten += 1;
        const { text, options } = slideTextStyle.exportText(data[part] || '', slideTextStyle.readTextStyle(data, part, layout[part]));
        slide.addText(text, {
          ...place,
          fontFace: slideFontFamily,
          color: part === 'title' ? look.titleInk.slice(1) : ink,
          ...options,
          objectName: deckPptx.partName(part, data.layout || slidesService.DEFAULT_SLIDE_LAYOUT)
        });
      }
      const objects = data.objects === undefined ? [] : data.objects;
      if (!Array.isArray(objects) || objects.length > slideObjectsService.MAX_SLIDE_OBJECTS)
        throw new Error('This slide contains an invalid shape collection.');
      for (const shape of objects) {
        if (slideContent.isContent(shape.type)) {
          slideObjectsService.validateSlideObject(shape);
          if (deckPptx.addContent(slide, pptx, shape, { pictures, ink, fontFace: slideFontFamily })) objectsWritten.push(shape.id);
        } else {
          addSlideShapeToPptx(slide, pptx, shape);
          objectsWritten.push(shape.id);
        }
      }
      if (data.voice && deckPptx.addVoice(slide, pptx, data.voice, pictures)) objectsWritten.push('voice');
      written.push({ slide: data, parts: partsWritten, objects: objectsWritten });
      const speakerNotes = data.notes === undefined ? '' : data.notes;
      if (typeof speakerNotes !== 'string') throw new Error('This slide contains invalid speaker notes.');
      if (speakerNotes.length) slide.addNotes(speakerNotes);
    }
    assertPresentationNotesLimit(payload.slides || []);
    await put(await deckPptx.finish(await pptx.write({ outputType: 'nodebuffer' }), written, payload.sections, payload.shows, payload.showSetup));
    return;
  }
  if (kind === 'pages' && ext === '.html') {
    await writeFileSafely(filePath, payload.html || '');
    return;
  }
  if (kind === 'notes' && (ext === '.md' || ext === '.txt')) {
    await writeFileSafely(filePath, payload.text || '');
    return;
  }
  throw new Error(`This export format is not available for ${kind}.`);
}
module.exports = {
  cleanFileName,
  parseCsv,
  parseTsv,
  ensureExtension,
  openOfficeFile,
  exportOfficeFile,
  validateProject,
  assertSheetDimensions,
  addSlideShapeToPptx,
  extractPowerPointSlideObjects,
  readPowerPointSlideSize
};

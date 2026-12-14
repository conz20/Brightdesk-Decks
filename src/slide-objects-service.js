(function attachBrightdeskSlideObjects(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module !== null && module.exports) module.exports = api;
  if (root && typeof root.document === 'object') root.BrightdeskSlideObjectsService = Object.freeze(api);
})(typeof globalThis === 'object' ? globalThis : this, function buildBrightdeskSlideObjectsService() {
  'use strict';
const MAX_SLIDE_WIDTH = 1280;
const MAX_SLIDE_HEIGHT = 720;
const MAX_SLIDE_OBJECTS = 100;
const SLIDE_SHAPE_TYPES = Object.freeze(['rectangle', 'ellipse', 'polygon', 'star']);
const SHAPE_ID_PATTERN = /^shape-[a-z0-9][a-z0-9_-]{7,95}$/i;
const SAFE_COLOUR_PATTERN = /^#[0-9a-f]{6}$/i;
const SHAPE_FIELDS = new Set(['id', 'type', 'x', 'y', 'width', 'height', 'fill', 'stroke', 'strokeWidth', 'label', 'cornerRadius', 'sides', 'points', 'depth', 'rotation', 'rotation']);
const UPDATE_FIELDS = new Set([
  'x', 'y', 'width', 'height', 'fill', 'stroke', 'strokeWidth',
  'label', 'cornerRadius', 'sides', 'points', 'depth'
]);

let fallbackIdCounter = 0;

function isPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function createShapeId() {
  const cryptoApi = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') return `shape-${cryptoApi.randomUUID()}`;
  fallbackIdCounter += 1;
  const timestamp = Date.now().toString(36);
  return `shape-${timestamp}-${fallbackIdCounter.toString(36).padStart(8, '0')}-${Math.random().toString(36).slice(2, 10)}`;
}

function assertSlide(slide) {
  if (!isPlainObject(slide)) throw new Error('A Brightdesk slide is required to manage slide objects.');
  if (slide.objects === undefined) slide.objects = [];
  if (!Array.isArray(slide.objects)) throw new Error('The Brightdesk slide has an invalid object collection.');
  if (slide.objects.length > MAX_SLIDE_OBJECTS) throw new Error('A Brightdesk slide cannot contain more than 100 objects.');
}

function validateSlideObject(shape) {
  if (!isPlainObject(shape) || !SLIDE_SHAPE_TYPES.includes(shape.type)) {
    throw new Error('The slide contains an unsupported slide shape.');
  }
  if (Object.keys(shape).some(key => !SHAPE_FIELDS.has(key))) {
    throw new Error('The slide shape contains an unsupported property.');
  }
  if (typeof shape.id !== 'string' || !SHAPE_ID_PATTERN.test(shape.id)) {
    throw new Error('The slide shape has an invalid identity.');
  }
  for (const key of ['x', 'y']) {
    if (typeof shape[key] !== 'number' || !Number.isFinite(shape[key]) || shape[key] < 0) {
      throw new Error(`The slide shape ${key} must remain inside the slide.`);
    }
  }
  for (const key of ['width', 'height']) {
    const value = shape[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
      throw new Error(`The slide shape ${key} must be a positive number.`);
    }
  }
  if (shape.width > MAX_SLIDE_WIDTH || shape.height > MAX_SLIDE_HEIGHT
    || shape.x + shape.width > MAX_SLIDE_WIDTH || shape.y + shape.height > MAX_SLIDE_HEIGHT) {
    throw new Error('The slide shape must remain inside the slide.');
  }
  for (const key of ['fill', 'stroke']) {
    if (typeof shape[key] !== 'string' || !SAFE_COLOUR_PATTERN.test(shape[key])) {
      throw new Error(`The slide shape ${key} must use a six-digit hexadecimal colour.`);
    }
  }
  if (typeof shape.strokeWidth !== 'number' || !Number.isFinite(shape.strokeWidth)
    || shape.strokeWidth < 0 || shape.strokeWidth > 24) {
    throw new Error('The slide shape outline width must be between 0 and 24.');
  }
  if (typeof shape.label !== 'string' || shape.label.length > 120) {
    throw new Error('The slide shape label must be text no longer than 120 characters.');
  }
  if (shape.type === 'polygon' && (!Number.isInteger(shape.sides) || shape.sides < 3 || shape.sides > 12)) {
    throw new Error('A polygon must have between 3 and 12 sides.');
  }
  if (shape.type === 'star') {
    if (!Number.isInteger(shape.points) || shape.points < 3 || shape.points > 12) {
      throw new Error('A star must have between 3 and 12 points.');
    }
    if (typeof shape.depth !== 'number' || !Number.isFinite(shape.depth) || shape.depth < 0.01 || shape.depth > 0.99) {
      throw new Error('Star depth must be between 0.01 and 0.99.');
    }
  }
  if (shape.rotation !== undefined && (typeof shape.rotation !== 'number' || !Number.isFinite(shape.rotation) || shape.rotation < -180 || shape.rotation > 180)) {
    throw new Error('Shape rotation must be between -180 and 180 degrees.');
  }
  if (shape.cornerRadius !== undefined && (typeof shape.cornerRadius !== 'number'
    || !Number.isFinite(shape.cornerRadius) || shape.cornerRadius < 0 || shape.cornerRadius > 50)) {
    throw new Error('Shape corner radius must be between 0 and 50.');
  }
}

function normalizeSlideObjects(slide, options = {}) {
  if (!isPlainObject(slide)) throw new Error('The Brightdesk slide is invalid.');
  const createId = typeof options.createId === 'function' ? options.createId : createShapeId;
  let changed = false;
  if (slide.objects === undefined) {
    slide.objects = [];
    return true;
  }
  if (!Array.isArray(slide.objects)) throw new Error('The Brightdesk slide has an invalid object collection.');
  if (slide.objects.length > MAX_SLIDE_OBJECTS) throw new Error('A Brightdesk slide cannot contain more than 100 objects.');
  const used = new Set();
  for (let index = 0; index < slide.objects.length; index += 1) {
    const shape = slide.objects[index];
    if (!isPlainObject(shape)) throw new Error('The slide contains an invalid shape object.');
    const normalized = {
      ...shape,
      x: shape.x === undefined ? 500 : shape.x,
      y: shape.y === undefined ? 240 : shape.y,
      width: shape.width === undefined ? 280 : shape.width,
      height: shape.height === undefined ? 180 : shape.height,
      fill: shape.fill === undefined ? '#F4C25D' : shape.fill,
      stroke: shape.stroke === undefined ? '#39366E' : shape.stroke,
      strokeWidth: shape.strokeWidth === undefined ? 3 : shape.strokeWidth,
      rotation: shape.rotation === undefined ? 0 : shape.rotation,
      label: shape.label === undefined ? (shape.type === 'polygon' ? 'Polygon' : shape.type === 'star' ? 'Star' : shape.type === 'ellipse' ? 'Ellipse' : 'Rectangle') : shape.label
    };
    if (shape.type === 'polygon' && normalized.sides === undefined) normalized.sides = 5;
    if (shape.type === 'star') {
      if (normalized.points === undefined) normalized.points = 5;
      if (normalized.depth === undefined) normalized.depth = 0.45;
    }
    if (typeof normalized.id !== 'string' || !SHAPE_ID_PATTERN.test(normalized.id) || used.has(normalized.id)) {
      let next;
      for (let attempts = 0; attempts < 100; attempts += 1) {
        next = createId();
        if (typeof next === 'string' && SHAPE_ID_PATTERN.test(next) && !used.has(next)) break;
        next = null;
      }
      if (!next) throw new Error('A unique Brightdesk shape identity could not be created.');
      normalized.id = next;
      changed = true;
    }
    used.add(normalized.id);
    validateSlideObject(normalized);
    if (Object.keys(normalized).some(key => normalized[key] !== shape[key])) changed = true;
    slide.objects[index] = normalized;
  }
  return changed;
}

function createSlideObject(slide, type, geometry = {}, options = {}) {
  if (!isPlainObject(slide) || !SLIDE_SHAPE_TYPES.includes(type)) {
    throw new Error('The requested unsupported slide shape type was selected.');
  }
  if (!isPlainObject(geometry)) throw new Error('Slide shape geometry must be an object.');
  assertSlide(slide);
  if (slide.objects.length >= MAX_SLIDE_OBJECTS) throw new Error('A Brightdesk slide cannot contain more than 100 objects.');
  const createId = typeof options.createId === 'function' ? options.createId : createShapeId;
  const offset = slide.objects.length * 18;
  const shape = {
    id: createId(),
    type,
    x: geometry.x === undefined ? Math.min(500 + offset, 900) : geometry.x,
    y: geometry.y === undefined ? Math.min(240 + offset, 500) : geometry.y,
    width: geometry.width === undefined ? 280 : geometry.width,
    height: geometry.height === undefined ? 180 : geometry.height,
    fill: geometry.fill === undefined ? '#F4C25D' : geometry.fill,
    stroke: geometry.stroke === undefined ? '#39366E' : geometry.stroke,
    strokeWidth: geometry.strokeWidth === undefined ? 3 : geometry.strokeWidth,
    rotation: geometry.rotation === undefined ? 0 : geometry.rotation,
    label: geometry.label === undefined ? ({ rectangle: 'Rectangle', ellipse: 'Ellipse', polygon: 'Polygon', star: 'Star' }[type]) : geometry.label,
    ...(type === 'polygon' ? { sides: geometry.sides === undefined ? 5 : geometry.sides, cornerRadius: geometry.cornerRadius === undefined ? 0 : geometry.cornerRadius } : {}),
    ...(type === 'star' ? { points: geometry.points === undefined ? 5 : geometry.points, depth: geometry.depth === undefined ? 0.45 : geometry.depth } : {})
  };
  validateSlideObject(shape);
  slide.objects.push(shape);
  return shape;
}

function findSlideObject(slide, id) {
  assertSlide(slide);
  return slide.objects.find(shape => shape.id === id) || null;
}

function updateSlideObject(slide, id, patch) {
  if (!isPlainObject(patch) || Object.keys(patch).some(key => !UPDATE_FIELDS.has(key))) {
    throw new Error('The update contains an unsupported shape property.');
  }
  const shape = findSlideObject(slide, id);
  if (!shape) throw new Error('The selected slide shape could not be found.');
  const candidate = { ...shape, ...patch };
  validateSlideObject(candidate);
  Object.assign(shape, patch);
  return shape;
}

function moveSlideObject(slide, id, direction) {
  assertSlide(slide);
  const index = slide.objects.findIndex(shape => shape.id === id);
  if (index < 0) throw new Error('The selected slide shape could not be found.');
  if (direction !== 'forward' && direction !== 'backward') throw new Error('The shape order direction is unsupported.');
  const target = direction === 'forward' ? Math.min(slide.objects.length - 1, index + 1) : Math.max(0, index - 1);
  if (target === index) return slide.objects[index];
  const [shape] = slide.objects.splice(index, 1);
  slide.objects.splice(target, 0, shape);
  return shape;
}

function deleteSlideObject(slide, id) {
  assertSlide(slide);
  const index = slide.objects.findIndex(shape => shape.id === id);
  if (index < 0) throw new Error('The selected slide shape could not be found.');
  return slide.objects.splice(index, 1)[0];
}

return {
  MAX_SLIDE_WIDTH,
  MAX_SLIDE_HEIGHT,
  MAX_SLIDE_OBJECTS,
  SLIDE_SHAPE_TYPES,
  createSlideObject,
  normalizeSlideObjects,
  updateSlideObject,
  moveSlideObject,
  deleteSlideObject,
  validateSlideObject
};
});

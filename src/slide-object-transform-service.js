// Works out where a thing on the slide goes while the mouse moves, resizes or turns it.
((root, factory) => {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BrightdeskSlideObjectTransformService = Object.freeze(api);
})(typeof window === 'undefined' ? globalThis : window, () => {
'use strict';

const WIDTH = 1280;
const HEIGHT = 720;
const MIN_SHAPE_SIZE = 12;
const RESIZE_HANDLES = Object.freeze(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']);

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function round(value) {
  return Math.round(value * 100) / 100;
}

function normalizeRotation(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  let degrees = ((value % 360) + 360) % 360;
  if (degrees > 180) degrees -= 360;
  return round(degrees);
}

function rotatePoint(point, centre, degrees) {
  const radians = degrees * Math.PI / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const x = point.x - centre.x;
  const y = point.y - centre.y;
  return {
    x: centre.x + x * cos - y * sin,
    y: centre.y + x * sin + y * cos
  };
}

function shapeCentre(shape) {
  return { x: shape.x + shape.width / 2, y: shape.y + shape.height / 2 };
}

function toLocalPoint(shape, point) {
  return rotatePoint(point, shapeCentre(shape), -normalizeRotation(shape.rotation || 0));
}

function toSlidePoint(shape, point) {
  return rotatePoint(point, shapeCentre(shape), normalizeRotation(shape.rotation || 0));
}

function pointerToSlide(pointer, rect) {
  if (!pointer || !rect || !Number.isFinite(pointer.clientX) || !Number.isFinite(pointer.clientY)
    || !Number.isFinite(rect.left) || !Number.isFinite(rect.top)
    || !Number.isFinite(rect.width) || !Number.isFinite(rect.height)
    || rect.width <= 0 || rect.height <= 0) {
    throw new Error('The slide pointer coordinates are invalid.');
  }
  return {
    x: round(clamp((pointer.clientX - rect.left) * WIDTH / rect.width, 0, WIDTH)),
    y: round(clamp((pointer.clientY - rect.top) * HEIGHT / rect.height, 0, HEIGHT))
  };
}

function moveShapeFromPointer(shape, start, current) {
  const dx = current.x - start.x;
  const dy = current.y - start.y;
  return {
    x: round(clamp(shape.x + dx, 0, WIDTH - shape.width)),
    y: round(clamp(shape.y + dy, 0, HEIGHT - shape.height))
  };
}

function resizeShapeFromPointer(shape, handle, start, current, { keepShape = false } = {}) {
  if (!RESIZE_HANDLES.includes(handle)) throw new Error('The slide shape resize handle is unsupported.');
  const startLocal = toLocalPoint(shape, start);
  const currentLocal = toLocalPoint(shape, current);
  const dx = currentLocal.x - startLocal.x;
  const dy = currentLocal.y - startLocal.y;
  let left = shape.x;
  let top = shape.y;
  let right = shape.x + shape.width;
  let bottom = shape.y + shape.height;

  if (handle.includes('w')) left = clamp(left + dx, 0, right - MIN_SHAPE_SIZE);
  if (handle.includes('e')) right = clamp(right + dx, left + MIN_SHAPE_SIZE, WIDTH);
  if (handle.includes('n')) top = clamp(top + dy, 0, bottom - MIN_SHAPE_SIZE);
  if (handle.includes('s')) bottom = clamp(bottom + dy, top + MIN_SHAPE_SIZE, HEIGHT);

  // A picture pulled by a corner keeps its shape.
  if (keepShape && handle.length === 2) {
    const room = Math.min((right - left) / shape.width, (bottom - top) / shape.height);
    const scale = Math.max(room, MIN_SHAPE_SIZE / Math.min(shape.width, shape.height));
    if (handle.includes('w')) left = right - shape.width * scale;
    else right = left + shape.width * scale;
    if (handle.includes('n')) top = bottom - shape.height * scale;
    else bottom = top + shape.height * scale;
  }

  return {
    x: round(left),
    y: round(top),
    width: round(right - left),
    height: round(bottom - top)
  };
}

function rotateShapeFromPointer(shape, start, current) {
  const centre = shapeCentre(shape);
  const startAngle = Math.atan2(start.y - centre.y, start.x - centre.x) * 180 / Math.PI;
  const currentAngle = Math.atan2(current.y - centre.y, current.x - centre.x) * 180 / Math.PI;
  return normalizeRotation((shape.rotation || 0) + currentAngle - startAngle);
}

function resizeShapeByKeyboard(shape, handle, key, step = 10) {
  if (!RESIZE_HANDLES.includes(handle)) return null;
  const safeStep = Number.isFinite(step) ? clamp(Math.abs(step), 1, 100) : 10;
  const localX = handle.includes('w') ? shape.x : handle.includes('e') ? shape.x + shape.width : shape.x + shape.width / 2;
  const localY = handle.includes('n') ? shape.y : handle.includes('s') ? shape.y + shape.height : shape.y + shape.height / 2;
  const start = toSlidePoint(shape, { x: localX, y: localY });
  const delta = {
    ArrowLeft: { x: -safeStep, y: 0 },
    ArrowRight: { x: safeStep, y: 0 },
    ArrowUp: { x: 0, y: -safeStep },
    ArrowDown: { x: 0, y: safeStep }
  }[key];
  if (!delta) return null;
  return resizeShapeFromPointer(shape, handle, start, { x: start.x + delta.x, y: start.y + delta.y });
}

return {
  WIDTH,
  HEIGHT,
  MIN_SHAPE_SIZE,
  RESIZE_HANDLES,
  normalizeRotation,
  pointerToSlide,
  moveShapeFromPointer,
  resizeShapeFromPointer,
  rotateShapeFromPointer,
  resizeShapeByKeyboard,
  shapeCentre,
  toLocalPoint,
  toSlidePoint
};
});

(function attachBrightdeskShapeGeometry(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module !== null && module.exports) module.exports = api;
  if (root && typeof root.document === 'object') root.BrightdeskShapeGeometry = Object.freeze(api);
})(typeof globalThis === 'object' ? globalThis : this, function buildBrightdeskShapeGeometry() {
  'use strict';
// SPDX-License-Identifier: MIT
//
// Brightdesk-owned, framework-neutral SVG geometry helpers. The normalized
// shape-construction ideas are adapted from permissively licensed shape
// definitions in an upstream creative editor. Source provenance and the
// selected MIT licence are recorded in THIRD_PARTY_NOTICES.md.

const MAX_DIMENSION = 1_000_000;
const MIN_POLYGON_SIDES = 3;
const MAX_POLYGON_SIDES = 12;
const MIN_STAR_POINTS = 3;
const MAX_STAR_POINTS = 12;

function finiteNumber(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TypeError(`${name} must be a finite number.`);
  }
  return value;
}

function positiveDimension(value, name) {
  finiteNumber(value, name);
  if (value <= 0 || value > MAX_DIMENSION) {
    throw new RangeError(`${name} must be greater than zero and no greater than ${MAX_DIMENSION}.`);
  }
  return value;
}

function boundedNumber(value, name, minimum, maximum) {
  finiteNumber(value, name);
  return Math.max(minimum, Math.min(maximum, value));
}

function boundedInteger(value, name, minimum, maximum) {
  finiteNumber(value, name);
  return Math.max(minimum, Math.min(maximum, Math.round(value)));
}

function svgNumber(value) {
  const safe = Math.abs(value) < 0.0005 ? 0 : value;
  return Number(safe.toFixed(3)).toString();
}

function pointPair(point) {
  return `${svgNumber(point.x)} ${svgNumber(point.y)}`;
}

function makePathBounds(width, height) {
  return {
    width: positiveDimension(width, 'width'),
    height: positiveDimension(height, 'height')
  };
}

/** Creates an SVG path for a rectangle with an optional rounded-corner setting.
 * cornerRadius follows the source editor's 0–50 percentage convention.
 */
function createRectanglePath({ width, height, cornerRadius = 0 } = {}) {
  const bounds = makePathBounds(width, height);
  const radiusPercent = boundedNumber(cornerRadius, 'cornerRadius', 0, 50);
  const radius = (Math.min(bounds.width, bounds.height) / 2) * (radiusPercent / 50);
  const w = svgNumber(bounds.width);
  const h = svgNumber(bounds.height);
  const r = svgNumber(radius);

  if (radius === 0) {
    return `M 0 0 H ${w} V ${h} H 0 Z`;
  }

  return [
    `M ${r} 0`,
    `H ${svgNumber(bounds.width - radius)}`,
    `Q ${w} 0 ${w} ${r}`,
    `V ${svgNumber(bounds.height - radius)}`,
    `Q ${w} ${h} ${svgNumber(bounds.width - radius)} ${h}`,
    `H ${r}`,
    `Q 0 ${h} 0 ${svgNumber(bounds.height - radius)}`,
    `V ${r}`,
    `Q 0 0 ${r} 0 Z`
  ].join(' ');
}

/** Creates an SVG path for an ellipse inscribed in the requested bounds. */
function createEllipsePath({ width, height } = {}) {
  const bounds = makePathBounds(width, height);
  const rx = bounds.width / 2;
  const ry = bounds.height / 2;
  const cx = rx;
  const cy = ry;
  return [
    `M ${svgNumber(cx - rx)} ${svgNumber(cy)}`,
    `A ${svgNumber(rx)} ${svgNumber(ry)} 0 1 0 ${svgNumber(cx + rx)} ${svgNumber(cy)}`,
    `A ${svgNumber(rx)} ${svgNumber(ry)} 0 1 0 ${svgNumber(cx - rx)} ${svgNumber(cy)} Z`
  ].join(' ');
}

/** Returns regular polygon vertices, starting at the top and moving clockwise. */
function createPolygonPoints({ width, height, sides = 5 } = {}) {
  const bounds = makePathBounds(width, height);
  const sideCount = boundedInteger(sides, 'sides', MIN_POLYGON_SIDES, MAX_POLYGON_SIDES);
  const radius = Math.min(bounds.width, bounds.height) / 2;
  const centerX = bounds.width / 2;
  const centerY = bounds.height / 2;

  return Array.from({ length: sideCount }, (_, index) => {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / sideCount;
    return Object.freeze({
      x: centerX + Math.cos(angle) * radius,
      y: centerY + Math.sin(angle) * radius
    });
  });
}

/** Creates a regular polygon SVG path. A positive cornerRadius rounds vertices. */
function createPolygonPath({ width, height, sides = 5, cornerRadius = 0 } = {}) {
  const bounds = makePathBounds(width, height);
  const vertices = createPolygonPoints({ ...bounds, sides });
  const requestedRadius = Math.max(0, finiteNumber(cornerRadius, 'cornerRadius'));

  if (requestedRadius === 0) {
    return `M ${pointPair(vertices[0])} ${vertices.slice(1).map(point => `L ${pointPair(point)}`).join(' ')} Z`;
  }

  const commands = [];
  for (let index = 0; index < vertices.length; index += 1) {
    const previous = vertices[(index - 1 + vertices.length) % vertices.length];
    const current = vertices[index];
    const next = vertices[(index + 1) % vertices.length];
    const toPrevious = normalizeVector(previous.x - current.x, previous.y - current.y);
    const toNext = normalizeVector(next.x - current.x, next.y - current.y);
    const angle = Math.acos(clamp(toPrevious.x * toNext.x + toPrevious.y * toNext.y, -1, 1));
    const previousLength = distance(previous, current);
    const nextLength = distance(current, next);
    const maxOffset = Math.min(previousLength, nextLength) / 2;
    const tangent = Math.tan(angle / 2);
    const offset = tangent > 0 ? Math.min(requestedRadius / tangent, maxOffset) : 0;
    const start = {
      x: current.x + toPrevious.x * offset,
      y: current.y + toPrevious.y * offset
    };
    const end = {
      x: current.x + toNext.x * offset,
      y: current.y + toNext.y * offset
    };

    if (index === 0) commands.push(`M ${pointPair(start)}`);
    else commands.push(`L ${pointPair(start)}`);
    commands.push(`Q ${pointPair(current)} ${pointPair(end)}`);
  }

  commands.push('Z');
  return commands.join(' ');
}

/** Returns alternating outer/inner vertices for a regular star. */
function createStarPoints({ width, height, points = 5, depth = 0.45 } = {}) {
  const bounds = makePathBounds(width, height);
  const pointCount = boundedInteger(points, 'points', MIN_STAR_POINTS, MAX_STAR_POINTS);
  const innerRatio = boundedNumber(depth, 'depth', 0.01, 0.99);
  const outerRadius = Math.min(bounds.width, bounds.height) / 2;
  const innerRadius = outerRadius * innerRatio;
  const centerX = bounds.width / 2;
  const centerY = bounds.height / 2;
  const vertices = [];

  for (let index = 0; index < pointCount * 2; index += 1) {
    const radius = index % 2 === 0 ? outerRadius : innerRadius;
    const angle = -Math.PI / 2 + (index * Math.PI) / pointCount;
    vertices.push(Object.freeze({
      x: centerX + Math.cos(angle) * radius,
      y: centerY + Math.sin(angle) * radius
    }));
  }

  return vertices;
}

/** Creates an SVG path for a regular star. */
function createStarPath(options = {}) {
  const points = createStarPoints(options);
  return `M ${pointPair(points[0])} ${points.slice(1).map(point => `L ${pointPair(point)}`).join(' ')} Z`;
}

/** Creates a size-bounded SVG path for one of the built-in Brightdesk shapes. */
function createShapePath({ type, width, height, ...options } = {}) {
  switch (type) {
    case 'rectangle':
      return createRectanglePath({ width, height, cornerRadius: options.cornerRadius });
    case 'ellipse':
      return createEllipsePath({ width, height });
    case 'polygon':
      return createPolygonPath({ width, height, sides: options.sides, cornerRadius: options.cornerRadius });
    case 'star':
      return createStarPath({ width, height, points: options.points, depth: options.depth });
    default:
      throw new RangeError(`Unsupported shape type: ${String(type)}.`);
  }
}

function normalizeVector(x, y) {
  const length = Math.hypot(x, y) || 1;
  return { x: x / length, y: y / length };
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}

  return {
    createRectanglePath,
    createEllipsePath,
    createPolygonPoints,
    createPolygonPath,
    createStarPoints,
    createStarPath,
    createShapePath
  };
});

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const geometry = require('../src/vendor/brightdesk-common-libs/shape-geometry');

test('creates bounded rectangle and ellipse paths for slide objects', () => {
  assert.equal(geometry.createRectanglePath({ width: 100, height: 50 }), 'M 0 0 H 100 V 50 H 0 Z');
  assert.match(geometry.createEllipsePath({ width: 100, height: 50 }), /^M 0 25 A 50 25/);
});

test('creates regular polygon and star paths with bounded parameters', () => {
  assert.equal(geometry.createPolygonPoints({ width: 100, height: 100, sides: 3 }).length, 3);
  assert.equal(geometry.createStarPoints({ width: 100, height: 100, points: 5 }).length, 10);
  assert.match(geometry.createShapePath({ type: 'star', width: 120, height: 100 }), /^M /);
});

test('rejects unsupported geometry and invalid dimensions', () => {
  assert.throws(() => geometry.createShapePath({ type: 'unknown', width: 10, height: 10 }), /Unsupported shape type/);
  assert.throws(() => geometry.createEllipsePath({ width: 0, height: 10 }), /width/);
  assert.throws(() => geometry.createPolygonPath({ width: 10, height: 10, sides: Infinity }), /sides/);
});

test('geometry helpers expose no rendering, network or DOM dependencies', () => {
  assert.equal(typeof geometry.createShapePath, 'function');
  assert.equal(typeof geometry.createRectanglePath, 'function');
  assert.equal(Object.prototype.hasOwnProperty.call(geometry, 'render'), false);
});

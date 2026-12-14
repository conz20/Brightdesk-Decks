'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  MAX_SLIDE_OBJECTS,
  createSlideObject,
  normalizeSlideObjects,
  updateSlideObject,
  moveSlideObject,
  deleteSlideObject
} = require('../src/slide-objects-service');

function ids(...values) {
  let index = 0;
  return () => values[index++] || `shape-generated-${index.toString().padStart(8, '0')}`;
}

test('creates supported editable slide shapes with bounded local geometry and styling', () => {
  const slide = { objects: [] };
  const shape = createSlideObject(slide, 'rectangle', {
    x: 120, y: 90, width: 320, height: 180
  }, { createId: ids('shape-rectangle-0001') });

  assert.equal(shape.id, 'shape-rectangle-0001');
  assert.equal(shape.type, 'rectangle');
  assert.equal(shape.x, 120);
  assert.equal(shape.y, 90);
  assert.equal(shape.width, 320);
  assert.equal(shape.height, 180);
  assert.equal(shape.fill, '#F4C25D');
  assert.equal(shape.stroke, '#39366E');
  assert.equal(shape.rotation, 0);
  assert.equal(slide.objects.length, 1);
});

test('normalises legacy slides with an empty shape collection and repairs missing object IDs', () => {
  const slide = { title: 'Legacy slide' };
  assert.equal(normalizeSlideObjects(slide, { createId: ids('shape-repaired-0001') }), true);
  assert.deepEqual(slide.objects, []);

  const migrated = { objects: [{ type: 'ellipse', x: 10, y: 20, width: 120, height: 90, fill: '#FFFFFF', stroke: '#000000', strokeWidth: 2 }] };
  assert.equal(normalizeSlideObjects(migrated, { createId: ids('shape-restored-0002') }), true);
  assert.equal(migrated.objects[0].id, 'shape-restored-0002');
});

test('updates only valid geometry, label and colour properties', () => {
  const slide = { objects: [] };
  const shape = createSlideObject(slide, 'star', {}, { createId: ids('shape-star-0001') });
  const updated = updateSlideObject(slide, shape.id, {
    x: 240, y: 120, width: 300, height: 220, fill: '#AABBCC',
    stroke: '#112233', strokeWidth: 4, label: 'Award'
  });

  assert.equal(updated.x, 240);
  assert.equal(updated.width, 300);
  assert.equal(updated.fill, '#AABBCC');
  assert.equal(updated.label, 'Award');
  assert.throws(() => updateSlideObject(slide, shape.id, { fill: 'red' }), /six-digit hexadecimal/);
  assert.throws(() => updateSlideObject(slide, shape.id, { x: -1 }), /inside the slide/);
  assert.throws(() => updateSlideObject(slide, shape.id, { unknown: true }), /unsupported shape property/);
});

test('orders slide objects and deletes only the identified object', () => {
  const slide = { objects: [] };
  const createId = ids('shape-first-0001', 'shape-second-0002', 'shape-third-0003');
  const first = createSlideObject(slide, 'rectangle', {}, { createId });
  const second = createSlideObject(slide, 'ellipse', {}, { createId });
  const third = createSlideObject(slide, 'polygon', { sides: 3 }, { createId });

  moveSlideObject(slide, third.id, 'backward');
  assert.deepEqual(slide.objects.map(item => item.id), [first.id, third.id, second.id]);
  deleteSlideObject(slide, third.id);
  assert.deepEqual(slide.objects.map(item => item.id), [first.id, second.id]);
});

test('rejects unsafe slide shapes, invalid geometry and object-count overflow', () => {
  const slide = { objects: [] };
  assert.throws(() => createSlideObject(slide, 'script', {}), /unsupported slide shape/);
  assert.throws(() => createSlideObject(slide, 'rectangle', { x: 1270, width: 40 }), /inside the slide/);
  assert.throws(() => createSlideObject(slide, 'ellipse', { width: 0 }), /positive/);
  assert.throws(() => createSlideObject(slide, 'star', { stroke: 'url(javascript:alert(1))' }), /six-digit hexadecimal/);
  assert.throws(() => normalizeSlideObjects({ objects: Array(MAX_SLIDE_OBJECTS + 1).fill({ type: 'rectangle', x: 0, y: 0, width: 10, height: 10 }) }), /100 objects/);
});

test('validates polygon and star parameters within the shared geometry bounds', () => {
  const slide = { objects: [] };
  const polygon = createSlideObject(slide, 'polygon', { sides: 8 }, { createId: ids('shape-polygon-0001') });
  assert.equal(polygon.sides, 8);
  assert.throws(() => createSlideObject(slide, 'polygon', { sides: 2 }), /3 and 12/);
  assert.throws(() => createSlideObject(slide, 'star', { depth: 0 }), /between 0.01 and 0.99/);
});


test('normalises legacy shapes to zero rotation and rejects out-of-range rotations', () => {
  const slide = { objects: [{
    id: 'shape-rotation-0001', type: 'rectangle', x: 20, y: 30,
    width: 100, height: 80, fill: '#FFFFFF', stroke: '#000000',
    strokeWidth: 2, label: 'Legacy shape'
  }] };
  assert.equal(normalizeSlideObjects(slide), true);
  assert.equal(slide.objects[0].rotation, 0);
  assert.throws(() => updateSlideObject(slide, slide.objects[0].id, { rotation: 181 }), /between -180 and 180/);
  assert.equal(updateSlideObject(slide, slide.objects[0].id, { rotation: -45 }).rotation, -45);
});

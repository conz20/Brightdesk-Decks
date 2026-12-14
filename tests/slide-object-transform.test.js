'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  pointerToSlide,
  moveShapeFromPointer,
  resizeShapeFromPointer,
  rotateShapeFromPointer,
  resizeShapeByKeyboard,
  normalizeRotation
} = require('../src/slide-object-transform-service');

const shape = {
  id: 'shape-transform-0001',
  type: 'rectangle',
  x: 200, y: 160, width: 300, height: 180,
  rotation: 0,
  fill: '#F4C25D', stroke: '#39366E', strokeWidth: 3, label: 'Rectangle'
};

test('maps browser pointer coordinates into the 1280 by 720 slide coordinate plane', () => {
  assert.deepEqual(pointerToSlide({ clientX: 250, clientY: 175 }, {
    left: 50, top: 25, width: 400, height: 200
  }), { x: 640, y: 540 });
});

test('moves a shape by pointer delta and keeps it inside the slide', () => {
  assert.deepEqual(moveShapeFromPointer(shape, { x: 300, y: 200 }, { x: 355, y: 230 }), {
    x: 255, y: 190
  });
  assert.deepEqual(moveShapeFromPointer(shape, { x: 300, y: 200 }, { x: -500, y: -500 }), {
    x: 0, y: 0
  });
});

test('resizes from every side while keeping the opposite anchor fixed', () => {
  assert.deepEqual(resizeShapeFromPointer(shape, 'se', { x: 500, y: 340 }, { x: 560, y: 390 }), {
    x: 200, y: 160, width: 360, height: 230
  });
  assert.deepEqual(resizeShapeFromPointer(shape, 'nw', { x: 200, y: 160 }, { x: 240, y: 190 }), {
    x: 240, y: 190, width: 260, height: 150
  });
  assert.deepEqual(resizeShapeFromPointer(shape, 'e', { x: 500, y: 250 }, { x: 540, y: 250 }), {
    x: 200, y: 160, width: 340, height: 180
  });
});

test('resizing respects minimum size, slide edges and shape rotation', () => {
  const tiny = resizeShapeFromPointer(shape, 'se', { x: 500, y: 340 }, { x: -500, y: -500 });
  assert.ok(tiny.width >= 12);
  assert.ok(tiny.height >= 12);
  assert.ok(tiny.x >= 0 && tiny.y >= 0);
  const rotated = { ...shape, rotation: 90 };
  const result = resizeShapeFromPointer(rotated, 'e', { x: 290, y: 10 }, { x: 290, y: 70 });
  assert.equal(result.x, 200);
  assert.equal(result.y, 160);
  assert.ok(result.width > 0 && result.height > 0);
});

test('rotates around the shape centre and normalises the angle', () => {
  assert.equal(rotateShapeFromPointer(shape, { x: 500, y: 250 }, { x: 200, y: 250 }), 180);
  assert.equal(normalizeRotation(370), 10);
  assert.equal(normalizeRotation(-190), 170);
});

test('supports keyboard size handles and bounded keyboard rotation', () => {
  assert.deepEqual(resizeShapeByKeyboard(shape, 'se', 'ArrowRight', 10), {
    x: 200, y: 160, width: 310, height: 180
  });
  assert.equal(resizeShapeByKeyboard(shape, 'rotate', 'ArrowLeft', 5), null);
  assert.equal(normalizeRotation(shape.rotation + 5), 5);
});

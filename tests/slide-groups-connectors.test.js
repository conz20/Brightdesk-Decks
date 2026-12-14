'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createSlideObject,
  createSlideConnector,
  normalizeSlideObjects,
  updateSlideObject,
  groupSlideObjects,
  ungroupSlideObjects,
  moveSlideObjectGroup,
  deleteSlideObject,
  MAX_SLIDE_OBJECTS
} = require('../src/slide-objects-service');

function ids(...values) {
  let index = 0;
  return () => values[index++] || `shape-generated-${index.toString().padStart(8, '0')}`;
}

function groupIds(...values) {
  let index = 0;
  return () => values[index++] || `group-generated-${index.toString().padStart(8, '0')}`;
}

test('creates validated straight connectors with two bounded editable endpoints', () => {
  const slide = { objects: [] };
  const connector = createSlideConnector(slide, {
    startX: 100, startY: 120, endX: 620, endY: 360,
    stroke: '#123456', strokeWidth: 4, label: 'Connect steps', endArrow: true
  }, { createId: ids('shape-connector-0001') });

  assert.equal(connector.type, 'connector');
  assert.equal(connector.startX, 100);
  assert.equal(connector.endY, 360);
  assert.equal(connector.stroke, '#123456');
  assert.equal(connector.strokeWidth, 4);
  assert.equal(connector.endArrow, true);
  assert.equal(slide.objects.length, 1);
  assert.throws(() => createSlideConnector(slide, { startX: -1 }), /inside the slide/);
  assert.throws(() => createSlideConnector(slide, { endX: 1281 }), /inside the slide/);
});

test('creates a group from at least two distinct existing objects', () => {
  const slide = { objects: [] };
  const createId = ids('shape-group-a-0001', 'shape-group-b-0002', 'shape-connector-0003');
  const first = createSlideObject(slide, 'rectangle', {}, { createId });
  const second = createSlideObject(slide, 'ellipse', {}, { createId });
  const connector = createSlideConnector(slide, {}, { createId });
  const groupId = groupSlideObjects(slide, [first.id, second.id], {
    createId: groupIds('group-layout-0001')
  });

  assert.equal(groupId, 'group-layout-0001');
  assert.equal(first.groupId, groupId);
  assert.equal(second.groupId, groupId);
  assert.equal(connector.groupId, undefined);
  assert.throws(() => groupSlideObjects(slide, [first.id]), /at least two/);
  assert.throws(() => groupSlideObjects(slide, [first.id, first.id]), /distinct/);
  assert.throws(() => groupSlideObjects(slide, ['missing-shape-0001', second.id]), /could not be found/);
});

test('moves every member of a group together and leaves ungrouped objects unchanged', () => {
  const slide = { objects: [] };
  const createId = ids('shape-group-a-0001', 'shape-group-b-0002', 'shape-free-c-0003');
  const first = createSlideObject(slide, 'rectangle', { x: 100, y: 120 }, { createId });
  const second = createSlideObject(slide, 'ellipse', { x: 400, y: 300 }, { createId });
  const free = createSlideObject(slide, 'star', { x: 900, y: 500 }, { createId });
  const groupId = groupSlideObjects(slide, [first.id, second.id], { createId: groupIds('group-move-00001') });

  moveSlideObjectGroup(slide, first.id, 40, -30);
  assert.deepEqual([first.x, first.y], [140, 90]);
  assert.deepEqual([second.x, second.y], [440, 270]);
  assert.deepEqual([free.x, free.y], [900, 500]);

  assert.throws(() => moveSlideObjectGroup(slide, first.id, 900, 0), /inside the slide/);
  assert.deepEqual([first.x, first.y], [140, 90]);
  assert.deepEqual([second.x, second.y], [440, 270]);
  assert.equal(first.groupId, groupId);
});

test('moves connector endpoints with their group and edits endpoints independently', () => {
  const slide = { objects: [] };
  const connector = createSlideConnector(slide, {
    startX: 100, startY: 100, endX: 300, endY: 260
  }, { createId: ids('shape-connector-0001') });
  const shape = createSlideObject(slide, 'rectangle', { x: 500, y: 300 }, { createId: ids('shape-group-00002') });
  groupSlideObjects(slide, [connector.id, shape.id], { createId: groupIds('group-line-00001') });

  moveSlideObjectGroup(slide, connector.id, 20, 30);
  assert.deepEqual([connector.startX, connector.startY, connector.endX, connector.endY], [120, 130, 320, 290]);
  updateSlideObject(slide, connector.id, { endX: 360, endY: 320 });
  assert.deepEqual([connector.endX, connector.endY], [360, 320]);
});

test('ungroups selected members and dissolves their full group', () => {
  const slide = { objects: [] };
  const createId = ids('shape-group-a-0001', 'shape-group-b-0002', 'shape-free-c-0003');
  const first = createSlideObject(slide, 'rectangle', {}, { createId });
  const second = createSlideObject(slide, 'ellipse', {}, { createId });
  createSlideObject(slide, 'star', {}, { createId });
  groupSlideObjects(slide, [first.id, second.id], { createId: groupIds('group-ungroup-0001') });

  assert.equal(ungroupSlideObjects(slide, [first.id]), 2);
  assert.equal(first.groupId, undefined);
  assert.equal(second.groupId, undefined);
  assert.equal(ungroupSlideObjects(slide, [first.id]), 0);
});

test('normalises and validates connector and group metadata on legacy objects', () => {
  const slide = { objects: [{
    id: 'shape-legacy-conn-0001', type: 'connector',
    startX: 80, startY: 90, endX: 240, endY: 260,
    stroke: '#000000', strokeWidth: 2
  }] };
  assert.equal(normalizeSlideObjects(slide), true);
  assert.equal(slide.objects[0].label, 'Connector');
  assert.throws(() => updateSlideObject(slide, slide.objects[0].id, { endY: 721 }), /inside the slide/);
  assert.throws(() => normalizeSlideObjects({ objects: [{ ...slide.objects[0], groupId: 'bad' }] }), /group identity/);
  assert.equal(MAX_SLIDE_OBJECTS, 100);
});


test('deleting a grouped member dissolves a group that would otherwise contain one object', () => {
  const slide = { objects: [] };
  const createId = ids('shape-delete-group-a-0001', 'shape-delete-group-b-0002');
  const first = createSlideObject(slide, 'rectangle', {}, { createId });
  const second = createSlideObject(slide, 'ellipse', {}, { createId });
  groupSlideObjects(slide, [first.id, second.id], { createId: groupIds('group-delete-00001') });
  deleteSlideObject(slide, first.id);
  assert.equal(second.groupId, undefined);
});


test('does not reuse an existing group identity when creating another group', () => {
  const slide = { objects: [] };
  const createId = ids('shape-group-a-0001', 'shape-group-b-0002', 'shape-group-c-0003', 'shape-group-d-0004');
  const first = createSlideObject(slide, 'rectangle', {}, { createId });
  const second = createSlideObject(slide, 'ellipse', {}, { createId });
  const third = createSlideObject(slide, 'star', {}, { createId });
  const fourth = createSlideObject(slide, 'polygon', {}, { createId });
  groupSlideObjects(slide, [first.id, second.id], { createId: groupIds('group-repeat-00001') });
  const nextGroupId = groupSlideObjects(slide, [third.id, fourth.id], {
    createId: groupIds('group-repeat-00001', 'group-next-000001')
  });
  assert.equal(nextGroupId, 'group-next-000001');
  assert.notEqual(nextGroupId, first.groupId);
});

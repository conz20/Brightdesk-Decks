(function attachBrightdeskSlideObjects(root, factory) {
  const isNode = typeof module === 'object' && module !== null && module.exports;
  const api = factory(
    isNode ? require('./slide-content') : root.BrightdeskSlideContent,
    isNode ? require('./slide-motion') : root.BrightdeskSlideMotion,
    isNode ? require('./slide-connectors') : root.BrightdeskSlideConnectors,
    isNode ? require('./slide-links') : root.BrightdeskSlideLinks,
    isNode ? require('./slide-looks') : root.BrightdeskSlideLooks
  );
  if (typeof module === 'object' && module !== null && module.exports) module.exports = api;
  if (root && typeof root.document === 'object') root.BrightdeskSlideObjectsService = Object.freeze(api);
})(typeof globalThis === 'object' ? globalThis : this, function buildBrightdeskSlideObjectsService(content, motion, connectors, links, looks) {
  'use strict';
  const MAX_SLIDE_WIDTH = 1280;
  const MAX_SLIDE_HEIGHT = 720;
  const MAX_SLIDE_OBJECTS = 100;
  const SLIDE_SHAPE_TYPES = Object.freeze(['rectangle', 'ellipse', 'polygon', 'star']);
  const SLIDE_OBJECT_TYPES = Object.freeze([...SLIDE_SHAPE_TYPES, 'connector', ...content.TYPES]);
  const GROUP_ID_PATTERN = /^group-[a-z0-9][a-z0-9_-]{7,95}$/i;
  const SHAPE_ID_PATTERN = /^shape-[a-z0-9][a-z0-9_-]{7,95}$/i;
  const SAFE_COLOUR_PATTERN = /^#[0-9a-f]{6}$/i;
  const SHAPE_FIELDS = new Set([
    'id',
    'type',
    'x',
    'y',
    'width',
    'height',
    'fill',
    'stroke',
    'strokeWidth',
    'label',
    'cornerRadius',
    'sides',
    'points',
    'depth',
    'rotation',
    'groupId',
    'animate',
    'acts',
    'link',
    'locked',
    'hidden',
    ...looks.FIELDS
  ]);
  const CONNECTOR_FIELDS = new Set([
    'id',
    'type',
    'startX',
    'startY',
    'endX',
    'endY',
    'stroke',
    'strokeWidth',
    'label',
    'endArrow',
    'startArrow',
    'kind',
    'from',
    'to',
    'groupId',
    'animate',
    'acts',
    'link',
    'locked',
    'hidden'
  ]);
  const UPDATE_FIELDS = new Set([
    'x',
    'y',
    'width',
    'height',
    'fill',
    'stroke',
    'strokeWidth',
    'label',
    'cornerRadius',
    'sides',
    'points',
    'depth',
    'rotation',
    'startX',
    'startY',
    'endX',
    'endY',
    'endArrow',
    'animate',
    'acts',
    'link',
    'startArrow',
    'kind',
    'from',
    'to',
    'locked',
    'hidden',
    ...looks.FIELDS,
    ...content.TYPES.flatMap(content.fieldsOf)
  ]);
  const BOX_FIELDS = [
    'id',
    'type',
    'x',
    'y',
    'width',
    'height',
    'label',
    'rotation',
    'groupId',
    'animate',
    'acts',
    'link',
    'locked',
    'hidden',
    'shadow',
    'glow'
  ];
  // What a locked thing keeps until it is unlocked.
  const PLACE_FIELDS = ['x', 'y', 'width', 'height', 'rotation', 'startX', 'startY', 'endX', 'endY'];
  function assertFree(shape) {
    if (shape.locked) throw new Error(`“${(shape.label || 'This').slice(0, 60)}” is locked. Unlock it first.`);
  }
  const CONTENT_FIELDS = new Map(content.TYPES.map(type => [type, new Set([...BOX_FIELDS, ...content.fieldsOf(type)])]));

  let fallbackIdCounter = 0;
  let fallbackGroupCounter = 0;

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

  function createGroupId() {
    const cryptoApi = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
    if (cryptoApi && typeof cryptoApi.randomUUID === 'function') return `group-${cryptoApi.randomUUID()}`;
    fallbackGroupCounter += 1;
    return `group-${Date.now().toString(36)}-${fallbackGroupCounter.toString(36).padStart(8, '0')}-${Math.random().toString(36).slice(2, 10)}`;
  }

  function assertSlide(slide) {
    if (!isPlainObject(slide)) throw new Error('A Brightdesk slide is required to manage slide objects.');
    if (slide.objects === undefined) slide.objects = [];
    if (!Array.isArray(slide.objects)) throw new Error('The Brightdesk slide has an invalid object collection.');
    if (slide.objects.length > MAX_SLIDE_OBJECTS) throw new Error('A Brightdesk slide cannot contain more than 100 objects.');
  }

  function validateSlideObject(shape) {
    if (!isPlainObject(shape) || !SLIDE_OBJECT_TYPES.includes(shape.type)) {
      throw new Error('The slide contains an unsupported slide object.');
    }
    const isContent = content.isContent(shape.type);
    const allowedFields = isContent ? CONTENT_FIELDS.get(shape.type) : shape.type === 'connector' ? CONNECTOR_FIELDS : SHAPE_FIELDS;
    if (Object.keys(shape).some(key => !allowedFields.has(key))) {
      throw new Error('The slide object contains an unsupported property.');
    }
    if (typeof shape.id !== 'string' || !SHAPE_ID_PATTERN.test(shape.id)) {
      throw new Error('The slide object has an invalid identity.');
    }
    if (shape.groupId !== undefined && (typeof shape.groupId !== 'string' || !GROUP_ID_PATTERN.test(shape.groupId))) {
      throw new Error('The slide object has an invalid group identity.');
    }
    motion.checkEffect(shape.animate);
    motion.checkActs(shape.acts);
    links.check(shape.link);
    looks.check(shape);
    if ([shape.locked, shape.hidden].some(value => value !== undefined && value !== true)) {
      throw new Error('The slide object has an invalid lock or visibility.');
    }
    if (shape.type === 'connector') {
      connectors.check(shape);
      for (const key of ['startX', 'startY', 'endX', 'endY']) {
        if (
          typeof shape[key] !== 'number' ||
          !Number.isFinite(shape[key]) ||
          shape[key] < 0 ||
          shape[key] > (key.endsWith('X') ? MAX_SLIDE_WIDTH : MAX_SLIDE_HEIGHT)
        ) {
          throw new Error(`The connector endpoint ${key} must remain inside the slide.`);
        }
      }
      if (shape.startX === shape.endX && shape.startY === shape.endY) {
        throw new Error('A connector must have two different endpoints.');
      }
      if (typeof shape.stroke !== 'string' || !SAFE_COLOUR_PATTERN.test(shape.stroke)) {
        throw new Error('The connector outline must use a six-digit hexadecimal colour.');
      }
      if (typeof shape.strokeWidth !== 'number' || !Number.isFinite(shape.strokeWidth) || shape.strokeWidth < 0 || shape.strokeWidth > 24) {
        throw new Error('The connector outline width must be between 0 and 24.');
      }
      if (typeof shape.label !== 'string' || shape.label.length > 120) {
        throw new Error('The connector label must be text no longer than 120 characters.');
      }
      if (shape.endArrow !== undefined && typeof shape.endArrow !== 'boolean') {
        throw new Error('The connector arrow setting must be boolean.');
      }
      return;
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
    if (
      shape.width > MAX_SLIDE_WIDTH ||
      shape.height > MAX_SLIDE_HEIGHT ||
      shape.x + shape.width > MAX_SLIDE_WIDTH ||
      shape.y + shape.height > MAX_SLIDE_HEIGHT
    ) {
      throw new Error('The slide shape must remain inside the slide.');
    }
    if (
      shape.rotation !== undefined &&
      (typeof shape.rotation !== 'number' || !Number.isFinite(shape.rotation) || shape.rotation < -180 || shape.rotation > 180)
    ) {
      throw new Error('Shape rotation must be between -180 and 180 degrees.');
    }
    if (isContent) {
      if (typeof shape.label !== 'string' || shape.label.length > 500) throw new Error('The description must be text no longer than 500 characters.');
      content.check(shape);
      return;
    }
    for (const key of ['fill', 'stroke']) {
      if (typeof shape[key] !== 'string' || !SAFE_COLOUR_PATTERN.test(shape[key])) {
        throw new Error(`The slide shape ${key} must use a six-digit hexadecimal colour.`);
      }
    }
    if (typeof shape.strokeWidth !== 'number' || !Number.isFinite(shape.strokeWidth) || shape.strokeWidth < 0 || shape.strokeWidth > 24) {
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
    if (
      shape.cornerRadius !== undefined &&
      (typeof shape.cornerRadius !== 'number' || !Number.isFinite(shape.cornerRadius) || shape.cornerRadius < 0 || shape.cornerRadius > 50)
    ) {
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
      const normalized = content.isContent(shape.type)
        ? content.begin(shape.type, shape)
        : shape.type === 'connector'
          ? {
              ...shape,
              startX: shape.startX === undefined ? 300 : shape.startX,
              startY: shape.startY === undefined ? 360 : shape.startY,
              endX: shape.endX === undefined ? 900 : shape.endX,
              endY: shape.endY === undefined ? 360 : shape.endY,
              stroke: shape.stroke === undefined ? '#39366E' : shape.stroke,
              strokeWidth: shape.strokeWidth === undefined ? 3 : shape.strokeWidth,
              label: shape.label === undefined ? 'Connector' : shape.label
            }
          : {
              ...shape,
              x: shape.x === undefined ? 500 : shape.x,
              y: shape.y === undefined ? 240 : shape.y,
              width: shape.width === undefined ? 280 : shape.width,
              height: shape.height === undefined ? 180 : shape.height,
              fill: shape.fill === undefined ? '#F4C25D' : shape.fill,
              stroke: shape.stroke === undefined ? '#39366E' : shape.stroke,
              strokeWidth: shape.strokeWidth === undefined ? 3 : shape.strokeWidth,
              rotation: shape.rotation === undefined ? 0 : shape.rotation,
              label:
                shape.label === undefined
                  ? shape.type === 'polygon'
                    ? 'Polygon'
                    : shape.type === 'star'
                      ? 'Star'
                      : shape.type === 'ellipse'
                        ? 'Ellipse'
                        : 'Rectangle'
                  : shape.label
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
      if (
        Object.keys(normalized).some(key => normalized[key] !== shape[key]) ||
        Object.keys(shape).some(key => !Object.prototype.hasOwnProperty.call(normalized, key))
      )
        changed = true;
      slide.objects[index] = normalized;
    }
    return changed;
  }

  function createSlideObject(slide, type, geometry = {}, options = {}) {
    if (!isPlainObject(slide) || !(SLIDE_SHAPE_TYPES.includes(type) || content.isContent(type))) {
      throw new Error('The requested unsupported slide shape type was selected.');
    }
    if (!isPlainObject(geometry)) throw new Error('Slide shape geometry must be an object.');
    assertSlide(slide);
    if (slide.objects.length >= MAX_SLIDE_OBJECTS) throw new Error('A Brightdesk slide cannot contain more than 100 objects.');
    const createId = typeof options.createId === 'function' ? options.createId : createShapeId;
    const offset = slide.objects.length * 18;
    if (content.isContent(type)) {
      const made = { id: createId(), type, ...content.begin(type, geometry, offset) };
      validateSlideObject(made);
      slide.objects.push(made);
      return made;
    }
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
      label: geometry.label === undefined ? { rectangle: 'Rectangle', ellipse: 'Ellipse', polygon: 'Polygon', star: 'Star' }[type] : geometry.label,
      ...(type === 'polygon'
        ? { sides: geometry.sides === undefined ? 5 : geometry.sides, cornerRadius: geometry.cornerRadius === undefined ? 0 : geometry.cornerRadius }
        : {}),
      ...(type === 'rectangle' && geometry.cornerRadius !== undefined ? { cornerRadius: geometry.cornerRadius } : {}),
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
    const changes = { ...patch };
    if (!('locked' in changes) && PLACE_FIELDS.some(field => field in changes)) assertFree(shape);
    // New words without their looks leave the box with one look, rather than looks that no longer fit the words.
    if (shape.runs && 'text' in changes && !('runs' in changes) && changes.text !== shape.text) changes.runs = undefined;
    if (shape.type === 'connector') {
      // An end that is moved by hand lets go of what it was joined to.
      if ((changes.startX ?? changes.startY) !== undefined && !('from' in changes)) changes.from = undefined;
      if ((changes.endX ?? changes.endY) !== undefined && !('to' in changes)) changes.to = undefined;
    }
    const candidate = { ...shape, ...changes };
    validateSlideObject(candidate);
    Object.assign(shape, changes);
    for (const key of Object.keys(changes)) if (shape[key] === undefined) delete shape[key];
    connectors.reconnect(slide.objects);
    return shape;
  }

  // Adds the gradient, effects, lock and visibility read from a file, as far as this kind of thing can have them.
  function addLook(shape, look = {}) {
    const isFilled = SLIDE_SHAPE_TYPES.includes(shape.type) || ['form', 'drawn'].includes(shape.type);
    const given = Object.entries(look).filter(([name]) => {
      if (['locked', 'hidden'].includes(name)) return true;
      if (shape.type === 'connector') return false;
      return isFilled || ['shadow', 'glow'].includes(name);
    });
    const candidate = { ...shape, ...Object.fromEntries(given) };
    validateSlideObject(candidate);
    Object.assign(shape, candidate);
  }

  function createSlideConnector(slide, geometry = {}, options = {}) {
    if (!isPlainObject(slide) || !isPlainObject(geometry)) {
      throw new Error('A valid Brightdesk slide and connector geometry are required.');
    }
    assertSlide(slide);
    if (slide.objects.length >= MAX_SLIDE_OBJECTS) {
      throw new Error('A Brightdesk slide cannot contain more than 100 objects.');
    }
    const allowed = new Set(['startX', 'startY', 'endX', 'endY', 'stroke', 'strokeWidth', 'label', 'endArrow', 'startArrow', 'kind', 'from', 'to', 'link']);
    if (Object.keys(geometry).some(key => !allowed.has(key))) {
      throw new Error('The connector contains an unsupported property.');
    }
    const createId = typeof options.createId === 'function' ? options.createId : createShapeId;
    const connector = {
      id: createId(),
      type: 'connector',
      startX: geometry.startX === undefined ? 300 : geometry.startX,
      startY: geometry.startY === undefined ? 360 : geometry.startY,
      endX: geometry.endX === undefined ? 900 : geometry.endX,
      endY: geometry.endY === undefined ? 360 : geometry.endY,
      stroke: geometry.stroke === undefined ? '#39366E' : geometry.stroke,
      strokeWidth: geometry.strokeWidth === undefined ? 3 : geometry.strokeWidth,
      label: geometry.label === undefined ? 'Connector' : geometry.label,
      ...Object.fromEntries(
        ['endArrow', 'startArrow', 'kind', 'from', 'to', 'link'].filter(key => geometry[key] !== undefined).map(key => [key, geometry[key]])
      )
    };
    validateSlideObject(connector);
    slide.objects.push(connector);
    connectors.reconnect(slide.objects);
    return connector;
  }

  function groupSlideObjects(slide, objectIds, options = {}) {
    assertSlide(slide);
    if (!Array.isArray(objectIds) || objectIds.length < 2) {
      throw new Error('Select at least two slide objects to create a group.');
    }
    const unique = [...new Set(objectIds)];
    if (unique.length !== objectIds.length) throw new Error('A group must contain distinct slide objects.');
    const members = unique.map(id => slide.objects.find(item => item.id === id));
    if (members.some(item => !item)) throw new Error('A selected slide object could not be found.');
    members.forEach(validateSlideObject);
    const createId = typeof options.createId === 'function' ? options.createId : createGroupId;
    const existingGroupIds = new Set(slide.objects.map(item => item.groupId).filter(Boolean));
    let groupId = null;
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const candidate = createId();
      if (typeof candidate === 'string' && GROUP_ID_PATTERN.test(candidate) && !existingGroupIds.has(candidate)) {
        groupId = candidate;
        break;
      }
    }
    if (!groupId) throw new Error('A unique slide object group identity could not be created.');
    const previousGroups = new Set(members.map(item => item.groupId).filter(Boolean));
    for (const item of slide.objects) {
      if (item.groupId && previousGroups.has(item.groupId)) delete item.groupId;
    }
    for (const item of members) item.groupId = groupId;
    return groupId;
  }

  function ungroupSlideObjects(slide, objectIds) {
    assertSlide(slide);
    if (!Array.isArray(objectIds) || objectIds.length === 0) return 0;
    const selected = objectIds.map(id => slide.objects.find(item => item.id === id));
    if (selected.some(item => !item)) throw new Error('A selected slide object could not be found.');
    const groupIds = new Set(selected.map(item => item.groupId).filter(Boolean));
    if (!groupIds.size) return 0;
    let changed = 0;
    for (const item of slide.objects) {
      if (item.groupId && groupIds.has(item.groupId)) {
        delete item.groupId;
        changed += 1;
      }
    }
    return changed;
  }

  function moveSlideObjectGroup(slide, id, dx, dy) {
    assertSlide(slide);
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
      throw new Error('The group movement must use finite slide coordinates.');
    }
    const chosen = (Array.isArray(id) ? id : [id]).map(one => slide.objects.find(item => item.id === one));
    if (!chosen.length || chosen.some(item => !item)) throw new Error('The selected slide object could not be found.');
    const groupIds = new Set(chosen.map(item => item.groupId).filter(Boolean));
    const members = slide.objects.filter(item => chosen.includes(item) || groupIds.has(item.groupId));
    members.forEach(assertFree);
    const candidates = members.map(item => {
      const patch =
        item.type === 'connector'
          ? { startX: item.startX + dx, startY: item.startY + dy, endX: item.endX + dx, endY: item.endY + dy }
          : { x: item.x + dx, y: item.y + dy };
      const candidate = { ...item, ...patch };
      validateSlideObject(candidate);
      return { item, patch };
    });
    candidates.forEach(({ item, patch }) => Object.assign(item, patch));
    connectors.reconnect(slide.objects);
    return members;
  }

  function moveSlideObject(slide, id, direction) {
    assertSlide(slide);
    const index = slide.objects.findIndex(shape => shape.id === id);
    if (index < 0) throw new Error('The selected slide shape could not be found.');
    const last = slide.objects.length - 1;
    const target = { forward: Math.min(last, index + 1), backward: Math.max(0, index - 1), front: last, back: 0 }[direction];
    if (target === undefined) throw new Error('The shape order direction is unsupported.');
    if (target === index) return slide.objects[index];
    const [shape] = slide.objects.splice(index, 1);
    slide.objects.splice(target, 0, shape);
    return shape;
  }

  function deleteSlideObject(slide, id) {
    assertSlide(slide);
    const index = slide.objects.findIndex(shape => shape.id === id);
    if (index < 0) throw new Error('The selected slide object could not be found.');
    assertFree(slide.objects[index]);
    const [removed] = slide.objects.splice(index, 1);
    connectors.reconnect(slide.objects);
    if (removed.groupId) {
      const remaining = slide.objects.filter(item => item.groupId === removed.groupId);
      if (remaining.length < 2)
        remaining.forEach(item => {
          delete item.groupId;
        });
    }
    return removed;
  }

  return {
    MAX_SLIDE_WIDTH,
    MAX_SLIDE_HEIGHT,
    MAX_SLIDE_OBJECTS,
    SLIDE_SHAPE_TYPES,
    SLIDE_OBJECT_TYPES,
    createShapeId,
    createSlideObject,
    createSlideConnector,
    groupSlideObjects,
    ungroupSlideObjects,
    moveSlideObjectGroup,
    normalizeSlideObjects,
    updateSlideObject,
    moveSlideObject,
    deleteSlideObject,
    validateSlideObject,
    addLook
  };
});

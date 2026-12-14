(function attachBrightdeskSlideShapes(root) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const WIDTH = 1280;
  const HEIGHT = 720;
  const COLOUR = /^#[0-9a-f]{6}$/i;
  const HANDLE_POINTS = Object.freeze({
    nw: [0, 0], n: [0.5, 0], ne: [1, 0], e: [1, 0.5],
    se: [1, 1], s: [0.5, 1], sw: [0, 1], w: [0, 0.5]
  });

  function safeShape(shape) {
    if (!shape || typeof shape !== 'object' || Array.isArray(shape)) return false;
    if (!['rectangle', 'ellipse', 'polygon', 'star'].includes(shape.type)) return false;
    if (![shape.x, shape.y, shape.width, shape.height].every(value => typeof value === 'number' && Number.isFinite(value))) return false;
    if (shape.x < 0 || shape.y < 0 || shape.width <= 0 || shape.height <= 0
      || shape.x + shape.width > WIDTH || shape.y + shape.height > HEIGHT) return false;
    if (shape.rotation !== undefined && (!Number.isFinite(shape.rotation) || shape.rotation < -180 || shape.rotation > 180)) return false;
    return COLOUR.test(shape.fill) && COLOUR.test(shape.stroke)
      && Number.isFinite(shape.strokeWidth) && shape.strokeWidth >= 0 && shape.strokeWidth <= 24;
  }

  function createPath(shape) {
    const geometry = root.BrightdeskShapeGeometry;
    if (!geometry) throw new Error('Brightdesk shape geometry was not loaded.');
    return geometry.createShapePath({
      type: shape.type,
      width: shape.width,
      height: shape.height,
      sides: shape.sides,
      points: shape.points,
      depth: shape.depth,
      cornerRadius: shape.cornerRadius
    });
  }

  function createElement(name, attributes = {}) {
    const element = document.createElementNS(SVG_NS, name);
    for (const [key, value] of Object.entries(attributes)) {
      if (value !== undefined && value !== null) element.setAttribute(key, String(value));
    }
    return element;
  }

  function groupTransform(shape) {
    const rotation = Number.isFinite(shape.rotation) ? shape.rotation : 0;
    return `translate(${shape.x} ${shape.y}) rotate(${rotation} ${shape.width / 2} ${shape.height / 2})`;
  }

  function drawShapeGroup(group, shape, selected, options = {}) {
    group.replaceChildren();
    group.setAttribute('transform', groupTransform(shape));
    const path = createElement('path', {
      d: createPath(shape),
      fill: shape.fill,
      stroke: shape.stroke,
      'stroke-width': shape.strokeWidth,
      'vector-effect': 'non-scaling-stroke'
    });
    path.classList.add('slide-shape-path');
    path.setAttribute('data-shape-path', 'true');

    if (options.interactive === true) {
      path.setAttribute('role', 'button');
      path.setAttribute('tabindex', '0');
      path.setAttribute('aria-label', `Select shape: ${String(shape.label || shape.type).slice(0, 120)}`);
      path.setAttribute('aria-pressed', selected ? 'true' : 'false');
      if (selected) path.classList.add('is-selected');
      path.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          if (typeof options.onSelect === 'function') options.onSelect(shape.id);
          return;
        }
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
          event.preventDefault();
          if (!selected) {
            if (typeof options.onSelect === 'function') options.onSelect(shape.id);
            return;
          }
          const step = event.shiftKey ? 10 : 1;
          const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
          const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
          if (typeof options.onTransform === 'function') options.onTransform(shape.id, {
            x: Math.min(WIDTH - shape.width, Math.max(0, shape.x + dx)),
            y: Math.min(HEIGHT - shape.height, Math.max(0, shape.y + dy))
          });
        }
      });
    }
    group.append(path);

    if (!selected) return;

    const selection = createElement('rect', {
      x: 0, y: 0, width: shape.width, height: shape.height,
      fill: 'none', stroke: '#4C48A4', 'stroke-width': 2,
      'stroke-dasharray': '8 6', 'pointer-events': 'none'
    });
    selection.classList.add('slide-shape-selection');
    group.append(selection);
    if (options.interactive !== true) return;

    const line = createElement('line', {
      x1: shape.width / 2, y1: 0, x2: shape.width / 2, y2: -34,
      stroke: '#4C48A4', 'stroke-width': 2, 'pointer-events': 'none'
    });
    line.classList.add('slide-shape-rotation-stem');
    group.append(line);

    for (const [handle, point] of Object.entries(HANDLE_POINTS)) {
      const x = point[0] * shape.width;
      const y = point[1] * shape.height;
      const node = createElement('circle', {
        cx: x, cy: y, r: 11, fill: '#FFFFFF', stroke: '#4C48A4',
        'stroke-width': 3, 'data-transform-handle': handle,
        role: 'button', tabindex: 0,
        'aria-label': `Resize ${String(shape.label || shape.type)}: ${handle.toUpperCase()}`
      });
      node.classList.add('slide-shape-handle');
      node.addEventListener('keydown', event => {
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
        const transforms = root.BrightdeskSlideObjectTransformService;
        if (!transforms || typeof options.onTransform !== 'function') return;
        event.preventDefault();
        const patch = transforms.resizeShapeByKeyboard(shape, handle, event.key, event.shiftKey ? 10 : 1);
        if (patch) options.onTransform(shape.id, patch);
      });
      group.append(node);
    }

    const rotate = createElement('circle', {
      cx: shape.width / 2, cy: -34, r: 12, fill: '#F4C25D',
      stroke: '#4C48A4', 'stroke-width': 3,
      'data-transform-handle': 'rotate', role: 'button', tabindex: 0,
      'aria-label': `Rotate ${String(shape.label || shape.type)}`
    });
    rotate.classList.add('slide-shape-rotate-handle');
    rotate.addEventListener('keydown', event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const next = (shape.rotation || 0) + (event.key === 'ArrowRight' ? 5 : -5);
      if (typeof options.onTransform === 'function') {
        options.onTransform(shape.id, {
          rotation: root.BrightdeskSlideObjectTransformService.normalizeRotation(next)
        });
      }
    });
    group.append(rotate);
  }

  function renderSlideShapes(container, shapes, options = {}) {
    if (!container || typeof container.append !== 'function') return null;
    const previous = container.querySelector(':scope > .slide-shapes-layer');
    if (previous) previous.remove();
    if (!Array.isArray(shapes) || !shapes.length) return null;

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.classList.add('slide-shapes-layer');
    svg.setAttribute('viewBox', `0 0 ${WIDTH} ${HEIGHT}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    if (options.decorative === true) svg.setAttribute('aria-hidden', 'true');
    else {
      svg.setAttribute('role', 'group');
      svg.setAttribute('aria-label', options.label || 'Slide shapes');
    }

    const interactive = options.decorative !== true;
    const groups = new Map();
    for (const shape of shapes.slice(0, 100)) {
      if (!safeShape(shape)) continue;
      const group = createElement('g', { 'data-shape-id': shape.id });
      const selected = shape.id === options.selectedId;
      drawShapeGroup(group, shape, selected, {
        interactive,
        onSelect: options.onSelect,
        onTransform: options.onTransform
      });
      groups.set(shape.id, group);
      svg.append(group);
    }

    if (interactive && typeof options.onTransform === 'function') {
      const transforms = root.BrightdeskSlideObjectTransformService;
      let gesture = null;

      function point(event) {
        return transforms.pointerToSlide(event, svg.getBoundingClientRect());
      }

      function startGesture(event) {
        if (event.button !== undefined && event.button !== 0) return;
        const target = event.target;
        const group = target.closest ? target.closest('[data-shape-id]') : null;
        if (!group || !svg.contains(group)) return;
        const shape = shapes.find(item => item.id === group.getAttribute('data-shape-id'));
        if (!shape || !safeShape(shape)) return;
        const handleNode = target.closest && target.closest('[data-transform-handle]');
        const handle = handleNode ? handleNode.getAttribute('data-transform-handle') : null;

        if (!handle && shape.id !== options.selectedId) {
          if (typeof options.onSelect === 'function') options.onSelect(shape.id);
          return;
        }
        if (handle && shape.id !== options.selectedId) {
          if (typeof options.onSelect === 'function') options.onSelect(shape.id);
          return;
        }

        const action = handle === 'rotate' ? 'rotate' : handle ? 'resize' : 'move';
        gesture = {
          id: shape.id,
          original: { ...shape, rotation: shape.rotation || 0 },
          start: point(event),
          action,
          handle,
          group,
          lastPatch: null
        };
        if (typeof svg.setPointerCapture === 'function' && event.pointerId !== undefined) {
          try { svg.setPointerCapture(event.pointerId); } catch { /* Pointer capture is optional. */ }
        }
        event.preventDefault();
      }

      function updateGesture(event) {
        if (!gesture) return;
        const current = point(event);
        let patch;
        if (gesture.action === 'move') {
          patch = transforms.moveShapeFromPointer(gesture.original, gesture.start, current);
        } else if (gesture.action === 'resize') {
          patch = transforms.resizeShapeFromPointer(gesture.original, gesture.handle, gesture.start, current);
        } else {
          patch = { rotation: transforms.rotateShapeFromPointer(gesture.original, gesture.start, current) };
        }
        const preview = { ...gesture.original, ...patch };
        gesture.lastPatch = patch;
        drawShapeGroup(gesture.group, preview, true, { interactive: false });
        if (typeof options.onPreview === 'function') options.onPreview(gesture.id, preview);
      }

      function finishGesture(event, commit) {
        if (!gesture) return;
        const completed = gesture;
        gesture = null;
        if (commit && completed.lastPatch && Object.entries(completed.lastPatch).some(([key, value]) => completed.original[key] !== value)) {
          options.onTransform(completed.id, completed.lastPatch);
        } else {
          drawShapeGroup(completed.group, completed.original, true, {
            interactive,
            onSelect: options.onSelect,
            onTransform: options.onTransform
          });
        }
        if (event && event.pointerId !== undefined && typeof svg.releasePointerCapture === 'function') {
          try { if (svg.hasPointerCapture(event.pointerId)) svg.releasePointerCapture(event.pointerId); } catch { /* Ignore unavailable capture. */ }
        }
      }

      svg.addEventListener('pointerdown', startGesture);
      svg.addEventListener('pointermove', updateGesture);
      svg.addEventListener('pointerup', event => finishGesture(event, true));
      svg.addEventListener('pointercancel', event => finishGesture(event, false));
      svg.addEventListener('lostpointercapture', event => finishGesture(event, false));
    }

    container.append(svg);
    return svg;
  }

  if (root && typeof root.document === 'object') {
    root.BrightdeskSlideShapesRenderer = Object.freeze({ renderSlideShapes });
  }
})(typeof globalThis === 'object' ? globalThis : this);

(function attachBrightdeskSlideShapes(root) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const WIDTH = 1280;
  const HEIGHT = 720;
  const COLOUR = /^#[0-9a-f]{6}$/i;
  const HANDLE_POINTS = Object.freeze({
    nw: [0, 0],
    n: [0.5, 0],
    ne: [1, 0],
    e: [1, 0.5],
    se: [1, 1],
    s: [0.5, 1],
    sw: [0, 1],
    w: [0, 0.5]
  });

  function safeShape(shape) {
    if (!shape || typeof shape !== 'object' || Array.isArray(shape)) return false;
    if (shape.type === 'connector') {
      return (
        [shape.startX, shape.startY, shape.endX, shape.endY].every(Number.isFinite) &&
        shape.startX >= 0 &&
        shape.startX <= WIDTH &&
        shape.endX >= 0 &&
        shape.endX <= WIDTH &&
        shape.startY >= 0 &&
        shape.startY <= HEIGHT &&
        shape.endY >= 0 &&
        shape.endY <= HEIGHT &&
        (shape.startX !== shape.endX || shape.startY !== shape.endY) &&
        COLOUR.test(shape.stroke) &&
        Number.isFinite(shape.strokeWidth) &&
        shape.strokeWidth >= 0 &&
        shape.strokeWidth <= 24
      );
    }
    const isContent = root.BrightdeskSlideContent?.isContent(shape.type) === true;
    if (!isContent && !['rectangle', 'ellipse', 'polygon', 'star'].includes(shape.type)) return false;
    if (![shape.x, shape.y, shape.width, shape.height].every(value => typeof value === 'number' && Number.isFinite(value))) return false;
    if (shape.x < 0 || shape.y < 0 || shape.width <= 0 || shape.height <= 0 || shape.x + shape.width > WIDTH || shape.y + shape.height > HEIGHT) return false;
    if (shape.rotation !== undefined && (!Number.isFinite(shape.rotation) || shape.rotation < -180 || shape.rotation > 180)) return false;
    return (
      isContent ||
      (COLOUR.test(shape.fill) && COLOUR.test(shape.stroke) && Number.isFinite(shape.strokeWidth) && shape.strokeWidth >= 0 && shape.strokeWidth <= 24)
    );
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
    if (shape.type === 'connector') {
      group.removeAttribute('transform');
      const ways = root.BrightdeskSlideConnectors;
      const isBent = Boolean(ways) && ['elbow', 'curve'].includes(shape.kind);
      const route = isBent
        ? { d: ways.pathOf(shape), fill: 'none', 'stroke-linejoin': 'round' }
        : { x1: shape.startX, y1: shape.startY, x2: shape.endX, y2: shape.endY };
      const line = createElement(isBent ? 'path' : 'line', {
        ...route,
        stroke: shape.stroke,
        'stroke-width': shape.strokeWidth,
        'vector-effect': 'non-scaling-stroke',
        'stroke-linecap': 'round',
        'pointer-events': 'stroke'
      });
      line.classList.add('slide-shape-connector');
      if (options.interactive === true) {
        line.setAttribute('role', 'button');
        line.setAttribute('tabindex', '0');
        line.setAttribute('aria-label', `Select connector: ${String(shape.label || 'Connector').slice(0, 120)}`);
        line.setAttribute('aria-pressed', selected ? 'true' : 'false');
        line.addEventListener('keydown', event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            if (typeof options.onSelect === 'function') options.onSelect(shape.id, event);
            return;
          }
          if (selected && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key) && typeof options.onTransform === 'function') {
            event.preventDefault();
            const step = event.shiftKey ? 10 : 1;
            const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
            const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
            const minX = Math.min(shape.startX, shape.endX);
            const maxX = Math.max(shape.startX, shape.endX);
            const minY = Math.min(shape.startY, shape.endY);
            const maxY = Math.max(shape.startY, shape.endY);
            const safeX = Math.max(-minX, Math.min(WIDTH - maxX, dx));
            const safeY = Math.max(-minY, Math.min(HEIGHT - maxY, dy));
            options.onTransform(shape.id, {
              startX: shape.startX + safeX,
              endX: shape.endX + safeX,
              startY: shape.startY + safeY,
              endY: shape.endY + safeY
            });
          }
        });
      }
      group.append(line);
      const angles = ways ? ways.anglesOf(shape) : { end: Math.atan2(shape.endY - shape.startY, shape.endX - shape.startX) };
      for (const [isWanted, tipX, tipY, angle] of [
        [shape.endArrow, shape.endX, shape.endY, angles.end],
        [shape.startArrow, shape.startX, shape.startY, angles.start]
      ]) {
        if (!isWanted) continue;
        const backX = tipX - 18 * Math.cos(angle);
        const backY = tipY - 18 * Math.sin(angle);
        const sideX = 8 * Math.sin(angle);
        const sideY = 8 * Math.cos(angle);
        const arrow = createElement('path', {
          d: `M ${tipX} ${tipY} L ${backX + sideX} ${backY - sideY} L ${backX - sideX} ${backY + sideY} Z`,
          fill: shape.stroke,
          stroke: shape.stroke,
          'stroke-width': 1,
          'pointer-events': 'none'
        });
        arrow.classList.add('slide-connector-arrow');
        group.append(arrow);
      }
      if (!selected) return;
      const selection = createElement(isBent ? 'path' : 'line', {
        ...route,
        stroke: '#4C48A4',
        'stroke-width': Math.max(8, shape.strokeWidth + 6),
        'stroke-dasharray': '8 6',
        'stroke-linecap': 'round',
        'pointer-events': 'none',
        opacity: 0.7
      });
      group.append(selection);
      if (options.interactive !== true) return;
      for (const [handle, x, y] of [
        ['start', shape.startX, shape.startY],
        ['end', shape.endX, shape.endY]
      ]) {
        const node = createElement('circle', {
          cx: x,
          cy: y,
          r: 11,
          fill: '#FFFFFF',
          stroke: '#4C48A4',
          'stroke-width': 3,
          'data-transform-handle': handle,
          role: 'button',
          tabindex: 0,
          'aria-label': `${handle === 'start' ? 'Move start' : 'Move end'} of ${String(shape.label || 'connector').slice(0, 100)}`
        });
        node.classList.add('slide-connector-endpoint');
        node.addEventListener('keydown', event => {
          if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key) || typeof options.onTransform !== 'function') return;
          event.preventDefault();
          const step = event.shiftKey ? 10 : 1;
          const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
          const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
          const patch =
            handle === 'start'
              ? { startX: Math.max(0, Math.min(WIDTH, shape.startX + dx)), startY: Math.max(0, Math.min(HEIGHT, shape.startY + dy)) }
              : { endX: Math.max(0, Math.min(WIDTH, shape.endX + dx)), endY: Math.max(0, Math.min(HEIGHT, shape.endY + dy)) };
          options.onTransform(shape.id, patch);
        });
        group.append(node);
      }
      return;
    }

    group.setAttribute('transform', groupTransform(shape));
    const looks = root.BrightdeskSlideLooks;
    const isContent = root.BrightdeskSlideContent?.isContent(shape.type) === true;
    if (isContent) {
      group.append(root.BrightdeskSlideContentView.draw(shape, { playing: options.playing === true }));
      if (options.interactive !== true && !selected) return;
    }
    const paint = isContent ? null : looks.paint(group, shape);
    // A clear sheet over a picture or table takes the clicks, so it moves like any shape.
    const path = isContent
      ? createElement('rect', { width: shape.width, height: shape.height, fill: 'transparent', 'pointer-events': 'all' })
      : createElement('path', {
          d: createPath(shape),
          fill: paint,
          'fill-opacity': shape.clear ? 1 - shape.clear / 100 : undefined,
          stroke: shape.stroke,
          'stroke-width': shape.strokeWidth,
          'vector-effect': 'non-scaling-stroke'
        });
    if (!isContent) path.style.filter = looks.filterOf(shape);
    path.classList.add('slide-shape-path');
    path.setAttribute('data-shape-path', 'true');

    if (options.interactive === true) {
      path.setAttribute('role', 'button');
      path.setAttribute('tabindex', '0');
      path.setAttribute('aria-label', `Select shape: ${String(shape.label || shape.type).slice(0, 120)}`);
      path.setAttribute('aria-pressed', selected ? 'true' : 'false');
      if (selected) path.classList.add('is-selected');
      path.addEventListener('keydown', event => {
        if (event.key === 'Enter' && selected && isContent && typeof options.onEdit === 'function') {
          event.preventDefault();
          options.onEdit(shape.id);
          return;
        }
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          if (typeof options.onSelect === 'function') options.onSelect(shape.id, event);
          return;
        }
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
          event.preventDefault();
          if (!selected) {
            if (typeof options.onSelect === 'function') options.onSelect(shape.id, event);
            return;
          }
          const step = event.shiftKey ? 10 : 1;
          const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
          const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
          if (typeof options.onTransform === 'function')
            options.onTransform(shape.id, {
              x: Math.min(WIDTH - shape.width, Math.max(0, shape.x + dx)),
              y: Math.min(HEIGHT - shape.height, Math.max(0, shape.y + dy))
            });
        }
      });
    }
    group.append(path);

    if (!selected) return;

    const selection = createElement('rect', {
      x: 0,
      y: 0,
      width: shape.width,
      height: shape.height,
      fill: 'none',
      stroke: '#4C48A4',
      'stroke-width': 2,
      'stroke-dasharray': '8 6',
      'pointer-events': 'none'
    });
    selection.classList.add('slide-shape-selection');
    group.append(selection);
    if (shape.locked) {
      // A small padlock instead of the handles.
      const mark = createElement('g', { transform: `translate(${shape.width - 30} 6)`, 'pointer-events': 'none' });
      mark.classList.add('slide-shape-lock');
      mark.append(
        createElement('rect', { width: 24, height: 24, rx: 5, fill: '#4C48A4' }),
        createElement('path', {
          d: 'M8.5 11V8.5a3.500 3.500 0 0 1 7 0V11M7 11h10v7H7z',
          fill: 'none',
          stroke: '#FFFFFF',
          'stroke-width': 1.8,
          'stroke-linejoin': 'round'
        })
      );
      group.append(mark);
      return;
    }
    if (options.interactive !== true) return;

    const line = createElement('line', {
      x1: shape.width / 2,
      y1: 0,
      x2: shape.width / 2,
      y2: -34,
      stroke: '#4C48A4',
      'stroke-width': 2,
      'pointer-events': 'none'
    });
    line.classList.add('slide-shape-rotation-stem');
    group.append(line);

    for (const [handle, point] of Object.entries(HANDLE_POINTS)) {
      const x = point[0] * shape.width;
      const y = point[1] * shape.height;
      const node = createElement('circle', {
        cx: x,
        cy: y,
        r: 11,
        fill: '#FFFFFF',
        stroke: '#4C48A4',
        'stroke-width': 3,
        'data-transform-handle': handle,
        role: 'button',
        tabindex: 0,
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
      cx: shape.width / 2,
      cy: -34,
      r: 12,
      fill: '#F4C25D',
      stroke: '#4C48A4',
      'stroke-width': 3,
      'data-transform-handle': 'rotate',
      role: 'button',
      tabindex: 0,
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

  let lastPress = { id: null, time: 0 };
  // The audience gets shapes without names, and none of those is ever chosen.
  const isChosen = (shape, { selectedId, selectedIds }) =>
    shape.id !== undefined && (shape.id === selectedId || (Array.isArray(selectedIds) && selectedIds.includes(shape.id)));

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
      const selected = isChosen(shape, options);
      // A hidden thing keeps its place in the order, without being drawn.
      if (shape.hidden) {
        group.setAttribute('display', 'none');
        groups.set(shape.id, group);
        svg.append(group);
        continue;
      }
      drawShapeGroup(group, shape, selected, {
        interactive,
        onSelect: options.onSelect,
        onTransform: options.onTransform,
        onEdit: options.onEdit,
        playing: options.playing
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

      // The places where a line can be joined, shown while one of its ends is dragged.
      function showSites(items, chosen) {
        svg.querySelector('.slide-connector-sites')?.remove();
        if (!items.length) return;
        const layer = createElement('g', { 'pointer-events': 'none' });
        layer.classList.add('slide-connector-sites');
        for (const site of root.BrightdeskSlideConnectors.sitesOf(items)) {
          const isNear = chosen && chosen.id === site.id && chosen.side === site.side;
          layer.append(
            createElement('circle', {
              cx: site.at[0],
              cy: site.at[1],
              r: isNear ? 12 : 6,
              fill: isNear ? '#1F7A4D' : '#FFFFFF',
              stroke: '#1F7A4D',
              'stroke-width': 3
            })
          );
        }
        svg.append(layer);
      }

      // The lines and even gaps a moving thing has snapped to.
      function showGuides({ lines = [], gaps = [] } = {}) {
        svg.querySelector('.slide-guides')?.remove();
        if (!lines.length && !gaps.length) return;
        const layer = createElement('g', { 'pointer-events': 'none' });
        layer.classList.add('slide-guides');
        const ends = ({ axis, place, from, to }, isGap) =>
          (axis === 'x') === isGap ? { x1: from, y1: place, x2: to, y2: place } : { x1: place, y1: from, x2: place, y2: to };
        for (const line of lines)
          layer.append(createElement('line', { ...ends(line, false), stroke: '#D6336C', 'stroke-width': 1.5, 'stroke-dasharray': '7 4' }));
        for (const gap of gaps) {
          const at = ends(gap, true);
          layer.append(createElement('line', { ...at, stroke: '#D6336C', 'stroke-width': 2 }));
          for (const [x, y] of [
            [at.x1, at.y1],
            [at.x2, at.y2]
          ])
            layer.append(
              createElement('line', {
                ...(gap.axis === 'x' ? { x1: x, x2: x, y1: y - 7, y2: y + 7 } : { y1: y, y2: y, x1: x - 7, x2: x + 7 }),
                stroke: '#D6336C',
                'stroke-width': 2
              })
            );
        }
        svg.append(layer);
      }
      // What is dragged snaps to the things around it. Alt lets it go where it likes.
      function snap(event, patch) {
        const guides = root.BrightdeskSlideGuides;
        showGuides();
        if (!options.guides || !guides || event.altKey) return patch;
        const still = shapes.filter(
          item => !item.hidden && item.type !== 'connector' && item.id !== gesture.id && !gesture.others.includes(item) && safeShape(item)
        );
        const now = { ...gesture.original, ...patch };
        if (gesture.action === 'resize') {
          if (['picture', 'video'].includes(gesture.original.type)) return patch;
          const { patch: next, lines } = guides.snapSize(now, gesture.handle, still);
          showGuides({ lines });
          return next;
        }
        const { dx, dy, lines, gaps } = guides.snapMove(now, still);
        const next = { x: now.x + dx, y: now.y + dy };
        if (next.x < 0 || next.y < 0 || next.x + now.width > WIDTH || next.y + now.height > HEIGHT) return patch;
        showGuides({ lines, gaps });
        return next;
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

        // The slide is drawn again after the first press, so a double click is counted here.
        const isSecond = !handle && lastPress.id === shape.id && event.timeStamp - lastPress.time < 500;
        lastPress = { id: shape.id, time: event.timeStamp };
        const alreadySelected = isChosen(shape, options);
        if (event.shiftKey || event.ctrlKey || event.metaKey) {
          if (typeof options.onSelect === 'function') options.onSelect(shape.id, event);
          return;
        }
        if (!handle && !alreadySelected) {
          if (typeof options.onSelect === 'function') options.onSelect(shape.id, event);
          return;
        }
        if (handle && !alreadySelected) {
          if (typeof options.onSelect === 'function') options.onSelect(shape.id);
          return;
        }

        if (shape.locked) {
          if (isSecond && typeof options.onEdit === 'function') options.onEdit(shape.id);
          return;
        }
        const action =
          shape.type === 'connector'
            ? handle === 'start' || handle === 'end'
              ? 'connector-endpoint'
              : 'move'
            : handle === 'rotate'
              ? 'rotate'
              : handle
                ? 'resize'
                : 'move';
        gesture = {
          id: shape.id,
          original: { ...shape, rotation: shape.rotation || 0 },
          start: point(event),
          action,
          handle,
          group,
          isSecond,
          // Everything else that is chosen, or in the same group, moves along.
          others:
            action === 'move' ? shapes.filter(item => item !== shape && (isChosen(item, options) || (item.groupId && item.groupId === shape.groupId))) : [],
          lastPatch: null
        };
        if (typeof svg.setPointerCapture === 'function' && event.pointerId !== undefined) {
          try {
            svg.setPointerCapture(event.pointerId);
          } catch {
            /* Pointer capture is optional. */
          }
        }
        event.preventDefault();
      }

      function updateGesture(event) {
        if (!gesture) return;
        const current = point(event);
        let patch;
        if (gesture.original.type === 'connector') {
          if (gesture.action === 'move') {
            const minX = Math.min(gesture.original.startX, gesture.original.endX);
            const maxX = Math.max(gesture.original.startX, gesture.original.endX);
            const minY = Math.min(gesture.original.startY, gesture.original.endY);
            const maxY = Math.max(gesture.original.startY, gesture.original.endY);
            const dx = Math.max(-minX, Math.min(WIDTH - maxX, current.x - gesture.start.x));
            const dy = Math.max(-minY, Math.min(HEIGHT - maxY, current.y - gesture.start.y));
            patch = {
              startX: gesture.original.startX + dx,
              endX: gesture.original.endX + dx,
              startY: gesture.original.startY + dy,
              endY: gesture.original.endY + dy
            };
          } else {
            const key = gesture.handle === 'start' ? 'start' : 'end';
            // An end that comes near the side of something is joined to it.
            const others = shapes.filter(item => item.type !== 'connector' && safeShape(item));
            const site = root.BrightdeskSlideConnectors?.nearest(others, [current.x, current.y]);
            const [x, y] = site ? site.at : [current.x, current.y];
            const joint = site ? { id: site.id, side: site.side } : undefined;
            patch = key === 'start' ? { startX: x, startY: y, from: joint } : { endX: x, endY: y, to: joint };
            showSites(others, site);
          }
        } else if (gesture.action === 'move') {
          patch = snap(event, transforms.moveShapeFromPointer(gesture.original, gesture.start, current));
        } else if (gesture.action === 'resize') {
          patch = snap(
            event,
            transforms.resizeShapeFromPointer(gesture.original, gesture.handle, gesture.start, current, {
              keepShape: ['picture', 'video'].includes(gesture.original.type)
            })
          );
        } else {
          patch = { rotation: transforms.rotateShapeFromPointer(gesture.original, gesture.start, current) };
        }
        const preview = { ...gesture.original, ...patch };
        gesture.lastPatch = patch;
        // Moving and turning only change the place, so large pictures stay smooth.
        if (gesture.original.type !== 'connector' && gesture.action !== 'resize') gesture.group.setAttribute('transform', groupTransform(preview));
        else drawShapeGroup(gesture.group, preview, true, { interactive: false });
        if (gesture.action === 'move' && gesture.original.type !== 'connector')
          for (const item of gesture.others)
            if (item.type !== 'connector' && groups.has(item.id))
              groups
                .get(item.id)
                .setAttribute('transform', groupTransform({ ...item, x: item.x + preview.x - gesture.original.x, y: item.y + preview.y - gesture.original.y }));
        if (typeof options.onPreview === 'function') options.onPreview(gesture.id, preview);
      }

      function finishGesture(event, commit) {
        if (!gesture) return;
        showSites([], null);
        showGuides();
        const completed = gesture;
        gesture = null;
        if (commit && completed.lastPatch && Object.entries(completed.lastPatch).some(([key, value]) => completed.original[key] !== value)) {
          options.onTransform(completed.id, completed.lastPatch);
        } else {
          drawShapeGroup(completed.group, completed.original, true, {
            interactive,
            onSelect: options.onSelect,
            onTransform: options.onTransform,
            onEdit: options.onEdit
          });
        }
        if (event && event.pointerId !== undefined && typeof svg.releasePointerCapture === 'function') {
          try {
            if (svg.hasPointerCapture(event.pointerId)) svg.releasePointerCapture(event.pointerId);
          } catch {
            /* Ignore unavailable capture. */
          }
        }
        if (commit && completed.isSecond && !completed.lastPatch && typeof options.onEdit === 'function') options.onEdit(completed.id);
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

(function attachBrightdeskSlideShapes(root) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const WIDTH = 1280;
  const HEIGHT = 720;
  const COLOUR = /^#[0-9a-f]{6}$/i;

  function safeShape(shape) {
    if (!shape || typeof shape !== 'object' || Array.isArray(shape)) return false;
    if (!['rectangle', 'ellipse', 'polygon', 'star'].includes(shape.type)) return false;
    if (![shape.x, shape.y, shape.width, shape.height].every(value => typeof value === 'number' && Number.isFinite(value))) return false;
    if (shape.x < 0 || shape.y < 0 || shape.width <= 0 || shape.height <= 0
      || shape.x + shape.width > WIDTH || shape.y + shape.height > HEIGHT) return false;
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

  function renderSlideShapes(container, shapes, options = {}) {
    if (!container || typeof container.append !== 'function') return null;
    const previous = container.querySelector(':scope > .slide-shapes-layer');
    if (previous) previous.remove();
    if (!Array.isArray(shapes) || !shapes.length) return null;

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.classList.add('slide-shapes-layer');
    svg.setAttribute('viewBox', `0 0 ${WIDTH} ${HEIGHT}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('focusable', 'false');
    if (options.decorative === true) svg.setAttribute('aria-hidden', 'true');
    else {
      svg.setAttribute('role', 'group');
      svg.setAttribute('aria-label', options.label || 'Slide shapes');
    }

    for (const shape of shapes.slice(0, 100)) {
      if (!safeShape(shape)) continue;
      let pathData;
      try { pathData = createPath(shape); }
      catch { continue; }

      const group = document.createElementNS(SVG_NS, 'g');
      group.setAttribute('transform', `translate(${shape.x} ${shape.y})`);
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', pathData);
      path.setAttribute('fill', shape.fill);
      path.setAttribute('stroke', shape.stroke);
      path.setAttribute('stroke-width', String(shape.strokeWidth));
      path.setAttribute('vector-effect', 'non-scaling-stroke');
      path.classList.add('slide-shape-path');

      if (options.decorative !== true) {
        const selected = shape.id === options.selectedId;
        path.setAttribute('role', 'button');
        path.setAttribute('tabindex', '0');
        path.setAttribute('aria-label', `Select shape: ${String(shape.label || shape.type).slice(0, 120)}`);
        path.setAttribute('aria-pressed', selected ? 'true' : 'false');
        if (selected) path.classList.add('is-selected');
        const select = () => {
          if (typeof options.onSelect === 'function') options.onSelect(shape.id);
        };
        path.addEventListener('click', select);
        path.addEventListener('keydown', event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            select();
          }
        });
      }

      group.append(path);
      if (options.decorative !== true && shape.id === options.selectedId) {
        const outline = document.createElementNS(SVG_NS, 'rect');
        outline.setAttribute('x', '0');
        outline.setAttribute('y', '0');
        outline.setAttribute('width', String(shape.width));
        outline.setAttribute('height', String(shape.height));
        outline.setAttribute('fill', 'none');
        outline.setAttribute('stroke', '#4C48A4');
        outline.setAttribute('stroke-width', '2');
        outline.setAttribute('stroke-dasharray', '8 6');
        outline.setAttribute('pointer-events', 'none');
        group.append(outline);
      }
      svg.append(group);
    }
    container.append(svg);
    return svg;
  }

  if (root && typeof root.document === 'object') {
    root.BrightdeskSlideShapesRenderer = Object.freeze({ renderSlideShapes });
  }
})(typeof globalThis === 'object' ? globalThis : this);

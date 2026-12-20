// Outlines of things on a slide: joining shapes into new ones, and turning the way of a pen into a smooth line.
((root, factory) => {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(
    isNode ? require('./vendor/polygon-clipping/polygon-clipping.js') : root.polygonClipping,
    isNode ? require('./shape-library.js') : root.BrightdeskShapeLibrary,
    isNode ? require('./vendor/brightdesk-common-libs/shape-geometry.js') : root.BrightdeskShapeGeometry
  );
  if (isNode) module.exports = api;
  else root.BrightdeskSlideOutlines = api;
})(typeof window === 'undefined' ? globalThis : window, (clipping, library, geometry) => {
  'use strict';

  const WIDTH = 1280;
  const HEIGHT = 720;
  const MOST_LETTERS = 120_000;
  const MOST_PIECES = 40;
  const MERGES = Object.freeze([
    ['union', 'Union', 'One shape of everything together'],
    ['combine', 'Combine', 'Together, with a hole where they lie over each other'],
    ['fragment', 'Fragment', 'Cut apart along every edge'],
    ['intersect', 'Intersect', 'Only where they lie over each other'],
    ['subtract', 'Subtract', 'The first shape, with the others cut out of it']
  ]);
  const tidy = value => Math.round(value * 1000) / 1000;

  // An outline is written in a box of 100 by 100, with moves, lines, curves and closings only.
  const isWay = value =>
    typeof value === 'string' && value.length <= MOST_LETTERS && /^M-?[\d.]/.test(value) && /^(?:[MLC]-?\d[\d. -]*|Z)+$/.test(value) && !/\.\.|--/.test(value);
  const pathsOf = (way, width, height) =>
    way.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => `${tidy((Number(x) * width) / 100)} ${tidy((Number(y) * height) / 100)}`);

  /* ---------- reading an outline as points ---------- */
  function arcPoints([x0, y0], [rx, ry, , isLarge, sweep, x, y]) {
    // The ends of the arc are known. This finds the middle of its oval.
    const [dx, dy] = [(x0 - x) / 2, (y0 - y) / 2];
    const grow = Math.max(1, Math.sqrt((dx / rx) ** 2 + (dy / ry) ** 2));
    const [a, b] = [rx * grow, ry * grow];
    const rest = (a * b) ** 2 / ((a * dy) ** 2 + (b * dx) ** 2) - 1;
    const pull = (Number(isLarge) === Number(sweep) ? -1 : 1) * Math.sqrt(Math.max(0, rest));
    const [cx, cy] = [(pull * a * dy) / b + (x0 + x) / 2, (-pull * b * dx) / a + (y0 + y) / 2];
    const from = Math.atan2((y0 - cy) / b, (x0 - cx) / a);
    let turn = Math.atan2((y - cy) / b, (x - cx) / a) - from;
    if (sweep && turn <= 0) turn += Math.PI * 2;
    if (!sweep && turn >= 0) turn -= Math.PI * 2;
    const steps = Math.max(8, Math.ceil(Math.abs(turn) * Math.sqrt(Math.max(a, b)) * 1.4));
    return Array.from({ length: steps }, (_, step) => {
      const at = from + (turn * (step + 1)) / steps;
      return [cx + a * Math.cos(at), cy + b * Math.sin(at)];
    });
  }
  const curvePoints = points => {
    const length = points.slice(1).reduce((sum, [x, y], index) => sum + Math.hypot(x - points[index][0], y - points[index][1]), 0);
    const steps = Math.max(4, Math.min(80, Math.ceil(Math.sqrt(length) * 2)));
    return Array.from({ length: steps }, (_, step) => {
      const t = (step + 1) / steps;
      let now = points;
      while (now.length > 1) now = now.slice(1).map(([x, y], index) => [now[index][0] + (x - now[index][0]) * t, now[index][1] + (y - now[index][1]) * t]);
      return now[0];
    });
  };
  const TAKES = { M: 2, L: 2, H: 1, V: 1, Q: 4, C: 6, A: 7, Z: 0 };
  function readPoints(d) {
    const rings = [];
    let ring = null;
    let now = [0, 0];
    const go = points => {
      ring.points.push(...points);
      now = points.at(-1);
    };
    for (const [, step, words] of d.matchAll(/([MLHVQCAZ])([^MLHVQCAZ]*)/g)) {
      const numbers = (words.match(/-?(?:\d+\.?\d*|\.\d+)/g) || []).map(Number);
      if (step === 'Z') {
        if (ring) {
          ring.isClosed = true;
          now = ring.points[0];
          ring = null;
        }
        continue;
      }
      for (let from = 0; from + TAKES[step] <= numbers.length; from += TAKES[step]) {
        const part = numbers.slice(from, from + TAKES[step]);
        if (step === 'M' && from === 0) {
          ring = { points: [part], isClosed: false };
          rings.push(ring);
          now = part;
          continue;
        }
        if (!ring) {
          ring = { points: [now], isClosed: false };
          rings.push(ring);
        }
        if (step === 'H') go([[part[0], now[1]]]);
        else if (step === 'V') go([[now[0], part[0]]]);
        else if (step === 'A') go(part[0] && part[1] ? arcPoints(now, part) : [part.slice(5)]);
        else if (step === 'Q' || step === 'C') {
          const pairs = [now];
          for (let index = 0; index < part.length; index += 2) pairs.push(part.slice(index, index + 2));
          go(curvePoints(pairs));
        } else go([part]);
      }
    }
    return rings;
  }

  /* ---------- joining shapes ---------- */
  function localPath(item) {
    if (item.type === 'form') {
      const { d, open } = library.pathsOf(item.form, item.width, item.height);
      return open ? null : d;
    }
    if (item.type === 'drawn') return item.open ? null : pathsOf(item.way, item.width, item.height);
    if (['rectangle', 'ellipse', 'polygon', 'star'].includes(item.type)) {
      const { type, width, height, sides, points, depth, cornerRadius } = item;
      return geometry.createShapePath({
        type,
        width,
        height,
        sides,
        points,
        depth,
        cornerRadius
      });
    }
    if (item.type === 'text') return `M0 0L${item.width} 0L${item.width} ${item.height}L0 ${item.height}Z`;
    return null;
  }
  const canMerge = item =>
    Boolean(item) && ['form', 'drawn', 'rectangle', 'ellipse', 'polygon', 'star', 'text'].includes(item.type) && localPath(item) !== null;
  // Where a thing covers the slide. Two parts that lie over each other leave a hole, as they do when it is drawn.
  function coverOf(item) {
    const turn = ((item.rotation || 0) * Math.PI) / 180;
    const [cx, cy] = [item.width / 2, item.height / 2];
    const put = ([x, y]) => [
      tidy(item.x + cx + (x - cx) * Math.cos(turn) - (y - cy) * Math.sin(turn)),
      tidy(item.y + cy + (x - cx) * Math.sin(turn) + (y - cy) * Math.cos(turn))
    ];
    const rings = readPoints(localPath(item))
      .filter(ring => ring.points.length > 2)
      .map(ring => [ring.points.map(put)]);
    if (!rings.length) return [];
    return clipping.xor(...rings);
  }
  const areaOf = ring =>
    Math.abs(ring.reduce((sum, [x, y], index) => sum + x * ring[(index + 1) % ring.length][1] - ring[(index + 1) % ring.length][0] * y, 0)) / 2;
  // Points that lie on a straight line between their neighbours say nothing.
  function plainRing(ring) {
    const points = ring.slice(0, -1);
    return points.filter(([x, y], index) => {
      const [ax, ay] = points.at(index - 1);
      const [bx, by] = points[(index + 1) % points.length];
      const length = Math.hypot(bx - ax, by - ay);
      return !length || Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length > 0.02;
    });
  }
  function asItem(polygons) {
    const rings = polygons
      .flat()
      .filter(ring => areaOf(ring) >= 1)
      .map(plainRing)
      .filter(ring => ring.length > 2);
    if (!rings.length) return null;
    const all = rings.flat();
    const [x, y] = [0, 1].map(axis => all.reduce((least, point) => Math.min(least, point[axis]), Infinity));
    const [right, bottom] = [0, 1].map(axis => all.reduce((most, point) => Math.max(most, point[axis]), -Infinity));
    const [width, height] = [right - x, bottom - y];
    const write = ([px, py], index) => `${index ? 'L' : 'M'}${tidy(((px - x) / width) * 100)} ${tidy(((py - y) / height) * 100)}`;
    const way = rings.map(ring => `${ring.map(write).join('')}Z`).join('');
    return {
      x: tidy(x),
      y: tidy(y),
      width: tidy(width),
      height: tidy(height),
      way
    };
  }
  const SLIDE = [
    [
      [0, 0],
      [WIDTH, 0],
      [WIDTH, HEIGHT],
      [0, HEIGHT],
      [0, 0]
    ]
  ];
  // Answers with the new outlines, each with its place on the slide.
  function merge(items, how) {
    if (!MERGES.some(([id]) => id === how)) throw new Error('These shapes cannot be merged in that way.');
    if (items.length < 2) throw new Error('Choose two or more shapes first. Hold Shift and click to choose more.');
    if (!items.every(canMerge)) throw new Error('Only closed shapes and text boxes can be merged. Lines and pictures cannot.');
    const covers = items.map(item => clipping.intersection(coverOf(item), SLIDE));
    const [first, ...others] = covers;
    let made = [];
    if (how === 'fragment') {
      let pieces = first.length ? [first] : [];
      let before = first;
      for (const next of others) {
        pieces = pieces.flatMap(piece => [clipping.intersection(piece, next), clipping.difference(piece, next)]).filter(piece => piece.length);
        const rest = clipping.difference(next, before);
        if (rest.length) pieces.push(rest);
        before = clipping.union(before, next);
      }
      made = pieces.flat().map(polygon => asItem([polygon]));
    } else {
      const work = {
        union: 'union',
        combine: 'xor',
        intersect: 'intersection',
        subtract: 'difference'
      }[how];
      made = [asItem(clipping[work](first, ...others))];
    }
    made = made.filter(item => item && item.width >= 1 && item.height >= 1);
    if (!made.length) throw new Error(how === 'intersect' ? 'These shapes do not lie over each other.' : 'Nothing would be left of these shapes.');
    if (made.length > MOST_PIECES) throw new Error('These shapes would fall into too many pieces.');
    if (!made.every(item => isWay(item.way))) throw new Error('These shapes are too detailed to be merged.');
    return made;
  }

  /* ---------- drawing by hand ---------- */
  // Leaves out the points that change the line by less than `slack`.
  function thin(points, slack) {
    if (points.length < 3) return points;
    const [[ax, ay], [bx, by]] = [points[0], points.at(-1)];
    const length = Math.hypot(bx - ax, by - ay);
    let far = 0;
    let at = 0;
    points.forEach(([x, y], index) => {
      const away = length ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length : Math.hypot(x - ax, y - ay);
      if (away > far) [far, at] = [away, index];
    });
    if (far <= slack || !at || at === points.length - 1) return [points[0], points.at(-1)];
    return [...thin(points.slice(0, at + 1), slack).slice(0, -1), ...thin(points.slice(at), slack)];
  }
  // A smooth line through all the points.
  function smoothWay(points, isClosed) {
    const last = points.length - 1;
    const near = index => (isClosed ? points[(index + points.length) % points.length] : points[Math.max(0, Math.min(last, index))]);
    const steps = isClosed ? points.length : last;
    let way = `M${points[0].join(' ')}`;
    for (let index = 0; index < steps; index += 1) {
      const [a, b, c, d] = [near(index - 1), near(index), near(index + 1), near(index + 2)];
      const one = [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6];
      const two = [c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6];
      way += `C${[...one, ...two, ...c].map(tidy).join(' ')}`;
    }
    return isClosed ? `${way}Z` : way;
  }
  // A drawn line becomes a thing on the slide. A line that ends where it began becomes a closed shape when that is asked for.
  function drawStroke(given, { close = false, slack = 1.2 } = {}) {
    const inside = given.map(([x, y]) => [Math.max(0, Math.min(WIDTH, x)), Math.max(0, Math.min(HEIGHT, y))]);
    let points = inside.filter(([x, y], index) => !index || Math.hypot(x - inside[index - 1][0], y - inside[index - 1][1]) >= 0.5);
    const length = points.slice(1).reduce((sum, [x, y], index) => sum + Math.hypot(x - points[index][0], y - points[index][1]), 0);
    // One touch leaves a dot.
    if (points.length < 2) points = [points[0], [Math.max(0, points[0][0] - 1), points[0][1]]];
    const [first, end] = [points[0], points.at(-1)];
    const isClosed = close && points.length > 8 && length > 60 && Math.hypot(first[0] - end[0], first[1] - end[1]) < Math.min(30, length * 0.12);
    if (isClosed) points = points.slice(0, -1);
    // A closed line is thinned in two halves, because it begins where it ends.
    const half = Math.floor(points.length / 2);
    points = isClosed ? [...thin(points.slice(0, half + 1), slack).slice(0, -1), ...thin(points.slice(half), slack)] : thin(points, slack);
    return { ...boxed(smoothWay(points, isClosed)), open: !isClosed };
  }
  // Puts a way over the slide into a box of its own.
  function boxed(whole) {
    const all = readPoints(whole).flatMap(ring => ring.points);
    const low = [0, 1].map(axis => all.reduce((least, point) => Math.min(least, point[axis]), Infinity));
    const high = [0, 1].map(axis => all.reduce((most, point) => Math.max(most, point[axis]), -Infinity));
    const most = [WIDTH, HEIGHT];
    // A level or upright line still needs a box with some room.
    const size = [0, 1].map(axis => Math.max(2, high[axis] - low[axis]));
    const start = [0, 1].map(axis => Math.max(0, Math.min(most[axis] - size[axis], (low[axis] + high[axis] - size[axis]) / 2)));
    const way = whole.replace(
      /(-?[\d.]+) (-?[\d.]+)/g,
      (_, x, y) => `${tidy(((Number(x) - start[0]) / size[0]) * 100)} ${tidy(((Number(y) - start[1]) / size[1]) * 100)}`
    );
    return {
      x: tidy(start[0]),
      y: tidy(start[1]),
      width: tidy(Math.min(size[0], WIDTH - start[0])),
      height: tidy(Math.min(size[1], HEIGHT - start[1])),
      way
    };
  }
  const overSlide = item =>
    pathsOf(item.way, item.width, item.height).replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => `${tidy(Number(x) + item.x)} ${tidy(Number(y) + item.y)}`);
  // Strokes that follow each other quickly, such as the letters of a word, are one drawing.
  const joinStrokes = (one, two) => ({ ...boxed(overSlide(one) + overSlide(two)), open: true });
  // Answers with what is left of a drawing: the same one when nothing was touched, or null when nothing is left.
  function eraseStrokes(item, place, reach) {
    if (!touches(item, place, reach)) return item;
    if (item.rotation) return null;
    const left = overSlide(item)
      .split(/(?=M)/)
      .filter(way => !touches({ ...boxed(way), rotation: 0 }, place, reach));
    return left.length ? { ...boxed(left.join('')), open: true } : null;
  }
  // Whether a pen, such as the eraser, touches a drawn line.
  function touches(item, [x, y], reach) {
    const turn = (-(item.rotation || 0) * Math.PI) / 180;
    const [cx, cy] = [item.x + item.width / 2, item.y + item.height / 2];
    const px = cx + (x - cx) * Math.cos(turn) - (y - cy) * Math.sin(turn) - item.x;
    const py = cy + (x - cx) * Math.sin(turn) + (y - cy) * Math.cos(turn) - item.y;
    return readPoints(pathsOf(item.way, item.width, item.height)).some(({ points }) =>
      points.some(([bx, by], index) => {
        const [ax, ay] = points[Math.max(0, index - 1)];
        const length = (bx - ax) ** 2 + (by - ay) ** 2;
        const t = length ? Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / length)) : 0;
        return Math.hypot(px - ax - t * (bx - ax), py - ay - t * (by - ay)) <= reach;
      })
    );
  }

  return Object.freeze({
    MERGES,
    isWay,
    pathsOf,
    readPoints,
    canMerge,
    coverOf,
    areaOf,
    merge,
    drawStroke,
    joinStrokes,
    eraseStrokes,
    touches
  });
});

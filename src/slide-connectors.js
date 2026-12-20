// Lines between things on a slide: straight, with corners or curved, and fixed to a side of what they join.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskSlideConnectors = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const KINDS = Object.freeze(['straight', 'elbow', 'curve']);
  const SIDES = Object.freeze(['n', 'w', 's', 'e']);
  const PLACES = { n: [0.5, 0], w: [0, 0.5], s: [0.5, 1], e: [1, 0.5] };
  const limit = (value, most) => Math.max(0, Math.min(most, Math.round(value * 100) / 100));
  const isJoint = value =>
    value === undefined ||
    (value !== null &&
      typeof value === 'object' &&
      Object.keys(value).length === 2 &&
      typeof value.id === 'string' &&
      value.id.length <= 110 &&
      SIDES.includes(value.side));

  function check(line) {
    if (line.kind !== undefined && !KINDS.includes(line.kind)) throw new Error('The connector has an unknown kind.');
    if (line.startArrow !== undefined && typeof line.startArrow !== 'boolean') throw new Error('The connector arrow setting must be boolean.');
    if (!isJoint(line.from) || !isJoint(line.to)) throw new Error('The connector is joined to something that is not valid.');
  }

  // The middle of one side, also when the thing is turned.
  function siteOf(item, side) {
    const [across, down] = PLACES[side];
    const turn = ((item.rotation || 0) * Math.PI) / 180;
    const [x, y] = [(across - 0.5) * item.width, (down - 0.5) * item.height];
    return [
      limit(item.x + item.width / 2 + x * Math.cos(turn) - y * Math.sin(turn), 1280),
      limit(item.y + item.height / 2 + x * Math.sin(turn) + y * Math.cos(turn), 720)
    ];
  }
  const sitesOf = items => items.filter(item => item.type !== 'connector').flatMap(item => SIDES.map(side => ({ id: item.id, side, at: siteOf(item, side) })));
  function nearest(items, [x, y], most = 24) {
    let found = null;
    for (const site of sitesOf(items)) {
      const far = Math.hypot(site.at[0] - x, site.at[1] - y);
      if (far <= most && (!found || far < found.far)) found = { ...site, far };
    }
    return found;
  }

  /* ---------- the way a line goes ---------- */
  const isUpright = side => side === 'n' || side === 's';
  // Which way the line leaves and arrives: upright or level.
  function wayOf(line) {
    const [dx, dy] = [line.endX - line.startX, line.endY - line.startY];
    const steep = Math.abs(dy) > Math.abs(dx);
    const first = line.from ? isUpright(line.from.side) : line.to ? isUpright(line.to.side) : steep;
    const last = line.to ? isUpright(line.to.side) : first;
    return { first, last };
  }
  function pathOf(line) {
    const { startX: x1, startY: y1, endX: x2, endY: y2 } = line;
    if (!line.kind || line.kind === 'straight' || x1 === x2 || y1 === y2) return `M${x1} ${y1}L${x2} ${y2}`;
    const { first, last } = wayOf(line);
    if (first !== last) {
      const corner = first ? `${x1} ${y2}` : `${x2} ${y1}`;
      return line.kind === 'elbow' ? `M${x1} ${y1}L${corner}L${x2} ${y2}` : `M${x1} ${y1}Q${corner} ${x2} ${y2}`;
    }
    const [mx, my] = [(x1 + x2) / 2, (y1 + y2) / 2];
    const [one, two] = first ? [`${x1} ${my}`, `${x2} ${my}`] : [`${mx} ${y1}`, `${mx} ${y2}`];
    return line.kind === 'elbow' ? `M${x1} ${y1}L${one}L${two}L${x2} ${y2}` : `M${x1} ${y1}C${one} ${two} ${x2} ${y2}`;
  }
  // The direction of the arrow at each end.
  function anglesOf(line) {
    const [dx, dy] = [line.endX - line.startX, line.endY - line.startY];
    const plain = Math.atan2(dy, dx);
    if (!line.kind || line.kind === 'straight' || !dx || !dy) return { start: plain + Math.PI, end: plain };
    const { first, last } = wayOf(line);
    const along = upright => (upright ? Math.atan2(dy, 0) : Math.atan2(0, dx));
    return { start: along(first) + Math.PI, end: along(last) };
  }

  // Puts the ends of every joined line back on the things they join. Answers true when a line moved.
  function reconnect(items) {
    const known = new Map(items.map(item => [item.id, item]));
    let moved = false;
    for (const line of items) {
      if (line.type !== 'connector') continue;
      const next = {};
      for (const [joint, x, y] of [
        ['from', 'startX', 'startY'],
        ['to', 'endX', 'endY']
      ]) {
        if (!line[joint]) continue;
        const item = known.get(line[joint].id);
        if (!item || item.type === 'connector') {
          delete line[joint];
          moved = true;
        } else [next[x], next[y]] = siteOf(item, line[joint].side);
      }
      const place = { ...line, ...next };
      // Two things on the same spot leave the line where it was.
      if (place.startX === place.endX && place.startY === place.endY) continue;
      if (Object.keys(next).some(key => next[key] !== line[key])) moved = true;
      Object.assign(line, next);
    }
    return moved;
  }

  return Object.freeze({
    KINDS,
    SIDES,
    check,
    siteOf,
    sitesOf,
    nearest,
    wayOf,
    pathOf,
    anglesOf,
    reconnect
  });
});

// What is drawn over the slides during a slide show. It is kept for each slide until the show ends.
((root, factory) => {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? require('./slide-outlines.js') : root.BrightdeskSlideOutlines);
  if (isNode) module.exports = api;
  else root.BrightdeskShowInk = api;
})(typeof window === 'undefined' ? globalThis : window, outlines => {
  'use strict';

  const PENS = Object.freeze({
    pen: { width: 4, clear: 0 },
    highlighter: { width: 22, clear: 55 }
  });
  const COLOURS = Object.freeze([
    ['#D13438', 'Red'],
    ['#F2C811', 'Yellow'],
    ['#107C41', 'Green'],
    ['#2B52C0', 'Blue'],
    ['#FFFFFF', 'White'],
    ['#1F1F24', 'Black']
  ]);
  const MOST_POINTS = 5000;
  const MOST_STROKES = 500;
  const REACH = 16;

  const isPoint = point => Array.isArray(point) && point.length === 2 && point.every(value => Number.isFinite(value) && Math.abs(value) < 5000);
  function checkStroke(stroke) {
    const isGood =
      stroke !== null &&
      typeof stroke === 'object' &&
      Object.hasOwn(PENS, stroke.pen) &&
      COLOURS.some(([colour]) => colour === stroke.colour) &&
      Array.isArray(stroke.points) &&
      stroke.points.length > 0 &&
      stroke.points.length <= MOST_POINTS &&
      stroke.points.every(isPoint);
    if (!isGood) throw new Error('This drawing is not valid.');
    return {
      pen: stroke.pen,
      colour: stroke.colour,
      points: stroke.points.map(([x, y]) => [x, y])
    };
  }
  function isNear(stroke, [x, y]) {
    const reach = REACH + PENS[stroke.pen].width / 2;
    return stroke.points.some(([bx, by], index) => {
      const [ax, ay] = stroke.points[Math.max(0, index - 1)];
      const length = (bx - ax) ** 2 + (by - ay) ** 2;
      const t = length ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / length)) : 0;
      return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) <= reach;
    });
  }

  // `ink` holds the strokes of every slide. Answers with the ink after one change.
  function change(ink, index, message) {
    const here = ink[index] || [];
    let after;
    if (message?.does === 'stroke') {
      if (here.length >= MOST_STROKES) throw new Error('There is no room for more drawing on this slide.');
      after = [...here, checkStroke(message.stroke)];
    } else if (message?.does === 'rub') {
      if (!isPoint(message.at)) throw new Error('This drawing is not valid.');
      after = here.filter(stroke => !isNear(stroke, message.at));
    } else if (message?.does === 'wipe') after = [];
    else throw new Error('This drawing is not valid.');
    return { ...ink, [index]: after };
  }
  // Where the laser is, or null when it is off.
  const readLaser = at => (isPoint(at) ? [at[0], at[1]] : null);

  // Drawn things for the slide itself, when the person keeps what was drawn.
  const toObjects = strokes =>
    strokes.map(({ pen, colour, points }) => ({
      ...outlines.drawStroke(points),
      fill: null,
      stroke: colour,
      strokeWidth: PENS[pen].width,
      ...(PENS[pen].clear ? { clear: PENS[pen].clear } : {}),
      label: 'Drawing'
    }));

  return Object.freeze({ PENS, COLOURS, change, readLaser, toObjects });
});

// Smart guides: finds the nearby edges, middles and even gaps a moving thing can snap to.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskSlideGuides = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const WIDTH = 1280;
  const HEIGHT = 720;
  const NEAR = 7;
  const tidy = value => Math.round(value * 100) / 100;
  const AXES = [
    { at: 'x', size: 'width', most: WIDTH, other: 'y', otherSize: 'height' },
    { at: 'y', size: 'height', most: HEIGHT, other: 'x', otherSize: 'width' }
  ];

  // The straight box around a thing, also when it is turned.
  function boxOf(item) {
    if (item.type === 'connector') {
      const [x, y] = [Math.min(item.startX, item.endX), Math.min(item.startY, item.endY)];
      return {
        x,
        y,
        width: Math.abs(item.endX - item.startX),
        height: Math.abs(item.endY - item.startY)
      };
    }
    const turn = ((item.rotation || 0) * Math.PI) / 180;
    const [cos, sin] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
    const width = item.width * cos + item.height * sin;
    const height = item.width * sin + item.height * cos;
    return {
      x: item.x + (item.width - width) / 2,
      y: item.y + (item.height - height) / 2,
      width,
      height
    };
  }

  // Places others offer on one axis: their two edges and their middle. The slide offers its edges and its middle.
  const placesOf = (boxes, { at, size, most, other, otherSize }) => [
    ...[0, most / 2, most].map(place => ({
      place,
      from: 0,
      to: most === WIDTH ? HEIGHT : WIDTH,
      isSlide: true
    })),
    ...boxes.flatMap(box =>
      [0, 0.5, 1].map(part => ({
        place: box[at] + box[size] * part,
        from: box[other],
        to: box[other] + box[otherSize]
      }))
    )
  ];
  // The best shift on one axis for the given parts of the box, with every line that then fits.
  function align(box, boxes, axis, parts, near) {
    const { at, size, other, otherSize } = axis;
    let best = null;
    const places = placesOf(boxes, axis);
    for (const part of parts) {
      const own = box[at] + box[size] * part;
      for (const { place } of places) {
        const shift = place - own;
        if (Math.abs(shift) <= near && (!best || Math.abs(shift) < Math.abs(best) - 0.001)) best = shift;
      }
    }
    if (best === null) return null;
    const lines = [];
    for (const part of parts) {
      const own = box[at] + box[size] * part + best;
      const fits = places.filter(({ place }) => Math.abs(place - own) < 0.01);
      if (!fits.length) continue;
      lines.push({
        axis: at,
        place: tidy(own),
        from: tidy(Math.min(box[other], ...fits.map(({ from }) => from))),
        to: tidy(Math.max(box[other] + box[otherSize], ...fits.map(({ to }) => to)))
      });
    }
    return { shift: best, lines };
  }
  // An even gap between neighbours in one row or column.
  function space(box, boxes, { at, size, other, otherSize }, near) {
    const row = boxes.filter(one => one[other] < box[other] + box[otherSize] && one[other] + one[otherSize] > box[other]).sort((one, two) => one[at] - two[at]);
    const start = box[at];
    const end = box[at] + box[size];
    const before = row.filter(one => one[at] + one[size] <= start + near);
    const after = row.filter(one => one[at] >= end - near);
    const choices = [];
    const edge = one => one[at] + one[size];
    const [left, right] = [before.at(-1), after[0]];
    const gap = (from, to) => ({ from: tidy(from), to: tidy(to) });
    if (left && right) {
      const free = (right[at] - edge(left) - box[size]) / 2;
      if (free > 0)
        choices.push({
          shift: edge(left) + free - start,
          gaps: [gap(edge(left), edge(left) + free), gap(right[at] - free, right[at])]
        });
    }
    if (before.length > 1) {
      const known = before.at(-1)[at] - edge(before.at(-2));
      if (known > 0)
        choices.push({
          shift: edge(left) + known - start,
          gaps: [gap(edge(before.at(-2)), left[at]), gap(edge(left), edge(left) + known)]
        });
    }
    if (after.length > 1) {
      const known = after[1][at] - edge(after[0]);
      if (known > 0)
        choices.push({
          shift: right[at] - known - end,
          gaps: [gap(right[at] - known, right[at]), gap(edge(right), after[1][at])]
        });
    }
    const best = choices.filter(({ shift }) => Math.abs(shift) <= near).sort((one, two) => Math.abs(one.shift) - Math.abs(two.shift))[0];
    return (
      best && {
        shift: best.shift,
        gaps: best.gaps.map(one => ({
          axis: at,
          ...one,
          place: tidy(box[other] + box[otherSize] / 2)
        }))
      }
    );
  }

  // Where a moving box goes. Answers with the shift, the lines to show and the even gaps to show.
  function snapMove(item, others, near = NEAR) {
    const box = boxOf(item);
    const boxes = others.map(boxOf);
    const answer = { dx: 0, dy: 0, lines: [], gaps: [] };
    for (const axis of AXES) {
      const line = align(box, boxes, axis, [0, 0.5, 1], near);
      const even = space(box, boxes, axis, near);
      const isEven = even && (!line || Math.abs(even.shift) < Math.abs(line.shift));
      const used = isEven ? even : line;
      if (!used) continue;
      answer[axis.at === 'x' ? 'dx' : 'dy'] = tidy(used.shift);
      if (line && (!isEven || Math.abs(line.shift - even.shift) < 0.01)) answer.lines.push(...line.lines);
      if (even && (isEven || Math.abs(line.shift - even.shift) < 0.01)) answer.gaps.push(...even.gaps);
    }
    return answer;
  }
  // Where the dragged edges of a box go. Only things that are not turned can be lined up by an edge.
  function snapSize(item, handle, others, near = NEAR) {
    const answer = {
      patch: { x: item.x, y: item.y, width: item.width, height: item.height },
      lines: []
    };
    if (item.rotation) return answer;
    const boxes = others.map(boxOf);
    for (const axis of AXES) {
      const { at, size } = axis;
      const [low, high] = at === 'x' ? ['w', 'e'] : ['n', 's'];
      const part = handle.includes(low) ? 0 : handle.includes(high) ? 1 : null;
      if (part === null) continue;
      const line = align(item, boxes, axis, [part], near);
      const length = line && item[size] + (part ? line.shift : -line.shift);
      if (!line || length < 12) continue;
      if (!part) answer.patch[at] = tidy(item[at] + line.shift);
      answer.patch[size] = tidy(length);
      answer.lines.push(...line.lines);
    }
    return answer;
  }

  return Object.freeze({ NEAR, boxOf, snapMove, snapSize });
});

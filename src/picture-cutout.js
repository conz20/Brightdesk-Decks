// Takes the background out of a picture, on this computer. It learns the colours at the edges and what stands before them.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskPictureCutout = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const KEEP = 1;
  const DROP = 2;

  // Colours in which a difference looks about as large as it is.
  function toLab(rgba, count) {
    const lab = new Float32Array(count * 3);
    const line = value => {
      const share = value / 255;
      return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
    };
    const table = Float32Array.from({ length: 256 }, (_, value) => line(value));
    for (let index = 0; index < count; index += 1) {
      const [r, g, b] = [table[rgba[index * 4]], table[rgba[index * 4 + 1]], table[rgba[index * 4 + 2]]];
      const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
      const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
      const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
      lab[index * 3] = (0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s) * 70;
      lab[index * 3 + 1] = (1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s) * 100;
      lab[index * 3 + 2] = (0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s) * 100;
    }
    return lab;
  }

  // A few colours that stand for many. The start is spread out, so the answer is the same every time.
  function findColours(lab, places, most) {
    if (!places.length) return [];
    const step = Math.max(1, Math.floor(places.length / 4000));
    const some = places.filter((_, index) => index % step === 0);
    const at = place => [lab[place * 3], lab[place * 3 + 1], lab[place * 3 + 2]];
    const far = (one, two) => (one[0] - two[0]) ** 2 + (one[1] - two[1]) ** 2 + (one[2] - two[2]) ** 2;
    let colours = [at(some[0])];
    while (colours.length < most) {
      let best = null;
      let distance = 9;
      for (const place of some) {
        const here = at(place);
        const near = Math.min(...colours.map(colour => far(colour, here)));
        if (near > distance) [best, distance] = [here, near];
      }
      if (!best) break;
      colours.push(best);
    }
    let shares = [];
    for (let round = 0; round < 8; round += 1) {
      const sums = colours.map(() => [0, 0, 0, 0]);
      for (const place of some) {
        const here = at(place);
        let nearest = 0;
        for (let index = 1; index < colours.length; index += 1) if (far(colours[index], here) < far(colours[nearest], here)) nearest = index;
        const sum = sums[nearest];
        sum[0] += here[0];
        sum[1] += here[1];
        sum[2] += here[2];
        sum[3] += 1;
      }
      const used = sums.filter(sum => sum[3] > 0);
      colours = used.map(([l, a, b, count]) => [l / count, a / count, b / count]);
      shares = used.map(sum => sum[3] / some.length);
    }
    // A colour that is hardly there says nothing about the rest.
    return colours.filter((_, index) => shares[index] > 0.01);
  }
  function distanceTo(lab, place, colours) {
    let least = Infinity;
    for (const [l, a, b] of colours) {
      const distance = (lab[place * 3] - l) ** 2 + (lab[place * 3 + 1] - a) ** 2 + (lab[place * 3 + 2] - b) ** 2;
      if (distance < least) least = distance;
    }
    return least;
  }

  const around = (place, width, count) => {
    const x = place % width;
    return [x > 0 ? place - 1 : -1, x < width - 1 ? place + 1 : -1, place - width, place + width < count ? place + width : -1];
  };
  // Goes from place to place while `isOpen` says so.
  function flood(starts, width, count, isOpen) {
    const seen = new Uint8Array(count);
    const list = [];
    for (const place of starts)
      if (!seen[place] && isOpen(place)) {
        seen[place] = 1;
        list.push(place);
      }
    while (list.length) {
      for (const next of around(list.pop(), width, count)) {
        if (next < 0 || seen[next] || !isOpen(next)) continue;
        seen[next] = 1;
        list.push(next);
      }
    }
    return seen;
  }
  // Every place takes the side of most of its neighbours.
  function smooth(mask, width, height, marks) {
    const out = new Uint8Array(mask);
    for (let y = 1; y < height - 1; y += 1)
      for (let x = 1; x < width - 1; x += 1) {
        const place = y * width + x;
        if (marks?.[place]) continue;
        let sum = 0;
        for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) sum += mask[place + dy * width + dx];
        out[place] = sum >= 5 ? 1 : 0;
      }
    return out;
  }
  // Small specks go, and small holes are filled.
  function tidyParts(mask, width, height, marks, least) {
    const count = width * height;
    const seen = new Uint8Array(count);
    for (let start = 0; start < count; start += 1) {
      if (seen[start]) continue;
      const side = mask[start];
      const part = [start];
      seen[start] = 1;
      let isMarked = false;
      for (let index = 0; index < part.length; index += 1) {
        if (marks?.[part[index]]) isMarked = true;
        for (const next of around(part[index], width, count))
          if (next >= 0 && !seen[next] && mask[next] === side) {
            seen[next] = 1;
            part.push(next);
          }
      }
      if (part.length < least && !isMarked) for (const place of part) mask[place] = side ? 0 : 1;
    }
    return mask;
  }

  /*
   * rgba: the picture. reach: 1 to 100, how far a colour may be from the background and still belong to it.
   * marks: for each place 0, KEEP or DROP, drawn by the person. Answers with 1 for what stays and 0 for what goes.
   */
  function findMask(rgba, width, height, { reach = 28, marks = null } = {}) {
    const count = width * height;
    const lab = toLab(rgba, count);
    const edge = [];
    for (let x = 0; x < width; x += 1) edge.push(x, (height - 1) * width + x);
    for (let y = 1; y < height - 1; y += 1) edge.push(y * width, y * width + width - 1);
    const drops = [];
    const keeps = [];
    if (marks) for (let place = 0; place < count; place += 1) if (marks[place]) (marks[place] === KEEP ? keeps : drops).push(place);
    const edges = edge.filter(place => marks?.[place] !== KEEP);

    let behind = findColours(lab, [...edges, ...drops], 10);
    const limit = (4 + reach * 0.5) ** 2;
    // At first the middle of the picture stands for what should stay.
    const middle = [];
    for (let y = Math.floor(height * 0.3); y < height * 0.7; y += 2)
      for (let x = Math.floor(width * 0.3); x < width * 0.7; x += 2) if (distanceTo(lab, y * width + x, behind) > limit) middle.push(y * width + x);
    let before = findColours(lab, [...middle, ...keeps], 8);
    let mask = null;
    for (let round = 0; round < 3; round += 1) {
      const isBehind = place => {
        if (marks?.[place]) return marks[place] === DROP;
        const back = distanceTo(lab, place, behind);
        if (back > limit) return false;
        return !before.length || back <= distanceTo(lab, place, before) * (0.6 + reach / 100);
      };
      // Only what can be reached from the edges or from the marks goes.
      const gone = flood([...edges, ...drops], width, count, isBehind);
      mask = Uint8Array.from(gone, value => 1 - value);
      const [inside, outside] = [[], []];
      for (let place = 0; place < count; place += 1) (mask[place] ? inside : outside).push(place);
      if (!inside.length || !outside.length) break;
      behind = findColours(lab, [...outside, ...drops], 10);
      before = findColours(lab, [...inside, ...keeps, ...keeps], 10);
    }
    mask = smooth(smooth(mask, width, height, marks), width, height, marks);
    tidyParts(mask, width, height, marks, Math.max(12, count / 900));
    if (marks) for (let place = 0; place < count; place += 1) if (marks[place]) mask[place] = marks[place] === KEEP ? 1 : 0;
    return mask;
  }

  // Makes the mask larger, with soft edges, and puts it on the whole picture.
  function applyMask(rgba, width, height, mask, maskWidth, maskHeight) {
    const soft = new Float32Array(mask.length);
    for (let y = 0; y < maskHeight; y += 1)
      for (let x = 0; x < maskWidth; x += 1) {
        let [sum, weight] = [0, 0];
        for (let dy = -1; dy <= 1; dy += 1)
          for (let dx = -1; dx <= 1; dx += 1) {
            const [nx, ny] = [x + dx, y + dy];
            if (nx < 0 || ny < 0 || nx >= maskWidth || ny >= maskHeight) continue;
            const share = dx || dy ? 1 : 2;
            sum += mask[ny * maskWidth + nx] * share;
            weight += share;
          }
        soft[y * maskWidth + x] = sum / weight;
      }
    for (let y = 0; y < height; y += 1) {
      const my = Math.max(0, Math.min(maskHeight - 1, ((y + 0.5) * maskHeight) / height - 0.5));
      const [y0, fy] = [Math.floor(my), my % 1];
      const y1 = Math.min(maskHeight - 1, y0 + 1);
      for (let x = 0; x < width; x += 1) {
        const mx = Math.max(0, Math.min(maskWidth - 1, ((x + 0.5) * maskWidth) / width - 0.5));
        const [x0, fx] = [Math.floor(mx), mx % 1];
        const x1 = Math.min(maskWidth - 1, x0 + 1);
        const high = soft[y0 * maskWidth + x0] * (1 - fx) + soft[y0 * maskWidth + x1] * fx;
        const low = soft[y1 * maskWidth + x0] * (1 - fx) + soft[y1 * maskWidth + x1] * fx;
        const share = high * (1 - fy) + low * fy;
        // A little firmer than the soft mask, so no glow of the background stays.
        const seen = Math.max(0, Math.min(1, (share - 0.35) / 0.5));
        const at = (y * width + x) * 4 + 3;
        rgba[at] = Math.round(rgba[at] * seen);
      }
    }
    return rgba;
  }

  return Object.freeze({ KEEP, DROP, findMask, applyMask });
});

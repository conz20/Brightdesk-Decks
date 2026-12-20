// Writes an animated GIF: up to 256 colours for each picture, and only the part that changed since the one before.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskGifFile = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const CLEAR = 255;
  const MOST_COLOURS = 255;
  const MOST_DELAY = 6000;

  /* ---------- colours ---------- */
  const binOf = (r, g, b) => ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
  // Splits the colours in use into boxes, always where the most is still mixed up.
  function chooseColours(counts, sums) {
    const bins = [];
    for (let bin = 0; bin < 32768; bin += 1) if (counts[bin]) bins.push(bin);
    const part = (bin, channel) => (bin >> (10 - channel * 5)) & 31;
    const measure = list => {
      let [wide, channel, many] = [0, 0, 0];
      for (const bin of list) many += counts[bin];
      for (let one = 0; one < 3; one += 1) {
        let [low, high] = [31, 0];
        for (const bin of list) {
          low = Math.min(low, part(bin, one));
          high = Math.max(high, part(bin, one));
        }
        // Green is what the eye sees best, and blue least.
        const width = (high - low) * [0.8, 1, 0.6][one];
        if (width > wide) [wide, channel] = [width, one];
      }
      return { list, channel, score: wide * Math.sqrt(many), many };
    };
    const boxes = bins.length ? [measure(bins)] : [];
    while (boxes.length < MOST_COLOURS) {
      boxes.sort((one, two) => two.score - one.score);
      const [box] = boxes;
      if (!box || box.score <= 0 || box.list.length < 2) break;
      const sorted = [...box.list].sort((one, two) => part(one, box.channel) - part(two, box.channel));
      let cut = 1;
      for (let seen = counts[sorted[0]]; cut < sorted.length - 1 && seen + counts[sorted[cut]] / 2 < box.many / 2; cut += 1) seen += counts[sorted[cut]];
      boxes.splice(0, 1, measure(sorted.slice(0, cut)), measure(sorted.slice(cut)));
    }
    const palette = new Uint8Array(768);
    const numbers = new Uint8Array(32768);
    boxes.forEach(({ list, many }, index) => {
      const total = [0, 0, 0];
      for (const bin of list) {
        numbers[bin] = index;
        for (let one = 0; one < 3; one += 1) total[one] += sums[bin * 3 + one];
      }
      total.forEach((sum, one) => (palette[index * 3 + one] = Math.round(sum / many)));
    });
    return { palette, numbers };
  }

  /* ---------- packing ---------- */
  function pack(pixels) {
    const out = [];
    let block = [];
    let bits = 0;
    let held = 0;
    const put = (code, size) => {
      held |= code << bits;
      bits += size;
      while (bits >= 8) {
        block.push(held & 255);
        held >>>= 8;
        bits -= 8;
        if (block.length === 255) flush();
      }
    };
    const flush = () => {
      if (!block.length) return;
      out.push(Uint8Array.of(block.length, ...block));
      block = [];
    };
    const [reset, end] = [256, 257];
    let next = 258;
    let size = 9;
    // Every known run of pixels, by the run before it and the pixel after it.
    let known = new Int16Array(4096 * 256).fill(-1);
    put(reset, size);
    let run = pixels[0];
    for (let index = 1; index < pixels.length; index += 1) {
      const pixel = pixels[index];
      const place = run * 256 + pixel;
      if (known[place] >= 0) {
        run = known[place];
        continue;
      }
      put(run, size);
      if (next < 4096) {
        known[place] = next;
        if (next === 1 << size && size < 12) size += 1;
        next += 1;
      } else {
        put(reset, size);
        known = known.fill(-1);
        next = 258;
        size = 9;
      }
      run = pixel;
    }
    put(run, size);
    put(end, size);
    if (bits) block.push(held & 255);
    flush();
    return [Uint8Array.of(8), ...out, Uint8Array.of(0)];
  }

  /* ---------- the file ---------- */
  const two = value => [value & 255, (value >> 8) & 255];
  function create({ width, height, forever = true }) {
    const parts = [
      Uint8Array.from([...'GIF89a'].map(letter => letter.charCodeAt(0))),
      Uint8Array.from([...two(width), ...two(height), 0, 0, 0]),
      ...(forever ? [Uint8Array.from([0x21, 0xff, 11, ...[...'NETSCAPE2.0'].map(letter => letter.charCodeAt(0)), 3, 1, 0, 0, 0])] : [])
    ];
    let before = null;
    let waiting = null;
    // The time of a picture is only known when the next one comes.
    function write() {
      const { data, left, top, wide, high, old } = waiting;
      let { delay } = waiting;
      const counts = new Uint32Array(32768);
      const sums = new Float64Array(32768 * 3);
      const isSame = at => old !== null && old[at] === data[at] && old[at + 1] === data[at + 1] && old[at + 2] === data[at + 2];
      for (let y = top; y < top + high; y += 1)
        for (let at = (y * width + left) * 4, last = at + wide * 4; at < last; at += 4) {
          if (isSame(at)) continue;
          const bin = binOf(data[at], data[at + 1], data[at + 2]);
          counts[bin] += 1;
          for (let one = 0; one < 3; one += 1) sums[bin * 3 + one] += data[at + one];
        }
      const { palette, numbers } = chooseColours(counts, sums);
      const pixels = new Uint8Array(wide * high);
      let place = 0;
      for (let y = top; y < top + high; y += 1)
        for (let at = (y * width + left) * 4, last = at + wide * 4; at < last; at += 4) {
          pixels[place] = isSame(at) ? CLEAR : numbers[binOf(data[at], data[at + 1], data[at + 2])];
          place += 1;
        }
      const isFirst = old === null;
      do {
        const now = Math.min(MOST_DELAY, delay);
        parts.push(Uint8Array.from([0x21, 0xf9, 4, isFirst ? 4 : 5, ...two(now), CLEAR, 0, 0x2c, ...two(left), ...two(top), ...two(wide), ...two(high), 0x87]));
        parts.push(palette, ...pack(pixels));
        delay -= now;
      } while (delay > 0);
      waiting = null;
    }
    return {
      // `data` holds red, green, blue and one more byte for every dot. `delay` is in parts of a hundred of a second.
      add(data, delay) {
        if (data.length !== width * height * 4) throw new Error('A picture for the GIF has the wrong size.');
        let [left, top, right, bottom] = before ? [width, height, -1, -1] : [0, 0, width - 1, height - 1];
        if (before)
          for (let at = 0; at < data.length; at += 4) {
            if (data[at] === before[at] && data[at + 1] === before[at + 1] && data[at + 2] === before[at + 2]) continue;
            const x = (at / 4) % width;
            const y = (at / 4 - x) / width;
            left = Math.min(left, x);
            right = Math.max(right, x);
            top = Math.min(top, y);
            bottom = Math.max(bottom, y);
          }
        if (right < 0) {
          waiting.delay += delay;
          return;
        }
        if (waiting) write();
        waiting = {
          data,
          old: before,
          delay,
          left,
          top,
          wide: right - left + 1,
          high: bottom - top + 1
        };
        before = data;
      },
      finish() {
        if (!waiting) throw new Error('There is no picture for the GIF.');
        write();
        parts.push(Uint8Array.of(0x3b));
        const whole = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
        let place = 0;
        for (const part of parts) {
          whole.set(part, place);
          place += part.length;
        }
        return whole;
      }
    };
  }

  return Object.freeze({ create });
});

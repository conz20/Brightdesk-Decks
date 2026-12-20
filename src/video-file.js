// Puts finished pictures and sound into an MP4 file. Written for Brightdesk after the ISO base media file format.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskVideoFile = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const join = parts => {
    const whole = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
    let at = 0;
    for (const part of parts) {
      whole.set(part, at);
      at += part.length;
    }
    return whole;
  };
  const number = (value, size) => Uint8Array.from({ length: size }, (_, index) => Math.floor(value / 256 ** (size - 1 - index)) % 256);
  const u8 = value => number(value, 1);
  const u16 = value => number(value, 2);
  const u32 = value => number(value, 4);
  const letters = words => Uint8Array.from(words, letter => letter.charCodeAt(0));
  const zeros = count => new Uint8Array(count);
  const box = (name, ...parts) => {
    const inside = join(parts);
    return join([u32(inside.length + 8), letters(name), inside]);
  };
  const full = (name, version, flags, ...parts) => box(name, u8(version), number(flags, 3), ...parts);
  const list = (name, entries) => full(name, 0, 0, u32(entries.length), ...entries);

  const CLOCK = 90_000;
  const STRAIGHT = join([0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].map(u32));

  // Neighbours that are the same are written once, with how many there are.
  function runs(values) {
    const found = [];
    for (const value of values) {
      const last = found.at(-1);
      if (last?.[1] === value) last[0] += 1;
      else found.push([1, value]);
    }
    return found;
  }

  function describePictures({ width, height, description }) {
    return box(
      'avc1',
      zeros(6),
      u16(1),
      zeros(16),
      u16(width),
      u16(height),
      u32(0x480000),
      u32(0x480000),
      zeros(4),
      u16(1),
      zeros(32),
      u16(24),
      u16(0xffff),
      box('avcC', description)
    );
  }
  // Sound is AAC where this computer can make it, and Opus where it cannot.
  function describeSound({ codec, channels, rate, description }) {
    const about = [zeros(6), u16(1), zeros(8), u16(channels), u16(16), zeros(4), u32(rate * 0x10000)];
    if (codec === 'opus') {
      const skip = description?.length >= 12 ? description[10] + description[11] * 256 : 312;
      return box('Opus', ...about, box('dOps', u8(0), u8(channels), u16(skip), u32(rate), u16(0), u8(0)));
    }
    const part = (tag, ...inside) => {
      const words = join(inside);
      return join([u8(tag), u8(words.length), words]);
    };
    const decoder = part(4, u8(0x40), u8(0x15), zeros(3), u32(128_000), u32(128_000), part(5, description));
    return box('mp4a', ...about, full('esds', 0, 0, part(3, u16(1), u8(0), decoder, part(6, u8(2)))));
  }

  // Pieces of about a second of each kind lie side by side, so a player never has to jump far.
  function cut(track) {
    const pieces = [];
    for (const sample of track.samples) {
      const second = Math.floor(sample.time);
      if (pieces.at(-1)?.second !== second) pieces.push({ second, samples: [] });
      pieces.at(-1).samples.push(sample);
    }
    return pieces;
  }

  function writeTrack(track, id, seconds) {
    const { samples, pieces, isPicture, width = 0, height = 0 } = track;
    const clock = isPicture ? CLOCK : track.rate;
    const ticks = samples.map(sample => Math.round(sample.time * clock));
    const end = Math.max(Math.round(seconds * clock), ticks.at(-1) + 1);
    const lengths = ticks.map((tick, index) => (ticks[index + 1] ?? end) - tick);
    const whole = samples.flatMap((sample, index) => (sample.isWhole ? [u32(index + 1)] : []));
    const table = box(
      'stbl',
      list('stsd', [isPicture ? describePictures(track) : describeSound(track)]),
      list(
        'stts',
        runs(lengths).map(([count, length]) => join([u32(count), u32(length)]))
      ),
      ...(isPicture ? [list('stss', whole)] : []),
      list(
        'stsc',
        pieces.map((piece, index) => join([u32(index + 1), u32(piece.samples.length), u32(1)]))
      ),
      full('stsz', 0, 0, u32(0), u32(samples.length), ...samples.map(sample => u32(sample.data.length))),
      list(
        'stco',
        pieces.map(piece => u32(piece.at || 0))
      )
    );
    const time = u32(Math.round(seconds * 1000));
    const size = [u32(width * 0x10000), u32(height * 0x10000)];
    return box(
      'trak',
      full('tkhd', 0, 3, zeros(8), u32(id), zeros(4), time, zeros(12), u16(isPicture ? 0 : 0x100), zeros(2), STRAIGHT, ...size),
      box(
        'mdia',
        full('mdhd', 0, 0, zeros(8), u32(clock), u32(end), u16(0x55c4), u16(0)),
        full('hdlr', 0, 0, zeros(4), letters(isPicture ? 'vide' : 'soun'), zeros(12), letters(isPicture ? 'Brightdesk pictures\0' : 'Brightdesk sound\0')),
        box('minf', isPicture ? full('vmhd', 0, 1, zeros(8)) : full('smhd', 0, 0, zeros(4)), box('dinf', list('dref', [full('url ', 0, 1)])), table)
      )
    );
  }

  // `video` has width, height, description and samples. `audio` has codec, channels, rate, description and samples.
  // Each sample has data, its time in seconds and, for pictures, isWhole when it needs no picture before it.
  function write({ video, audio, seconds }) {
    if (!video?.samples.length) throw new Error('There are no pictures for this video.');
    const tracks = [{ ...video, isPicture: true }, ...(audio?.samples.length ? [{ ...audio }] : [])];
    for (const track of tracks) track.pieces = cut(track);
    const pieces = tracks.flatMap(track => track.pieces).sort((one, two) => one.second - two.second);
    const start = box('ftyp', letters('isom'), u32(512), letters('isomiso2avc1mp41'));
    const time = u32(Math.round(seconds * 1000));
    const about = () =>
      box(
        'moov',
        full('mvhd', 0, 0, zeros(8), u32(1000), time, u32(0x10000), u16(0x100), zeros(10), STRAIGHT, zeros(24), u32(tracks.length + 1)),
        ...tracks.map((track, index) => writeTrack(track, index + 1, seconds))
      );
    // The description comes first and says where everything is. Its own length does not change with that.
    let at = start.length + about().length + 8;
    const body = [];
    for (const piece of pieces) {
      piece.at = at;
      for (const { data } of piece.samples) {
        body.push(data);
        at += data.length;
      }
    }
    if (at > 0xffffffff) throw new Error('This video would be larger than 4 GB. Choose a smaller size.');
    return join([start, about(), box('mdat', ...body)]);
  }

  return Object.freeze({ write });
});

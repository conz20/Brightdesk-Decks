// Reads and writes small sound files. PowerPoint cannot play recordings the way Brightdesk keeps them, so it is given WAV.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskSoundFile = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const KINDS = {
    'audio/mpeg': 'mpeg',
    'audio/mp3': 'mpeg',
    'audio/mp4': 'mp4',
    'audio/x-m4a': 'mp4',
    'audio/aac': 'mp4',
    'audio/wav': 'wav',
    'audio/x-wav': 'wav',
    'audio/wave': 'wav',
    'audio/vnd.wave': 'wav',
    'audio/ogg': 'ogg',
    'audio/webm': 'webm',
    'video/ogg': 'ogg'
  };
  // Gives the data of a sound the one name Brightdesk uses for its kind, or null when it is another kind of file.
  function tidy(data) {
    const [, kind] = /^data:([^;,]+)[^,]*;base64,/.exec(data) || [];
    const name = KINDS[kind?.toLowerCase()];
    return name ? `data:audio/${name};base64,${data.slice(data.indexOf(',') + 1)}` : null;
  }

  // One channel, sixteen bits.
  function writeWav(samples, rate) {
    const data = new Uint8Array(44 + samples.length * 2);
    const view = new DataView(data.buffer);
    const put = (at, words) => [...words].forEach((letter, index) => view.setUint8(at + index, letter.charCodeAt(0)));
    put(0, 'RIFF');
    view.setUint32(4, 36 + samples.length * 2, true);
    put(8, 'WAVEfmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, rate, true);
    view.setUint32(28, rate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    put(36, 'data');
    view.setUint32(40, samples.length * 2, true);
    samples.forEach((value, index) => view.setInt16(44 + index * 2, Math.round(Math.max(-1, Math.min(1, value)) * 32767), true));
    return data;
  }
  function asData(bytes, kind = 'wav') {
    let words = '';
    for (let at = 0; at < bytes.length; at += 0x8000) words += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
    return `data:audio/${kind};base64,${btoa(words)}`;
  }
  // The best quality that still leaves every recording room in the file. `room` is how many letters there are.
  function chooseRate(seconds, room) {
    return [24_000, 16_000, 11_025, 8_000].find(rate => seconds * rate * 2 * (4 / 3) <= room) || null;
  }

  return Object.freeze({ tidy, writeWav, asData, chooseRate });
});

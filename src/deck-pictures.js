// Keeps the pictures and videos of presentations once each, in the browser's own database on this computer.
// Slides hold only a short name for each, so saving and undo stay quick.
((root, factory) => {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskDeckPictures = api;
})(typeof window === 'undefined' ? globalThis : window, root => {
  'use strict';

  const LONGEST_SIDE = 1920;
  const LARGEST_AS_IS = 1.5 * 1024 * 1024;
  const LARGEST_VIDEO = 24 * 1024 * 1024;
  const NAMES = /pic-[0-9a-f]{32}/g;

  async function nameOf(data) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
    return `pic-${[...new Uint8Array(hash)]
      .slice(0, 16)
      .map(byte => byte.toString(16).padStart(2, '0'))
      .join('')}`;
  }

  // `store` has all(), put(item) and remove(id).
  function createPictures(store) {
    const kept = new Map();
    return Object.freeze({
      get: id => kept.get(id),
      // Reads every picture, and removes the ones no presentation uses any more.
      async begin(documents) {
        const used = new Set(documents.join(' ').match(NAMES) || []);
        for (const { id, data } of await store.all()) {
          if (used.has(id)) kept.set(id, data);
          else await store.remove(id);
        }
      },
      async add(data) {
        const id = await nameOf(data);
        if (!kept.has(id)) {
          await store.put({ id, data });
          kept.set(id, data);
        }
        return id;
      },
      // Pictures that came with an opened file keep the names its slides use.
      async take(pictures = {}) {
        for (const [id, data] of Object.entries(pictures)) {
          kept.set(id, data);
          await store.put({ id, data });
        }
      },
      collect: ids => Object.fromEntries(ids.filter(id => kept.has(id)).map(id => [id, kept.get(id)])),
      sizeOf: ids => ids.reduce((total, id) => total + (kept.get(id)?.length || 0), 0)
    });
  }

  const read = file =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('This file could not be read.'));
      reader.readAsDataURL(file);
    });
  function load(data) {
    return new Promise((resolve, reject) => {
      const picture = new Image();
      picture.onload = () => resolve(picture);
      picture.onerror = () => reject(new Error('This file is not a picture Brightdesk can open.'));
      picture.src = data;
    });
  }
  function hasClearParts(paint, width, height) {
    const { data } = paint.getImageData(0, 0, width, height);
    for (let at = 3; at < data.length; at += 4) if (data[at] < 250) return true;
    return false;
  }

  // Large photos are made smaller, so a presentation stays a size that can be sent.
  async function preparePicture(file) {
    const data = await read(file);
    const picture = await load(data);
    const [wide, high] = [picture.naturalWidth || 800, picture.naturalHeight || 600];
    if (['image/png', 'image/jpeg', 'image/gif'].includes(file.type) && file.size <= LARGEST_AS_IS) return { data, width: wide, height: high };
    const scale = Math.min(1, LONGEST_SIDE / Math.max(wide, high));
    const canvas = Object.assign(document.createElement('canvas'), {
      width: Math.round(wide * scale),
      height: Math.round(high * scale)
    });
    const paint = canvas.getContext('2d');
    paint.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const isClear = file.type !== 'image/jpeg' && hasClearParts(paint, canvas.width, canvas.height);
    return {
      data: isClear ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.88),
      width: wide,
      height: high
    };
  }

  // A video shows its own first picture until it is played.
  async function prepareVideo(file) {
    if (!['video/mp4', 'video/webm'].includes(file.type)) throw new Error('Choose an MP4 or WebM video.');
    if (file.size > LARGEST_VIDEO) throw new Error('This video is larger than 24 MB. Choose a shorter or smaller one.');
    const data = await read(file);
    const player = document.createElement('video');
    player.muted = true;
    player.src = data;
    await new Promise((resolve, reject) => {
      player.onloadeddata = resolve;
      player.onerror = () => reject(new Error('This video cannot be played here. Try an MP4 (H.264) or WebM video.'));
    });
    player.currentTime = Math.min(0.1, player.duration / 2 || 0);
    await new Promise(resolve => {
      player.onseeked = resolve;
      setTimeout(resolve, 1500);
    });
    const [width, height] = [player.videoWidth || 640, player.videoHeight || 360];
    const canvas = Object.assign(document.createElement('canvas'), {
      width: Math.min(width, 1280),
      height: Math.round((Math.min(width, 1280) * height) / width)
    });
    canvas.getContext('2d').drawImage(player, 0, 0, canvas.width, canvas.height);
    return { data, width, height, poster: canvas.toDataURL('image/jpeg', 0.8) };
  }

  return Object.freeze({
    createPictures,
    preparePicture,
    prepareVideo,
    open: () => createPictures(root.BrightdeskDocumentShelf.openStore('brightdesk-decks-pictures'))
  });
});

// Plays only the part of a sound or video that was chosen. `skip` and `cut` are the seconds left out at its start and end.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskMediaPart = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const SHORTEST = 0.1;
  const isSeconds = value => typeof value === 'number' && value >= 0 && value <= 86400;
  // Where playing starts and ends. A part that does not belong to this length is not used.
  function spanOf(length, { skip = 0, cut = 0 } = {}) {
    if (!(length > 0) || !Number.isFinite(length)) return { from: skip, to: Infinity };
    return length - skip - cut >= SHORTEST ? { from: skip, to: length - cut } : { from: 0, to: length };
  }
  // The other way round: from a chosen start and end to what is kept with the slide.
  function partFor(length, from, to) {
    const round = value => Math.round(Math.max(0, value) * 100) / 100;
    return { skip: round(from), cut: round(length - to) };
  }

  const parts = new WeakMap();
  const partOf = player => parts.get(player) || {};
  // Recordings do not always say how long they are. Looking for their end finds out.
  async function lengthOf(player) {
    if (player.readyState < 1)
      await new Promise((resolve, reject) =>
        ['loadedmetadata', 'error'].forEach(name => player.addEventListener(name, name === 'error' ? reject : resolve, { once: true }))
      );
    if (player.duration === Infinity) {
      const found = new Promise(resolve => player.addEventListener('durationchange', resolve, { once: true }));
      player.currentTime = 1e7;
      await Promise.race([found, new Promise(resolve => setTimeout(resolve, 2500))]);
      player.currentTime = 0;
    }
    return player.duration;
  }
  function keep(player, { skip = 0, cut = 0 } = {}, { loop = false } = {}) {
    if (!skip && !cut) {
      player.loop = loop;
      return player;
    }
    parts.set(player, { skip, cut });
    let timer = null;
    const span = () => spanOf(player.duration, { skip, cut });
    const finish = () => {
      if (loop) player.currentTime = span().from;
      else player.pause();
    };
    const watch = () => {
      clearTimeout(timer);
      const left = span().to - player.currentTime;
      if (player.paused) return;
      if (left <= 0.02) finish();
      // The time is told only a few times a second, so the last moment is waited for.
      else if (left < 0.5) timer = setTimeout(watch, (left * 1000) / (player.playbackRate || 1));
    };
    player.addEventListener('loadedmetadata', () => (player.currentTime = span().from), { once: true });
    player.addEventListener('play', () => {
      const { from, to } = span();
      if (player.currentTime < from - 0.05 || player.currentTime >= to - 0.05) player.currentTime = from;
    });
    player.addEventListener('timeupdate', watch);
    player.addEventListener('playing', watch);
    player.addEventListener('pause', () => clearTimeout(timer));
    if (loop && !cut) player.addEventListener('ended', () => void player.play());
    return player;
  }

  return Object.freeze({ isSeconds, spanOf, partFor, partOf, lengthOf, keep });
});

// Plays the sounds and recordings of a slide show on the big screen.
(() => {
  'use strict';

  let read = () => undefined;
  // Sounds of this slide stop with it. Sounds that go on over the next slides stay until the end of the show.
  let here = new Map();
  const going = new Map();

  function start(id, loop = false, part = {}) {
    const data = read(id);
    if (!data) return null;
    const player = window.BrightdeskMediaPart.keep(new Audio(data), part, { loop });
    player.play().catch(error => console.warn('A sound could not be played.', error.message));
    return player;
  }
  function show(slide, readSound) {
    read = readSound;
    here.forEach(player => player?.pause());
    here = new Map();
    if (slide.voice) here.set('voice', start(slide.voice));
    (slide.objects || []).forEach((item, index) => {
      if (item.type !== 'sound' || !item.auto) return;
      if (!item.across) here.set(index, start(item.sound, item.loop, item));
      else if (!going.has(item.sound)) going.set(item.sound, start(item.sound, item.loop, item));
    });
  }
  // A click on the loudspeaker stops its sound, or starts it again.
  function press(item, index) {
    const players = item.across ? going : here;
    const key = item.across ? item.sound : index;
    const player = players.get(key);
    if (!player || player.ended) players.set(key, start(item.sound, item.loop, item));
    else if (player.paused) void player.play();
    else player.pause();
  }

  window.BrightdeskSlideSounds = Object.freeze({ show, press });
})();

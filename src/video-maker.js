// Turns a slide show into a video, one picture after the other. It runs in a window nobody sees.
// The slide show itself draws the slides here too, so this page stands in for the rest of the show.
(() => {
  'use strict';

  const PICTURES_A_SECOND = 30;
  const GIF_PICTURES_A_SECOND = 12.5;
  // While nothing moves, the same picture is written again only after this many places for a picture.
  const STILL = 15;
  const WHOLE_PICTURE_EVERY = 4;
  const RATE = 48_000;
  const SOUND_PIECE = 20;
  const link = window.brightdeskVideo;
  let draw = null;
  window.brightdeskAudience = {
    onInit: callback => (draw = callback),
    onUpdate() {},
    onAddress() {},
    // Pen strokes, the laser and words come from a presenter while a show runs; a video has none.
    onPart() {},
    sendControl() {},
    end() {}
  };

  const sleep = time => new Promise(resolve => setTimeout(resolve, time));
  const settle = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const bytesOf = data => Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), letter => letter.charCodeAt(0));

  /* ---------- sound ---------- */
  function createSounds(pictures) {
    const known = new Map();
    const reader = new OfflineAudioContext(2, 1, RATE);
    // A video without sound, or a sound this computer cannot read, is simply silent.
    const read = id => {
      if (!known.has(id)) known.set(id, pictures[id] ? reader.decodeAudioData(bytesOf(pictures[id]).buffer).catch(() => null) : Promise.resolve(null));
      return known.get(id);
    };
    return { read };
  }

  // Everything that can be heard, with when it starts and ends.
  async function listSounds(show, plan, total, sounds, useTimings) {
    const heard = [];
    const add = async (id, from, until, loop = false, part = {}) => {
      const sound = id && (await sounds.read(id));
      if (!sound) return;
      const span = window.BrightdeskMediaPart.spanOf(sound.duration, part);
      heard.push({
        sound,
        span,
        from,
        until: loop ? until : Math.min(until, from + span.to - span.from),
        loop
      });
    };
    const going = new Set();
    for (const { index, start, seconds } of plan) {
      const slide = show.slides[index];
      if (useTimings) await add(slide.voice, start, start + seconds);
      for (const item of slide.objects) {
        if (item.type === 'video') await add(item.video, start, start + seconds, false, item);
        if (item.type !== 'sound' || !item.auto) continue;
        if (item.across && going.has(item.sound)) continue;
        if (item.across) going.add(item.sound);
        await add(item.sound, start, item.across ? total : start + seconds, item.loop, item);
      }
    }
    return heard;
  }

  async function mix(heard, from, seconds) {
    const context = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
    for (const { sound, span, from: start, until, loop } of heard) {
      if (until <= from || start >= from + seconds) continue;
      const source = context.createBufferSource();
      source.buffer = sound;
      source.loop = loop;
      source.loopStart = span.from;
      source.loopEnd = span.to;
      source.connect(context.destination);
      const missed = Math.max(0, from - start);
      source.start(Math.max(0, start - from), span.from + (loop ? missed % (span.to - span.from) : missed));
      source.stop(until - from);
    }
    return context.startRendering();
  }

  async function encodeSound(heard, total) {
    if (!heard.length) return null;
    const about = { sampleRate: RATE, numberOfChannels: 2, bitrate: 160_000 };
    const isAac =
      (
        await AudioEncoder.isConfigSupported({
          ...about,
          codec: 'mp4a.40.2'
        }).catch(() => null)
      )?.supported === true;
    const codec = isAac ? 'mp4a.40.2' : 'opus';
    const track = {
      codec: isAac ? 'aac' : 'opus',
      channels: 2,
      rate: RATE,
      samples: []
    };
    let problem = null;
    const encoder = new AudioEncoder({
      output(chunk, { decoderConfig } = {}) {
        if (decoderConfig?.description) track.description ||= copyOf(decoderConfig.description);
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        track.samples.push({ time: Math.max(0, chunk.timestamp / 1e6), data });
      },
      error: error => (problem = error)
    });
    encoder.configure({ ...about, codec });
    for (let from = 0; from < total; from += SOUND_PIECE) {
      const piece = await mix(heard, from, Math.min(SOUND_PIECE, total - from));
      const planes = new Float32Array(piece.length * 2);
      planes.set(piece.getChannelData(0));
      planes.set(piece.getChannelData(1), piece.length);
      const data = new AudioData({
        format: 'f32-planar',
        sampleRate: RATE,
        numberOfFrames: piece.length,
        numberOfChannels: 2,
        timestamp: Math.round(from * 1e6),
        data: planes
      });
      encoder.encode(data);
      data.close();
      while (encoder.encodeQueueSize > 4) await sleep(5);
      if (problem) throw problem;
    }
    await encoder.flush();
    encoder.close();
    if (problem) throw problem;
    return track;
  }
  const copyOf = data => new Uint8Array(ArrayBuffer.isView(data) ? data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) : data.slice(0));

  /* ---------- pictures ---------- */
  async function createPictureTrack({ width, height }) {
    const config = {
      codec: height > 1080 ? 'avc1.640033' : 'avc1.640028',
      width,
      height,
      bitrate: Math.round(width * height * 3.2),
      framerate: PICTURES_A_SECOND,
      avc: { format: 'avc' }
    };
    if (!(await VideoEncoder.isConfigSupported(config)).supported) throw new Error('This computer cannot make a video of this size. Choose a smaller size.');
    const track = { width, height, samples: [] };
    let problem = null;
    const encoder = new VideoEncoder({
      output(chunk, { decoderConfig } = {}) {
        if (decoderConfig?.description) track.description ||= copyOf(decoderConfig.description);
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        track.samples.push({
          time: chunk.timestamp / 1e6,
          data,
          isWhole: chunk.type === 'key'
        });
      },
      error: error => (problem = error)
    });
    encoder.configure(config);
    let bitmap = null;
    let lastWhole = -Infinity;
    return {
      async add(time, isNew, isCut) {
        if (isNew || !bitmap) bitmap = await link.frame();
        const picture = new VideoFrame(bitmap, {
          format: 'BGRX',
          codedWidth: width,
          codedHeight: height,
          timestamp: Math.round(time * 1e6)
        });
        const keyFrame = isCut || time - lastWhole >= WHOLE_PICTURE_EVERY;
        if (keyFrame) lastWhole = time;
        encoder.encode(picture, { keyFrame });
        picture.close();
        while (encoder.encodeQueueSize > 6) await sleep(2);
        if (problem) throw problem;
      },
      async finish() {
        await encoder.flush();
        encoder.close();
        if (problem) throw problem;
        return track;
      }
    };
  }

  // The same pictures, as one moving GIF. It has fewer pictures a second and no sound.
  function createGifTrack({ width, height }) {
    const gif = window.BrightdeskGifFile.create({ width, height });
    let bitmap = null;
    let from = 0;
    return {
      async add(time, isNew) {
        if (!isNew && bitmap) return;
        const now = Math.round(time * 100);
        if (bitmap) gif.add(bitmap, now - from);
        from = now;
        // The colours come as blue, green and red.
        const given = await link.frame();
        bitmap = new Uint8Array(given.length);
        for (let at = 0; at < given.length; at += 4) {
          bitmap[at] = given[at + 2];
          bitmap[at + 1] = given[at + 1];
          bitmap[at + 2] = given[at];
        }
      },
      finish(total) {
        gif.add(bitmap, Math.max(2, Math.round(total * 100) - from));
        return gif.finish();
      }
    };
  }

  // Everything that moves is stopped, and put at one exact moment for each picture.
  function createMovement() {
    const moving = new Set();
    let films = [];
    return {
      hold() {
        for (const animation of document.getAnimations()) {
          if (animation.playState === 'finished') continue;
          animation.pause();
          moving.add(animation);
        }
      },
      async holdFilms() {
        films = [...document.querySelectorAll('.audience-stage video')];
        for (const film of films) {
          film.controls = false;
          film.autoplay = false;
          film.pause();
          if (film.readyState < 2) await Promise.race([new Promise(resolve => film.addEventListener('loadeddata', resolve, { once: true })), sleep(4000)]);
        }
      },
      // Answers whether anything moved since the picture before.
      async at(sinceChange, sinceSlide) {
        const wasMoving = moving.size > 0;
        for (const animation of moving) {
          const { endTime } = animation.effect.getComputedTiming();
          if (sinceChange * 1000 >= endTime) {
            animation.finish();
            moving.delete(animation);
          } else animation.currentTime = sinceChange * 1000;
        }
        let isFilming = false;
        for (const film of films) {
          const { from, to } = window.BrightdeskMediaPart.spanOf(film.duration, window.BrightdeskMediaPart.partOf(film));
          if (!(film.duration > 0) || film.currentTime >= to) continue;
          isFilming = true;
          const ready = new Promise(resolve => film.addEventListener('seeked', resolve, { once: true }));
          film.currentTime = Math.min(to, film.duration, from + sinceSlide + 0.001);
          await Promise.race([ready, sleep(1500)]);
        }
        if (wasMoving || isFilming) await settle();
        return wasMoving || isFilming;
      },
      async end() {
        for (const animation of moving) animation.finish();
        moving.clear();
        await settle();
      }
    };
  }

  async function make({ show, choices }) {
    await document.fonts.ready;
    const sounds = createSounds(show.pictures || {});
    const lengths = new Map();
    for (const { voice } of show.slides) if (voice) lengths.set(voice, (await sounds.read(voice))?.duration || 0);
    const plan = window.BrightdeskShowTiming.plan(show.slides, {
      ...choices,
      lengthOf: slide => lengths.get(slide.voice) || 0
    });
    const last = plan.at(-1);
    const total = last.start + last.seconds;
    const changes = plan.flatMap(({ index, start, clicks }) => [
      { index, step: 0, from: start, slideFrom: start },
      ...clicks.map((at, click) => ({
        index,
        step: click + 1,
        from: start + at,
        slideFrom: start
      }))
    ]);

    const isGif = choices.kind === 'gif';
    const pace = isGif ? GIF_PICTURES_A_SECOND : PICTURES_A_SECOND;
    const track = isGif ? createGifTrack(choices) : await createPictureTrack(choices);
    const movement = createMovement();
    const { pictures, ...plain } = show;
    let isFirst = true;
    for (const [at, change] of changes.entries()) {
      const until = changes[at + 1]?.from ?? total;
      draw({
        ...plain,
        ...(isFirst ? { pictures } : {}),
        current: change.index,
        step: change.step
      });
      movement.hold();
      if (change.step === 0) await movement.holdFilms();
      await settle();
      // The first slide is the first thing this page draws, so its pictures are given time to open.
      if (isFirst) await sleep(250);
      isFirst = false;
      let isNew = true;
      // Every picture has a place on an even line of time, which every player and video editor understands.
      const end = Math.round(until * pace);
      let place = Math.round(change.from * pace);
      while (place < end) {
        const time = place / pace;
        const moved = await movement.at(Math.max(0, time - change.from), Math.max(0, time - change.slideFrom));
        await track.add(time, isNew || moved, isNew && change.step === 0);
        isNew = false;
        place += moved ? 1 : Math.min(STILL, end - place);
        link.progress((time / total) * 0.94);
      }
      await movement.end();
    }
    if (isGif) {
      link.done(track.finish(total));
      return;
    }
    const video = await track.finish();
    const audio = await encodeSound(await listSounds(show, plan, total, sounds, choices.useTimings), total);
    link.progress(0.98);
    link.done(window.BrightdeskVideoFile.write({ video, audio, seconds: total }));
  }

  link.onStart(job => {
    make(job).catch(error => {
      console.error('The video could not be made.', error);
      link.failed(error.message);
    });
  });
})();

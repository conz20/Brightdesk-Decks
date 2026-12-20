// Sounds, rehearsing, recording and saving as a video, in the Decks window.
/* global state, activeDoc, persist, renderSlides, renderToolbar, selectedSlideObject, updateSelectedSlideShape, presentSlides */
(() => {
  'use strict';

  const timing = window.BrightdeskShowTiming;
  const soundFile = window.BrightdeskSoundFile;
  const content = window.BrightdeskSlideContent;
  const USE_KEY = 'brightdesk-decks-use-timings';
  const SOUND_FILES = 'audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/ogg,.mp3,.m4a,.wav,.ogg';
  const LARGEST = 24 * 1024 * 1024;
  const tools = () => window.BrightdeskDeckTools;
  const frame = () => window.BrightdeskFrame;
  const say = words => frame().showMessage(words);
  const deck = () => activeDoc();
  const slideNow = () => deck().slides[deck().current];
  const usesTimings = () => localStorage.getItem(USE_KEY) !== 'off';
  const keep = words => {
    persist();
    renderSlides();
    renderToolbar();
    if (words) say(words);
  };
  // Only the next start of the show is a rehearsal or recording.
  let nextMode = 'show';
  let recording = null;

  const readData = blob =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('This sound could not be read.'));
      reader.readAsDataURL(blob);
    });

  /* ---------- the microphone ---------- */
  async function openMicrophone() {
    await window.brightdesk.armSpeechMicrophone();
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true }
      });
    } catch (error) {
      if (error?.name === 'NotAllowedError') throw new Error('Brightdesk is not allowed to use the microphone. Check this computer’s privacy settings.');
      if (error?.name === 'NotFoundError') throw new Error('No microphone was found.');
      throw error;
    } finally {
      await window.brightdesk.disarmSpeechMicrophone();
    }
  }
  const closeMicrophone = sound => sound.getTracks().forEach(track => track.stop());
  // Answers with a way to stop, which gives the recording.
  function listen(sound) {
    const recorder = new MediaRecorder(sound, {
      mimeType: 'audio/webm;codecs=opus',
      audioBitsPerSecond: 48_000
    });
    const parts = [];
    recorder.ondataavailable = ({ data }) => parts.push(data);
    const ended = new Promise(resolve => (recorder.onstop = resolve));
    recorder.start();
    return async () => {
      if (recorder.state !== 'inactive') recorder.stop();
      await ended;
      return soundFile.tidy(await readData(new Blob(parts, { type: 'audio/webm' })));
    };
  }

  /* ---------- sounds on a slide ---------- */
  async function putSound(data, label) {
    const made = tools().put('sound', {
      sound: await tools().keepData(data),
      label: label.slice(0, 200),
      x: 1150,
      y: 590
    });
    if (made) say('The sound plays when this slide is shown');
  }
  async function insertSound() {
    const [file] = await tools().pickFiles(SOUND_FILES);
    if (!file) return;
    try {
      if (file.size > LARGEST) throw new Error('This sound is larger than 24 MB. Choose a shorter one.');
      const data = soundFile.tidy(await readData(file));
      const player = data && new Audio();
      const canPlay =
        player &&
        (await new Promise(resolve => {
          player.onloadedmetadata = () => resolve(true);
          player.onerror = () => resolve(false);
          player.src = data;
        }));
      if (!canPlay) throw new Error('This sound cannot be played here. Choose an MP3, M4A, WAV or OGG file.');
      await putSound(data, file.name.replace(/\.[a-z0-9]+$/i, '') || 'Sound');
    } catch (error) {
      say(error.message);
    }
  }
  async function recordSound() {
    const { make, dialog } = frame();
    let sound = null;
    try {
      sound = await openMicrophone();
    } catch (error) {
      say(error.message);
      return;
    }
    const stop = listen(sound);
    const since = Date.now();
    const clock = make('p', { className: 'deck-record-clock', text: '0:00' });
    clock.setAttribute('role', 'timer');
    const timer = setInterval(() => (clock.textContent = timing.inWords((Date.now() - since) / 1000)), 250);
    let isKept = false;
    const box = dialog({
      title: 'Recording a sound',
      content: [make('p', { text: 'Speak now. The sound stays on this computer.' }), clock],
      action: 'Stop and put on the slide',
      onAction: () => {
        isKept = true;
      }
    });
    box.addEventListener('close', async () => {
      clearInterval(timer);
      const data = await stop();
      closeMicrophone(sound);
      if (!isKept) return;
      try {
        await putSound(data, 'Recorded sound');
      } catch (error) {
        say(error.message);
      }
    });
  }
  function soundTab(toolbar, item) {
    const { group, large, stack, tool } = frame();
    const set = changes => {
      updateSelectedSlideShape(item.id, changes);
      renderToolbar();
    };
    large(group(toolbar, 'Preview'), 'play', 'Play', () => {
      const data = tools().pictureAt(item.sound);
      soundTab.player?.pause();
      if (soundTab.playing === item.id) {
        soundTab.playing = null;
        return;
      }
      soundTab.playing = item.id;
      soundTab.player = new Audio(data);
      soundTab.player.addEventListener('ended', () => (soundTab.playing = null));
      soundTab.player.play().catch(() => say('This sound cannot be played here.'));
    });
    const start = group(toolbar, 'Start');
    large(start, 'play', 'With the slide', () => set({ auto: true }), {
      pressed: item.auto
    });
    large(start, 'select', 'When clicked', () => set({ auto: false }), {
      pressed: !item.auto
    });
    const more = stack(group(toolbar, 'Sound options'));
    const tick = (name, icon, caption) =>
      tool(more, {
        icon,
        caption,
        size: 'small',
        pressed: item[name],
        action: () => set({ [name]: !item[name] })
      });
    tick('across', 'forward', 'Play over the next slides');
    tick('loop', 'redo', 'Play again and again');
    tick('hide', 'eye', 'Hide while presenting');
  }

  /* ---------- timings of the show ---------- */
  // What the slide show is given. Timings and recordings are left out when they are switched off, or being made again.
  function forShow(slides) {
    const mode = nextMode;
    nextMode = 'show';
    const isUsed = mode === 'show' && usesTimings();
    const plain = ({ timing: _timing, voice: _voice, ...slide }) => slide;
    return { mode, slides: isUsed ? slides : slides.map(plain) };
  }
  async function startAs(mode, from) {
    deck().current = from;
    nextMode = mode;
    try {
      await presentSlides();
    } finally {
      nextMode = 'show';
    }
  }
  const rehearse = () => startAs('rehearse', 0);
  async function record(from) {
    if (recording) return;
    try {
      const sound = await openMicrophone();
      recording = {
        sound,
        voices: new Map(),
        index: null,
        stop: null,
        work: Promise.resolve()
      };
      await startAs('record', from);
    } catch (error) {
      if (recording) closeMicrophone(recording.sound);
      recording = null;
      say(error.message);
    }
  }
  // Every slide gets a recording of its own. Coming back to a slide records it again.
  function turnTo(index) {
    const now = recording;
    if (!now || now.index === index) return;
    const [before, stop] = [now.index, now.stop];
    now.index = index;
    now.stop = index === null ? null : listen(now.sound);
    if (stop)
      now.work = now.work.then(async () => {
        now.voices.set(before, await stop());
      });
  }
  async function finishShow({ mode, timings = [] }) {
    if (!['rehearse', 'record'].includes(mode) || !timings.length) return;
    const now = recording;
    if (now) {
      turnTo(null);
      await now.work;
      closeMicrophone(now.sound);
      recording = null;
    }
    const { make, dialog } = frame();
    const total = timings.reduce((sum, item) => sum + item.timing.seconds, 0);
    const words = `${timings.length} ${timings.length === 1 ? 'slide' : 'slides'}, ${timing.inWords(total)} in all.`;
    dialog({
      title: now ? 'Keep this recording?' : 'Keep these timings?',
      content: [
        make('p', { text: words }),
        make('p', {
          text: now ? 'The show will then play your voice and go on by itself.' : 'The show will then go on by itself. You can still click at any time.'
        })
      ],
      action: now ? 'Keep recording' : 'Keep timings',
      onAction: () => void keepTimings(timings, now?.voices)
    });
  }
  async function keepTimings(timings, voices) {
    try {
      for (const { index, timing: own } of timings) {
        const slide = deck().slides[index];
        if (!slide) continue;
        slide.timing = own;
        const data = voices?.get(index);
        if (!data) continue;
        delete slide.voice;
        slide.voice = await tools().keepData(data);
      }
      localStorage.setItem(USE_KEY, 'on');
      keep(voices ? 'Your recording is part of the presentation now' : 'The slides now have these timings');
    } catch (error) {
      keep(error.message);
    }
  }
  function clear(slides) {
    for (const slide of slides) {
      delete slide.timing;
      delete slide.voice;
    }
    keep('Timings and recordings are gone');
  }

  function addShowTools(toolbar) {
    const { group, large, menu, stack, tool } = frame();
    const { slides, current } = deck();
    const has = list => list.some(slide => slide.timing || slide.voice);
    const place = group(toolbar, 'Rehearse and record');
    large(place, 'calendar', 'Rehearse timings', () => void rehearse(), {
      hint: 'Show the slides and write down how long each one takes'
    });
    large(
      place,
      'microphone',
      'Record',
      button =>
        menu(button, 'Record', [
          { caption: 'From the beginning', pick: () => void record(0) },
          {
            caption: 'From this slide',
            pick: () => void record(deck().current)
          }
        ]),
      { menu: true, hint: 'Record your voice and timings while you present' }
    );
    const more = stack(place);
    tool(more, {
      icon: 'check',
      caption: 'Use timings and recordings',
      size: 'small',
      pressed: usesTimings(),
      action: () => {
        localStorage.setItem(USE_KEY, usesTimings() ? 'off' : 'on');
        renderToolbar();
      }
    });
    tool(more, {
      icon: 'trash',
      caption: 'Clear on this slide',
      size: 'small',
      disabled: !has([slides[current]]),
      action: () => clear([slideNow()])
    });
    tool(more, {
      icon: 'trash',
      caption: 'Clear on every slide',
      size: 'small',
      disabled: !has(slides),
      action: () => clear(deck().slides)
    });
    large(group(toolbar, 'Save'), 'export', 'Save as video', () => videoDialog());
  }
  // On the Transitions tab: how long this slide stays.
  function addTimingChoice(place) {
    const { choice } = frame();
    const now = slideNow().timing?.seconds;
    const times = [...new Set([2, 3, 5, 7, 10, 15, 20, 30, 45, 60, 90, 120, ...(now ? [now] : [])])].sort((one, two) => one - two);
    choice(place, {
      caption: 'When this slide goes on',
      width: 120,
      value: String(now || ''),
      choices: [['', 'On a click'], ...times.map(seconds => [String(seconds), `After ${seconds} s`])],
      pick: value => {
        if (value) slideNow().timing = { seconds: Number(value) };
        else delete slideNow().timing;
        keep();
      }
    });
  }

  /* ---------- video ---------- */
  function videoDialog(kind = 'mp4') {
    const isGif = kind === 'gif';
    const { make, dialog } = frame();
    const { slides } = deck();
    const pick = (caption, value, choices) => {
      const field = make(
        'select',
        {},
        choices.map(([id, text]) => make('option', { value: id, text }))
      );
      field.value = value;
      return { field, label: make('label', {}, [caption, field]) };
    };
    const size = isGif
      ? pick('Size', '540', [
          ['720', 'Large (1280 × 720)'],
          ['540', 'Medium (960 × 540)'],
          ['360', 'Small (640 × 360)']
        ])
      : pick('Size', '1080', [
          ['2160', 'Very large (4K, 3840 × 2160)'],
          ['1080', 'Full HD (1920 × 1080)'],
          ['720', 'HD (1280 × 720)']
        ]);
    const usual = pick(
      'Slides without a timing stay for',
      isGif ? '2' : '5',
      [1, 2, 3, 5, 7, 10, 15, 20, 30].map(seconds => [String(seconds), `${seconds} ${seconds === 1 ? 'second' : 'seconds'}`])
    );
    const own = make('input', { type: 'checkbox', checked: usesTimings() });
    const hasOwn = slides.some(slide => slide.timing || slide.voice);
    dialog({
      title: isGif ? 'Save as an animated GIF' : 'Save as a video',
      content: [
        make('p', {
          text: isGif
            ? 'Makes one moving picture with your transitions and animations, again and again. A GIF has no sound and at most 256 colours at a time.'
            : 'Makes an MP4 video with your transitions, animations, videos and sounds. It is made on this computer.'
        }),
        size.label,
        usual.label,
        ...(hasOwn ? [make('label', { className: 'deck-tick' }, [own, 'Use my timings and recordings'])] : [])
      ],
      action: 'Choose where to save it…',
      onAction: () =>
        void saveVideo({
          kind,
          height: Number(size.field.value),
          usual: Number(usual.field.value),
          useTimings: hasOwn && own.checked
        })
    });
  }
  async function saveVideo(choices) {
    const { make, dialog } = frame();
    const bar = make('progress', { max: 1, value: 0 });
    const thing = choices.kind === 'gif' ? 'GIF' : 'video';
    bar.setAttribute('aria-label', `How much of the ${thing} is ready`);
    let box = null;
    const stopListening = window.brightdesk.onVideoProgress(part => {
      // The place was chosen, so now the work can be shown.
      box ||= openProgress();
      bar.value = part;
    });
    let isDone = false;
    const openProgress = () => {
      const made = dialog({
        title: `Making your ${thing}`,
        content: [
          make('p', {
            text: `You can keep this open and wait. Cancel stops the ${thing}.`
          }),
          bar
        ]
      });
      made.querySelector('.bd-dialog-buttons button').textContent = 'Cancel';
      made.addEventListener('close', () => {
        if (!isDone) void window.brightdesk.cancelVideo();
      });
      return made;
    };
    try {
      const { title, theme, slides, master } = {
        ...deck(),
        theme: state.slideTheme
      };
      const result = await window.brightdesk.saveVideo({ title, theme, slides, master, pictures: tools().collect() }, choices);
      isDone = true;
      box?.close();
      if (!result.canceled) say(`Your ${thing} is saved`);
      else if (box) say(`The ${thing} was stopped`);
    } catch (error) {
      console.error('The video could not be saved.', error);
      isDone = true;
      box?.close();
      say(error.message.replace(/^Error invoking remote method '[^']*': (?:Error: )?/, ''));
    } finally {
      stopListening();
    }
  }

  /* ---------- sounds for PowerPoint ---------- */
  // Recordings become WAV files, as large as there is room for.
  async function forOffice(payload) {
    if (payload.kind !== 'slides') return payload;
    const pictures = { ...payload.pictures };
    const own = Object.keys(pictures).filter(id => /^data:audio\/(?:webm|ogg);/.test(pictures[id]));
    if (!own.length) return payload;
    const context = new OfflineAudioContext(1, 1, 48_000);
    const read = [];
    for (const id of own) {
      const bytes = Uint8Array.from(atob(pictures[id].slice(pictures[id].indexOf(',') + 1)), letter => letter.charCodeAt(0));
      read.push({ id, sound: await context.decodeAudioData(bytes.buffer) });
      delete pictures[id];
    }
    const others = Object.values(pictures).reduce((total, data) => total + data.length, 0);
    const seconds = read.reduce((total, { sound }) => total + sound.duration, 0);
    const rate = soundFile.chooseRate(seconds, content.MAX_PICTURE_TEXT - others - 1000 * read.length);
    if (!rate) throw new Error('The recordings are too long for a PowerPoint file. Clear some of them, or save a video instead.');
    for (const { id, sound } of read) {
      const smaller = new OfflineAudioContext(1, Math.max(1, Math.ceil(sound.duration * rate)), rate);
      const source = smaller.createBufferSource();
      source.buffer = sound;
      source.connect(smaller.destination);
      source.start();
      pictures[id] = soundFile.asData(soundFile.writeWav((await smaller.startRendering()).getChannelData(0), rate));
    }
    return { ...payload, pictures };
  }

  // Hears where the show is, and when it is over.
  function begin() {
    window.brightdesk.onPresentationMoved(({ index }) => turnTo(index));
    window.brightdesk.onPresentationEnded(result => void finishShow(result || {}));
  }

  window.BrightdeskDeckMedia = Object.freeze({
    begin,
    insertSound,
    openMicrophone,
    recordSound,
    soundTab,
    forShow,
    forOffice,
    rehearse,
    record,
    addShowTools,
    addTimingChoice,
    videoDialog
  });
})();

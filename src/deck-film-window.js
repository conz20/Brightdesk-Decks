// Trimming sound and video, recording the screen, and the camera on a slide.
/* global renderToolbar, updateSelectedSlideShape */
(() => {
  'use strict';

  const media = window.BrightdeskMediaPart;
  const tools = () => window.BrightdeskDeckTools;
  const frame = () => window.BrightdeskFrame;
  const say = words => frame().showMessage(words);
  const clock = seconds => {
    const tenths = Math.round(seconds * 10);
    return `${Math.floor(tenths / 600)}:${String(Math.floor(tenths / 10) % 60).padStart(2, '0')}.${tenths % 10}`;
  };

  /* ---------- trimming ---------- */
  function trimTool(toolbar, item) {
    const { group, large } = frame();
    large(group(toolbar, 'Trim'), 'trim', item.type === 'video' ? 'Trim video' : 'Trim sound', () => void trimDialog(item), {
      pressed: Boolean(item.skip || item.cut),
      hint: 'Choose where it starts and where it ends. The file itself stays whole.'
    });
  }
  async function trimDialog(item) {
    const { make, dialog } = frame();
    const isVideo = item.type === 'video';
    const player = make(isVideo ? 'video' : 'audio', {
      className: 'deck-trim-player'
    });
    player.src = tools().pictureAt(isVideo ? item.video : item.sound) || '';
    player.playsInline = true;
    let length;
    try {
      length = await media.lengthOf(player);
      if (!(length > 0) || !Number.isFinite(length)) throw new Error('no length');
    } catch {
      say(`This ${isVideo ? 'video' : 'sound'} cannot be trimmed here, because its length is not known.`);
      return;
    }
    const start = media.spanOf(length, item);
    const slider = (caption, value) => {
      const input = make('input', { type: 'range' });
      Object.assign(input, { min: 0, max: length, step: 0.05, value });
      input.setAttribute('aria-label', caption);
      const time = make('output', { text: clock(value) });
      return {
        input,
        time,
        row: make('label', { className: 'deck-trim-row' }, [make('span', { text: caption }), input, time])
      };
    };
    const from = slider('Start at', start.from);
    const to = slider('End at', start.to);
    const about = make('p', { className: 'deck-hint' });
    const tell = () => {
      from.time.textContent = clock(Number(from.input.value));
      to.time.textContent = clock(Number(to.input.value));
      const kept = Number(to.input.value) - Number(from.input.value);
      about.textContent = `${clock(Math.max(0, kept))} of ${clock(length)} is played`;
    };
    // The two never cross, and the picture shows where each one is.
    const move = (one, other, isRight) => {
      if (!isRight(Number(one.input.value), Number(other.input.value)))
        one.input.value = isRight(0, 1) ? Number(other.input.value) - 0.2 : Number(other.input.value) + 0.2;
      player.pause();
      player.currentTime = Number(one.input.value);
      tell();
    };
    from.input.addEventListener('input', () => move(from, to, (mine, theirs) => mine <= theirs - 0.2));
    to.input.addEventListener('input', () => move(to, from, (mine, theirs) => mine >= theirs + 0.2));
    const play = make('button', { type: 'button', text: 'Play this part' });
    play.addEventListener('click', () => {
      if (!player.paused) {
        player.pause();
        return;
      }
      player.currentTime = Number(from.input.value);
      player.play().catch(() => say('This cannot be played here.'));
    });
    player.addEventListener('play', () => (play.textContent = 'Stop'));
    player.addEventListener('pause', () => (play.textContent = 'Play this part'));
    player.addEventListener('timeupdate', () => {
      if (!player.paused && player.currentTime >= Number(to.input.value) - 0.05) player.pause();
    });
    const whole = make('button', { type: 'button', text: 'Use all of it' });
    whole.addEventListener('click', () => {
      from.input.value = 0;
      to.input.value = length;
      tell();
    });
    tell();
    player.currentTime = start.from;
    const box = dialog({
      title: isVideo ? 'Trim video' : 'Trim sound',
      content: [player, from.row, to.row, about, make('div', { className: 'deck-lock-row' }, [play, whole])],
      action: 'Trim',
      onAction: () => {
        // Half a step from the end is the end.
        const end = length - Number(to.input.value) < 0.05 ? length : Number(to.input.value);
        updateSelectedSlideShape(item.id, media.partFor(length, Number(from.input.value), end));
        renderToolbar();
      }
    });
    box.addEventListener('close', () => player.pause());
  }

  /* ---------- the camera ---------- */
  const FORMS = [
    ['Oval', 'ellipse', 'Circle'],
    ['Rounded rectangle', 'rectangle', 'Rounded'],
    ['Rectangle', 'picture', 'Square corners']
  ];
  function cameraTab(toolbar, item) {
    const { group, large } = frame();
    const set = changes => {
      updateSelectedSlideShape(item.id, changes);
      renderToolbar();
    };
    const forms = group(toolbar, 'Shape of the camera');
    for (const [mask, icon, caption] of FORMS)
      large(forms, icon, caption, () => set({ mask }), {
        pressed: item.mask === mask
      });
    large(group(toolbar, 'Camera'), 'compare', 'Mirror', () => set({ mirror: !item.mirror }), {
      pressed: item.mirror,
      hint: 'Shows you the way a mirror does'
    });
  }

  /* ---------- recording the screen ---------- */
  const LARGEST = 23 * 1024 * 1024;
  const VIDEO_KINDS = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
  const RATE = 1_800_000;

  async function recordScreen() {
    const { make, dialog } = frame();
    let screens;
    say('Looking for screens and windows…');
    try {
      screens = await window.brightdesk.listScreens();
    } catch {
      screens = [];
    }
    if (!screens.length) {
      say('No screen or window can be recorded. On a Mac, allow Brightdesk Decks under Privacy and Security, Screen Recording.');
      return;
    }
    let chosen = screens[0].id;
    const buttons = screens.map(({ id, name, kind, picture }) => {
      const button = make('button', { type: 'button' }, [
        picture ? make('img', { src: picture, alt: '' }) : make('span', { className: 'deck-no-slide', text: 'No picture' }),
        make('span', {
          text: kind === 'screen' ? name || 'Whole screen' : name
        })
      ]);
      button.setAttribute('aria-pressed', String(id === chosen));
      button.addEventListener('click', () => {
        chosen = id;
        for (const one of buttons) one.setAttribute('aria-pressed', String(one === button));
      });
      return button;
    });
    const voice = make('input', { type: 'checkbox' });
    const hide = make('input', { type: 'checkbox' });
    hide.checked = true;
    const box = dialog({
      title: 'Record the screen',
      content: [
        make('p', {
          text: 'Choose what to record. The recording stays on this computer and is put on this slide. It can be about a minute and a half long.'
        }),
        make('div', { className: 'deck-ideas deck-screens' }, buttons),
        make('label', { className: 'deck-choice' }, [voice, make('span', { text: 'Record my voice too' })]),
        make('label', { className: 'deck-choice' }, [
          hide,
          make('span', {
            text: 'Put Brightdesk Decks out of the way. Open it again to stop.'
          })
        ])
      ],
      action: 'Start recording',
      onAction: () => {
        void start(chosen, {
          withVoice: voice.checked,
          isHidden: hide.checked
        });
      }
    });
    box.classList.add('deck-design-dialog');
  }

  async function start(id, { withVoice, isHidden }) {
    let sound = null;
    let screen = null;
    const close = () => [sound, screen].forEach(stream => stream?.getTracks().forEach(track => track.stop()));
    try {
      await window.brightdesk.chooseScreen(id);
      screen = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 15 },
        audio: false
      });
      if (withVoice) sound = await window.BrightdeskDeckMedia.openMicrophone();
      await record(new MediaStream([...screen.getVideoTracks(), ...(sound?.getAudioTracks() || [])]), isHidden);
    } catch (error) {
      say(error.name === 'NotAllowedError' ? 'This computer does not allow recording the screen. Check its privacy settings.' : error.message);
    } finally {
      close();
    }
  }
  async function record(stream, isHidden) {
    const { make, dialog } = frame();
    const kind = VIDEO_KINDS.find(one => MediaRecorder.isTypeSupported(one));
    const recorder = new MediaRecorder(stream, {
      mimeType: kind,
      videoBitsPerSecond: RATE,
      audioBitsPerSecond: 64_000
    });
    const parts = [];
    let size = 0;
    const ended = new Promise(resolve => (recorder.onstop = resolve));
    const stop = () => {
      if (recorder.state !== 'inactive') recorder.stop();
    };
    recorder.ondataavailable = ({ data }) => {
      // What does not fit on a slide any more is left out, and recording ends.
      if (size + data.size > LARGEST) {
        stop();
        return;
      }
      size += data.size;
      parts.push(data);
    };
    const [track] = stream.getVideoTracks();
    track.addEventListener('ended', stop);
    const time = make('p', { className: 'deck-record-clock', text: '0:00.0' });
    time.setAttribute('role', 'timer');
    const since = Date.now();
    const timer = setInterval(() => (time.textContent = clock((Date.now() - since) / 1000)), 200);
    let isKept = true;
    const box = dialog({
      title: 'Recording the screen',
      content: [make('p', { text: 'The recording stays on this computer.' }), time],
      action: 'Stop and put on the slide',
      onAction: () => {
        isKept = true;
      }
    });
    box.querySelector('.bd-dialog-buttons button:not(.is-main)').addEventListener('click', () => (isKept = false));
    box.addEventListener('cancel', () => (isKept = false));
    box.addEventListener('close', stop);
    const forget = window.brightdesk.onScreenBack(stop);
    recorder.start(500);
    if (isHidden) await window.brightdesk.hideWhileRecording();
    await ended;
    clearInterval(timer);
    forget();
    if (box.open) box.close();
    if (!isKept) return;
    if (!parts.length) throw new Error('Nothing was recorded.');
    const type = kind.split(';')[0];
    await tools().addVideo(new File(parts, 'Screen recording', { type }));
  }

  const STYLES = `
html.bd-slides .deck-trim-player { display: block; width: 100%; max-height: 42vh; margin: 8px 0; background: #111; border-radius: 6px; }
html.bd-slides audio.deck-trim-player { display: none; }
html.bd-slides .bd-dialog .deck-trim-row { display: grid; grid-template-columns: 70px 1fr 64px; gap: 10px; align-items: center; margin: 8px 0; }
html.bd-slides .bd-dialog .deck-trim-row input { width: 100%; margin: 0; padding: 0; accent-color: var(--bd-accent2); }
html.bd-slides .deck-trim-row output { text-align: right; font-variant-numeric: tabular-nums; }
html.bd-slides .deck-screens { max-height: 40vh; }
html.bd-slides .deck-screens img { width: 100%; aspect-ratio: 16 / 10; object-fit: contain; background: #111; }
html.bd-slides .deck-screens button span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }`;
  if (typeof CSSStyleSheet === 'function') {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }

  window.BrightdeskDeckFilm = Object.freeze({
    trimTool,
    cameraTab,
    recordScreen
  });
})();

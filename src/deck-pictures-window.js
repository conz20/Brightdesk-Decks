// A photo album from many pictures, and taking the background out of a picture.
/* global activeDoc, persist, renderSlides, renderToolbar, slideObjectsService, slideService, updateSelectedSlideShape */
(() => {
  'use strict';

  const cutout = window.BrightdeskPictureCutout;
  const frame = () => window.BrightdeskFrame;
  const tools = () => window.BrightdeskDeckTools;
  const say = words => frame().showMessage(words);

  /* ---------- photo album ---------- */
  // Where the pictures of one slide go, with or without words below them.
  function placesFor(count, hasWords) {
    const area = { x: 50, y: 40, width: 1180, height: 640 };
    const across = { 1: 1, 2: 2, 4: 2 }[count] || 3;
    const down = Math.ceil(count / across);
    const gap = 24;
    const words = hasWords ? 44 : 0;
    const width = (area.width - gap * (across - 1)) / across;
    const height = (area.height - gap * (down - 1)) / down - words;
    return Array.from({ length: count }, (_, index) => ({
      x: area.x + (index % across) * (width + gap),
      y: area.y + Math.floor(index / across) * (height + words + gap),
      width,
      height
    }));
  }
  const nameOf = file =>
    file.name
      .replace(/\.[a-z0-9]+$/i, '')
      .replace(/[_-]+/g, ' ')
      .trim()
      .slice(0, 200);
  async function makeAlbum(files, { each, title, hasWords }) {
    const doc = activeDoc();
    const made = [];
    const missed = [];
    if (title) {
      const first = slideService.createSlide({ title, body: '' });
      slideService.setSlideLayout(first, 'title-slide');
      made.push(first);
    }
    let slide = null;
    let used = each;
    const bar = frame().make('progress', { max: files.length, value: 0 });
    bar.setAttribute('aria-label', 'Pictures done');
    const box = frame().dialog({ title: 'Making the album', content: [bar] });
    for (const file of files) {
      bar.value += 1;
      try {
        const { id, width, height } = await tools().readPicture(file);
        if (used === each) {
          slide = slideService.createSlide({ title: '', body: '' });
          slideService.setSlideLayout(slide, 'blank');
          made.push(slide);
          used = 0;
        }
        const spot = placesFor(each, hasWords)[used];
        const scale = Math.min(spot.width / width, spot.height / height);
        const [wide, high] = [width * scale, height * scale];
        const words = nameOf(file);
        slideObjectsService.createSlideObject(slide, 'picture', {
          picture: id,
          label: words || 'Picture',
          x: Math.round(spot.x + (spot.width - wide) / 2),
          y: Math.round(spot.y + (spot.height - high) / 2),
          width: Math.round(wide),
          height: Math.round(high)
        });
        // The first picture names the slide, for people who listen to it.
        if (!slide.title) slide.title = words;
        if (hasWords)
          slideObjectsService.createSlideObject(slide, 'text', {
            text: words,
            align: 'center',
            size: 14,
            x: Math.round(spot.x),
            y: Math.round(spot.y + spot.height + 4),
            width: Math.round(spot.width),
            height: 36,
            label: 'Words under the picture'
          });
        used += 1;
      } catch (error) {
        missed.push(`${file.name}: ${error.message}`);
      }
    }
    box.close();
    if (!made.some(one => one.objects.length)) {
      say(missed[0] || 'No picture could be read.');
      return;
    }
    doc.slides.splice(doc.current + 1, 0, ...made);
    doc.current += 1;
    persist();
    renderSlides();
    renderToolbar();
    say(`${made.length} slides made${missed.length ? `. ${missed.length} ${missed.length === 1 ? 'picture' : 'pictures'} could not be used` : ''}`);
  }
  function albumDialog() {
    const { make, dialog } = frame();
    let files = [];
    const pick = make('button', { type: 'button', text: 'Choose pictures…' });
    const count = make('span', { text: 'No pictures yet' });
    count.setAttribute('role', 'status');
    pick.addEventListener('click', async () => {
      const chosen = await tools().pickFiles('image/png,image/jpeg,image/gif,image/webp,image/bmp', true);
      if (chosen.length) files = chosen.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      count.textContent = files.length ? `${files.length} ${files.length === 1 ? 'picture' : 'pictures'}` : 'No pictures yet';
    });
    const each = make(
      'select',
      {},
      [1, 2, 4, 6].map(number =>
        make('option', {
          value: String(number),
          text: number === 1 ? 'One picture' : `${number} pictures`
        })
      )
    );
    const title = make('input', {
      type: 'text',
      maxLength: 200,
      value: 'Photo album'
    });
    const words = make('input', { type: 'checkbox', checked: true });
    const box = dialog({
      title: 'Photo album',
      content: [
        make('div', { className: 'deck-album-pick' }, [pick, count]),
        make('label', {}, ['On each slide', each]),
        make('label', {}, ['Title of the album. Leave it empty for no title slide', title]),
        make('label', { className: 'deck-tick' }, [words, 'Write the name of each picture under it'])
      ],
      action: 'Make the slides',
      onAction: () => {
        if (!files.length) return 'Choose the pictures first.';
        if (files.length > 300) return 'Choose at most 300 pictures.';
        void makeAlbum(files, {
          each: Number(each.value),
          title: title.value.trim(),
          hasWords: words.checked
        });
        return undefined;
      }
    });
    box.classList.add('deck-words-dialog');
    pick.focus();
  }

  /* ---------- taking out the background ---------- */
  const MOST = 420;
  const loadPicture = data =>
    new Promise((resolve, reject) => {
      const picture = new Image();
      picture.onload = () => resolve(picture);
      picture.onerror = () => reject(new Error('This picture cannot be changed here.'));
      picture.src = data;
    });
  function paper(width, height) {
    const canvas = Object.assign(document.createElement('canvas'), {
      width,
      height
    });
    return {
      canvas,
      pen: canvas.getContext('2d', { willReadFrequently: true })
    };
  }
  async function cutoutDialog(item) {
    const { make, dialog } = frame();
    let picture;
    try {
      picture = await loadPicture(tools().pictureAt(item.picture));
    } catch (error) {
      say(error.message);
      return;
    }
    const scale = Math.min(1, MOST / Math.max(picture.naturalWidth, picture.naturalHeight));
    const [width, height] = [Math.max(8, Math.round(picture.naturalWidth * scale)), Math.max(8, Math.round(picture.naturalHeight * scale))];
    const small = paper(width, height);
    small.pen.drawImage(picture, 0, 0, width, height);
    const pixels = small.pen.getImageData(0, 0, width, height);
    const marks = new Uint8Array(width * height);
    let mask = null;
    let brush = cutout.KEEP;

    const shown = paper(width, height);
    shown.canvas.className = 'deck-cutout';
    shown.canvas.setAttribute('role', 'img');
    shown.canvas.setAttribute('aria-label', 'The picture without its background. Rub over it to keep or remove parts');
    const show = () => {
      const data = new ImageData(new Uint8ClampedArray(pixels.data), width, height);
      cutout.applyMask(data.data, width, height, mask, width, height);
      for (let place = 0; place < marks.length; place += 1) {
        if (!marks[place]) continue;
        const at = place * 4;
        const colour = marks[place] === cutout.KEEP ? [16, 124, 65] : [209, 52, 56];
        for (let part = 0; part < 3; part += 1) data.data[at + part] = data.data[at + part] * 0.5 + colour[part] * 0.5;
        data.data[at + 3] = Math.max(data.data[at + 3], 150);
      }
      shown.pen.putImageData(data, 0, 0);
    };
    const reach = make('input', { type: 'range', min: 1, max: 100, value: 28 });
    const find = () => {
      mask = cutout.findMask(pixels.data, width, height, {
        reach: Number(reach.value),
        marks
      });
      show();
    };
    reach.addEventListener('input', find);
    const rub = event => {
      const box = shown.canvas.getBoundingClientRect();
      const [cx, cy] = [((event.clientX - box.left) / box.width) * width, ((event.clientY - box.top) / box.height) * height];
      const size = Math.max(3, Math.min(width, height) * 0.025);
      for (let y = Math.max(0, Math.floor(cy - size)); y < Math.min(height, cy + size); y += 1)
        for (let x = Math.max(0, Math.floor(cx - size)); x < Math.min(width, cx + size); x += 1)
          if (Math.hypot(x - cx, y - cy) <= size) marks[y * width + x] = brush;
      show();
    };
    shown.canvas.addEventListener('pointerdown', event => {
      event.preventDefault();
      shown.canvas.setPointerCapture(event.pointerId);
      rub(event);
      const more = going => (going.getCoalescedEvents?.() || [going]).forEach(rub);
      shown.canvas.addEventListener('pointermove', more);
      shown.canvas.addEventListener(
        'pointerup',
        () => {
          shown.canvas.removeEventListener('pointermove', more);
          find();
        },
        { once: true }
      );
    });
    const brushes = [
      [cutout.KEEP, 'Keep what I rub'],
      [cutout.DROP, 'Remove what I rub']
    ].map(([value, caption]) => {
      const button = make('button', { type: 'button', text: caption });
      button.addEventListener('click', () => {
        brush = value;
        mark();
      });
      return { value, button };
    });
    const mark = () => brushes.forEach(({ value, button }) => button.setAttribute('aria-pressed', String(value === brush)));
    mark();
    const clean = make('button', { type: 'button', text: 'Start again' });
    clean.addEventListener('click', () => {
      marks.fill(0);
      reach.value = 28;
      find();
    });
    find();
    const made = dialog({
      title: 'Remove the background',
      content: [
        make('div', { className: 'deck-cutout-place' }, [shown.canvas]),
        make('label', {}, ['How much to remove', reach]),
        make('div', { className: 'deck-cutout-tools' }, [...brushes.map(({ button }) => button), clean]),
        make('small', {
          text: 'It works best when the background has other colours than the rest. Rub over a part to keep it or remove it.'
        })
      ],
      action: 'Remove it',
      onAction: () => {
        void finish();
        return undefined;
      }
    });
    made.classList.add('deck-words-dialog');
    async function finish() {
      try {
        const whole = paper(picture.naturalWidth, picture.naturalHeight);
        whole.pen.drawImage(picture, 0, 0);
        const data = whole.pen.getImageData(0, 0, whole.canvas.width, whole.canvas.height);
        cutout.applyMask(data.data, whole.canvas.width, whole.canvas.height, mask, width, height);
        whole.pen.putImageData(data, 0, 0);
        const id = await tools().keepData(whole.canvas.toDataURL('image/png'));
        updateSelectedSlideShape(item.id, { picture: id });
        renderToolbar();
        say('The background is gone. Press Undo to bring it back');
      } catch (error) {
        say(error.message);
      }
    }
  }

  const STYLES = `
html.bd-slides .deck-album-pick { display: flex; align-items: center; gap: 12px; }
html.bd-slides .bd-dialog .deck-album-pick button { margin: 0; }
html.bd-slides .deck-cutout-place { display: grid; place-items: center; padding: 8px; background: repeating-conic-gradient(#d9d9de 0 25%, #fff 0 50%) 0 0 / 18px 18px; border-radius: 6px; }
html.bd-slides .deck-cutout { display: block; max-width: 100%; max-height: 44vh; cursor: crosshair; touch-action: none; }
html.bd-slides .deck-cutout-tools { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0; }
html.bd-slides .bd-dialog .deck-cutout-tools button { margin: 0; }
html.bd-slides .bd-dialog .deck-cutout-tools button[aria-pressed='true'] { border-color: var(--bd-accent2); box-shadow: inset 0 0 0 1px var(--bd-accent2); }`;
  if (typeof CSSStyleSheet === 'function') {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }

  window.BrightdeskDeckPicturesWindow = Object.freeze({
    albumDialog,
    makeAlbum,
    cutoutDialog,
    placesFor
  });
})();

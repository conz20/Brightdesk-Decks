// Slide Zoom: small pictures of other slides. In the show a click goes into the slide, and then back out.
/* global activeDoc, persist, renderSlides, selectSlideShape, slideObjectsService, slideService */
(() => {
  'use strict';

  const WIDTH = 800;
  const HEIGHT = 450;
  const frame = () => window.BrightdeskFrame;
  const tools = () => window.BrightdeskDeckTools;
  const isZoom = item => Boolean(item?.link?.zoom);
  let chooseLayout = null;

  async function smaller(bytes) {
    const picture = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const paper = Object.assign(document.createElement('canvas'), {
      width: WIDTH,
      height: HEIGHT
    });
    const pen = paper.getContext('2d');
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(picture, 0, 0, WIDTH, HEIGHT);
    picture.close();
    return paper.toDataURL('image/jpeg', 0.9);
  }
  // Draws the slides with these names. Answers with a picture for each of them.
  async function drawSlides(ids) {
    const all = await window.BrightdeskDecksHandouts.drawSlides(chooseLayout);
    const made = new Map();
    for (const id of new Set(ids)) {
      const index = activeDoc().slides.findIndex(slide => slide.id === id);
      if (index >= 0 && all[index]) made.set(id, await tools().keepData(await smaller(all[index])));
    }
    return made;
  }

  // Up to three next to each other, with room around them.
  function placesFor(count, hasTitle) {
    const across = Math.min(count, count === 4 ? 2 : 3);
    const down = Math.ceil(count / across);
    const top = hasTitle ? 170 : 60;
    const gap = 36;
    const width = Math.min((1280 - 120 - gap * (across - 1)) / across, ((660 - top - gap * (down - 1)) / down) * (16 / 9), 460);
    const height = (width * 9) / 16;
    return Array.from({ length: count }, (_, index) => {
      const row = Math.floor(index / across);
      const inRow = Math.min(across, count - row * across);
      return {
        x: Math.round((1280 - inRow * width - (inRow - 1) * gap) / 2 + (index % across) * (width + gap)),
        y: Math.round(top + (660 - top - down * height - (down - 1) * gap) / 2 + row * (height + gap)),
        width: Math.round(width),
        height: Math.round(height)
      };
    });
  }

  async function insert(ids, { back, isNew }) {
    const doc = activeDoc();
    try {
      const pictures = await drawSlides(ids);
      let slide = doc.slides[doc.current];
      if (isNew) {
        slide = slideService.createSlide({ title: 'Contents' });
        slideService.setSlideLayout(slide, 'title-only');
        doc.slides.splice(doc.current + 1, 0, slide);
        doc.current += 1;
      }
      const places = placesFor(ids.length, Boolean(slide.title?.trim()) || isNew);
      let last = null;
      ids.forEach((id, index) => {
        const target = doc.slides.find(one => one.id === id);
        last = slideObjectsService.createSlideObject(slide, 'picture', {
          ...places[index],
          picture: pictures.get(id),
          shadow: window.BrightdeskSlideLooks.SHADOWS[0][1],
          label: `Slide Zoom: ${target.title?.split('\n')[0].slice(0, 120) || 'Untitled slide'}`,
          link: {
            to: 'slide',
            slide: id,
            zoom: true,
            ...(back ? { back: true } : {})
          }
        });
      });
      persist();
      renderSlides();
      if (last) selectSlideShape(last.id);
      frame().showMessage(ids.length === 1 ? 'Slide Zoom added. Click it in the show to go in' : `${ids.length} slides added. Click one in the show to go in`);
    } catch (error) {
      console.error('The Slide Zoom could not be made.', error);
      frame().showMessage(error.message || 'The Slide Zoom could not be made. Please try again.');
    }
  }
  function insertDialog() {
    const { make, dialog } = frame();
    const doc = activeDoc();
    const here = doc.slides[doc.current];
    const ticks = doc.slides.map((slide, index) => {
      const box = make('input', { type: 'checkbox', value: slide.id });
      return {
        box,
        label: make('label', { className: 'deck-tick' }, [box, `${index + 1}. ${slide.title?.split('\n')[0] || 'Untitled slide'}`]),
        slide
      };
    });
    const back = make('input', { type: 'checkbox', checked: true });
    const isNew = make('input', { type: 'checkbox' });
    const list = make(
      'div',
      { className: 'deck-zoom-slides' },
      ticks.filter(({ slide }) => slide !== here).map(({ label }) => label)
    );
    list.setAttribute('role', 'group');
    list.setAttribute('aria-label', 'Slides');
    if (doc.slides.length < 2) {
      frame().showMessage('Make a second slide first, so there is one to go into.');
      return;
    }
    dialog({
      title: 'Slide Zoom',
      content: [
        make('p', {
          text: 'Puts small pictures of other slides here. In the show, a click goes into the slide.'
        }),
        list,
        make('label', { className: 'deck-tick' }, [back, 'Come back here after that slide']),
        make('label', { className: 'deck-tick' }, [isNew, 'Put them on a new slide, as a list of contents'])
      ],
      action: 'Insert',
      onAction: () => {
        const ids = ticks.filter(({ box }) => box.checked).map(({ slide }) => slide.id);
        if (!ids.length) return 'Choose at least one slide.';
        if (ids.length > 12) return 'Choose at most 12 slides.';
        void insert(ids, { back: back.checked, isNew: isNew.checked });
        return undefined;
      }
    });
  }

  // The small pictures are drawn again, so they look like the slides do now.
  async function refresh({ isQuiet = false } = {}) {
    const items = activeDoc().slides.flatMap(slide => (slide.objects || []).filter(isZoom).map(item => ({ slide, item })));
    if (!items.length) return;
    try {
      const pictures = await drawSlides(items.map(({ item }) => item.link.slide));
      let hasChanged = false;
      for (const { slide, item } of items) {
        const picture = pictures.get(item.link.slide);
        if (!picture || tools().pictureAt(picture) === tools().pictureAt(item.picture)) continue;
        slideObjectsService.updateSlideObject(slide, item.id, { picture });
        hasChanged = true;
      }
      if (hasChanged) {
        persist();
        renderSlides();
      }
      if (!isQuiet) frame().showMessage('The small pictures look like their slides again');
    } catch (error) {
      console.warn('The small pictures of the slides could not be drawn again.', error);
    }
  }

  function addInsertTool(place) {
    frame().large(place, 'slideZoom', 'Slide Zoom', insertDialog, {
      hint: 'Small pictures of other slides that you can go into during the show'
    });
  }
  // On the Shape Format tab while a Slide Zoom is chosen.
  function addTools(toolbar, item) {
    if (!isZoom(item)) return;
    const place = frame().group(toolbar, 'Slide Zoom');
    frame().large(place, 'refresh', 'Draw again', () => void refresh(), {
      hint: 'Makes the small picture look like its slide again'
    });
    frame().large(
      place,
      'undo',
      'Come back',
      () => {
        const { back: isBack, ...link } = item.link;
        slideObjectsService.updateSlideObject(activeDoc().slides[activeDoc().current], item.id, { link: isBack ? link : { ...link, back: true } });
        persist();
        window.renderToolbar();
      },
      {
        pressed: Boolean(item.link.back),
        hint: 'Come back to this slide after the other one'
      }
    );
  }

  window.BrightdeskDeckZoom = Object.freeze({
    begin(options) {
      ({ chooseLayout } = options);
    },
    insertDialog,
    refresh,
    addInsertTool,
    addTools,
    has: () => activeDoc().slides.some(slide => slide.objects?.some(isZoom)),
    placesFor
  });
})();

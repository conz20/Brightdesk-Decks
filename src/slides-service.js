// Keeps this script's names out of the scope that all page scripts share.
(() => {
  'use strict';

  const MAX_SLIDES = 2000;
  const MAX_SPEAKER_NOTES_BYTES = 1024 * 1024;
  const MODEL_VERSION = 5;
  const slideObjectsService = typeof module === 'object' && module?.exports ? require('./slide-objects-service') : window.BrightdeskSlideObjectsService;
  const slideTextStyle = typeof module === 'object' && module?.exports ? require('./slide-text-style') : window.BrightdeskSlideTextStyle;
  const isNodeModule = typeof module === 'object' && module?.exports;
  const slideMotion = isNodeModule ? require('./slide-motion') : window.BrightdeskSlideMotion;
  const slideMaster = isNodeModule ? require('./slide-master') : window.BrightdeskSlideMaster;
  const showTiming = isNodeModule ? require('./show-timing') : window.BrightdeskShowTiming;
  const slideComments = isNodeModule ? require('./slide-comments') : window.BrightdeskSlideComments;
  const slidePlaces = isNodeModule ? require('./slide-places') : window.BrightdeskSlidePlaces;
  const slideSections = isNodeModule ? require('./slide-sections') : window.BrightdeskSlideSections;
  if (!slideTextStyle) throw new Error('Brightdesk slide text style service was not loaded.');
  if (!slideObjectsService) throw new Error('Brightdesk slide object service was not loaded.');
  const DEFAULT_SLIDE_LAYOUT = 'title-and-content';
  const SLIDE_LAYOUTS = Object.freeze(['title-slide', 'title-and-content', 'section-header', 'title-only', 'blank']);
  const CONTENT_PLACES = {
    title: { x: 0.8, y: 1.1, w: 11.733, h: 1.2, fontSize: 30, align: 'left', valign: 'mid' },
    body: { x: 0.8, y: 2.65, w: 11.733, h: 3.7, fontSize: 20, align: 'left', valign: 'top' }
  };
  const left = part => Object.freeze({ ...CONTENT_PLACES[part], hidden: true });
  const SLIDE_LAYOUT_DEFINITIONS = Object.freeze({
    'title-slide': Object.freeze({
      title: Object.freeze({ x: 0.8, y: 1.55, w: 11.733, h: 1.2, fontSize: 40, align: 'center', valign: 'mid' }),
      body: Object.freeze({ x: 1.3, y: 3.2, w: 10.733, h: 1.65, fontSize: 24, align: 'center', valign: 'mid' })
    }),
    'title-and-content': Object.freeze({
      title: Object.freeze({ x: 0.8, y: 1.1, w: 11.733, h: 1.2, fontSize: 30, align: 'left', valign: 'mid' }),
      body: Object.freeze({ x: 0.8, y: 2.65, w: 11.733, h: 3.7, fontSize: 20, align: 'left', valign: 'top' })
    }),
    'section-header': Object.freeze({
      title: Object.freeze({ x: 0.8, y: 2.3, w: 11.733, h: 1.15, fontSize: 38, align: 'left', valign: 'mid' }),
      body: Object.freeze({ x: 0.8, y: 3.85, w: 11.733, h: 2.1, fontSize: 20, align: 'left', valign: 'top' })
    }),
    // The words stay with the slide, and come back with another layout.
    'title-only': Object.freeze({ title: Object.freeze({ ...CONTENT_PLACES.title, y: 0.45 }), body: left('body') }),
    blank: Object.freeze({ title: left('title'), body: left('body') })
  });
  const SLIDE_ID_PATTERN = /^slide-[a-z0-9][a-z0-9_-]{7,95}$/i;

  let fallbackIdCounter = 0;

  function isPlainObject(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const prototype = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
  }

  function createSlideId() {
    const cryptoApi = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
    if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
      return `slide-${cryptoApi.randomUUID()}`;
    }

    fallbackIdCounter += 1;
    const timestamp = Date.now().toString(36);
    const counter = fallbackIdCounter.toString(36).padStart(8, '0');
    const random = Math.random().toString(36).slice(2, 12).padEnd(8, '0');
    return `slide-${timestamp}-${counter}-${random}`;
  }

  function nextUniqueId(createId, usedIds) {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const id = createId();
      if (typeof id === 'string' && SLIDE_ID_PATTERN.test(id) && !usedIds.has(id)) {
        usedIds.add(id);
        return id;
      }
    }
    throw new Error('A unique Brightdesk slide identity could not be created.');
  }

  function validateSlide(slide) {
    if (
      !isPlainObject(slide) ||
      (slide.title !== undefined && typeof slide.title !== 'string') ||
      (slide.body !== undefined && typeof slide.body !== 'string')
    ) {
      throw new Error('The Brightdesk Decks presentation contains an invalid slide.');
    }
    if (slide.layout !== undefined && !SLIDE_LAYOUTS.includes(slide.layout)) {
      throw new Error('The Brightdesk slide contains an unsupported slide layout.');
    }
    if (slide.notes !== undefined && typeof slide.notes !== 'string') {
      throw new Error('The Brightdesk slide contains invalid speaker notes.');
    }
    // Words of the title or text with looks of their own are checked as those of a text box.
    slideTextStyle.checkRuns(slide, getSlideLayoutDefinition(slide.layout ?? DEFAULT_SLIDE_LAYOUT));
    slideTextStyle.validateTextStyle(slide.textStyle);
    slideMotion.checkTransition(slide.transition);
    showTiming.check(slide);
    slidePlaces?.check(slide);
    slideComments?.check(slide.comments);
  }

  function createSlide(input = {}, options = {}) {
    if (!isPlainObject(input)) throw new Error('A new slide must be a plain object.');
    validateSlide(input);
    const createId = typeof options.createId === 'function' ? options.createId : createSlideId;
    const slide = {
      ...input,
      title: input.title === undefined ? 'Untitled slide' : input.title,
      body: input.body === undefined ? '' : input.body,
      notes: input.notes === undefined ? '' : input.notes,
      layout: input.layout === undefined ? DEFAULT_SLIDE_LAYOUT : input.layout,
      objects: input.objects === undefined ? [] : input.objects,
      id: nextUniqueId(createId, new Set())
    };
    slideObjectsService.normalizeSlideObjects(slide, options.objectOptions || {});
    return slide;
  }

  function duplicateSlide(slide, options = {}) {
    validateSlide(slide);
    let copy;
    try {
      copy = JSON.parse(JSON.stringify(slide));
    } catch {
      throw new Error('The Brightdesk slide cannot be duplicated safely.');
    }
    return createSlide(copy, options);
  }

  /**
   * Migrate a legacy slide document in place to the current stable-ID model.
   * Returns true when a migration or repair changed the document.
   */
  function normalizePresentation(presentation, options = {}) {
    if (!isPlainObject(presentation)) {
      throw new Error('The Brightdesk Decks presentation is not a valid object.');
    }

    if (presentation.modelVersion !== undefined && (!Number.isInteger(presentation.modelVersion) || presentation.modelVersion < 1)) {
      throw new Error('The Brightdesk Decks presentation has an invalid model version.');
    }
    if (presentation.modelVersion > MODEL_VERSION) {
      throw new Error('This presentation was created with a newer presentation model.');
    }
    if (presentation.slides !== undefined && !Array.isArray(presentation.slides)) {
      throw new Error('The Brightdesk Decks presentation has an invalid slide collection.');
    }

    slideMaster.check(presentation.master);
    slideSections?.check(presentation);
    const createId = typeof options.createId === 'function' ? options.createId : createSlideId;
    let changed = false;

    if (presentation.modelVersion !== MODEL_VERSION) {
      presentation.modelVersion = MODEL_VERSION;
      changed = true;
    }

    if (!Array.isArray(presentation.slides)) {
      presentation.slides = [];
      changed = true;
    }
    if (presentation.slides.length > MAX_SLIDES) {
      throw new Error('The Brightdesk Decks presentation exceeds the 2,000-slide limit.');
    }
    if (presentation.slides.length === 0) {
      presentation.slides.push(createSlide({ title: 'Untitled slide', body: '' }, { createId }));
      changed = true;
    }

    const usedIds = new Set();
    for (const slide of presentation.slides) {
      validateSlide(slide);
      if (slideObjectsService.normalizeSlideObjects(slide, options.objectOptions || {})) changed = true;
      if (slide.layout === undefined) {
        slide.layout = DEFAULT_SLIDE_LAYOUT;
        changed = true;
      }
      if (slide.notes === undefined) {
        slide.notes = '';
        changed = true;
      }
      if (typeof slide.id === 'string' && SLIDE_ID_PATTERN.test(slide.id) && !usedIds.has(slide.id)) {
        usedIds.add(slide.id);
        continue;
      }

      slide.id = nextUniqueId(createId, usedIds);
      changed = true;
    }

    slideSections?.tidy(presentation);

    if (presentation.current === undefined) {
      presentation.current = 0;
      changed = true;
    } else if (!Number.isInteger(presentation.current) || presentation.current < 0 || presentation.current >= presentation.slides.length) {
      if (options.strictSelection === true) {
        throw new Error('The Brightdesk Decks presentation has an invalid selected slide.');
      }
      presentation.current = 0;
      changed = true;
    }

    return changed;
  }

  function setSlideLayout(slide, layout) {
    if (!SLIDE_LAYOUTS.includes(layout)) {
      throw new Error('The requested unsupported slide layout was selected.');
    }
    if (!isPlainObject(slide)) throw new Error('The Brightdesk slide is invalid.');
    slide.layout = layout;
    return layout;
  }

  function getSlideLayoutDefinition(layout = DEFAULT_SLIDE_LAYOUT) {
    if (!SLIDE_LAYOUTS.includes(layout)) {
      throw new Error('The requested unsupported slide layout was selected.');
    }
    return SLIDE_LAYOUT_DEFINITIONS[layout];
  }

  // The layout of this very slide, with the places its title and text have of their own.
  function getLayoutOf(slide) {
    const layout = getSlideLayoutDefinition(slide.layout);
    return slidePlaces ? slidePlaces.layoutFor(slide, layout) : layout;
  }

  function assertSlideIndex(slides, index) {
    if (!Array.isArray(slides) || !Number.isInteger(index) || index < 0 || index >= slides.length) {
      throw new Error('The slide index is outside the slide collection.');
    }
  }

  function moveSlide(slides, fromIndex, toIndex) {
    assertSlideIndex(slides, fromIndex);
    assertSlideIndex(slides, toIndex);
    const reordered = slides.slice();
    const [slide] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, slide);
    return reordered;
  }

  function deleteSlide(slides, index) {
    assertSlideIndex(slides, index);
    if (slides.length <= 1) {
      throw new Error('A Brightdesk presentation must contain at least one slide.');
    }
    return slides.filter((slide, slideIndex) => slideIndex !== index);
  }

  function speakerNotesByteLength(slides) {
    if (!Array.isArray(slides)) throw new Error('The slide collection is invalid.');
    const encoder = new TextEncoder();
    let totalBytes = 0;
    for (const slide of slides) {
      const notes = slide?.notes === undefined ? '' : slide.notes;
      if (typeof notes !== 'string') throw new Error('The Brightdesk slide contains invalid speaker notes.');
      totalBytes += encoder.encode(notes).length;
    }
    return totalBytes;
  }

  const api = Object.freeze({
    MAX_SLIDES,
    MAX_SPEAKER_NOTES_BYTES,
    MODEL_VERSION,
    DEFAULT_SLIDE_LAYOUT,
    SLIDE_LAYOUTS,
    SLIDE_ID_PATTERN,
    createSlideId,
    createSlide,
    duplicateSlide,
    setSlideLayout,
    getSlideLayoutDefinition,
    getLayoutOf,
    normalizePresentation,
    moveSlide,
    deleteSlide,
    speakerNotesByteLength
  });

  if (typeof module === 'object' && module && module.exports) {
    module.exports = api;
  }
  if (typeof window !== 'undefined') {
    window.BrightdeskSlidesService = api;
  }
})();

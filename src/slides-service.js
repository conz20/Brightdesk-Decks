'use strict';

const MAX_SLIDES = 2000;
const MAX_SPEAKER_NOTES_BYTES = 1024 * 1024;
const MODEL_VERSION = 1;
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
  if (!isPlainObject(slide)
    || (slide.title !== undefined && typeof slide.title !== 'string')
    || (slide.body !== undefined && typeof slide.body !== 'string')) {
    throw new Error('The Brightdesk Decks presentation contains an invalid slide.');
  }
  if (slide.notes !== undefined && typeof slide.notes !== 'string') {
    throw new Error('The Brightdesk slide contains invalid speaker notes.');
  }
}

function createSlide(input = {}, options = {}) {
  if (!isPlainObject(input)) throw new Error('A new slide must be a plain object.');
  validateSlide(input);
  const createId = typeof options.createId === 'function' ? options.createId : createSlideId;
  return {
    ...input,
    title: input.title === undefined ? 'Untitled slide' : input.title,
    body: input.body === undefined ? '' : input.body,
    notes: input.notes === undefined ? '' : input.notes,
    id: nextUniqueId(createId, new Set())
  };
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

  if (presentation.modelVersion !== undefined
    && (!Number.isInteger(presentation.modelVersion) || presentation.modelVersion < 1)) {
    throw new Error('The Brightdesk Decks presentation has an invalid model version.');
  }
  if (presentation.modelVersion > MODEL_VERSION) {
    throw new Error('This presentation was created with a newer presentation model.');
  }
  if (presentation.slides !== undefined && !Array.isArray(presentation.slides)) {
    throw new Error('The Brightdesk Decks presentation has an invalid slide collection.');
  }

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

  if (presentation.current === undefined) {
    presentation.current = 0;
    changed = true;
  } else if (!Number.isInteger(presentation.current)
    || presentation.current < 0
    || presentation.current >= presentation.slides.length) {
    if (options.strictSelection === true) {
      throw new Error('The Brightdesk Decks presentation has an invalid selected slide.');
    }
    presentation.current = 0;
    changed = true;
  }

  return changed;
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
  SLIDE_ID_PATTERN,
  createSlideId,
  createSlide,
  duplicateSlide,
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

'use strict';

const MAX_PRESENTATION_SLIDES = 2000;
const MAX_PRESENTATION_NOTES_BYTES = 1024 * 1024;
const THEMES = new Set(['lavender', 'midnight', 'paper']);
const LANGUAGES = new Set(['en-AU', 'de-DE', 'es-ES', 'fr-FR']);
const FONT_NAME_PATTERN = /^[a-z0-9 _,'"-]{1,80}$/i;
const SLIDE_LAYOUTS = new Set(['title-slide', 'title-and-content', 'section-header']);
const DEFAULT_SLIDE_LAYOUT = 'title-and-content';

function isPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function preparePresentation(payload) {
  if (!isPlainObject(payload)) {
    throw new Error('The presentation start request is invalid.');
  }
  if (!Array.isArray(payload.slides)) {
    throw new Error('The presentation has an invalid slide collection.');
  }
  if (!payload.slides.length) {
    throw new Error('A presentation must contain at least one slide.');
  }
  if (payload.slides.length > MAX_PRESENTATION_SLIDES) {
    throw new Error('The presentation exceeds the 2,000-slide limit.');
  }

  const slides = [];
  let notesBytes = 0;
  for (const slide of payload.slides) {
    if (!isPlainObject(slide)
      || (slide.title !== undefined && typeof slide.title !== 'string')
      || (slide.body !== undefined && typeof slide.body !== 'string')
      || (slide.notes !== undefined && typeof slide.notes !== 'string')
      || (slide.id !== undefined && typeof slide.id !== 'string')
      || (slide.fontFamily !== undefined && typeof slide.fontFamily !== 'string')
      || (slide.layout !== undefined && !SLIDE_LAYOUTS.has(slide.layout))) {
      throw new Error('The presentation contains an invalid slide.');
    }

    const notes = slide.notes || '';
    notesBytes += Buffer.byteLength(notes, 'utf8');
    if (notesBytes > MAX_PRESENTATION_NOTES_BYTES) {
      throw new Error('The presentation speaker notes exceed the 1 MB total limit.');
    }

    const fontFamily = typeof slide.fontFamily === 'string'
      && FONT_NAME_PATTERN.test(slide.fontFamily)
      ? slide.fontFamily
      : '';
    slides.push({
      id: typeof slide.id === 'string' ? slide.id.slice(0, 100) : '',
      title: slide.title || '',
      body: slide.body || '',
      layout: slide.layout || DEFAULT_SLIDE_LAYOUT,
      notes,
      fontFamily
    });
  }

  const current = payload.current === undefined ? 0 : payload.current;
  if (!Number.isInteger(current) || current < 0 || current >= slides.length) {
    throw new Error('The presentation has an invalid selected slide.');
  }

  return {
    title: typeof payload.title === 'string' ? payload.title.slice(0, 1000) : 'Untitled presentation',
    current,
    theme: THEMES.has(payload.theme) ? payload.theme : 'lavender',
    language: LANGUAGES.has(payload.language) ? payload.language : 'en-AU',
    slides
  };
}

function prepareAudiencePresentation(snapshot) {
  if (!isPlainObject(snapshot) || !Array.isArray(snapshot.slides)) {
    throw new Error('The audience presentation snapshot is invalid.');
  }
  return {
    current: snapshot.current,
    theme: snapshot.theme,
    slides: snapshot.slides.map(slide => ({
      title: slide.title || '',
      body: slide.body || '',
      layout: SLIDE_LAYOUTS.has(slide.layout) ? slide.layout : DEFAULT_SLIDE_LAYOUT,
      fontFamily: slide.fontFamily || ''
    }))
  };
}

function applyPresentationControl(current, slideCount, control) {
  if (!Number.isInteger(slideCount) || slideCount < 1) {
    throw new Error('The presentation has no slides.');
  }
  if (!Number.isInteger(current) || current < 0 || current >= slideCount) {
    throw new Error('The current slide is outside the presentation.');
  }
  if (!isPlainObject(control) || typeof control.action !== 'string') {
    throw new Error('The presentation control is invalid.');
  }

  if (control.action === 'next') return Math.min(slideCount - 1, current + 1);
  if (control.action === 'previous') return Math.max(0, current - 1);
  if (control.action === 'goTo') {
    if (!Number.isInteger(control.index) || control.index < 0 || control.index >= slideCount) {
      throw new Error('The requested slide is outside the presentation.');
    }
    return control.index;
  }
  throw new Error('unsupported presentation control.');
}

module.exports = {
  MAX_PRESENTATION_SLIDES,
  MAX_PRESENTATION_NOTES_BYTES,
  preparePresentation,
  prepareAudiencePresentation,
  applyPresentationControl
};

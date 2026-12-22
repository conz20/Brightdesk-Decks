'use strict';

const MAX_PRESENTATION_SLIDES = 2000;
const MAX_PRESENTATION_NOTES_BYTES = 1024 * 1024;
const THEMES = new Set(['lavender', 'midnight', 'paper']);
const LANGUAGES = new Set(['en-AU', 'de-DE', 'es-ES', 'fr-FR']);
const FONT_NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} .&+_-]{0,79}$/u;
const SLIDE_LAYOUTS = new Set(require('./slides-service').SLIDE_LAYOUTS);
const content = require('./slide-content');
const looks = require('./slide-looks');
const motion = require('./slide-motion');
const showTiming = require('./show-timing');
const slidePlaces = require('./slide-places');
const { readSetup } = require('./show-path');
const master = require('./slide-master');
const DEFAULT_SLIDE_LAYOUT = 'title-and-content';
const slideObjectsService = require('./slide-objects-service');
const { validateTextStyle, checkRuns } = require('./slide-text-style');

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
    if (
      !isPlainObject(slide) ||
      (slide.title !== undefined && typeof slide.title !== 'string') ||
      (slide.body !== undefined && typeof slide.body !== 'string') ||
      (slide.notes !== undefined && typeof slide.notes !== 'string') ||
      (slide.id !== undefined && typeof slide.id !== 'string') ||
      (slide.fontFamily !== undefined && typeof slide.fontFamily !== 'string') ||
      (slide.layout !== undefined && !SLIDE_LAYOUTS.has(slide.layout))
    ) {
      throw new Error('The presentation contains an invalid slide.');
    }

    try {
      checkRuns(slide);
      validateTextStyle(slide.textStyle);
      motion.checkTransition(slide.transition);
      showTiming.check(slide);
      slidePlaces.check(slide);
    } catch {
      throw new Error('The presentation contains an invalid slide.');
    }

    const notes = slide.notes || '';
    notesBytes += Buffer.byteLength(notes, 'utf8');
    if (notesBytes > MAX_PRESENTATION_NOTES_BYTES) {
      throw new Error('The presentation speaker notes exceed the 1 MB total limit.');
    }

    const objects = slide.objects === undefined ? [] : slide.objects;
    if (!Array.isArray(objects) || objects.length > slideObjectsService.MAX_SLIDE_OBJECTS) {
      throw new Error('The presentation contains an invalid slide.');
    }
    const safeObjects = objects.map(shape => {
      try {
        slideObjectsService.validateSlideObject(shape);
      } catch {
        throw new Error('The presentation contains an invalid slide.');
      }
      return { ...shape, rotation: shape.rotation === undefined ? 0 : shape.rotation };
    });

    const fontFamily = typeof slide.fontFamily === 'string' && FONT_NAME_PATTERN.test(slide.fontFamily) ? slide.fontFamily : '';
    slides.push({
      id: typeof slide.id === 'string' ? slide.id.slice(0, 100) : '',
      title: slide.title || '',
      body: slide.body || '',
      layout: slide.layout || DEFAULT_SLIDE_LAYOUT,
      objects: safeObjects,
      notes,
      fontFamily,
      ...(slide.transition ? { transition: slide.transition } : {}),
      ...(slide.timing ? { timing: slide.timing } : {}),
      ...(slide.voice ? { voice: slide.voice } : {}),
      ...(slide.places ? { places: slide.places } : {}),
      ...(slide.backdrop ? { backdrop: slide.backdrop } : {}),
      ...(slide.textStyle ? { textStyle: slide.textStyle } : {})
    });
  }

  const current = payload.current === undefined ? 0 : payload.current;
  if (!Number.isInteger(current) || current < 0 || current >= slides.length) {
    throw new Error('The presentation has an invalid selected slide.');
  }

  master.check(payload.master);
  const setup = readSetup(payload.setup);
  return {
    title: typeof payload.title === 'string' ? payload.title.slice(0, 1000) : 'Untitled presentation',
    current,
    step: 0,
    ...(payload.master ? { master: payload.master } : {}),
    ...(Object.keys(setup).length ? { setup } : {}),
    theme: THEMES.has(payload.theme) ? payload.theme : 'lavender',
    language: LANGUAGES.has(payload.language) ? payload.language : 'en-AU',
    slides,
    ...(payload.pictures ? { pictures: content.checkPictures(payload.pictures) } : {})
  };
}

function prepareAudiencePresentation(snapshot) {
  if (!isPlainObject(snapshot) || !Array.isArray(snapshot.slides)) {
    throw new Error('The audience presentation snapshot is invalid.');
  }
  // Morph needs to know which things are the same on two slides. They get plain numbers instead of their names.
  const numbers = new Map();
  const hasMorph = snapshot.slides.some(slide => slide.transition?.kind === 'morph');
  const extra = shape => {
    if (hasMorph && !numbers.has(shape.id)) numbers.set(shape.id, numbers.size + 1);
    return {
      ...(shape.animate ? { animate: shape.animate } : {}),
      ...(shape.acts ? { acts: shape.acts } : {}),
      ...(shape.link ? { link: true } : {}),
      ...(shape.hidden ? { hidden: true } : {}),
      ...(hasMorph ? { key: numbers.get(shape.id) } : {})
    };
  };
  return {
    ...(snapshot.step ? { step: snapshot.step } : {}),
    ...(snapshot.zoom ? { zoom: snapshot.zoom } : {}),
    ...(snapshot.setup?.reading ? { reading: true } : {}),
    ...(snapshot.master ? { master: snapshot.master } : {}),
    current: snapshot.current,
    theme: snapshot.theme,
    ...(snapshot.pictures ? { pictures: snapshot.pictures } : {}),
    slides: snapshot.slides.map(slide => ({
      title: slide.title || '',
      body: slide.body || '',
      layout: SLIDE_LAYOUTS.has(slide.layout) ? slide.layout : DEFAULT_SLIDE_LAYOUT,
      objects: Array.isArray(slide.objects)
        ? slide.objects.slice(0, slideObjectsService.MAX_SLIDE_OBJECTS).map(shape => {
            if (shape.type === 'connector') {
              return {
                type: 'connector',
                startX: shape.startX,
                startY: shape.startY,
                endX: shape.endX,
                endY: shape.endY,
                stroke: shape.stroke,
                strokeWidth: shape.strokeWidth,
                ...(shape.endArrow === undefined ? {} : { endArrow: shape.endArrow }),
                ...(shape.startArrow === undefined ? {} : { startArrow: shape.startArrow }),
                ...(shape.kind === undefined ? {} : { kind: shape.kind }),
                ...(shape.from ? { from: { side: shape.from.side } } : {}),
                ...(shape.to ? { to: { side: shape.to.side } } : {}),
                ...extra(shape)
              };
            }
            if (content.isContent(shape.type)) {
              const { id: _id, label: _label, groupId: _groupId, locked: _locked, ...shown } = shape;
              return { ...shown, ...extra(shape) };
            }
            const safeShape = {
              type: shape.type,
              x: shape.x,
              y: shape.y,
              width: shape.width,
              height: shape.height,
              fill: shape.fill,
              stroke: shape.stroke,
              strokeWidth: shape.strokeWidth,
              rotation: shape.rotation === undefined ? 0 : shape.rotation
            };
            for (const key of ['sides', 'points', 'depth', 'cornerRadius', ...looks.FIELDS]) {
              if (shape[key] !== undefined) safeShape[key] = shape[key];
            }
            return { ...safeShape, ...extra(shape) };
          })
        : [],
      fontFamily: slide.fontFamily || '',
      ...(slide.transition ? { transition: slide.transition } : {}),
      ...(slide.timing ? { timing: slide.timing } : {}),
      ...(slide.voice ? { voice: slide.voice } : {}),
      ...(slide.places ? { places: slide.places } : {}),
      ...(slide.backdrop ? { backdrop: slide.backdrop } : {}),
      ...(slide.textStyle ? { textStyle: slide.textStyle } : {})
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

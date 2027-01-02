'use strict';
(function expose(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root) root.BrightdeskDeckCraftAdapter = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function createAdapter() {
  const MAX_SLIDES = 2000, MAX_TEXT_BYTES = 10 * 1024 * 1024, MAX_MODEL_BYTES = 50 * 1024 * 1024;
  const slidesService = typeof module === 'object' && module?.exports ? require('./slides-service') : (typeof window !== 'undefined' ? window.BrightdeskSlidesService : null);
  const byteLength = value => typeof Buffer !== 'undefined' ? Buffer.byteLength(value, 'utf8') : new TextEncoder().encode(value).length;
  const isPlainObject = value => { if (!value || typeof value !== 'object' || Array.isArray(value)) return false; const prototype = Object.getPrototypeOf(value); return prototype === Object.prototype || prototype === null; };
  const cloneJson = value => JSON.parse(JSON.stringify(value));
  function textValue(value, fallback, label) { if (value === undefined || value === null) return fallback; if (typeof value !== 'string' || byteLength(value) > MAX_TEXT_BYTES) throw new Error('DeckCraft returned invalid or oversized ' + label + '.'); return value; }
  function slideProjection(slide) {
    if (!isPlainObject(slide)) throw new Error('The Brightdesk slide snapshot contains an invalid slide.');
    return { id: typeof slide.id === 'string' ? slide.id : '', title: typeof slide.title === 'string' ? slide.title : '', body: typeof slide.body === 'string' ? slide.body : '', notes: typeof slide.notes === 'string' ? slide.notes : '', layout: typeof slide.layout === 'string' ? slide.layout : 'title-and-content', objects: Array.isArray(slide.objects) ? slide.objects : [], ...(slide.textStyle ? { textStyle: slide.textStyle } : {}), ...(slide.fontFamily ? { fontFamily: slide.fontFamily } : {}), ...(slide.transition ? { transition: slide.transition } : {}) };
  }
  // The slide master and theme count as changes too, because they hold the font and colours of every slide.
  function createNativeSourceSnapshot(slides, { master, theme } = {}) { if (!Array.isArray(slides) || slides.length > MAX_SLIDES) throw new Error('The Brightdesk native source snapshot has an invalid slide collection.'); return JSON.stringify({ version: 1, slides: slides.map(slideProjection), ...(master ? { master } : {}), ...(theme && theme !== 'paper' ? { theme } : {}) }); }
  function mapNativeSlideSummaries(nativeSummaries, fallbackSlides = []) {
    if (!Array.isArray(nativeSummaries) || nativeSummaries.length > MAX_SLIDES) throw new Error('DeckCraft returned an invalid slide summary collection.');
    if (!Array.isArray(fallbackSlides) || fallbackSlides.length > MAX_SLIDES) throw new Error('The Brightdesk fallback slide collection is invalid.');
    if (nativeSummaries.length !== fallbackSlides.length) throw new Error('DeckCraft and the Brightdesk compatibility importer reported different slide counts.');
    if (!slidesService) throw new Error('The Brightdesk slide service was not loaded.');
    const count = nativeSummaries.length || fallbackSlides.length, slides = [];
    for (let index = 0; index < count; index += 1) {
      const summary = nativeSummaries[index] || {}, fallback = isPlainObject(fallbackSlides[index]) ? cloneJson(fallbackSlides[index]) : {};
      const mapped = { ...fallback, title: textValue(summary.title, fallback.title || ('Slide ' + (index + 1)), 'slide title'), body: textValue(summary.body, fallback.body || '', 'slide body'), notes: textValue(summary.notes, fallback.notes || '', 'speaker notes'), layout: typeof fallback.layout === 'string' ? fallback.layout : slidesService.DEFAULT_SLIDE_LAYOUT, objects: Array.isArray(fallback.objects) ? fallback.objects : [] };
      delete mapped.__deckcraftModelJson; delete mapped.__deckcraftSourceSnapshot; slides.push(mapped);
    }
    const presentation = { modelVersion: slidesService.MODEL_VERSION, current: 0, slides };
    // The sections are not in this small presentation, so tidying it takes every slide out of its section. They go back in.
    const inSections = slides.map(slide => slide.section);
    slidesService.normalizePresentation(presentation);
    presentation.slides.forEach((slide, index) => { if (inSections[index] !== undefined) slide.section = inSections[index]; });
    return presentation.slides;
  }
  function getUnchangedNativePresentation(payload) {
    if (!isPlainObject(payload) || typeof payload.deckcraftModelJson !== 'string' || typeof payload.deckcraftSourceSnapshot !== 'string' || !Array.isArray(payload.slides)) return null;
    if (byteLength(payload.deckcraftModelJson) > MAX_MODEL_BYTES) return null;
    try { JSON.parse(payload.deckcraftModelJson); return createNativeSourceSnapshot(payload.slides, payload) === payload.deckcraftSourceSnapshot ? payload.deckcraftModelJson : null; } catch { return null; }
  }
  function isCompleteNativeImport(result) {
    if (!isPlainObject(result) || typeof result.presentationJson !== 'string' || !Array.isArray(result.slides) || result.slides.length > MAX_SLIDES) return false;
    const warnings = result.warnings === undefined ? [] : result.warnings;
    const missingSlides = result.missingSlides === undefined ? [] : result.missingSlides;
    return Array.isArray(warnings) && warnings.length === 0 && Array.isArray(missingSlides) && missingSlides.length === 0;
  }
  return Object.freeze({ createNativeSourceSnapshot, mapNativeSlideSummaries, getUnchangedNativePresentation, isCompleteNativeImport });
});

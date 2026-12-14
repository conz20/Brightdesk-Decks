(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BrightdeskSlideTypography = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const FONT_FAMILIES = Object.freeze([
    'Inter',
    'Roboto',
    'Open Sans',
    'IBM Plex Sans',
    'Playfair Display',
    'Archivo',
    'Geist Mono',
    'Carter One',
    'Aptos',
    'Aptos Display',
    'Aptos Mono',
    'Aptos Narrow',
    'Aptos Serif'
  ]);
  const ALLOWED_FAMILIES = new Set(FONT_FAMILIES);

  function normalizeFontFamily(value) {
    return typeof value === 'string' && ALLOWED_FAMILIES.has(value) ? value : null;
  }

  function fontFamilyStack(value) {
    const family = normalizeFontFamily(value);
    if (!family || family === 'Inter') return '"Inter", system-ui, sans-serif';
    return '"' + family + '", "Inter", system-ui, sans-serif';
  }

  function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function setSlideFontFamily(slide, value) {
    if (!isRecord(slide)) throw new TypeError('A slide object is required.');
    return { ...slide, fontFamily: normalizeFontFamily(value) };
  }

  function getSlideFontFamily(slide) {
    return isRecord(slide) ? normalizeFontFamily(slide.fontFamily) : null;
  }

  function getExportFontFamily(slide) {
    return getSlideFontFamily(slide) || 'Inter';
  }

  return Object.freeze({
    FONT_FAMILIES,
    normalizeFontFamily,
    fontFamilyStack,
    setSlideFontFamily,
    getSlideFontFamily,
    getExportFontFamily
  });
});

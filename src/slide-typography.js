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
  // The list above is only where the menu starts. Any font on the computer or in Brightdesk's font list works.
  const FONT_NAME = /^[\p{L}\p{N}][\p{L}\p{N} .&+_-]{0,79}$/u;

  function normalizeFontFamily(value) {
    return typeof value === 'string' && FONT_NAME.test(value) ? value : null;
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

  /** Show a font in its menu, adding it when it is not one of the starting choices. */
  function showFont(select, value) {
    const family = normalizeFontFamily(value) || '';
    if (family && ![...select.options].some(option => option.value === family)) {
      const option = select.ownerDocument.createElement('option');
      option.value = family;
      option.textContent = family;
      select.append(option);
    }
    select.value = family;
  }

  return Object.freeze({
    FONT_FAMILIES,
    showFont,
    normalizeFontFamily,
    fontFamilyStack,
    setSlideFontFamily,
    getSlideFontFamily,
    getExportFontFamily
  });
});

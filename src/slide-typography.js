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
  const ALLOWED_AXES = new Set(['opsz', 'wdth', 'slnt', 'ital', 'GRAD']);
  let installedSystemFamilies = new Set();

  function isSafeSystemFamilyName(value) {
    if (typeof value !== 'string' || value.length === 0 || value.length > 120 || value.trim() !== value) {
      return false;
    }
    if (value.toLowerCase().includes('url(') || value.includes(';') || value.includes('{') || value.includes('}')) {
      return false;
    }
    return ![...value].some(character => {
      const code = character.codePointAt(0);
      return code === 0 || code < 0x20 || code === 0x7f;
    });
  }

  function setInstalledSystemFontFamilies(families) {
    if (!Array.isArray(families) || families.length > 10000) {
      throw new TypeError('Installed system font families must be a bounded array.');
    }
    const next = new Set();
    for (const family of families) {
      if (!isSafeSystemFamilyName(family)) {
        throw new TypeError('An installed system font family name is invalid.');
      }
      next.add(family);
    }
    installedSystemFamilies = next;
    return [...installedSystemFamilies];
  }

  function normalizeFontFamily(value) {
    return typeof value === 'string' && (ALLOWED_FAMILIES.has(value) || installedSystemFamilies.has(value))
      ? value : null;
  }

  function cssQuotedFamily(value) {
    return '"' + [...value].map(character => {
      const code = character.codePointAt(0);
      if (character === '"' || character === '\\') return '\\' + character;
      if (code === 0) return '\\fffd ';
      if (code < 0x20 || code === 0x7f) return '\\' + code.toString(16) + ' ';
      return character;
    }).join('') + '"';
  }

  function fontFamilyStack(value) {
    const family = normalizeFontFamily(value);
    if (!family || family === 'Inter') return '"Inter", system-ui, sans-serif';
    return cssQuotedFamily(family) + ', "Inter", system-ui, sans-serif';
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

  function normalizeTextTypography(value, fallbackFamily = null, defaults = {}) {
    const source = isRecord(value) ? value : {};
    const fontFamily = normalizeFontFamily(source.fontFamily) || normalizeFontFamily(fallbackFamily);
    const defaultSize = Number.isInteger(defaults.fontSizePt) ? defaults.fontSizePt : 20;
    const defaultWeight = Number.isFinite(defaults.fontWeight) ? defaults.fontWeight : 400;
    const defaultStyle = ['normal', 'italic', 'oblique'].includes(defaults.fontStyle) ? defaults.fontStyle : 'normal';
    const fontSizePt = Number.isInteger(source.fontSizePt) && source.fontSizePt >= 8 && source.fontSizePt <= 96
      ? source.fontSizePt : defaultSize;
    const fontWeight = typeof source.fontWeight === 'number' && Number.isFinite(source.fontWeight)
      && source.fontWeight >= 1 && source.fontWeight <= 1000 ? source.fontWeight : defaultWeight;
    const fontStyle = ['normal', 'italic', 'oblique'].includes(source.fontStyle) ? source.fontStyle : defaultStyle;
    const fontAxes = {};
    if (isRecord(source.fontAxes)) {
      for (const [tag, rawValue] of Object.entries(source.fontAxes).slice(0, 5)) {
        if (!ALLOWED_AXES.has(tag) || typeof rawValue !== 'number' || !Number.isFinite(rawValue) || Math.abs(rawValue) > 1000) continue;
        fontAxes[tag] = rawValue;
      }
    }
    return { fontFamily, fontSizePt, fontWeight, fontStyle, fontAxes };
  }

  function setSlideTextTypography(slide, target, value) {
    if (!isRecord(slide)) throw new TypeError('A slide object is required.');
    if (target !== 'title' && target !== 'body') throw new TypeError('A slide typography target must be title or body.');
    const property = target === 'title' ? 'titleTypography' : 'bodyTypography';
    const fallback = normalizeFontFamily(value?.fontFamily) || getSlideFontFamily(slide);
    return { ...slide, [property]: normalizeTextTypography(value, fallback, {
      fontSizePt: target === 'title' ? 30 : 20,
      fontWeight: target === 'title' ? 700 : 400
    }) };
  }

  function getSlideTextTypography(slide, target) {
    if (target !== 'title' && target !== 'body') throw new TypeError('A slide typography target must be title or body.');
    const property = target === 'title' ? 'titleTypography' : 'bodyTypography';
    return normalizeTextTypography(slide?.[property], getSlideFontFamily(slide), {
      fontSizePt: target === 'title' ? 30 : 20,
      fontWeight: target === 'title' ? 700 : 400
    });
  }

  function getExportTextTypography(slide, target) {
    const style = getSlideTextTypography(slide, target);
    return {
      fontFace: style.fontFamily || getExportFontFamily(slide),
      fontSize: style.fontSizePt,
      bold: style.fontWeight >= 600,
      italic: style.fontStyle !== 'normal'
    };
  }

  return Object.freeze({
    FONT_FAMILIES,
    setInstalledSystemFontFamilies,
    normalizeFontFamily,
    fontFamilyStack,
    setSlideFontFamily,
    getSlideFontFamily,
    getExportFontFamily,
    normalizeTextTypography,
    setSlideTextTypography,
    getSlideTextTypography,
    getExportTextTypography
  });
});

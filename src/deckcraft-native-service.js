'use strict';
const path = require('node:path');
const { assertWholeNativeFile } = require('./native-file-check');
const MAX_PPTX_BYTES = 50 * 1024 * 1024;
const MAX_PRESENTATION_JSON_BYTES = 50 * 1024 * 1024;
const ADDON_PATH = path.join(__dirname, 'native/deckcraft/index.node');
let cachedAddon;
function loadAddon() {
  if (cachedAddon !== undefined) return cachedAddon;
  try {
    assertWholeNativeFile(ADDON_PATH);
    cachedAddon = require(ADDON_PATH);
    for (const name of ['importPptx', 'exportPptx', 'engineInfo']) if (typeof cachedAddon[name] !== 'function') throw new Error('The Brightdesk DeckCraft native binary is missing the ' + name + ' API.');
    return cachedAddon;
  } catch (error) {
    if (error?.code === 'MODULE_NOT_FOUND' || error?.code === 'ERR_DLOPEN_FAILED' || error?.code === 'NATIVE_MODULE_INCOMPLETE') { cachedAddon = null; return null; }
    throw error;
  }
}
function importPptx(input) {
  if (!Buffer.isBuffer(input)) throw new TypeError('DeckCraft PPTX import requires a Buffer.');
  if (input.length > MAX_PPTX_BYTES) throw new Error('PPTX data exceeds the Brightdesk 50 MiB size limit.');
  const addon = loadAddon(); if (!addon) return null;
  const result = addon.importPptx(input);
  if (!result || typeof result.presentationJson !== 'string' || !Array.isArray(result.slides)) throw new Error('The DeckCraft native importer returned an invalid presentation result.');
  if (Buffer.byteLength(result.presentationJson, 'utf8') > MAX_PRESENTATION_JSON_BYTES) throw new Error('The imported DeckCraft presentation exceeds the Brightdesk 50 MiB model limit.');
  for (const slide of result.slides) if (!slide || typeof slide.title !== 'string' || typeof slide.body !== 'string' || typeof slide.notes !== 'string') throw new Error('The DeckCraft native importer returned an invalid slide summary.');
  return { presentationJson: result.presentationJson, slides: result.slides, missingSlides: Array.isArray(result.missingSlides) ? result.missingSlides : [], warnings: Array.isArray(result.warnings) ? result.warnings : [] };
}
function exportPptx(presentationJson) {
  if (typeof presentationJson !== 'string') throw new TypeError('DeckCraft PPTX export requires presentation JSON.');
  if (Buffer.byteLength(presentationJson, 'utf8') > MAX_PRESENTATION_JSON_BYTES) throw new Error('Presentation JSON exceeds the Brightdesk 50 MiB model limit.');
  const addon = loadAddon(); if (!addon) return null;
  const result = addon.exportPptx(presentationJson); if (!result) throw new Error('The DeckCraft native exporter returned no PPTX data.');
  const bytes = Buffer.isBuffer(result) ? result : Buffer.from(result);
  if (bytes.length > MAX_PPTX_BYTES) throw new Error('PPTX data exceeds the Brightdesk 50 MiB size limit.');
  return bytes;
}
function engineInfo() {
  const addon = loadAddon();
  return addon ? { available: true, ...addon.engineInfo() } : { available: false, name: 'Brightdesk Decks Native Presentation Adapter', maxPptxBytes: MAX_PPTX_BYTES, localProcessing: true, networkAccess: false };
}
module.exports = Object.freeze({ importPptx, exportPptx, engineInfo, ADDON_PATH, MAX_PPTX_BYTES });

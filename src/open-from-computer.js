'use strict';

// Files opened from the computer itself: by double-clicking one, with "Open with", or by dropping one on
// the program. Windows and Linux start the program with the name of the file. macOS sends it to the program.

const path = require('node:path');
const { fileURLToPath } = require('node:url');

// Decks offers to open these. It does not become the program for files that already have one.
const FILE_TYPES = Object.freeze([
  { ext: 'pptx', name: 'PowerPoint presentation', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' },
  { ext: 'ppt', name: 'PowerPoint 97-2003 presentation', mimeType: 'application/vnd.ms-powerpoint' },
  { ext: 'pps', name: 'PowerPoint 97-2003 show', mimeType: 'application/vnd.ms-powerpoint' },
  { ext: 'bdesk', name: 'Brightdesk project', mimeType: 'application/x-brightdesk-project' }
].map(Object.freeze));
const EXTENSIONS = new Set(FILE_TYPES.map(({ ext }) => ext));
const MAX_PATH_LENGTH = 32_767;

function readPath(value, folder) {
  if (typeof value !== 'string' || !value || value.length > MAX_PATH_LENGTH) return null;
  if (value.startsWith('-') || value.includes('\0')) return null;
  let name = value;
  if (/^file:/i.test(value)) {
    try {
      name = fileURLToPath(value);
    } catch {
      return null;
    }
  } else if (/^[a-z][a-z0-9+.-]+:\/\//i.test(value)) return null;
  return EXTENSIONS.has(path.extname(name).slice(1).toLowerCase()) ? path.resolve(folder, name) : null;
}

/** The file named when the program was started. Decks has one presentation open, so the last one counts. */
function findFile(values, folder = process.cwd()) {
  return (Array.isArray(values) ? values : []).map(value => readPath(value, folder)).findLast(Boolean) ?? null;
}

/** Keeps the file that was asked for until the window is ready to open it. */
function createWaitingFile() {
  let waiting = null;
  return Object.freeze({
    ask(values, folder) {
      waiting = findFile(values, folder) ?? waiting;
    },
    isWaiting: () => waiting !== null,
    take() {
      const file = waiting;
      waiting = null;
      return file;
    }
  });
}

module.exports = { FILE_TYPES, findFile, createWaitingFile };

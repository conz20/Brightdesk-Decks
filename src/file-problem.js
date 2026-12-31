'use strict';

// Why a file could not be opened, in plain sentences that every language has.
// The exact technical reason is for the log only: some of them come from the zip and XML readers.
const PROBLEMS = Object.freeze({
  size: 'The file is over the 50 MB limit.',
  locked:
    'This file is locked with a password or saved in an old format. Open it in its own program, remove the password and save it again, then import it.',
  unreadable: 'This file could not be read.',
  damaged: 'The file is damaged or incomplete.'
});

function fileProblem(error) {
  const reason = String(error?.message ?? '');
  // The computer could not read it: it was moved, it is in use, or this person may not open it.
  if (/^E[A-Z]+$/.test(error?.code ?? '')) return PROBLEMS.unreadable;
  if (/protected with a password/.test(reason)) return PROBLEMS.locked;
  if (/50 MB import limit/.test(reason)) return PROBLEMS.size;
  // A reader that trips over missing parts gives a TypeError or a RangeError.
  if (!reason || (error?.name ?? 'Error') !== 'Error') return PROBLEMS.damaged;
  if (/damaged|invalid|not valid|not an? |duplicate|central directory|corrupted|end of data/i.test(reason)) return PROBLEMS.damaged;
  return reason;
}

module.exports = { PROBLEMS, fileProblem };

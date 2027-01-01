'use strict';

// Macros in a real Brightdesk Decks window, with real typing and clicks and with the network off
// (tests/macros/driver.js does the work).
// It needs a display, so it runs with the offline acceptance checks:
//   BRIGHTDESK_OFFLINE_E2E=1 npm run test:offline        (Windows, macOS)
//   BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a npm run test:offline   (Linux)

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const enabled = process.env.BRIGHTDESK_OFFLINE_E2E === '1';

test('a macro is recorded and does the same work again, offline', { skip: !enabled && 'set BRIGHTDESK_OFFLINE_E2E=1 to run it in a real window' }, () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'decks-macros-'));
  try {
    const profile = path.join(folder, 'profile');
    fs.mkdirSync(profile);
    const resultFile = path.join(folder, 'result.json');
    const args = ['--disable-gpu', path.join(__dirname, 'macros', 'driver.js')];
    if (process.platform === 'linux' && process.getuid?.() === 0) args.unshift('--no-sandbox');
    const run = spawnSync(require('electron'), args, {
      encoding: 'utf8',
      timeout: 180000,
      env: {
        ...process.env,
        HOME: profile,
        LANG: 'en_AU.UTF-8',
        LANGUAGE: 'en_AU',
        LC_ALL: 'en_AU.UTF-8',
        BRIGHTDESK_MACROS_PROFILE: profile,
        BRIGHTDESK_MACROS_RESULT: resultFile
      }
    });
    assert.ok(
      fs.existsSync(resultFile),
      `Decks did not finish (exit ${run.status}, signal ${run.signal}).\n${(run.stderr || '').split('\n').slice(-15).join('\n')}`
    );
    const { error, problems, requests, steps } = JSON.parse(fs.readFileSync(resultFile, 'utf8'));
    assert.equal(error, undefined, error);
    assert.deepEqual(problems, []);
    assert.deepEqual(requests, [], 'nothing leaves this computer');
    const words = ({ title, objects }) => [title, ...objects.map(object => object.text)];
    assert.deepEqual(steps.recorded.slides.map(words), [[''], ['Results', 'Up 5%']]);
    // The shortcut makes the slide again, and one Undo takes all of it back.
    assert.deepEqual(steps.ran.slides.map(words), [[''], ['Results', 'Up 5%'], ['Results', 'Up 5%']]);
    assert.equal(steps.ran.shown, 'Done');
    assert.equal(steps.undone.slides.length, 2);
    assert.deepEqual(steps.redone.slides, steps.ran.slides);
    assert.deepEqual(steps.shown, ['New slide', 'Text Results', 'Text box', 'Text Up 5%']);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

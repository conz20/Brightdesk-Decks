'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const JSZip = require('jszip');
const media = require('../src/media-part.js');
const content = require('../src/slide-content.js');
const { createCapture } = require('../src/decks-capture.js');
const { createSlide } = require('../src/slides-service.js');
const { exportOfficeFile, openOfficeFile } = require('../src/file-service.js');

test('only the chosen part of a sound or video is played', () => {
  assert.deepEqual(media.spanOf(10, {}), { from: 0, to: 10 });
  assert.deepEqual(media.spanOf(10, { skip: 2, cut: 3 }), { from: 2, to: 7 });
  // A part that leaves nothing over belongs to another file, so all of it is played.
  assert.deepEqual(media.spanOf(4, { skip: 2, cut: 3 }), { from: 0, to: 4 });
  assert.deepEqual(media.partFor(10, 2, 7), { skip: 2, cut: 3 });
  assert.deepEqual(media.partFor(10, 0, 10), { skip: 0, cut: 0 });
});

test('a camera and a trimmed video are checked', () => {
  const camera = content.begin('camera', {});
  assert.deepEqual([camera.mask, camera.mirror], ['Oval', true]);
  content.check({ type: 'camera', ...camera });
  assert.throws(() => content.check({ type: 'camera', ...camera, mask: 'nothing' }), /camera/);
  const video = { type: 'video', video: `pic-${'a'.repeat(32)}` };
  content.check({ ...video, skip: 1.5, cut: 2 });
  for (const wrong of [-1, '2', Infinity]) assert.throws(() => content.check({ ...video, skip: wrong }), /video/);
});

test('PowerPoint is told which part to play, and the part is read back', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'decks-trim-'));
  const file = path.join(folder, 'trim.pptx');
  const ids = {
    video: `pic-${'a'.repeat(32)}`,
    sound: `pic-${'b'.repeat(32)}`
  };
  const place = { x: 100, y: 100, width: 320, height: 180, rotation: 0 };
  try {
    const slide = createSlide({
      title: 'Film',
      objects: [
        {
          id: 'shape-1',
          type: 'video',
          ...place,
          label: 'Film',
          video: ids.video,
          skip: 1.5,
          cut: 2.25
        },
        {
          id: 'shape-2',
          type: 'sound',
          ...place,
          label: 'Sound',
          sound: ids.sound,
          auto: true,
          loop: false,
          across: false,
          hide: false,
          skip: 3
        },
        {
          id: 'shape-3',
          type: 'camera',
          ...place,
          label: 'Camera',
          mask: 'Oval',
          mirror: true
        }
      ]
    });
    const pictures = {
      [ids.video]: 'data:video/mp4;base64,AAAAIGZ0eXA=',
      [ids.sound]: 'data:audio/mpeg;base64,SUQzBAAA'
    };
    await exportOfficeFile({ kind: 'slides', title: 'Film', slides: [slide], pictures }, file);
    const zip = await JSZip.loadAsync(fs.readFileSync(file));
    const xml = await zip.file('ppt/slides/slide1.xml').async('string');
    assert.match(xml, /<p14:media [^>]*><p14:trim st="1500" end="2250"\/><\/p14:media>/);
    assert.match(xml, /<p14:trim st="3000"\/>/);
    const { slides } = await openOfficeFile(file);
    const of = type => slides[0].objects.find(item => item.type === type);
    assert.deepEqual([of('video').skip, of('video').cut], [1.5, 2.25]);
    assert.deepEqual([of('sound').skip, of('sound').cut], [3, undefined]);
  } finally {
    fs.rmSync(folder, { recursive: true });
  }
});

/* ---------- the camera and the screen stay blocked ---------- */
function setUp({ answer = 0, hasCamera = true } = {}) {
  const handlers = new Map();
  const page = url => {
    const mainFrame = {};
    const webContents = {
      mainFrame,
      getURL: () => url,
      send() {},
      session: {
        setDisplayMediaRequestHandler: handler => (webContents.onScreen = handler)
      }
    };
    return {
      webContents,
      isDestroyed: () => false,
      getMediaSourceId: () => 'window:1:0',
      once() {},
      minimize() {}
    };
  };
  const main = page('file:///index.html');
  const audience = page('file:///audience.html');
  const asked = [];
  const time = { now: 1000 };
  const picture = {
    isEmpty: () => false,
    toDataURL: () => 'data:image/png;base64,AA'
  };
  const { permits } = createCapture({
    electron: {
      ipcMain: { handle: (name, action) => handlers.set(name, action) },
      dialog: {
        showMessageBox: async (_window, options) => {
          asked.push(options.message);
          return { response: answer };
        }
      },
      systemPreferences: { askForMediaAccess: async () => true },
      desktopCapturer: {
        getSources: async ({ types }) =>
          [
            { id: 'window:1:0', name: 'Brightdesk Decks', thumbnail: picture },
            { id: 'screen:0:0', name: 'Screen 1', thumbnail: picture }
          ].filter(({ id }) => types.includes(id.split(':')[0]))
      }
    },
    getMain: () => main,
    getAudience: () => audience,
    hasCamera: () => hasCamera,
    now: () => time.now
  });
  const call = (name, window, ...values) => handlers.get(name)({ sender: window.webContents, senderFrame: window.webContents.mainFrame }, ...values);
  const camera = (window, more = {}) =>
    permits(window.webContents, 'media', {
      isMainFrame: true,
      requestingUrl: window.webContents.getURL(),
      mediaTypes: ['video'],
      ...more
    });
  return { main, audience, asked, time, permits, call, camera };
}

test('the camera opens only in the show, for a slide that has it, after a yes', async () => {
  const { main, audience, asked, time, call, camera } = setUp();
  assert.equal(camera(audience), false);
  assert.equal(await call('camera:open', main), false);
  assert.equal(await call('camera:open', audience), true);
  assert.equal(camera(audience), true);
  assert.equal(camera(main), false);
  assert.equal(camera(audience, { mediaTypes: ['video', 'audio'] }), false);
  assert.equal(camera(audience, { mediaTypes: ['audio'] }), false);
  assert.equal(camera(audience, { isMainFrame: false }), false);
  assert.equal(camera(audience, { requestingUrl: 'https://example.com/' }), false);
  time.now += 10001;
  assert.equal(camera(audience), false);
  // The question comes once.
  assert.equal(await call('camera:open', audience), true);
  assert.equal(asked.length, 1);
  const no = setUp({ answer: 1 });
  assert.equal(await no.call('camera:open', no.audience), false);
  assert.equal(no.camera(no.audience), false);
  const none = setUp({ hasCamera: false });
  assert.equal(await none.call('camera:open', none.audience), false);
});

test('the screen is recorded only when one was chosen a moment ago, and only once', async () => {
  const { main, audience, permits, call } = setUp();
  const asks = window =>
    permits(window.webContents, 'display-capture', {
      isMainFrame: true,
      requestingUrl: window.webContents.getURL()
    });
  assert.equal(asks(main), false);
  const list = await call('screen:sources', main);
  assert.deepEqual(
    list.map(({ id, kind }) => [id, kind]),
    [['screen:0:0', 'screen']]
  );
  assert.throws(() => call('screen:choose', main, 'screen:9:9'), /not there/);
  await assert.rejects(call('screen:sources', audience), /Invalid sender/);
  call('screen:choose', main, 'screen:0:0');
  assert.equal(asks(main), true);
  assert.equal(asks(audience), false);
  const given = [];
  main.webContents.onScreen({ frame: main.webContents.mainFrame }, value => given.push(value));
  main.webContents.onScreen({ frame: main.webContents.mainFrame }, value => given.push(value));
  assert.equal(given[0].video.id, 'screen:0:0');
  assert.deepEqual(given[1], {});
  assert.equal(asks(main), false);
});

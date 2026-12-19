'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const read = path => fs.readFileSync(path, 'utf8');

test('Presenter View has dedicated current-slide, next-slide, speaker-notes and control regions', () => {
  const html = read('src/presenter.html');
  for (const id of ['current-title', 'current-body', 'next-title', 'next-body', 'speaker-notes', 'slide-counter', 'previous-slide', 'next-slide', 'end-presentation']) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(html, /Presenter View/);
  assert.match(html, /presenter\.js/);
  assert.match(html, /presenter\.css/);
});

test('Audience window renders slide content but never includes speaker notes or presenter controls', () => {
  const html = read('src/audience.html');
  assert.match(html, /id="audience-title"/);
  assert.match(html, /id="audience-body"/);
  assert.match(html, /audience\.js/);
  assert.doesNotMatch(html, /speaker-notes|presenter-notes|next-slide|end-presentation/);
});

test('presentation windows use local scripts and a restrictive offline content policy', () => {
  for (const path of ['src/presenter.html', 'src/audience.html']) {
    const html = read(path);
    assert.match(html, /default-src 'self'/);
    assert.match(html, /connect-src 'none'/);
    assert.doesNotMatch(html, /https?:\/\//);
    assert.doesNotMatch(html, /<script[^>]*>[^<]/);
  }
});

test('main process opens both windows with isolated sandboxed preloads and checks senders', () => {
  const main = read('src/main.js');
  assert.match(main, /BrowserWindow\([\s\S]*?preload: path\.join\(__dirname, 'presenter-preload\.js'\)/);
  assert.match(main, /preload: path\.join\(__dirname, 'audience-preload\.js'\)/);
  assert.match(main, /contextIsolation: true/);
  assert.match(main, /nodeIntegration: false/);
  assert.match(main, /sandbox: true/);
  assert.match(main, /ipcMain\.handle\('presentation:start'/);
  assert.match(main, /senderIsMain\(event\)/);
  assert.match(main, /event\.sender === presenterWindow\.webContents/);
  assert.match(main, /event\.sender === audienceWindow\.webContents/);
  assert.match(main, /screen\.getAllDisplays\(\)/);
});

test('presenter and audience windows share validated slide state through scoped preload bridges', () => {
  const presenterPreload = read('src/presenter-preload.js');
  const audiencePreload = read('src/audience-preload.js');
  assert.match(presenterPreload, /contextBridge\.exposeInMainWorld\('brightdeskPresenter'/);
  assert.match(presenterPreload, /ipcRenderer\.send\('presentation:control'/);
  assert.match(audiencePreload, /contextBridge\.exposeInMainWorld\('brightdeskAudience'/);
  assert.match(audiencePreload, /ipcRenderer\.send\('presentation:control'/);
  assert.doesNotMatch(presenterPreload + audiencePreload, /require\(['"]fs|nodeIntegration/);
});

// Slide words are written by one shared script, as plain text only.
function assertSafeSlideText(js) {
  const shared = read('src/slide-text-style.js');
  assert.match(shared, /element\.textContent = text/);
  assert.match(shared, /line\.textContent = /);
  assert.doesNotMatch(js + shared, /innerHTML|insertAdjacentHTML|outerHTML/);
}

test('Presenter View renders current and next slide plus notes using safe text properties', () => {
  const js = read('src/presenter.js');
  assert.match(js, /drawStage\(currentStage, current, /);
  assert.match(js, /drawStage\(nextStage, next /);
  assertSafeSlideText(js);
  assert.match(js, /notes\.textContent/);
  assert.match(js, /current\.notes/);
  assert.match(js, /previous-slide/);
  assert.match(js, /next-slide/);
});

test('audience display shows only the current slide and supports keyboard navigation', () => {
  const js = read('src/audience.js');
  assert.match(js, /drawShowSlide\(stage, slide, /);
  assertSafeSlideText(js);
  // The keys themselves are tried in show-keys.test.js.
  assert.match(js, /BrightdeskShowKeys\.listen\(/);
  assert.match(read('src/audience.html'), /show-keys\.js[^]*audience\.js/);
  assert.doesNotMatch(js, /speakerNotes|speaker-notes/);
});

test('Decks starts its separate Presenter View through the protected desktop bridge', () => {
  const app = read('src/app.js');
  const preload = read('src/preload.js');
  assert.match(app, /window\.brightdesk\.startPresentation\(/);
  assert.match(preload, /startPresentation: \(payload\) => ipcRenderer\.invoke\('presentation:start', payload\)/);
  assert.match(preload, /onPresentationEnded/);
});


test('Presenter View supports the four locally bundled display languages', () => {
  const js = read('src/presenter.js');
  for (const code of ['en-AU', 'de-DE', 'es-ES', 'fr-FR']) {
    assert.match(js, new RegExp("'" + code + "'"));
  }
  assert.match(js, /applyLanguage\(data\.language\)/);
  assert.match(js, /words\.slideCounter/);
});

test('closing the presenter or audience window restores the editor and invalidates old session callbacks', () => {
  const main = read('src/main.js');
  assert.match(main, /if \(presentationSessionId === sessionId && !closingPresentation && presentationState\) endPresentation\(\)/);
  assert.match(main, /mainWindow\.show\(\)/);
  assert.match(main, /mainWindow\.webContents\.send\('presentation:ended'/);
  assert.match(main, /presentationSessionId \+= 1/);
});

test('the main editor restores the last slide after presentation mode ends', () => {
  const app = read('src/app.js');
  assert.match(app, /onPresentationEnded\(\(\{ current \} = \{\}\)/);
  assert.match(app, /doc\.current = current/);
  assert.match(app, /renderSlides\(\)/);
});


test('audience init and update channels receive a snapshot without private notes', () => {
  const main = read('src/main.js');
  const session = read('src/presentation-session.js');
  assert.match(main, /audience\.webContents\.send\('presentation:init', prepareAudiencePresentation\(snapshot\)\)/);
  assert.match(main, /audienceWindow\.webContents\.send\('presentation:update', prepareAudiencePresentation\(snapshot\)\)/);
  assert.match(session, /slides: snapshot\.slides\.map\(slide => \(\{/);
  assert.match(session, /title: slide\.title/);
  assert.match(session, /body: slide\.body/);
  assert.doesNotMatch(session.slice(session.indexOf('function prepareAudiencePresentation'), session.indexOf('function applyPresentationControl')), /notes:/);
});

test('all dedicated presentation scripts parse as JavaScript source', () => {
  const vm = require('node:vm');
  for (const path of ['src/presenter.js', 'src/audience.js', 'src/presenter-preload.js', 'src/audience-preload.js', 'src/presentation-session.js']) {
    assert.doesNotThrow(() => new vm.Script(read(path)), path + ' must parse');
  }
});

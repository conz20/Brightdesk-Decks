'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

test('Decks imports PPTX through the local native bridge and keeps a guarded source snapshot', () => {
  const service = read('src/file-service.js');
  const nativeService = read('src/deckcraft-native-service.js');
  const adapter = read('src/deckcraft-presentation-adapter.js');
  const app = read('src/app.js');

  assert.match(service, /deckcraft-native-service/);
  assert.match(service, /nativeSlideSummaries/);
  assert.match(service, /deckcraftModelJson/);
  assert.match(app, /deckcraftModelJson/);
  assert.match(app, /nativeSlideSummaries/);
  assert.match(service, /getUnchangedNativePresentation/);
  assert.match(nativeService, /native[\\/]deckcraft[\\/]index\.node/);
  assert.match(adapter, /deckcraftSourceSnapshot/);
  assert.match(adapter, /createNativeSourceSnapshot/);
  assert.match(adapter, /isCompleteNativeImport/);
  assert.match(service, /isCompleteNativeImport/);
});

test('Decks builds the native engine before packaging the standalone Decks product', () => {
  const buildApp = read('scripts/build-app.js');
  const nativeBuild = read('scripts/build-deckcraft-native.js');
  const builder = read('electron-builder.app.config.js');

  assert.match(buildApp, /process\.argv\[2\]\s*===\s*['"]slides['"]/);
  assert.match(buildApp, /build-deckcraft-native\.js/);
  assert.match(nativeBuild, /x86_64-apple-darwin/);
  assert.match(nativeBuild, /aarch64-apple-darwin/);
  assert.match(nativeBuild, /lipo/);
  assert.match(nativeBuild, /cwd: NATIVE_ROOT/);
  assert.match(builder, /asarUnpack[\s\S]*src\/native\/deckcraft\/index\.node/);
});

test('product installer workflow pins the approved Rust native build toolchain', () => {
  const workflow = read('.github/workflows/product-installers.yml');
  assert.match(workflow, /toolchain:\s*1\.100\.1/);
});

test('PR installer matrix loads the actual packaged DeckCraft Rust addon on every OS', () => {
  const workflow = read('.github/workflows/product-installers.yml');
  const verifier = read('scripts/verify-packaged-deckcraft-native.js');

  assert.ok(workflow.includes("github.event_name == 'pull_request'"));
  assert.ok(workflow.includes('npm run dist:product:${{ matrix.platform }}'));
  assert.ok(workflow.includes('node scripts/verify-packaged-deckcraft-native.js ${{ matrix.platform }}'));
  assert.ok(verifier.includes("'app.asar.unpacked'"));
  assert.ok(verifier.includes("typeof addon.importPptx"));
  assert.ok(verifier.includes('assert.equal(info.networkAccess, false)'));
});

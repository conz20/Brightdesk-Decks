'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const blobSha = content => crypto.createHash('sha1')
  .update(Buffer.from('blob ' + Buffer.byteLength(content, 'utf8') + '\0'))
  .update(Buffer.from(content, 'utf8'))
  .digest('hex');

const PINS = {
  designSystem: {
    repository: 'conz20/Brightdesk-Design-System',
    commit: 'a1c323b8d6f91d40ab7ae75975809dc95726f452',
    picker: { path: 'components/font-picker.js', blob: '8ceb7e2c0d20d1a7af10a9d5d75d69488588c90d' },
    css: { path: 'css/font-picker.css', blob: '11b7bb25d4041e5bc30fd083fd225d1a40d7337e' }
  },
  typePreview: {
    repository: 'conz20/Brightdesk-Type-Preview',
    commit: 'b7cdf9f457ce67cf0cc9c234399f7a3ed1fbc5f8',
    catalogue: { path: 'src/font-catalogue.mjs', blob: 'f0c6d7ac42e07df7ae20bc291cd1d82ddb1dcf88' },
    systemFonts: { path: 'src/system-fonts.mjs', blob: 'a6f8e7decbfa473fd4ec87f29a9061822a9efcf8' }
  },
  fonts: {
    repository: 'conz20/Brightdesk-Fonts',
    commit: 'b5c7e6af04005bfac64013d7bb2c4db968dd886b',
    catalogue: { path: 'catalogue/fonts.json', blob: 'b1a445e356bd4e390a4a990b65c8acfbfc95106d' },
    details: { path: 'catalogue/font-details.json', blob: '2d1b42ee7fc2cbbf065361b257bef92d31939335' },
    publisherRegistry: {
      commit: '3946452796f619e3587794c4bad8b5adb92dfe97',
      path: 'sources/publisher-source-registry.json',
      blob: 'bb6fc6863284e77b8d22f693a81bd085392c0157'
    }
  }
};

const FONT_IDS = ['inter', 'roboto', 'opensans', 'ibmplexsans', 'playfairdisplay', 'archivo', 'geist-mono', 'carter-one'];
const FONT_FAMILIES = ['Inter', 'Roboto', 'Open Sans', 'IBM Plex Sans', 'Playfair Display', 'Archivo', 'Geist Mono', 'Carter One'];

test('Decks vendors the shared font sources at exact pinned commits and blob IDs', () => {
  const files = [
    ['src/vendor/brightdesk-design-system/font-picker.js', PINS.designSystem.picker.blob],
    ['src/vendor/brightdesk-design-system/font-picker.css', PINS.designSystem.css.blob],
    ['src/vendor/brightdesk-type-preview/font-catalogue.mjs', PINS.typePreview.catalogue.blob],
    ['src/vendor/brightdesk-type-preview/system-fonts.mjs', PINS.typePreview.systemFonts.blob],
    ['src/vendor/brightdesk-fonts/fonts.json', PINS.fonts.catalogue.blob],
    ['src/vendor/brightdesk-fonts/font-details.json', PINS.fonts.details.blob],
    ['src/vendor/brightdesk-fonts/publisher-source-registry.json', PINS.fonts.publisherRegistry.blob]
  ];
  for (const [file, expected] of files) {
    assert.equal(blobSha(read(file)), expected, file + ' must match its pinned upstream Git blob');
  }

  const provenance = JSON.parse(read('src/vendor/brightdesk-font-picker/UPSTREAM.json'));
  for (const key of ['designSystem', 'typePreview', 'fonts']) {
    assert.equal(provenance[key].repository, PINS[key].repository);
    assert.equal(provenance[key].commit, PINS[key].commit);
    assert.ok(Array.isArray(provenance[key].files) && provenance[key].files.length > 0);
    assert.equal(typeof provenance[key].browserBuild, 'string');
  }
  assert.equal(provenance.designSystem.files[0].gitBlobSha, PINS.designSystem.picker.blob);
  assert.equal(provenance.designSystem.files[1].gitBlobSha, PINS.designSystem.css.blob);
  assert.equal(provenance.typePreview.files[0].gitBlobSha, PINS.typePreview.catalogue.blob);
  assert.equal(provenance.typePreview.files[1].gitBlobSha, PINS.typePreview.systemFonts.blob);
  assert.equal(provenance.fonts.files[0].gitBlobSha, PINS.fonts.catalogue.blob);
  assert.equal(provenance.fonts.files[1].gitBlobSha, PINS.fonts.details.blob);
  assert.equal(provenance.designSystem.commit, PINS.designSystem.commit);
  assert.equal(provenance.designSystem.browserGenerator, 'scripts/build-font-picker-browser.js');
  assert.equal(provenance.fonts.publisherSourceRegistry.repository, PINS.fonts.repository);
  assert.equal(provenance.fonts.publisherSourceRegistry.commit, PINS.fonts.publisherRegistry.commit);
  assert.equal(provenance.fonts.publisherSourceRegistry.gitBlobSha, PINS.fonts.publisherRegistry.blob);
});
test('Decks browser font picker bundle is reproducible from the pinned ESM source', () => {
  const { execFileSync } = require('node:child_process');
  execFileSync(process.execPath, ['scripts/build-font-picker-browser.js', '--check'], {
    cwd: root,
    stdio: 'pipe'
  });
});

test('Decks browser bundles are classic local scripts and make no runtime network requests', () => {
  const runtimeBundles = [
    'src/vendor/brightdesk-design-system/font-picker.browser.js',
    'src/vendor/brightdesk-type-preview/type-preview.browser.js'
  ];
  for (const file of runtimeBundles) {
    const source = read(file);
    assert.ok(!source.split('\n').some(line => line.startsWith('import ')));
    assert.ok(!source.split('\n').some(line => line.startsWith('export ')));
    assert.ok(!source.includes('http://') && !source.includes('https://'));
    for (const forbidden of ['fetch(', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'sendBeacon', 'importScripts(']) {
      assert.ok(!source.includes(forbidden), file + ' must not contain runtime network access');
    }
  }

  const catalogue = read('src/vendor/brightdesk-fonts/catalogue-data.js');
  assert.ok(!catalogue.split('\n').some(line => line.startsWith('import ')));
  assert.ok(!catalogue.split('\n').some(line => line.startsWith('export ')));
  for (const forbidden of ['fetch(', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'sendBeacon', 'importScripts(']) {
    assert.ok(!catalogue.includes(forbidden), 'catalogue metadata must remain static');
  }
  // Static catalogue records may describe upstream sources; those URLs are not network actions.
  assert.ok(catalogue.includes('"source":'));
  assert.ok(read('src/index.html').includes("connect-src 'none'"));
  assert.ok(read('src/decks-font-picker.js').includes('createFontPicker'));
  assert.ok(!read('src/decks-font-picker.js').includes('onDownload'));
  assert.ok(!read('src/decks-font-picker.js').includes('onRefresh'));
});

test('Decks picker combines eight bundled fonts with five searchable Aptos publisher entries', () => {
  const context = {};
  context.window = context;
  context.globalThis = context;
  vm.runInNewContext(read('src/vendor/brightdesk-fonts/catalogue-data.js'), context);
  vm.runInNewContext(read('src/vendor/brightdesk-type-preview/type-preview.browser.js'), context);
  vm.runInNewContext(read('src/vendor/brightdesk-design-system/font-picker.browser.js'), context);
  vm.runInNewContext(read('src/decks-font-picker.js'), context);

  const collection = context.BrightdeskDecksFontPicker.collection;
  assert.equal(collection.source, 'combined');
  const bundled = collection.families.filter(family => FONT_FAMILIES.includes(family.familyName));
  assert.deepEqual(
    Array.from(bundled, family => family.familyName),
    [...FONT_FAMILIES].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))
  );
  assert.equal(bundled.length, FONT_IDS.length);
  for (const family of bundled) {
    assert.ok(family.faces.length > 0);
    assert.equal(family.availability, undefined);
  }

  const aptos = collection.families.filter(family => /^Aptos(?: |$)/.test(family.familyName));
  assert.deepEqual(Array.from(aptos, family => family.familyName), [
    'Aptos', 'Aptos Display', 'Aptos Mono', 'Aptos Narrow', 'Aptos Serif'
  ]);
  for (const family of aptos) {
    assert.equal(family.availability, 'publisher-source-required');
    assert.equal(family.publisherName, 'Microsoft');
    assert.equal(family.publisherSourceId, 'microsoft-aptos');
    assert.deepEqual(Array.from(family.faces), []);
  }
});

test('Decks shows real Aptos and other local faces only after trusted OS discovery reports them', () => {
  const context = {};
  context.window = context;
  context.globalThis = context;
  vm.runInNewContext(read('src/vendor/brightdesk-fonts/catalogue-data.js'), context);
  vm.runInNewContext(read('src/vendor/brightdesk-type-preview/type-preview.browser.js'), context);
  vm.runInNewContext(read('src/vendor/brightdesk-design-system/font-picker.browser.js'), context);
  vm.runInNewContext(read('src/decks-font-picker.js'), context);

  const collection = context.BrightdeskDecksFontPicker.setSystemFonts({
    available: true,
    status: 'available',
    source: 'system',
    platform: 'windows',
    provider: 'windows-directwrite',
    families: [
      {
        familyName: 'Aptos',
        faces: [{
          faceName: 'Aptos',
          postScriptName: 'Aptos',
          style: 'normal',
          weight: 400,
          italic: false,
          oblique: false,
          axes: []
        }]
      },
      {
        familyName: 'Segoe UI',
        faces: [{
          faceName: 'Segoe UI',
          postScriptName: 'SegoeUI',
          style: 'normal',
          weight: 400,
          italic: false,
          oblique: false,
          axes: []
        }]
      }
    ]
  });

  const aptos = collection.families.find(family => family.familyName === 'Aptos');
  const system = collection.families.find(family => family.familyName === 'Segoe UI');
  assert.equal(aptos.availability, undefined);
  assert.equal(aptos.faces.length, 1);
  assert.ok(aptos.collections.includes('Microsoft Compatibility'));
  assert.ok(aptos.collections.includes('System Fonts'));
  assert.equal(system.availability, undefined);
  assert.equal(system.category, 'System Fonts');
});

test('Decks rejects mismatched OS discovery and keeps Aptos publisher-only', () => {
  const context = {};
  context.window = context;
  context.globalThis = context;
  vm.runInNewContext(read('src/vendor/brightdesk-fonts/catalogue-data.js'), context);
  vm.runInNewContext(read('src/vendor/brightdesk-type-preview/type-preview.browser.js'), context);
  vm.runInNewContext(read('src/vendor/brightdesk-design-system/font-picker.browser.js'), context);
  vm.runInNewContext(read('src/decks-font-picker.js'), context);

  const result = context.BrightdeskDecksFontPicker.setSystemFonts({
    available: true,
    status: 'available',
    source: 'system',
    platform: 'windows',
    provider: 'macos-coretext',
    families: [{
      familyName: 'Aptos',
      faces: [{ faceName: 'Aptos', style: 'normal', weight: 400, italic: false, oblique: false, axes: [] }]
    }]
  });
  const aptos = result.families.find(family => family.familyName === 'Aptos');
  assert.equal(aptos.availability, 'publisher-source-required');
  assert.deepEqual(Array.from(aptos.faces), []);
});

test('Decks resolves the Microsoft Aptos source only in the trusted main process', () => {
  const main = read('src/main.js');
  const preload = read('src/preload.js');
  const wrapper = read('src/decks-font-picker.js');

  assert.ok(main.includes("ipcMain.handle('fonts:open-official-source'"));
  assert.ok(main.includes('senderIsMainFrame(event)'));
  assert.ok(main.includes('resolveOfficialFontPublisherUrl(sourceId)'));
  assert.ok(main.includes('shell.openExternal(url)'));
  assert.equal(main.split('shell.openExternal(').length - 1, 1);
  assert.ok(preload.includes("openOfficialFontSource: (sourceId) => ipcRenderer.invoke('fonts:open-official-source', sourceId)"));
  assert.ok(wrapper.includes("publisherSourceId: 'microsoft-aptos'"));
  assert.ok(!wrapper.includes('https://'));
  assert.ok(!preload.includes('openExternal') && !preload.includes('https://'));
});

test('Decks loads the local picker after slide typography and before app.js', () => {
  const html = read('src/index.html');
  const typography = html.indexOf('slide-typography.js');
  const catalogue = html.indexOf('vendor/brightdesk-fonts/catalogue-data.js');
  const preview = html.indexOf('vendor/brightdesk-type-preview/type-preview.browser.js');
  const picker = html.indexOf('vendor/brightdesk-design-system/font-picker.browser.js');
  const bridge = html.indexOf('decks-font-picker.js');
  const app = html.lastIndexOf('app.js');
  assert.ok(typography >= 0 && catalogue > typography);
  assert.ok(preview > catalogue && picker > preview && bridge > picker && app > bridge);
  assert.ok(html.includes("connect-src 'none'"));
  const packageJson = JSON.parse(read('package.json'));
  assert.ok(packageJson.build.files.includes('src/**/*'));
});

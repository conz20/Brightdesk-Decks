'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
process.env.BRIGHTDESK_APP_ID ||= 'slides';
const builder = require('../electron-builder.app.config.js');
const packageConfig = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

test('Decks uses the validated OS discovery helper rather than a permanent Aptos list', () => {
  const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
  assert.match(app, /window\.brightdesk\.discoverSystemFonts\(\)/);
  assert.match(app, /getInstalledAptosFamilies\(decksSystemFontCollection\)/);
  assert.match(app, /decksInstalledAptosFamilies\.includes\(family\)/);
  assert.match(app, /not detected; Inter fallback active/);
  assert.match(app, /slideTypography\.setInstalledSystemFontFamilies\(/);
  assert.match(app, /decksFontPicker\.setSystemFonts\(decksSystemFontCollection\)/);
  assert.match(app, /connectionMode: decksFontConnectionMode\(\)/);
  assert.match(app, /openOfficialFontSource\(request\.publisherSourceId\)/);
  assert.match(app, /void refreshDecksSystemFontAvailability\(\)/);
  assert.match(app, /aria-live', 'polite'/);
});

test('saved Aptos slide selections remain intact while the display stack falls back to Inter', () => {
  const typography = require('../src/slide-typography');
  const savedSlide = typography.setSlideFontFamily({ title: 'Saved slide' }, 'Aptos');
  assert.equal(savedSlide.fontFamily, 'Aptos');
  assert.match(typography.fontFamilyStack(savedSlide.fontFamily), /Inter/);
  assert.equal(typography.getSlideFontFamily(savedSlide), 'Aptos');
});

test('the Electron main process limits discovery to the registered main frame', () => {
  const main = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf8');
  assert.match(main, /ipcMain\.handle\('system-fonts:discover', async event => \{/);
  assert.match(main, /if \(!senderIsMainFrame\(event\)\) throw new Error\('Unauthorized system font discovery request\.'\);/);
  assert.match(main, /return systemFontDiscovery\.discover\(\);/);
  assert.match(main, /ipcMain\.handle\('fonts:open-official-source'/);
  assert.match(main, /resolveOfficialFontPublisherUrl\(sourceId\)/);
  assert.match(main, /shell\.openExternal\(url\)/);
});

test('the preload exposes a zero-argument discovery request only', () => {
  const preload = fs.readFileSync(path.join(root, 'src', 'preload.js'), 'utf8');
  assert.match(preload, /discoverSystemFonts: \(\) => ipcRenderer\.invoke\('system-fonts:discover'\)/);
  assert.doesNotMatch(preload, /discoverSystemFonts: \([^)]/);
  assert.match(preload, /openOfficialFontSource: \(sourceId\) => ipcRenderer\.invoke\('fonts:open-official-source', sourceId\)/);
  assert.doesNotMatch(preload, /openExternal|https?:\/\//);
});

test('root and standalone installers package the JS contract and external native helper', () => {
  assert.ok(packageConfig.build.files.includes('vendor/brightdesk-type-preview/src/**/*'));
  assert.ok(packageConfig.build.extraResources.some(item =>
    item.from === 'native/system-font-discovery' &&
    item.to === 'native/system-font-discovery'
  ));
  assert.deepEqual(packageConfig.build.linux.deb.depends, ['default', 'libfontconfig1']);

  assert.ok(builder.files.includes('vendor/brightdesk-type-preview/src/**/*'));
  assert.ok(builder.extraResources.some(item =>
    item.from === 'native/system-font-discovery' &&
    item.to === 'native/system-font-discovery'
  ));
  assert.deepEqual(builder.linux.deb.depends, ['default', 'libfontconfig1']);
});

test('direct installer entry points select a target-matching system-font helper', () => {
  assert.match(packageConfig.scripts.dist, /native:build/);
  assert.match(packageConfig.scripts.release, /native:build/);
  for (const [script, platform] of [['dist:win', 'win'], ['dist:mac', 'mac'], ['dist:linux', 'linux']]) {
    assert.ok(packageConfig.scripts[script].includes('ensure-system-font-helper.js ' + platform));
    assert.match(packageConfig.scripts[script], /verify-system-font-helper-packaging\.js/);
  }
  assert.equal(packageConfig.scripts['native:build'], 'node scripts/build-system-font-discovery.js');
});

test('ten-app batch prepares one target helper before the loop and verifies every bundle', () => {
  const batch = fs.readFileSync(path.join(root, 'scripts', 'build-apps.js'), 'utf8');
  const helperBuild = batch.indexOf('ensure-system-font-helper.js');
  const loop = batch.indexOf('for (const appId of apps)');
  assert.ok(helperBuild >= 0 && helperBuild < loop);
  assert.ok(batch.includes("'--helper-prebuilt'"));
  const appList = batch.match(/const apps = \[(.*?)\];/s);
  assert.ok(appList, 'the build matrix has an explicit product list');
  assert.deepEqual(
    Array.from(appList[1].matchAll(/'([a-z]+)'/g), match => match[1]),
    ['pages', 'sheets', 'slides', 'notes', 'database', 'forms', 'lists', 'planner', 'todo', 'loop']
  );

  const single = fs.readFileSync(path.join(root, 'scripts', 'build-app.js'), 'utf8');
  assert.ok(single.includes("process.argv[4] === '--helper-prebuilt'"));
  assert.ok(single.includes('ensure-system-font-helper.js'));
  assert.ok(single.includes('verify-system-font-helper-packaging.js'));

  const ensure = fs.readFileSync(path.join(root, 'scripts', 'ensure-system-font-helper.js'), 'utf8');
  assert.ok(ensure.includes('process.platform === target.platform'));
  assert.ok(ensure.includes('validateStagedHelper(target)'));
  assert.ok(ensure.includes('before cross-platform packaging'));
});

test('cross-platform builds require the correct prebuilt target helper and never substitute the host binary', t => {
  const { TARGETS, validateStagedHelper } = require('../scripts/ensure-system-font-helper');
  const temp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'brightdesk-decks-prebuilt-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));

  const windowsHelper = path.join(temp, 'brightdesk-directwrite-discovery.exe');
  fs.writeFileSync(windowsHelper, 'Windows helper');
  assert.equal(validateStagedHelper(TARGETS.win, windowsHelper), windowsHelper);

  const linuxHelper = path.join(temp, 'brightdesk-fontconfig-discovery');
  fs.writeFileSync(linuxHelper, 'Linux helper');
  fs.chmodSync(linuxHelper, 0o755);
  assert.equal(validateStagedHelper(TARGETS.linux, linuxHelper), linuxHelper);

  const missingMacHelper = path.join(temp, 'brightdesk-font-discovery');
  assert.throws(() => validateStagedHelper(TARGETS.mac, missingMacHelper), /not staged/);
});

test('the platform build workflow tests all three native collectors before uploading the helper', () => {
  const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'native-system-font-discovery.yml'), 'utf8');
  for (const runner of ['ubuntu-latest', 'macos-latest', 'windows-latest']) assert.ok(workflow.includes(runner));
  assert.ok(workflow.includes('node scripts/build-system-font-discovery.js'));
  assert.ok(workflow.includes('BRIGHTDESK_REQUIRE_SYSTEM_FONT_HELPER: "1"'));
  assert.ok(workflow.includes('linux-font-discovery/acceptance/collector.acceptance.mjs'));
  assert.ok(workflow.includes('macos-font-discovery/acceptance/collector.acceptance.mjs'));
  assert.ok(workflow.includes('windows-font-discovery/acceptance/collector.acceptance.mjs'));
  assert.ok(workflow.includes('retention-days: 7'));
  const docker = fs.readFileSync(path.join(root, 'scripts', 'build-in-docker.sh'), 'utf8');
  assert.ok(docker.includes('gh run list'));
  assert.ok(docker.includes('--commit "$GITHUB_SHA"'));
  assert.ok(docker.includes('brightdesk-decks-system-font-helper-windows-$GITHUB_SHA'));
  assert.ok(docker.includes('install -m 0755'));
  assert.ok(docker.includes('actions:read'));

  assert.ok(workflow.includes('contents: read'));
  assert.ok(workflow.includes('npm ci --no-audit --no-fund'));
  assert.ok(workflow.includes('npx electron-builder --win nsis --x64 --publish never'));
  assert.ok(workflow.includes('npx electron-builder --mac dmg pkg zip --universal --publish never'));
  assert.ok(workflow.includes('npx electron-builder --linux AppImage deb --x64 --publish never'));
  assert.ok(workflow.includes('verify-system-font-helper-packaging.js win release/apps/slides 1'));
  assert.ok(workflow.includes('verify-system-font-helper-packaging.js mac release/apps/slides 1'));
  assert.ok(workflow.includes('verify-system-font-helper-packaging.js linux release/apps/slides 1'));
  assert.ok(workflow.includes('npm run verify:product:win'));
  assert.ok(workflow.includes('npm run verify:product:mac'));
  assert.ok(workflow.includes('npm run verify:product:linux'));
  assert.doesNotMatch(workflow, /npm publish|gh release create|git push|softprops\/action-gh-release/);
});

test('vendored native collector source is present and no Aptos binary is bundled', () => {
  const vendor = path.join(root, 'vendor', 'brightdesk-type-preview');
  for (const file of [
    'native/linux-font-discovery/src/main.c',
    'native/macos-font-discovery/Sources/BrightdeskFontDiscoveryCore/FontDiscovery.swift',
    'native/windows-font-discovery/src/main.cpp',
    'src/native-system-fonts.mjs',
    'src/system-fonts.mjs',
    'src/font-catalogue.mjs'
  ]) assert.equal(fs.statSync(path.join(vendor, file)).isFile(), true, file);

  const vendoredFiles = fs.readdirSync(vendor, { recursive: true }).map(String);
  assert.equal(vendoredFiles.some(file => /\.(ttf|otf|ttc|woff2?|eot)$/i.test(file)), false);
});

#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const PACKAGE_NAME = 'Brightdesk Decks';
const APP_ID = 'slides';
const ADDON_RELATIVE_PATH = [
  'app.asar.unpacked',
  'src',
  'native',
  'deckcraft',
  'index.node'
];

const PLATFORM_APP_PATH = Object.freeze({
  win: ['win-unpacked', 'resources'],
  mac: ['mac-universal', 'Brightdesk Decks.app', 'Contents', 'Resources'],
  linux: ['linux-unpacked', 'resources']
});

function packagedAddonPath(platform) {
  const appPath = PLATFORM_APP_PATH[platform];
  if (!appPath) throw new Error('Choose win, mac or linux.');
  return path.join(ROOT, 'release', 'apps', APP_ID, ...appPath, ...ADDON_RELATIVE_PATH);
}

function verifyPackagedDeckCraft(platform = process.argv[2]) {
  const addonPath = packagedAddonPath(platform);
  if (!fs.existsSync(addonPath) || !fs.statSync(addonPath).isFile()) {
    throw new Error('The packaged ' + PACKAGE_NAME + ' native addon is missing: ' + addonPath);
  }

  // Load the addon from Electron Builder's real app.asar.unpacked resource
  // directory, not from the source tree or Cargo target directory.
  const addon = require(addonPath);
  assert.equal(typeof addon.engineInfo, 'function');
  assert.equal(typeof addon.importPptx, 'function');
  assert.equal(typeof addon.exportPptx, 'function');

  const info = addon.engineInfo();
  assert.equal(info.name, 'Brightdesk Decks Native Presentation Adapter');
  assert.equal(info.deckcraftVersion, '0.20.0');
  assert.equal(info.localProcessing, true);
  assert.equal(info.networkAccess, false);
  assert.ok(Number.isFinite(info.maxPptxBytes) && info.maxPptxBytes > 0);

  // A malformed synthetic byte buffer must be rejected safely by the loaded
  // Rust parser. The adapter performs no network access or customer-data IO.
  assert.throws(
    () => addon.importPptx(Buffer.from('not a PowerPoint file', 'utf8')),
    /PPTX|package|file|zip|invalid/i
  );

  process.stdout.write('Verified packaged ' + PACKAGE_NAME + ' Rust addon on ' + platform + '.\n');
  process.stdout.write(JSON.stringify({
    engine: info.name,
    deckcraftVersion: info.deckcraftVersion,
    localProcessing: info.localProcessing,
    networkAccess: info.networkAccess,
    addon: path.relative(ROOT, addonPath)
  }, null, 2) + '\n');
  return { addonPath, info };
}

if (require.main === module) {
  try {
    verifyPackagedDeckCraft();
  } catch (error) {
    process.stderr.write((error && error.stack) || String(error));
    process.stderr.write('\n');
    process.exitCode = 1;
  }
}

module.exports = { packagedAddonPath, verifyPackagedDeckCraft };

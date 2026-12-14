#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const TARGETS = Object.freeze({
  win: Object.freeze({
    platform: 'win32',
    helperName: 'brightdesk-directwrite-discovery.exe',
    executable: false
  }),
  mac: Object.freeze({
    platform: 'darwin',
    helperName: 'brightdesk-font-discovery',
    executable: true
  }),
  linux: Object.freeze({
    platform: 'linux',
    helperName: 'brightdesk-fontconfig-discovery',
    executable: true
  })
});

function helperPathFor(target) {
  return path.join(ROOT, 'native', 'system-font-discovery', target.helperName);
}

function validateStagedHelper(target, helperPath = helperPathFor(target)) {
  let info;
  try {
    info = fs.statSync(helperPath);
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') {
      throw new Error(
        'The ' + target.platform + ' system-font helper is not staged. Build it on a ' +
        target.platform + ' runner and place ' + target.helperName +
        ' in native/system-font-discovery before cross-platform packaging.'
      );
    }
    throw error;
  }
  if (!info.isFile() || info.size === 0) {
    throw new Error('The staged ' + target.platform + ' system-font helper must be a non-empty regular file.');
  }
  if (target.executable) {
    try {
      fs.accessSync(helperPath, fs.constants.X_OK);
    } catch {
      throw new Error('The staged ' + target.platform + ' system-font helper must be executable.');
    }
  }
  return helperPath;
}

function ensureSystemFontHelper(platform) {
  const target = TARGETS[platform];
  if (!target) throw new TypeError('platform must be win, mac, or linux.');

  if (process.platform === target.platform) {
    const result = spawnSync(process.execPath, [path.join(__dirname, 'build-system-font-discovery.js')], {
      cwd: ROOT,
      stdio: 'inherit',
      shell: false,
      env: process.env
    });
    if (result.error) throw result.error;
    if (result.status !== 0) {
      throw new Error('Native ' + target.platform + ' helper build failed with exit code ' + String(result.status));
    }
  }

  return validateStagedHelper(target);
}

if (require.main === module) {
  try {
    const helper = ensureSystemFontHelper(process.argv[2]);
    console.log('Verified target-platform system-font helper:', path.relative(ROOT, helper));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { TARGETS, helperPathFor, validateStagedHelper, ensureSystemFontHelper };

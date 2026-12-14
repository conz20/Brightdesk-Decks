#!/usr/bin/env node
'use strict';

const path = require('node:path');
const { verifySystemFontHelperPackaging } = require('./verify-system-font-helper-packaging');

function verifyMacOSSystemFontHelpers(options = {}) {
  return verifySystemFontHelperPackaging({
    ...options,
    platform: 'mac'
  });
}

if (require.main === module) {
  try {
    const result = verifyMacOSSystemFontHelpers({
      releaseRoot: path.resolve(process.argv[2] || path.join(__dirname, '..', 'release'))
    });
    console.log('Verified the universal Brightdesk system-font helper in ' + result.verifiedHelpers.length + ' macOS app bundle(s):');
    for (const item of result.verifiedHelpers) {
      console.log('- ' + path.relative(process.cwd(), item.resourcesDirectory) + ': arm64 + x86_64');
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { verifyMacOSSystemFontHelpers };

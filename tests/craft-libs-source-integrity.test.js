'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', 'native', 'deckcraft-adapter', 'vendor', 'craft-libs-local');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'UPSTREAM.json'), 'utf8'));

function gitBlobSha(bytes) {
  const header = Buffer.from('blob ' + bytes.length + '\0', 'utf8');
  return crypto.createHash('sha1').update(header).update(bytes).digest('hex');
}

test('vendored Craft source matches the exact upstream Git blob hashes', () => {
  assert.equal(manifest.upstreamCommit, 'b8016a3ca7023cec1648e523267e96531e5eae01');
  assert.equal(manifest.licenseChoice, 'MIT');
  assert.equal(Object.keys(manifest.sourceFiles).length, manifest.sourceFileCount);
  for (const [relativePath, expectedSha] of Object.entries(manifest.sourceFiles)) {
    const bytes = fs.readFileSync(path.join(root, relativePath));
    assert.equal(gitBlobSha(bytes), expectedSha, 'Craft source changed: ' + relativePath);
  }
  for (const [relativePath, expectedSha] of Object.entries(manifest.originalManifests)) {
    const bytes = fs.readFileSync(path.join(root, relativePath));
    assert.equal(gitBlobSha(bytes), expectedSha, 'Original Craft manifest changed: ' + relativePath);
  }
  for (const [relativePath, expectedSha] of Object.entries(manifest.thirdPartyNotices)) {
    const bytes = fs.readFileSync(path.join(root, relativePath));
    assert.equal(gitBlobSha(bytes), expectedSha, 'Craft licence/notice changed: ' + relativePath);
  }
});

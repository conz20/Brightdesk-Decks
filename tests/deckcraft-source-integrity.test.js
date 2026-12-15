'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', 'vendor', 'deckcraft-source');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'UPSTREAM.json'), 'utf8'));

function gitBlobSha(bytes) {
  const header = Buffer.from(\`blob \${bytes.length}\0\`, 'utf8');
  return crypto.createHash('sha1').update(header).update(bytes).digest('hex');
}

test('vendored DeckCraft source matches the pinned upstream Git blobs', () => {
  assert.equal(manifest.upstreamCommit, '720c81d951b5e74f4c3d547334a27fc89d952405');
  assert.equal(manifest.licenseChoice, 'MIT');
  assert.equal(Object.keys(manifest.files).length, manifest.importedFileCount);
  for (const [relativePath, expectedSha] of Object.entries(manifest.files)) {
    const bytes = fs.readFileSync(path.join(root, relativePath));
    assert.equal(gitBlobSha(bytes), expectedSha, \`Upstream source changed: \${relativePath}\`);
  }
});

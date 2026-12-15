#!/usr/bin/env node
'use strict';
const fs = require('node:fs'); const path = require('node:path'); const { spawnSync } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const NATIVE_ROOT = path.join(ROOT, 'native', 'deckcraft-adapter');
const OUTPUT = path.join(ROOT, 'src', 'native', 'deckcraft', 'index.node');
const MANIFEST = path.join(NATIVE_ROOT, 'Cargo.toml'); const RUST_VERSION = '1.100.1';
function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: options.cwd || NATIVE_ROOT, stdio: options.capture ? 'pipe' : 'inherit', encoding: options.capture ? 'utf8' : undefined, windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(command + ' ' + args.join(' ') + ' failed with exit code ' + result.status + (options.capture ? '. ' + (result.stdout || '') + (result.stderr || '') : '.'));
  return options.capture ? (result.stdout || '').trim() : '';
}
function ensureToolchain() { const actual = run('rustc', ['--version'], { capture: true }); if (!actual.startsWith('rustc ' + RUST_VERSION + ' ')) throw new Error('Decks native builds require Rust ' + RUST_VERSION + '; found ' + actual + '.'); }
function buildTarget(target) { run('rustup', ['target', 'add', target]); run('cargo', ['build', '--release', '--manifest-path', MANIFEST, '--target', target], { cwd: NATIVE_ROOT }); }
function binaryFor(target, extension, prefix = '') { return path.join(NATIVE_ROOT, 'target', target, 'release', prefix + 'brightdesk_deckcraft_native' + extension); }
function build() {
  ensureToolchain(); fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
  if (process.platform === 'win32') { const target = 'x86_64-pc-windows-msvc'; buildTarget(target); fs.copyFileSync(binaryFor(target, '.dll'), OUTPUT); }
  else if (process.platform === 'linux') { const target = 'x86_64-unknown-linux-gnu'; buildTarget(target); fs.copyFileSync(binaryFor(target, '.so', 'lib'), OUTPUT); }
  else if (process.platform === 'darwin') { const x64 = 'x86_64-apple-darwin', arm64 = 'aarch64-apple-darwin'; buildTarget(x64); buildTarget(arm64); run('lipo', ['-create', binaryFor(x64, '.dylib', 'lib'), binaryFor(arm64, '.dylib', 'lib'), '-output', OUTPUT], { cwd: ROOT }); }
  else throw new Error('Decks native packaging does not support platform ' + process.platform + '.');
  if (!fs.existsSync(OUTPUT) || fs.statSync(OUTPUT).size === 0) throw new Error('The DeckCraft Node-API binary was not produced at ' + OUTPUT + '.');
  process.stdout.write('Built Brightdesk Decks native engine: ' + OUTPUT + '\n'); return OUTPUT;
}
if (require.main === module) { try { build(); } catch (error) { process.stderr.write((error && error.stack) || String(error)); process.stderr.write('\n'); process.exit(1); } }
module.exports = { build, ensureToolchain, buildTarget, binaryFor, OUTPUT };

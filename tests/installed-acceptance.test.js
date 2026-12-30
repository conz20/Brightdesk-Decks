'use strict';

// The installed acceptance check (scripts/verify-installed-acceptance.js) is only as good as its stand-in internet.
// These checks prove the stand-in keeps what each request carried and that customer words are found in it, and that
// the local picture and the interrupted template writes the check relies on behave as it expects.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const { spawn } = require('node:child_process');

const { standInInternet, freePort } = require('../scripts/verify-offline-work.js');
const { findWords, makePicture, SystemWindows } = require('../scripts/verify-installed-acceptance.js');
const { createTemplateLibrary } = require('../src/template-library');
const { exportOfficeFile } = require('../src/file-service');

function send(port, ...parts) {
  return new Promise(resolve => {
    const socket = net.connect(port, '127.0.0.1', async () => {
      for (const part of parts) {
        socket.write(part);
        await new Promise(done => setTimeout(done, 100));
      }
    });
    socket.on('data', () => {});
    socket.on('error', () => {});
    socket.on('close', resolve);
    setTimeout(() => socket.destroy(), 1500);
  });
}

test('customer words in an address, a header or the start of a secure connection are found', async () => {
  const internet = await standInInternet();
  try {
    const marker = 'BDDtestmarker';
    await send(internet.port, `GET http://example.invalid/search?q=${encodeURIComponent(`Title ${marker} alpha`)} HTTP/1.1\r\nHost: example.invalid\r\n\r\n`);
    await send(internet.port, `POST http://example.invalid/ HTTP/1.1\r\nX-Slide: ${marker}\r\n\r\n`);
    internet.connected = true;
    // A secure connection begins with a greeting that names the server; a leaking product could hide words there.
    await send(internet.port, 'CONNECT telemetry.invalid:443 HTTP/1.1\r\n\r\n', Buffer.concat([Buffer.from([0x16, 0x03, 0x01]), Buffer.from(`${marker}.telemetry.invalid`)]));
    await send(internet.port, 'CONNECT github.com:443 HTTP/1.1\r\n\r\n', Buffer.from([0x16, 0x03, 0x01, 0x00, 0x05]));

    assert.deepEqual(internet.asked, ['http://example.invalid/search?q=Title%20BDDtestmarker%20alpha', 'http://example.invalid/', 'telemetry.invalid:443', 'github.com:443']);
    const found = findWords(internet.carried, [marker, `Title ${marker} alpha`]);
    assert.deepEqual(
      [...new Set(found.map(item => item.target))],
      ['http://example.invalid/search?q=Title%20BDDtestmarker%20alpha', 'http://example.invalid/', 'telemetry.invalid:443']
    );
    assert.equal(found.some(item => item.target === 'github.com:443'), false);
  } finally {
    internet.close();
  }
});

test('a request without customer words passes', () => {
  assert.deepEqual(findWords([{ target: 'github.com:443', bytes: Buffer.from('CONNECT github.com:443 HTTP/1.1\r\n\r\n') }], ['BDDtestmarker', '/tmp/brightdesk-accept-BDDtestmarker']), []);
});

test('the made-up picture is a real PNG file with the size asked for', () => {
  const picture = makePicture('BDDtestmarker', 64, 48);
  assert.deepEqual([...picture.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(picture.toString('latin1', 12, 16), 'IHDR');
  assert.equal(picture.readUInt32BE(16), 64);
  assert.equal(picture.readUInt32BE(20), 48);
  assert.equal(picture.toString('latin1', picture.length - 8, picture.length - 4), 'IEND');
  assert.notDeepEqual(makePicture('another seed'), picture);
});

test('a template import or rename stopped half way leaves the complete template as it was', async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-template-interrupted-'));
  try {
    const file = path.join(work, 'presentation BDDtestmarker.pptx');
    await exportOfficeFile({ kind: 'slides', slides: [{ title: 'Imported BDDtestmarker', body: 'Words', notes: 'Notes' }] }, file);
    const root = path.join(work, 'Templates');
    const library = createTemplateLibrary({ root, families: ['slides'], scan: async () => ({ status: 'not-scanned', scanner: null }) });
    const imported = await library.importFile(file);
    assert.equal(imported.ok, true);
    const { id, name } = imported.template;

    // The same leftovers the installed acceptance check makes: a half-written staging folder and a half-written rename.
    const half = path.join(root, '.staging', '00000000-0000-4000-8000-000000000000');
    fs.mkdirSync(half, { recursive: true });
    fs.writeFileSync(path.join(half, 'template.json'), '{"schemaVersion":1,"id":"00000000');
    const info = fs.readFileSync(path.join(root, 'Imported', id, 'template.json'), 'utf8');
    fs.writeFileSync(path.join(root, 'Imported', id, 'template.json.new'), info.slice(0, Math.floor(info.length / 2)));

    const listed = await library.list();
    assert.deepEqual(listed.map(item => [item.id, item.name]), [[id, name]]);
    await library.rename(id, 'Renamed BDDtestmarker');
    assert.equal((await library.list())[0].name, 'Renamed BDDtestmarker');
    assert.equal(fs.existsSync(path.join(root, 'Imported', id, 'template.json.new')), false);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

// The installed check answers the system's Open and Save windows in the program's main process, through Node's
// inspector. Here a plain Node process with a stand-in "electron" module plays the main process.
test('the Open and Save windows are answered in order, recorded, and cancelled when no answer waits', async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-system-windows-'));
  const port = await freePort();
  fs.mkdirSync(path.join(work, 'node_modules', 'electron'), { recursive: true });
  fs.writeFileSync(
    path.join(work, 'node_modules', 'electron', 'index.js'),
    "exports.dialog = { showSaveDialog: async () => { throw new Error('a real Save window'); }, showOpenDialog: async () => { throw new Error('a real Open window'); } };"
  );
  fs.writeFileSync(path.join(work, 'main.js'), "globalThis.dialog = require('electron').dialog; setInterval(() => {}, 1000);");
  const child = spawn(process.execPath, [`--inspect=127.0.0.1:${port}`, 'main.js'], { cwd: work, stdio: 'ignore' });
  let windows;
  try {
    windows = await SystemWindows.open(port);
    await windows.answer('save', '/customer/Exported BDDtestmarker.pptx');
    await windows.answer('open', '/customer/Chosen BDDtestmarker.pptx');
    const answers = await windows.run(`async () => [
      await globalThis.dialog.showSaveDialog({ id: 1, webContents: {} }, { defaultPath: 'Deck BDDtestmarker', filters: [{ name: 'PPTX', extensions: ['pptx'] }] }),
      await globalThis.dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'Office', extensions: ['pptx', 'docx'] }] }),
      await globalThis.dialog.showSaveDialog({ defaultPath: 'Nothing waits' })
    ]`);
    assert.deepEqual(answers, [
      { canceled: false, filePath: '/customer/Exported BDDtestmarker.pptx' },
      { canceled: false, filePaths: ['/customer/Chosen BDDtestmarker.pptx'] },
      { canceled: true, filePath: '' }
    ]);
    assert.deepEqual(await windows.asked(), [
      { kind: 'save', defaultPath: 'Deck BDDtestmarker', extensions: ['pptx'] },
      { kind: 'open', defaultPath: '', extensions: ['pptx', 'docx'] },
      { kind: 'save', defaultPath: 'Nothing waits', extensions: [] }
    ]);
  } finally {
    windows?.close();
    child.kill();
    fs.rmSync(work, { recursive: true, force: true });
  }
});

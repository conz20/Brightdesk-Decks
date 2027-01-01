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

const { standInInternet } = require('../scripts/verify-offline-work.js');
const vm = require('node:vm');
const { answerSystemWindows, findWords, makePicture, restoreSystemWindows } = require('../scripts/verify-installed-acceptance.js');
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

// The check sends these helpers to the program's main process as text, so they must work on their own there.
// What they make belongs to that other context, so it is compared as plain values.
const plain = value => JSON.parse(JSON.stringify(value));
function inFreshMainProcess() {
  const own = { save: async () => ({ canceled: true, own: 'save' }), open: async () => ({ canceled: true, filePaths: [], own: 'open' }) };
  const electron = { dialog: { showSaveDialog: own.save, showOpenDialog: own.open } };
  const context = vm.createContext({});
  const run = (helper, value) => vm.runInContext(`(${helper})`, context)(electron, value);
  return { electron, own, run, asked: () => vm.runInContext('globalThis.brightdeskTestWindows.asked', context) };
}

test('the Save and Open windows are answered in order with the files chosen, and a window nobody expected is cancelled', async () => {
  const main = inFreshMainProcess();
  const window = { id: 1 };
  assert.equal(main.run(answerSystemWindows, { save: ['/work/Copy.pptx', '/work/Copy.pdf'], open: ['/work/Copy.pptx'] }), true);
  const { dialog } = main.electron;
  assert.deepEqual(plain(await dialog.showSaveDialog(window, { defaultPath: 'Deck.pptx', filters: [{ name: 'PPTX presentation', extensions: ['pptx'] }] })), { canceled: false, filePath: '/work/Copy.pptx' });
  assert.deepEqual(plain(await dialog.showSaveDialog({ defaultPath: 'Deck.pdf', filters: [{ name: 'PDF document', extensions: ['pdf'] }] })), { canceled: false, filePath: '/work/Copy.pdf' });
  assert.deepEqual(plain(await dialog.showOpenDialog(window, { properties: ['openFile'], filters: [{ extensions: ['pptx', 'bdesk'] }] })), { canceled: false, filePaths: ['/work/Copy.pptx'] });
  assert.deepEqual(plain(await dialog.showSaveDialog(window, { title: 'Unexpected' })), { canceled: true });
  assert.deepEqual(plain(await dialog.showOpenDialog(window, { title: 'Choose a folder for the pictures' })), { canceled: true, filePaths: [] });
  assert.deepEqual(
    plain(main.asked()).map(item => [item.kind, item.answered, item.extensions.join(',')]),
    [
      ['save', '/work/Copy.pptx', 'pptx'],
      ['save', '/work/Copy.pdf', 'pdf'],
      ['open', '/work/Copy.pptx', 'pptx,bdesk'],
      ['save', null, ''],
      ['open', null, '']
    ]
  );
  assert.equal(main.asked()[0].defaultPath, 'Deck.pptx');
  assert.equal(main.asked()[4].title, 'Choose a folder for the pictures');
});

test('answering again starts a new list, and the program gets its own windows back afterwards', async () => {
  const main = inFreshMainProcess();
  main.run(answerSystemWindows, { save: ['/work/first.pptx'] });
  await main.electron.dialog.showSaveDialog({}, {});
  main.run(answerSystemWindows, { open: ['/work/first.pptx'] });
  assert.deepEqual(plain(main.asked()), []);
  assert.deepEqual(plain(await main.electron.dialog.showSaveDialog({}, {})), { canceled: true });
  assert.equal(main.run(restoreSystemWindows), true);
  assert.equal(main.electron.dialog.showSaveDialog, main.own.save);
  assert.equal(main.electron.dialog.showOpenDialog, main.own.open);
});

test('putting the windows back without having answered them changes nothing', () => {
  const main = inFreshMainProcess();
  assert.equal(main.run(restoreSystemWindows), false);
  assert.equal(main.electron.dialog.showSaveDialog, main.own.save);
});

// The PowerPoint template the check imports through the Open window, written the same way, must pass Decks' own import
// checks and keep its words; otherwise "OF-004 template import through the Open window" would wait for a template that
// never appears.
test('a PowerPoint file written like the check writes it is kept as a template with its words', async () => {
  const { exportOfficeFile, openOfficeFile } = require('../src/file-service');
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'decks-template-import-'));
  try {
    const file = path.join(folder, 'Pitch template zz1.pptx');
    await exportOfficeFile({ kind: 'slides', title: 'Pitch template zz1', slides: [{ title: 'Pitch zz1', body: 'Opening line zz1', notes: '' }] }, file);
    const library = createTemplateLibrary({ root: path.join(folder, 'Templates'), families: ['slides'] });
    const imported = await library.importFile(file);
    assert.equal(imported.ok, true, imported.message);
    assert.ok((await library.list()).some(item => item.id === imported.template.id));
    assert.match(JSON.stringify((await openOfficeFile(file, {})).slides), /Opening line zz1/);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test('the check runs the template import through the Open window', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'verify-installed-acceptance.js'), 'utf8');
  assert.match(source, /cases\.check\('OF-004 template import through the Open window'/);
  assert.doesNotMatch(source, /id: 'OF-004 Import button, pictures and video'/);
});

// "OF-004 pictures of the slides" answers the folder window with a folder and waits for one PNG picture per slide there;
// Decks' own picture writer must write exactly that, or the case would wait for pictures that never come.
test('the pictures writer puts one PNG picture per slide in the chosen folder', async () => {
  const { savePictures } = require('../src/decks-handouts');
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'decks-slide-pictures-'));
  try {
    const count = await savePictures(folder, 'Deck zz1', [makePicture('first'), makePicture('second')]);
    assert.equal(count, 2);
    const names = fs.readdirSync(folder).sort();
    assert.deepEqual(names, ['Deck zz1 slide 1.png', 'Deck zz1 slide 2.png']);
    const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of names) assert.ok(fs.readFileSync(path.join(folder, name)).subarray(0, 8).equals(signature), name);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test('the folder window is answered with the chosen folder, as Decks asks for it', async () => {
  const electron = { dialog: { showSaveDialog: async () => ({ canceled: true }), showOpenDialog: async () => ({ canceled: true, filePaths: [] }) } };
  const context = vm.createContext({});
  vm.runInContext(`(${answerSystemWindows})`, context)(electron, { open: ['/work/Pictures'] });
  const answer = await electron.dialog.showOpenDialog({ id: 1 }, { title: 'Choose a folder for the pictures', properties: ['openDirectory', 'createDirectory'] });
  assert.deepEqual(JSON.parse(JSON.stringify(answer)), { canceled: false, filePaths: ['/work/Pictures'] });
  assert.equal(JSON.parse(JSON.stringify(vm.runInContext('globalThis.brightdeskTestWindows.asked', context)))[0].title, 'Choose a folder for the pictures');
});

test('the check saves pictures of the slides through the folder window', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'verify-installed-acceptance.js'), 'utf8');
  assert.match(source, /cases\.check\('OF-004 pictures of the slides'/);
  assert.doesNotMatch(source, /id: 'OF-004 pictures and video'/);
});

// The installed check now makes a video through File > Export > Video, so it must no longer list
// making a video among the steps it does not run.
test('the check makes a video through the Save window and no longer lists it as not run', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'verify-installed-acceptance.js'), 'utf8');
  assert.match(source, /cases\.check\('OF-004 video'/);
  assert.doesNotMatch(source, /id: 'OF-004 video'/);
});

test('the installed check reads the Find result from every status message, not only the last one', () => {
  const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'scripts', 'verify-installed-acceptance.js'), 'utf8');
  assert.match(source, /new MutationObserver\(\(\) => window\.brightdeskTestStatus\.push\(status\.textContent\)\)/);
  assert.match(source, /window\.brightdeskTestStatus \|\| \[\]/);
});

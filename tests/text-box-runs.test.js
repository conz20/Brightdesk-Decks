const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const JSZip = require('jszip');
const PptxGenJS = require('pptxgenjs');
const { exportOfficeFile, openOfficeFile } = require('../src/file-service.js');
const { createNativeSourceSnapshot } = require('../src/deckcraft-presentation-adapter.js');
const content = require('../src/slide-content.js');
const textStyle = require('../src/slide-text-style.js');
const slidesService = require('../src/slides-service.js');
const slideObjects = require('../src/slide-objects-service.js');

async function inFolder(work) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'decks-runs-'));
  try {
    return await work(name => path.join(folder, name));
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

const run = (text, look = '', inside = '') => `<a:r><a:rPr lang="en-GB"${look}>${inside}</a:rPr><a:t>${text}</a:t></a:r>`;
const box = (paragraphs, list = '') =>
  `<p:sp><p:nvSpPr><p:cNvPr id="4" name="Words"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="914400" y="914400"/><a:ext cx="6000000" cy="1800000"/></a:xfrm></p:spPr>` +
  `<p:txBody><a:bodyPr/><a:lstStyle/>${paragraphs.map(runs => `<a:p>${list ? `<a:pPr>${list}</a:pPr>` : ''}${runs}</a:p>`).join('')}</p:txBody></p:sp>`;

// A PowerPoint file with a Calibri theme, holding the shapes given.
async function makeFile(file, shapes) {
  const deck = new PptxGenJS();
  deck.theme = { headFontFace: 'Georgia', bodyFontFace: 'Calibri' };
  deck.addSlide().addText('x', { x: 1, y: 1, w: 1, h: 1 });
  const zip = await JSZip.loadAsync(await deck.write({ outputType: 'nodebuffer' }));
  const xml = await zip.file('ppt/slides/slide1.xml').async('string');
  zip.file('ppt/slides/slide1.xml', xml.replace(/<p:sp>[^]*<\/p:sp>/, shapes));
  fs.writeFileSync(file, await zip.generateAsync({ type: 'nodebuffer' }));
}
const boxIn = slide => slide.objects.find(item => item.type === 'text');
const openBox = shapes =>
  inFolder(async at => {
    await makeFile(at('in.pptx'), shapes);
    return boxIn((await openOfficeFile(at('in.pptx'))).slides[0]);
  });

test('a PowerPoint text box keeps words with different fonts, sizes, bold and colours', async () => {
  const item = await openBox(
    box([
      run('Big ', ' sz="2400" b="1"', '<a:latin typeface="Lobster"/>') +
        run('plain ') +
        run('code', ' sz="1050"', '<a:solidFill><a:srgbClr val="C00000"/></a:solidFill><a:latin typeface="Courier New"/>')
    ])
  );
  assert.equal(item.text, 'Big plain code');
  assert.equal(item.size, 24);
  assert.equal(item.bold, true);
  assert.deepEqual(item.runs, [
    { text: 'Big ' },
    { text: 'plain ', font: 'Calibri', size: 18, bold: false },
    { text: 'code', font: 'Courier New', size: 10.5, bold: false, colour: '#C00000' }
  ]);
});

test('a text box whose words all look the same has no runs', async () => {
  const item = await openBox(box([run('Same ', ' sz="2000" i="1"') + run('look', ' sz="2000" i="1"')]));
  assert.equal(item.text, 'Same look');
  assert.equal(item.italic, true);
  assert.equal(item.runs, undefined);
});

test('runs over a line break in a bulleted list survive opening, saving and opening again', () =>
  inFolder(async at => {
    await makeFile(
      at('in.pptx'),
      box([run('One ') + run('bold', ' b="1"'), run('Two', ' b="1"') + run(' end', '', '<a:solidFill><a:srgbClr val="2E7D32"/></a:solidFill>')], '<a:buChar char="•"/>')
    );
    const expected = [{ text: 'One ' }, { text: 'bold\nTwo', bold: true }, { text: ' end', colour: '#2E7D32' }];
    const first = await openOfficeFile(at('in.pptx'));
    const item = boxIn(first.slides[0]);
    assert.equal(item.text, 'One bold\nTwo end');
    assert.equal(item.list, 'bullet');
    assert.deepEqual(item.runs, expected);
    const { deckcraftModelJson: _model, deckcraftSourceSnapshot: _source, ...plain } = first;
    await exportOfficeFile(plain, at('out.pptx'));
    const again = boxIn((await openOfficeFile(at('out.pptx'))).slides[0]);
    assert.equal(again.text, 'One bold\nTwo end');
    assert.equal(again.list, 'bullet');
    assert.deepEqual(again.runs, expected);
  }));

const textBox = given => ({ type: 'text', ...content.begin('text', { text: 'Hello', ...given }) });

test('runs are checked like the box, dropped when their words differ, and limited in number', () => {
  const loose = textBox({ runs: [{ text: 'Hel', bold: true }] });
  content.check(loose);
  assert.equal(loose.runs, undefined);
  assert.equal(loose.text, 'Hello');

  const good = textBox({ runs: [{ text: 'He', bold: true }, { text: 'llo', font: 'Lobster', size: 10.5, colour: null }] });
  content.check(good);
  assert.equal(good.runs.length, 2);

  assert.throws(() => content.check(textBox({ runs: [{ text: 'Hello', font: '<script>' }] })), /runs/);
  assert.throws(() => content.check(textBox({ runs: [{ text: 'Hello', size: 7 }] })), /runs/);
  assert.throws(() => content.check(textBox({ runs: [{ text: 'Hello', shadow: true }] })), /runs/);
  const many = 'a'.repeat(content.MAX_RUNS + 1);
  assert.throws(() => content.check(textBox({ text: many, runs: [...many].map((letter, index) => ({ text: letter, bold: index % 2 === 0 })) })), /runs/);
});

test("runs survive saving and reopening Decks' own format, and new words without looks drop them", () => {
  const runs = [{ text: 'He', bold: true }, { text: 'llo' }];
  const slide = { id: 'a', title: 'One', body: '', notes: '', layout: 'blank', objects: [{ id: 'shape-runs0001', ...textBox({ runs }) }] };
  const presentation = JSON.parse(JSON.stringify({ modelVersion: slidesService.MODEL_VERSION, current: 0, slides: [slide] }));
  slidesService.normalizePresentation(presentation);
  const item = presentation.slides[0].objects[0];
  assert.deepEqual(item.runs, runs);

  // A run is checked when the file is opened, as the box is.
  const broken = JSON.parse(JSON.stringify(presentation));
  broken.slides[0].objects[0].runs[0].size = 500;
  assert.throws(() => slidesService.normalizePresentation(broken), /runs/);

  slideObjects.updateSlideObject(presentation.slides[0], item.id, { text: 'Goodbye' });
  assert.equal(item.text, 'Goodbye');
  assert.equal(item.runs, undefined);
});

test('the native snapshot changes when only the runs change', () => {
  const slide = { id: 'a', title: 'One', body: '', notes: '', layout: 'blank', objects: [{ id: 'shape-runs0001', ...textBox({}) }] };
  const before = createNativeSourceSnapshot([slide]);
  const withRuns = { ...slide, objects: [{ ...slide.objects[0], runs: [{ text: 'Hello', italic: true }] }] };
  assert.notEqual(createNativeSourceSnapshot([withRuns]), before);
});

test('words are cut into lines and pieces, with runs going over line breaks', () => {
  assert.deepEqual(textStyle.piecesOf('Ab\ncd', [{ text: 'A' }, { text: 'b\nc', bold: true }, { text: 'd' }]), [
    [
      { text: 'A', look: {}, at: 0 },
      { text: 'b', look: { bold: true }, at: 1 }
    ],
    [
      { text: 'c', look: { bold: true }, at: 1 },
      { text: 'd', look: {}, at: 2 }
    ]
  ]);
  // Runs that do not hold the words are not used.
  assert.deepEqual(textStyle.piecesOf('Ab', [{ text: 'A', bold: true }]), [[{ text: 'Ab', look: {}, at: 0 }]]);
  assert.deepEqual(
    textStyle.tidyRuns('Hi there', [{ text: 'Hi', bold: true, size: 18 }, { text: ' ', size: 18 }, { text: 'there', bold: false }], { size: 18, bold: false }),
    [{ text: 'Hi', bold: true }, { text: ' there' }]
  );
  assert.equal(textStyle.tidyRuns('Hi', [{ text: 'Hi', bold: false }], { bold: false }), undefined);
});

// Just enough of a page for drawing a text box and reading it back.
function fakePage() {
  const node = (nodeName, extra = {}) => {
    const element = {
      nodeName,
      nodeType: 1,
      style: {},
      dataset: {},
      className: '',
      childNodes: [],
      get childElementCount() {
        return this.childNodes.filter(child => child.nodeType === 1).length;
      },
      replaceChildren(...children) {
        this.childNodes = children;
      },
      get textContent() {
        return this.childNodes.map(child => (child.nodeType === 3 ? child.data : child.textContent)).join('');
      },
      set textContent(words) {
        this.childNodes = [{ nodeType: 3, nodeName: '#text', data: String(words) }];
      },
      ...extra
    };
    return element;
  };
  return { createElement: name => node(name.toUpperCase()), createTextNode: data => ({ nodeType: 3, nodeName: '#text', data }) };
}

test('a text box draws each run as its own piece and reads typed words back into their runs', () => {
  const before = globalThis.document;
  globalThis.document = fakePage();
  try {
    const item = { text: 'Big small\nred', size: 20, bold: false, colour: '#112233', runs: [{ text: 'Big', size: 40, font: 'Lobster' }, { text: ' small\n' }, { text: 'red', colour: '#C00000', bold: true }] };
    const element = document.createElement('div');
    textStyle.paint(element, { ...item, align: 'left' }, item.text, item.runs);
    const [big, small, , red] = element.childNodes;
    assert.equal(element.style.color, 'inherit');
    assert.equal(big.textContent, 'Big');
    assert.equal(big.style.fontSize, '2.0000em');
    assert.equal(big.style.fontFamily, '"Lobster", Inter, system-ui, sans-serif');
    assert.equal(small.style.color, '#112233');
    assert.equal(red.style.color, '#C00000');
    assert.equal(red.style.fontWeight, '700');
    assert.equal(element.textContent, item.text);

    // Typing inside a piece joins its run; words outside any piece take the box look.
    big.textContent = 'Bigger';
    element.childNodes.push({ nodeType: 3, nodeName: '#text', data: '!' });
    const found = textStyle.readRuns(element, item.runs);
    assert.deepEqual(textStyle.tidyRuns('Bigger small\nred!', found, item), [
      { text: 'Bigger', font: 'Lobster', size: 40 },
      { text: ' small\n' },
      { text: 'red', bold: true, colour: '#C00000' },
      { text: '!' }
    ]);
    // Anything unexpected in the box means the runs are not trusted.
    element.childNodes.push(document.createElement('div'));
    assert.equal(textStyle.readRuns(element, item.runs), null);

    const list = document.createElement('div');
    textStyle.paint(list, { ...item, list: 'bullet' }, item.text, item.runs);
    assert.deepEqual(
      list.childNodes.map(line => [line.dataset.mark, line.textContent]),
      [
        ['•', 'Big small'],
        ['•', 'red']
      ]
    );
  } finally {
    globalThis.document = before;
  }
});

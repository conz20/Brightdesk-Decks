const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const JSZip = require('jszip');
const { exportOfficeFile, openOfficeFile, validateProject } = require('../src/file-service.js');
const { nameOf } = require('../src/deck-pptx.js');
const objects = require('../src/slide-objects-service.js');
const slides = require('../src/slides-service.js');

const picture = 'data:image/png;base64,AAAABBBB';
const movie = 'data:video/mp4;base64,AAAACCCC';
const pictures = { [nameOf(picture)]: picture, [nameOf(movie)]: movie };
const withoutIds = list => list.map(({ id: _id, ...rest }) => rest);

async function thereAndBack(list, look, more = {}) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'decks-pptx-'));
  const file = path.join(folder, 'deck.pptx');
  try {
    await exportOfficeFile(
      {
        kind: 'slides',
        title: 'Deck',
        theme: 'paper',
        slides: list,
        pictures,
        ...more
      },
      file
    );
    const zip = await JSZip.loadAsync(fs.readFileSync(file));
    await look?.(zip);
    return await openOfficeFile(file);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}
const read = (zip, name) => zip.file(name).async('string');

test('pictures, text boxes, tables and videos survive a PowerPoint file', async () => {
  const slide = slides.createSlide({
    title: 'Sales & more',
    body: 'First\nSecond',
    layout: 'title-and-content'
  });
  const add = (type, given) => objects.createSlideObject(slide, type, given);
  add('picture', {
    picture: nameOf(picture),
    x: 96,
    y: 192,
    width: 480,
    height: 240,
    rotation: 15,
    label: 'Our <shop>'
  });
  add('text', {
    text: 'One\nTwo words',
    x: 48,
    y: 480,
    width: 288,
    height: 96,
    size: 24,
    bold: true,
    italic: true,
    underline: true,
    colour: '#B3261E',
    fill: '#FFF4CE',
    align: 'center',
    list: 'number',
    label: 'Text box'
  });
  add('table', {
    cells: [
      ['Item', '007'],
      ['Pen & ink', ' 2 ']
    ],
    accent: '#1F7A4D',
    size: 14,
    x: 600,
    y: 480,
    width: 480,
    height: 96
  });
  add('rectangle', {
    x: 960,
    y: 96,
    width: 96,
    height: 96,
    label: 'Rectangle'
  });
  add('video', {
    video: nameOf(movie),
    poster: nameOf(picture),
    x: 720,
    y: 240,
    width: 384,
    height: 192,
    label: 'Clip'
  });
  const back = await thereAndBack([slide]);
  const [found] = back.slides;
  assert.equal(found.title, 'Sales & more');
  assert.equal(found.body, 'First\nSecond');
  assert.deepEqual(withoutIds(found.objects), withoutIds(slide.objects));
  assert.deepEqual(back.pictures, pictures);
  assert.deepEqual(back.warnings, []);
});

test('every kind of chart is a real PowerPoint chart and comes back', async () => {
  const kinds = ['column', 'stacked', 'bar', 'line', 'area', 'pie', 'doughnut', 'scatter'];
  const list = kinds.map(kind => {
    const slide = slides.createSlide({ title: kind, layout: 'title-only' });
    const isRound = ['pie', 'doughnut'].includes(kind);
    const cells = [
      ['', 'Pens', 'Books'],
      ['1', '5', '2'],
      ['2', '', '4.5'],
      ['3', '6', '-9']
    ].map(row => (isRound ? row.slice(0, 2) : row));
    if (isRound) cells[2][1] = '3';
    objects.createSlideObject(slide, 'chart', {
      kind,
      title: `Sales ${kind}`,
      cells
    });
    return slide;
  });
  const back = await thereAndBack(list, async zip => {
    const charts = Object.keys(zip.files).filter(name => /^ppt\/charts\/chart\d+\.xml$/.test(name));
    assert.equal(charts.length, 8);
    for (const name of charts) assert.doesNotMatch(await read(zip, name), /<c:v><\/c:v>/, 'PowerPoint needs a gap to be left out');
  });
  back.slides.forEach((slide, index) => {
    const [item] = slide.objects;
    const [given] = list[index].objects;
    assert.equal(slide.layout, 'title-only');
    assert.deepEqual({ kind: item.kind, title: item.title, cells: item.cells }, { kind: given.kind, title: given.title, cells: given.cells });
  });
});

test('the look and the layout of the title and text come back', async () => {
  const slide = slides.createSlide({
    title: 'Hello',
    body: 'World',
    layout: 'title-slide',
    textStyle: {
      title: { size: 54, colour: '#2B52C0' },
      body: { list: 'bullet', italic: true }
    }
  });
  const blank = slides.createSlide({ title: '', body: '', layout: 'blank' });
  const back = await thereAndBack([slide, blank]);
  assert.equal(back.slides[0].layout, 'title-slide');
  assert.deepEqual(back.slides[0].textStyle, slide.textStyle);
  assert.equal(back.slides[1].layout, 'blank');
  assert.equal(back.slides[1].title, '');
});

test('a slide made in PowerPoint keeps its title, text, text boxes and shapes apart', async () => {
  const JSZip_ = new JSZip();
  const place = (x, y) => `<a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="1219200" cy="609600"/></a:xfrm>`;
  const words = text => `<p:txBody><a:bodyPr/><a:p><a:r><a:rPr sz="2400" b="1"/><a:t>${text}</a:t></a:r><a:br/><a:r><a:t>next</a:t></a:r></a:p></p:txBody>`;
  const shape = (id, name, ph, geometry, body) =>
    `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr/><p:nvPr>${ph}</p:nvPr></p:nvSpPr><p:spPr>${geometry}</p:spPr>${body}</p:sp>`;
  const names =
    'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const xml = `<?xml version="1.0"?><p:sld ${names}><p:cSld><p:spTree>${[
    shape(9, 'Box', '', `${place(609600, 609600)}<a:prstGeom prst="rect"/>`, words('In a box')),
    shape(2, 'Title 1', '<p:ph type="title"/>', '', words('The title')),
    shape(3, 'Content', '<p:ph idx="1"/>', '', words('The text')),
    shape(4, 'Slide Number', '<p:ph type="sldNum" idx="12"/>', '', words('7')),
    shape(
      5,
      'Oval',
      '',
      `${place(1219200, 1219200)}<a:prstGeom prst="ellipse"/><a:solidFill><a:srgbClr val="1F7A4D"/></a:solidFill>`,
      '<p:txBody><a:bodyPr/><a:p/></p:txBody>'
    )
  ].join('')}</p:spTree></p:cSld></p:sld>`;
  JSZip_.file('ppt/slides/slide1.xml', xml);
  JSZip_.file('ppt/presentation.xml', `<p:presentation ${names}><p:sldSz cx="12192000" cy="6858000"/></p:presentation>`);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'decks-made-'));
  const file = path.join(folder, 'made.pptx');
  fs.writeFileSync(file, await JSZip_.generateAsync({ type: 'nodebuffer' }));
  const {
    slides: [slide]
  } = await openOfficeFile(file);
  fs.rmSync(folder, { recursive: true, force: true });
  assert.equal(slide.title, 'The title\nnext');
  assert.equal(slide.body, 'The text\nnext');
  assert.deepEqual(
    slide.objects.map(item => [item.type, item.text, item.x, item.fill]),
    [
      ['text', 'In a box\nnext', 64, null],
      ['ellipse', undefined, 128, '#1F7A4D']
    ]
  );
});

test('a missing picture never stops a presentation from being saved', async () => {
  const slide = slides.createSlide({ title: 'One' });
  objects.createSlideObject(slide, 'picture', { picture: nameOf('gone') });
  const back = await thereAndBack([slide]);
  assert.equal(back.slides[0].objects.length, 0);
});

test('a saved project may carry only real pictures', () => {
  const project = value => ({
    docs: {
      slides: {
        slides: [slides.createSlide({ title: 'One' })],
        current: 0,
        pictures: value
      }
    }
  });
  assert.doesNotThrow(() => validateProject(project(pictures)));
  assert.throws(() => validateProject(project({ bad: picture })), /picture/);
});

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const JSZip = require('jszip');
const PptxGenJS = require('pptxgenjs');
const { exportOfficeFile, openOfficeFile } = require('../src/file-service.js');
const { createNativeSourceSnapshot } = require('../src/deckcraft-presentation-adapter.js');

async function inFolder(work) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'decks-fonts-'));
  try {
    return await work(name => path.join(folder, name));
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

const words = (text, look = '') => `<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-GB"${look.startsWith(' ') ? look : ''}>${look.startsWith(' ') ? '' : look}</a:rPr><a:t>${text}</a:t></a:r></a:p></p:txBody>`;
const shape = (id, holder, body) =>
  `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Thing ${id}"/><p:cNvSpPr${holder ? '' : ' txBox="1"'}/><p:nvPr>${holder ? `<p:ph type="${holder}"/>` : ''}</p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="914400" y="914400"/><a:ext cx="3000000" cy="900000"/></a:xfrm></p:spPr>${body}</p:sp>`;

// A PowerPoint file with a Georgia and Calibri theme. `change` may alter any part of it.
async function makeFile(file, shapes, change = () => {}) {
  const deck = new PptxGenJS();
  deck.theme = { headFontFace: 'Georgia', bodyFontFace: 'Calibri' };
  deck.addSlide().addText('x', { x: 1, y: 1, w: 1, h: 1 });
  const zip = await JSZip.loadAsync(await deck.write({ outputType: 'nodebuffer' }));
  const alter = async (name, work) => zip.file(name, work(await zip.file(name).async('string')));
  await alter('ppt/slides/slide1.xml', xml => xml.replace(/<p:sp>[^]*<\/p:sp>/, shapes));
  await change(alter);
  fs.writeFileSync(file, await zip.generateAsync({ type: 'nodebuffer' }));
}
const openWith = (shapes, change) =>
  inFolder(async at => {
    await makeFile(at('in.pptx'), shapes, change);
    return (await openOfficeFile(at('in.pptx'))).slides[0];
  });

test('titles and text take the two fonts of a PowerPoint theme', async () => {
  const slide = await openWith(shape(2, 'title', words('Heading')) + shape(3, 'body', words('Words')));
  assert.equal(slide.fontFamily, 'Calibri');
  assert.equal(slide.textStyle.title.font, 'Georgia');
  assert.equal(slide.textStyle.body?.font, undefined);
});

test('a font chosen for the words comes before the theme, and a text box can have its own', async () => {
  const slide = await openWith(
    shape(2, 'title', words('Heading', '<a:latin typeface="Lobster"/>')) +
      shape(3, 'body', words('Words', '<a:latin typeface="+mj-lt"/>')) +
      shape(4, '', words('Box', '<a:latin typeface="Courier New"/>')) +
      shape(5, '', words('Same', '<a:latin typeface="Georgia"/>'))
  );
  assert.equal(slide.fontFamily, 'Georgia');
  assert.equal(slide.textStyle.title.font, 'Lobster');
  assert.deepEqual(slide.objects.map(item => item.font), ['Courier New', undefined]);
});

test('fonts set in the slide master are used', async () => {
  const slide = await openWith(shape(2, 'title', words('Heading')) + shape(3, 'body', words('Words')), alter =>
    alter('ppt/slideMasters/slideMaster1.xml', xml => xml.replace(/(<p:titleStyle>[^]*?<a:latin typeface=")[^"]*/, '$1Cambria'))
  );
  assert.equal(slide.textStyle.title.font, 'Cambria');
  assert.equal(slide.fontFamily, 'Calibri');
});

test('Japanese and Arabic words use the fonts PowerPoint keeps for them', async () => {
  const fonts = '<a:latin typeface="Arial"/><a:ea typeface="Noto Sans JP"/><a:cs typeface="Amiri"/>';
  const slide = await openWith(shape(2, 'title', words('日本語', fonts)) + shape(3, 'body', words('مرحبا', fonts)));
  assert.equal(slide.textStyle.title.font, 'Noto Sans JP');
  assert.equal(slide.fontFamily, 'Amiri');
});

test('fonts and half sizes survive being opened, saved and opened again', () =>
  inFolder(async at => {
    await makeFile(
      at('in.pptx'),
      shape(2, 'title', words('Heading')) + shape(3, 'body', words('Words', ' sz="1050"')) + shape(4, '', words('Box', '<a:latin typeface="Courier New"/>'))
    );
    const first = await openOfficeFile(at('in.pptx'));
    assert.equal(first.slides[0].textStyle.body.size, 10.5);
    const { deckcraftModelJson: _model, deckcraftSourceSnapshot: _source, ...plain } = first;
    await exportOfficeFile(plain, at('out.pptx'));
    const [slide] = (await openOfficeFile(at('out.pptx'))).slides;
    assert.equal(slide.fontFamily, 'Calibri');
    assert.equal(slide.textStyle.title.font, 'Georgia');
    assert.equal(slide.textStyle.body.size, 10.5);
    assert.equal(slide.objects[0].font, 'Courier New');
  }));

test('a slide without its own font still follows the slide master after a PowerPoint file', () =>
  inFolder(async at => {
    const slides = [{ title: 'One', body: 'Two', notes: '', layout: 'title-and-content', objects: [] }];
    for (const master of [undefined, { font: 'Lobster' }]) {
      await exportOfficeFile({ kind: 'slides', title: 'Deck', theme: 'paper', slides, ...(master ? { master } : {}) }, at('own.pptx'));
      const back = await openOfficeFile(at('own.pptx'));
      assert.equal(back.slides[0].fontFamily, undefined);
      assert.equal(back.slides[0].textStyle?.title?.font, undefined);
      assert.equal(back.master?.font, master?.font);
    }
  }));

test('changing only a font counts as a change to an opened presentation', () => {
  const slide = { id: 'a', title: 'One', body: 'Two', notes: '', layout: 'title-and-content', objects: [], fontFamily: 'Calibri' };
  const before = createNativeSourceSnapshot([slide]);
  assert.notEqual(createNativeSourceSnapshot([{ ...slide, fontFamily: 'Georgia' }]), before);
  assert.notEqual(createNativeSourceSnapshot([{ ...slide, textStyle: { title: { font: 'Georgia' } } }]), before);
  assert.notEqual(createNativeSourceSnapshot([slide], { master: { font: 'Georgia' } }), before);
  assert.equal(createNativeSourceSnapshot([slide], { theme: 'paper' }), before);
});

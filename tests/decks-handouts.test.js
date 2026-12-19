const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const JSZip = require('jszip');
const { LAYOUTS, makeHandouts } = require('../src/decks-handouts');

// One white dot, drawn here so no encoded picture has to be kept in the file.
function smallPicture() {
  const part = (name, data) => {
    const body = Buffer.concat([Buffer.from(name, 'latin1'), data]);
    const size = Buffer.alloc(4);
    const sum = Buffer.alloc(4);
    size.writeUInt32BE(data.length);
    sum.writeUInt32BE(zlib.crc32(body));
    return Buffer.concat([size, body, sum]);
  };
  const header = Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]);
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return new Uint8Array(
    Buffer.concat([signature, part('IHDR', header), part('IDAT', zlib.deflateSync(Buffer.from([0, 255, 255, 255]))), part('IEND', Buffer.alloc(0))])
  );
}

const image = smallPicture();
const slides = [
  {
    title: 'Budget',
    body: 'Travel\nPrinting',
    notes: 'Travel is capped.\nAsk Priya.',
    image
  },
  { title: '', body: '', notes: '', image }
];

async function open(layout, list = slides) {
  const zip = await JSZip.loadAsync(await makeHandouts({ title: 'Morning briefing', layout, slides: list }));
  return {
    xml: await zip.file('word/document.xml').async('string'),
    pictures: Object.keys(zip.files).filter(name => /^word\/media\/.+png$/.test(name)).length
  };
}
const count = (xml, pattern) => (xml.match(pattern) || []).length;

test('the five handout layouts are offered', () => {
  assert.deepEqual(
    LAYOUTS.map(([id]) => id),
    ['notes-beside', 'lines-beside', 'notes-below', 'lines-below', 'outline']
  );
});

test('notes next to slides puts each slide in a table with its own words', async () => {
  const { xml } = await open('notes-beside');
  assert.equal(count(xml, /<w:tr>|<w:tr /g), 2);
  assert.equal(count(xml, /<w:drawing>/g), 2);
  assert.match(xml, /Travel is capped\./);
  assert.match(xml, /Ask Priya\./);
  assert.match(xml, /Slide 1/);
});

test('blank lines replace the notes when they are asked for', async () => {
  for (const layout of ['lines-beside', 'lines-below']) {
    const { xml } = await open(layout);
    assert.doesNotMatch(xml, /Travel is capped/, layout);
    assert.ok(count(xml, /<w:pBdr>/g) >= 12, layout);
    // Word joins equal borders into one line unless a line between them is asked for.
    assert.equal(count(xml, /<w:between /g), count(xml, /<w:pBdr>/g), layout);
  }
});

test('notes below slides starts a new page for every slide after the first', async () => {
  const { xml } = await open('notes-below');
  assert.equal(count(xml, /<w:drawing>/g), 2);
  assert.equal(count(xml, /<w:pageBreakBefore\/>/g), 1);
  assert.equal(count(xml, /<w:tbl>/g), 0);
});

test('outline only has the words and no pictures', async () => {
  const { xml, pictures } = await open('outline');
  assert.equal(pictures, 0);
  assert.match(xml, /Budget/);
  assert.match(xml, /Printing/);
  assert.match(xml, /Untitled slide/);
});

test('anything that is not a proper handout request is refused', async () => {
  for (const wrong of [
    { layout: 'poster', slides },
    { layout: 'outline', slides: [] },
    {
      layout: 'notes-below',
      slides: [{ ...slides[0], image: Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9]) }]
    },
    { layout: 'notes-below', slides: [{ ...slides[0], notes: 7 }] },
    { layout: 'notes-below', slides: Array(501).fill(slides[0]) }
  ])
    await assert.rejects(() => makeHandouts({ title: 'x', ...wrong }), /handout/i);
});

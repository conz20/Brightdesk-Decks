const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { cleanFileName, parseCsv, parseTsv, ensureExtension, exportOfficeFile, openOfficeFile, validateProject, assertSheetDimensions } = require('../src/file-service');

test('cleanFileName removes unsafe characters and limits length', () => {
  assert.equal(cleanFileName('budget: 2026/report?'), 'budget_ 2026_report_');
  assert.ok(cleanFileName('x'.repeat(200)).length <= 120);
});

test('parseCsv handles quoted commas, quotes, and new lines', () => {
  assert.deepEqual(parseCsv('Name,Note\r\nAlex,"hello, world"\r\nSam,"said ""hi"""'), [
    ['Name','Note'], ['Alex','hello, world'], ['Sam','said "hi"']
  ]);
});

test('parseTsv preserves quoted tabs, quotes, and new lines', () => {
  assert.deepEqual(parseTsv('Name\tNote\r\nAlex\t"hello\tworld"\r\nSam\t"said ""hi"""'), [
    ['Name','Note'], ['Alex','hello\tworld'], ['Sam','said "hi"']
  ]);
});

test('save paths receive the default extension only when missing', () => {
  assert.equal(ensureExtension('/tmp/report', 'docx'), '/tmp/report.docx');
  assert.equal(ensureExtension('/tmp/report.csv', 'xlsx'), '/tmp/report.csv');
  assert.equal(ensureExtension('/tmp/report.', 'pdf'), '/tmp/report.pdf');
});

test('TSV files import with tab-aware quoting', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-tsv-'));
  const filePath = path.join(directory, 'test.tsv');
  try {
    await fs.writeFile(filePath, 'Name\tNote\r\nAlex\t"hello\tworld"', 'utf8');
    const imported = await openOfficeFile(filePath);
    assert.deepEqual(imported.cells, [['Name','Note'], ['Alex','hello\tworld']]);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});

test('Brightdesk project file can be saved and reopened', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-test-'));
  const filePath = path.join(directory, 'test.bdesk');
  const project = { title: 'Test', docs: { pages: { title: 'My page', html: '<p>Hello</p>' } } };
  try {
    await exportOfficeFile({ project }, filePath);
    const reopened = await openOfficeFile(filePath);
    assert.deepEqual(reopened, project);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});

test('CSV export writes valid quoted cells', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-csv-'));
  const filePath = path.join(directory, 'test.csv');
  try {
    await exportOfficeFile({ kind: 'sheets', title: 'Test', rows: [['Name','Value'], ['Alex','a,b'], ['Sam','say "hi"']] }, filePath);
    const data = (await fs.readFile(filePath, 'utf8')).replace(/^\uFEFF/, '');
    assert.deepEqual(parseCsv(data), [['Name','Value'], ['Alex','a,b'], ['Sam','say "hi"']]);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});


test('Brightdesk project validation rejects malformed document collections and unknown modules', () => {
  assert.throws(() => validateProject({ title: 'Bad', docs: [] }), /invalid document collection/);
  assert.throws(() => validateProject({ title: 'Bad', docs: { pages: 'not a document' } }), /document is not valid/);
  assert.throws(() => validateProject({ title: 'Bad', docs: { outlook: { title: 'Mail' } } }), /unsupported app module/);
  assert.throws(() => validateProject({ title: 'Bad', docs: { unknown: { title: 'Unknown' } } }), /unsupported app module/);
});

test('legacy Brightdesk Decks projects receive stable slide IDs during validation', () => {
  const project = {
    docs: {
      slides: {
        title: 'Quarterly review',
        slides: [{ title: 'Opening', body: 'Welcome' }, { title: 'Results', body: 'Growth' }],
        current: 1
      }
    }
  };

  validateProject(project);

  const deck = project.docs.slides;
  assert.equal(deck.modelVersion, 5);
  assert.deepEqual(deck.slides.map(slide => slide.title), ['Opening', 'Results']);
  assert.equal(new Set(deck.slides.map(slide => slide.id)).size, 2);
  assert.ok(deck.slides.every(slide => /^slide-[a-z0-9][a-z0-9_-]{7,95}$/i.test(slide.id)));
  assert.equal(deck.current, 1);
});

test('Brightdesk Decks project save and reopen preserves stable slide identities', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-decks-id-roundtrip-'));
  const filePath = path.join(directory, 'deck.bdesk');
  const project = {
    docs: {
      slides: {
        title: 'Project update',
        slides: [{ title: 'Opening', body: 'Welcome' }, { title: 'Plan', body: 'Next steps' }],
        current: 0
      }
    }
  };

  try {
    validateProject(project);
    const expectedIds = project.docs.slides.slides.map(slide => slide.id);
    await exportOfficeFile({ project }, filePath);
    const reopened = await openOfficeFile(filePath);
    assert.deepEqual(reopened.docs.slides.slides.map(slide => slide.id), expectedIds);
    assert.equal(reopened.docs.slides.modelVersion, 5);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('Brightdesk Decks rejects projects created with a future slide-model version', () => {
  assert.throws(
    () => validateProject({
      docs: { slides: { modelVersion: 6, slides: [{ title: 'Future' }], current: 0 } }
    }),
    /newer presentation model/
  );
});

test('Brightdesk project validation enforces core document size and shape limits', () => {
  assert.throws(() => validateProject({ docs: { pages: { html: 'x'.repeat(10 * 1024 * 1024 + 1) } } }), /10 MB limit/);
  assert.throws(() => validateProject({ docs: { sheets: { cells: [['=SUM(A1:A2)', { bad: true }]] } } }), /unsupported cell value/);
  assert.throws(() => validateProject({ docs: { slides: { slides: [{ title: 'Slide' }], current: 3 } } }), /invalid selected slide/);
});

test('Brightdesk project import rejects malformed JSON with a clear error', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-invalid-project-'));
  const filePath = path.join(directory, 'broken.bdesk');
  try {
    await fs.writeFile(filePath, '{not json', 'utf8');
    await assert.rejects(openOfficeFile(filePath), /not valid JSON/);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});

test('text imports reject malformed UTF-8 rather than silently replacing bytes', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-invalid-utf8-'));
  const invalidText = Buffer.from([0x6e,0x61,0x6d,0x65,0x2c,0x76,0x61,0x6c,0x75,0x65,0x0a,0x41,0x6c,0x65,0x78,0x2c,0xc3,0x28]);
  const invalidProject = Buffer.concat([
    Buffer.from('{"docs":{"notes":{"text":"'),
    Buffer.from([0xc3,0x28]),
    Buffer.from('"}}}')
  ]);
  try {
    for (const extension of ['.csv','.tsv','.txt','.md','.html']) {
      const filePath = path.join(directory, 'broken' + extension);
      await fs.writeFile(filePath, invalidText);
      await assert.rejects(openOfficeFile(filePath), /not valid UTF-8 text/);
    }
    const projectPath = path.join(directory, 'broken.bdesk');
    await fs.writeFile(projectPath, invalidProject);
    await assert.rejects(openOfficeFile(projectPath), /not valid UTF-8 JSON/);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('CSV and TSV imports reject spreadsheets over the 250,000-cell limit', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-large-sheet-'));
  const columns = Array(250001).fill('x');
  try {
    for (const extension of ['.csv', '.tsv']) {
      const row = Buffer.from(columns.join(extension === '.tsv' ? '\t' : ','));
      const filePath = path.join(directory, 'large' + extension);
      await fs.writeFile(filePath, row);
      await assert.rejects(openOfficeFile(filePath), /250,000-cell limit/);
    }
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('TXT, Markdown and HTML imports enforce the 10 MB text limit', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-large-text-'));
  const oversizedText = Buffer.alloc(10 * 1024 * 1024 + 1, 0x61);
  try {
    for (const extension of ['.txt', '.md', '.html']) {
      const filePath = path.join(directory, 'large' + extension);
      await fs.writeFile(filePath, oversizedText);
      await assert.rejects(openOfficeFile(filePath), /10 MB text limit/);
    }
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('CSV and TSV parsers stop as soon as the 250,000-cell limit is exceeded', () => {
  const csv = Array(250001).fill('x').join(',');
  const tsv = Array(250001).fill('x').join('\t');
  assert.throws(() => parseCsv(csv), /250,000-cell limit/);
  assert.throws(() => parseTsv(tsv), /250,000-cell limit/);
});

test('XLSX worksheet dimensions reject oversized cell grids before row conversion', () => {
  assert.doesNotThrow(() => assertSheetDimensions(250000, 0));
  assert.doesNotThrow(() => assertSheetDimensions(0, 250000));
  assert.throws(() => assertSheetDimensions(250001, 0), /250,000-cell limit/);
  assert.throws(() => assertSheetDimensions(0, 250001), /250,000-cell limit/);

  assert.doesNotThrow(() => assertSheetDimensions(500, 500));
  assert.doesNotThrow(() => assertSheetDimensions(0, 0));
  assert.throws(() => assertSheetDimensions(500001, 1), /250,000-cell limit/);
  assert.throws(() => assertSheetDimensions(501, 500), /250,000-cell limit/);
});

test('CSV and TSV parsers reject malformed quotes and preserve empty quoted cells', () => {
  const cases = [
    [parseCsv, 'Name,Note\nAlex,"hello"', [['Name','Note'], ['Alex','hello']]],
    [parseTsv, 'Name\tNote\nAlex\t"hello"', [['Name','Note'], ['Alex','hello']]]
  ];
  for (const [parse, validInput, expected] of cases) {
    assert.throws(() => parse('"unfinished'), /invalid quotation/);
    assert.throws(() => parse('Alex"bad,value'), /invalid quotation/);
    assert.throws(() => parse('"closed"trailing,value'), /invalid quotation/);
    assert.deepEqual(parse(validInput), expected);
    assert.deepEqual(parse('""'), [['']]);
  }
});

test('PPTX export records each slide font-family name without embedding font binaries', async () => {
  const JSZip = require('jszip');
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-slide-fonts-'));
  const filePath = path.join(directory, 'font-families.pptx');
  try {
    await exportOfficeFile({
      kind: 'slides',
      slides: [
        { title: 'Brand heading', body: 'A local open font.', fontFamily: 'IBM Plex Sans' },
        { title: 'System heading', body: 'A system-installed font.', fontFamily: 'Aptos Display' }
      ]
    }, filePath);
    const archive = await JSZip.loadAsync(await fs.readFile(filePath));
    const firstSlide = await archive.file('ppt/slides/slide1.xml').async('string');
    const secondSlide = await archive.file('ppt/slides/slide2.xml').async('string');
    assert.match(firstSlide, /typeface="IBM Plex Sans"/);
    assert.match(secondSlide, /typeface="Aptos Display"/);
    assert.equal(Object.keys(archive.files).some(name => /\.(?:ttf|otf|woff2?)$/i.test(name)), false);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});


test('Brightdesk project validation accepts notes and enforces per-slide speaker-note limits', () => {
  const project = {
    docs: {
      slides: {
        slides: [{ title: 'Talking points', body: 'Opening', notes: 'Emphasise the main result.' }],
        current: 0
      }
    }
  };
  assert.doesNotThrow(() => validateProject(project));
  assert.throws(
    () => validateProject({ docs: { slides: { slides: [{ title: 'Bad', notes: 42 }], current: 0 } } }),
    /invalid speaker notes/
  );
  assert.throws(
    () => validateProject({ docs: { slides: { slides: [{ title: 'Too long', notes: 'x'.repeat(1024 * 1024 + 1) }], current: 0 } } }),
    /speaker notes.*1 MB/
  );
});

test('PowerPoint export and import preserve plain-text speaker notes per slide', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-pptx-speaker-notes-'));
  const filePath = path.join(directory, 'speaker-notes.pptx');
  const slides = [
    { title: 'Quarterly results', body: 'Revenue increased.', notes: 'Explain the year-on-year growth and call out the key driver.' },
    { title: 'Next steps', body: 'Plan for Q1.', notes: 'Invite questions before moving to the roadmap.' },
    { title: 'Closing', body: 'Thank you.', notes: '' }
  ];
  try {
    await exportOfficeFile({ kind: 'slides', slides }, filePath);
    const JSZip = require('jszip');
    const archive = await JSZip.loadAsync(await fs.readFile(filePath));
    assert.ok(archive.file('ppt/notesSlides/notesSlide1.xml'));
    assert.ok(archive.file('ppt/notesSlides/notesSlide2.xml'));
    const imported = await openOfficeFile(filePath);
    assert.deepEqual(imported.slides.map(slide => slide.notes), [
      slides[0].notes,
      slides[1].notes,
      ''
    ]);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});


test('Brightdesk limits the combined speaker notes stored in one presentation', () => {
  const sixMb = 'n'.repeat(600 * 1024);
  assert.throws(
    () => validateProject({
      docs: {
        slides: {
          slides: [
            { title: 'First', notes: sixMb },
            { title: 'Second', notes: sixMb }
          ],
          current: 0
        }
      }
    }),
    /presentation speaker notes exceed the 1 MB total limit/
  );
});

test('PowerPoint import ignores an external speaker-notes relationship', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-pptx-external-notes-'));
  const filePath = path.join(directory, 'external-notes.pptx');
  try {
    await exportOfficeFile({
      kind: 'slides',
      slides: [{ title: 'Safe slide', body: 'No remote notes.', notes: 'This note is local before tampering.' }]
    }, filePath);

    const JSZip = require('jszip');
    const archive = await JSZip.loadAsync(await fs.readFile(filePath));
    const relationshipPath = 'ppt/slides/_rels/slide1.xml.rels';
    const relationships = await archive.file(relationshipPath).async('string');
    const updated = relationships.replace(
      /(<Relationship\b(?=[^>]*\bType="[^"]*\/notesSlide")(?=[^>]*\bTarget=")[^>]*)(\/>)/,
      (match, opening, closing) => opening.replace(/\sTarget="[^"]*"/, ' TargetMode="External" Target="https://example.invalid/notes.xml"') + closing
    );
    assert.notEqual(updated, relationships, 'the generated notes relationship should be found');
    archive.file(relationshipPath, updated);
    await fs.writeFile(filePath, await archive.generateAsync({ type: 'nodebuffer' }));

    const imported = await openOfficeFile(filePath);
    assert.equal(imported.slides[0].notes, '');
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});


test('PowerPoint export applies the selected Brightdesk slide layout geometry', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-pptx-layouts-'));
  const filePath = path.join(directory, 'layouts.pptx');
  try {
    await exportOfficeFile({
      kind: 'slides',
      slides: [
        { title: 'Title layout', body: 'Subtitle', layout: 'title-slide' },
        { title: 'Content layout', body: 'Details', layout: 'title-and-content' },
        { title: 'Section layout', body: 'Summary', layout: 'section-header' }
      ]
    }, filePath);

    const JSZip = require('jszip');
    const archive = await JSZip.loadAsync(await fs.readFile(filePath));
    const xml = await Promise.all([1, 2, 3].map(async index => archive.file(`ppt/slides/slide${index}.xml`).async('string')));
    assert.match(xml[0], /<a:off x="731520" y="1417320"\/>/);
    assert.match(xml[1], /<a:off x="731520" y="1005840"\/>/);
    assert.match(xml[2], /<a:off x="731520" y="2103120"\/>/);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('PowerPoint import assigns the Brightdesk default layout while retaining extracted text', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-pptx-layout-import-'));
  const filePath = path.join(directory, 'legacy.pptx');
  try {
    await exportOfficeFile({ kind: 'slides', slides: [{ title: 'Legacy title', body: 'Legacy body' }] }, filePath);
    const imported = await openOfficeFile(filePath);
    assert.equal(imported.slides[0].layout, 'title-and-content');
    assert.equal(imported.slides[0].title, 'Legacy title');
    assert.equal(imported.slides[0].body, 'Legacy body');
    assert.deepEqual(imported.slides[0].objects, []);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});


test('PowerPoint export keeps built-in shapes editable and preserves custom shapes as SVG', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-pptx-shapes-'));
  const filePath = path.join(directory, 'shapes.pptx');
  const id = suffix => `shape-${suffix}-0001`;
  try {
    await exportOfficeFile({
      kind: 'slides',
      slides: [{
        title: 'Shapes',
        body: 'Native shape export',
        objects: [
          { id: id('rectangle'), type: 'rectangle', x: 120, y: 120, width: 240, height: 120, fill: '#F4C25D', stroke: '#39366E', strokeWidth: 3, rotation: 45, label: 'Rectangle' },
          { id: id('ellipse'), type: 'ellipse', x: 400, y: 120, width: 160, height: 160, fill: '#A7D7C5', stroke: '#39366E', strokeWidth: 2, label: 'Ellipse' },
          { id: id('triangle'), type: 'polygon', sides: 3, x: 620, y: 120, width: 160, height: 160, fill: '#C8B9F3', stroke: '#39366E', strokeWidth: 2, label: 'Triangle' },
          { id: id('star'), type: 'star', points: 5, depth: 0.45, x: 840, y: 120, width: 160, height: 160, fill: '#F3A5B5', stroke: '#39366E', strokeWidth: 2, label: 'Star' },
          { id: id('polygon'), type: 'polygon', sides: 7, x: 1040, y: 120, width: 160, height: 160, fill: '#F4C25D', stroke: '#39366E', strokeWidth: 2, rotation: 30, label: 'Seven-sided polygon' }
        ]
      }]
    }, filePath);

    const JSZip = require('jszip');
    const archive = await JSZip.loadAsync(await fs.readFile(filePath));
    const xml = await archive.file('ppt/slides/slide1.xml').async('string');
    assert.match(xml, /prst="rect"/);
    assert.match(xml, /rot="2700000"/);
    assert.match(xml, /prst="ellipse"/);
    assert.match(xml, /prst="triangle"/);
    assert.match(xml, /prst="star5"/);
    assert.match(xml, /<p:pic>/);
    assert.ok(Object.keys(archive.files).some(name => name.startsWith('ppt/media/') && name.endsWith('.svg')));
    assert.match(xml, /rot="1800000"/);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});


test('PowerPoint export preserves shape rotation on native editable shapes', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-pptx-shape-rotation-'));
  const filePath = path.join(directory, 'rotated.pptx');
  try {
    await exportOfficeFile({
      kind: 'slides',
      slides: [{
        title: 'Rotated shape',
        objects: [{
          id: 'shape-rotation-export-001', type: 'rectangle',
          x: 120, y: 100, width: 200, height: 120,
          fill: '#FFFFFF', stroke: '#000000', strokeWidth: 2,
          label: 'Rotated', rotation: 30
        }]
      }]
    }, filePath);
    const JSZip = require('jszip');
    const archive = await JSZip.loadAsync(await fs.readFile(filePath));
    const xml = await archive.file('ppt/slides/slide1.xml').async('string');
    assert.match(xml, /rot="1800000"/);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});


test('PowerPoint export writes connector objects as native editable line shapes', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-pptx-connectors-'));
  const filePath = path.join(directory, 'connectors.pptx');
  try {
    await exportOfficeFile({
      kind: 'slides',
      slides: [{
        title: 'Flow',
        objects: [{
          id: 'shape-connector-export-0001', type: 'connector',
          startX: 120, startY: 160, endX: 680, endY: 420,
          stroke: '#39366E', strokeWidth: 3, label: 'Next step', endArrow: true
        }]
      }]
    }, filePath);
    const JSZip = require('jszip');
    const archive = await JSZip.loadAsync(await fs.readFile(filePath));
    const xml = await archive.file('ppt/slides/slide1.xml').async('string');
    assert.match(xml, /prst="line"/);
    assert.match(xml, /(?:headEnd|tailEnd) type="triangle"/);
    assert.doesNotMatch(xml, /<p:pic>/);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});


test('Brightdesk project save and reopen preserves group membership and connector endpoints', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-object-group-roundtrip-'));
  const filePath = path.join(directory, 'grouped-connectors.bdesk');
  const project = {
    title: 'Grouped flow',
    docs: {
      slides: {
        title: 'Grouped flow',
        current: 0,
        slides: [{
          id: 'slide-group-roundtrip-0001',
          title: 'Workflow',
          body: 'Step one to step two',
          notes: 'Presenter notes stay local.',
          layout: 'title-and-content',
          objects: [
            {
              id: 'shape-group-roundtrip-001', type: 'rectangle',
              x: 100, y: 120, width: 180, height: 120,
              fill: '#F4C25D', stroke: '#39366E', strokeWidth: 3,
              rotation: 0, groupId: 'group-roundtrip-0001', label: 'Step one'
            },
            {
              id: 'shape-connector-roundtrip-01', type: 'connector',
              startX: 280, startY: 180, endX: 620, endY: 180,
              stroke: '#39366E', strokeWidth: 3, endArrow: true,
              groupId: 'group-roundtrip-0001', label: 'Flow line'
            },
            {
              id: 'shape-group-roundtrip-002', type: 'ellipse',
              x: 620, y: 120, width: 180, height: 120,
              fill: '#A7D7C5', stroke: '#39366E', strokeWidth: 3,
              rotation: 0, groupId: 'group-roundtrip-0001', label: 'Step two'
            }
          ]
        }]
      }
    }
  };

  try {
    validateProject(project);
    assert.equal(project.docs.slides.modelVersion, 5);
    await exportOfficeFile({ project }, filePath);
    const reopened = await openOfficeFile(filePath);
    const objects = reopened.docs.slides.slides[0].objects;
    assert.deepEqual(objects.map(item => item.groupId), [
      'group-roundtrip-0001', 'group-roundtrip-0001', 'group-roundtrip-0001'
    ]);
    assert.deepEqual(
      [objects[1].startX, objects[1].startY, objects[1].endX, objects[1].endY, objects[1].endArrow],
      [280, 180, 620, 180, true]
    );
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});


test('PowerPoint import reconstructs supported native preset shapes as editable Brightdesk objects', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-pptx-shape-import-'));
  const filePath = path.join(directory, 'native-shapes.pptx');
  try {
    await exportOfficeFile({
      kind: 'slides',
      slides: [{
        title: 'Editable shapes',
        body: 'Native presets',
        objects: [
          { id: 'shape-import-rect-0001', type: 'rectangle', x: 120, y: 140, width: 240, height: 120, fill: '#F4C25D', stroke: '#39366E', strokeWidth: 3, rotation: 30, label: 'Rectangle' },
          { id: 'shape-import-ellipse-01', type: 'ellipse', x: 430, y: 140, width: 180, height: 130, fill: '#A7D7C5', stroke: '#39366E', strokeWidth: 2, label: 'Ellipse' },
          { id: 'shape-import-triangle1', type: 'polygon', sides: 3, x: 680, y: 140, width: 160, height: 140, fill: '#C8B9F3', stroke: '#39366E', strokeWidth: 2, label: 'Triangle' },
          { id: 'shape-import-star-001', type: 'star', points: 5, depth: 0.45, x: 930, y: 140, width: 160, height: 140, fill: '#F3A5B5', stroke: '#39366E', strokeWidth: 2, label: 'Star' }
        ]
      }]
    }, filePath);

    const imported = await openOfficeFile(filePath);
    const objects = imported.slides[0].objects;
    assert.equal(objects.length, 4);
    assert.deepEqual(objects.map(item => item.type), ['rectangle', 'ellipse', 'polygon', 'star']);
    assert.equal(objects[0].rotation, 30);
    assert.equal(objects[0].fill, '#F4C25D');
    assert.equal(objects[0].stroke, '#39366E');
    assert.equal(objects[0].width, 240);
    assert.equal(objects[2].sides, 3);
    assert.equal(objects[3].points, 5);
    assert.ok(objects.every(item => typeof item.id === 'string' && item.id.startsWith('shape-')));
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('PowerPoint import reconstructs straight connectors and optional arrowheads', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-pptx-connector-import-'));
  const filePath = path.join(directory, 'connector.pptx');
  try {
    await exportOfficeFile({
      kind: 'slides',
      slides: [{
        title: 'Flow',
        objects: [{
          id: 'shape-connector-import-001', type: 'connector',
          startX: 120, startY: 160, endX: 680, endY: 420,
          stroke: '#39366E', strokeWidth: 3, label: 'Next step', endArrow: true
        }]
      }]
    }, filePath);

    const imported = await openOfficeFile(filePath);
    const connectors = imported.slides[0].objects.filter(item => item.type === 'connector');
    assert.equal(connectors.length, 1);
    assert.equal(connectors[0].startX, 120);
    assert.equal(connectors[0].startY, 160);
    assert.equal(connectors[0].endX, 680);
    assert.equal(connectors[0].endY, 420);
    assert.equal(connectors[0].stroke, '#39366E');
    assert.equal(connectors[0].endArrow, true);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('PowerPoint import reports pictures and grouped shape trees it cannot yet reconstruct', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-pptx-import-warnings-'));
  const filePath = path.join(directory, 'mixed-objects.pptx');
  try {
    await exportOfficeFile({
      kind: 'slides',
      slides: [{
        title: 'Mixed visuals',
        objects: [
          { id: 'shape-import-supported1', type: 'rectangle', x: 100, y: 100, width: 180, height: 100, fill: '#FFFFFF', stroke: '#000000', strokeWidth: 2, label: 'Supported' }
        ]
      }]
    }, filePath);

    const JSZip = require('jszip');
    const archive = await JSZip.loadAsync(await fs.readFile(filePath));
    const slidePath = 'ppt/slides/slide1.xml';
    const slideXml = await archive.file(slidePath).async('string');
    const unsupportedVisuals = `
      <p:pic>
        <p:nvPicPr><p:cNvPr id="5" name="Unsupported picture"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr>
        <p:blipFill><a:blip r:embed="rId999"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>
        <p:spPr><a:xfrm><a:off x="100000" y="100000"/><a:ext cx="1000000" cy="1000000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>
      </p:pic>
      <p:grpSp><p:nvGrpSpPr/><p:grpSpPr/></p:grpSp>
    `;
    assert.ok(slideXml.includes('</p:spTree>'));
    archive.file(slidePath, slideXml.replace('</p:spTree>', unsupportedVisuals + '</p:spTree>'));
    await fs.writeFile(filePath, await archive.generateAsync({ type: 'nodebuffer' }));

    const imported = await openOfficeFile(filePath);
    assert.equal(imported.slides[0].objects.length, 1);
    assert.equal(imported.slides[0].objects[0].type, 'rectangle');
    assert.ok(Array.isArray(imported.warnings));
    assert.ok(imported.warnings.some(message => /2 unsupported PowerPoint visual object/i.test(message)));
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

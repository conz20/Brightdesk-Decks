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


test('Brightdesk project validation accepts bounded title and body typography and rejects unsafe values', () => {
  const valid = {
    docs: { slides: {
      slides: [{
        title: 'Heading',
        body: 'Body copy',
        titleTypography: { fontFamily: 'IBM Plex Sans', fontSizePt: 32, fontWeight: 700, fontStyle: 'italic', fontAxes: { opsz: 32 } },
        bodyTypography: { fontFamily: 'Roboto', fontSizePt: 18, fontWeight: 400, fontStyle: 'normal', fontAxes: { wdth: 92 } }
      }]
    } }
  };
  assert.equal(validateProject(valid), valid);
  const invalid = value => ({ docs: { slides: { slides: [{ title: 'Heading', titleTypography: value }] } } });
  assert.throws(() => validateProject(invalid({ fontSizePt: 97 })), /invalid slide typography/i);
  assert.throws(() => validateProject(invalid({ fontWeight: 1001 })), /invalid slide typography/i);
  assert.throws(() => validateProject(invalid({ fontStyle: 'url(x)' })), /invalid slide typography/i);
  assert.throws(() => validateProject(invalid({ fontAxes: { wght: 700 } })), /invalid slide typography/i);
  assert.throws(() => validateProject(invalid({ fontAxes: { opsz: 1001 } })), /invalid slide typography/i);
});

test('PPTX export writes separate title and body font styling without embedding font files', async () => {
  const JSZip = require('jszip');
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-slide-advanced-fonts-'));
  const filePath = path.join(directory, 'advanced-fonts.pptx');
  try {
    await exportOfficeFile({
      kind: 'slides',
      slides: [{
        title: 'Brand heading',
        body: 'Supporting copy',
        titleTypography: { fontFamily: 'IBM Plex Sans', fontSizePt: 32, fontWeight: 700, fontStyle: 'italic', fontAxes: { opsz: 32 } },
        bodyTypography: { fontFamily: 'Roboto', fontSizePt: 18, fontWeight: 400, fontStyle: 'normal', fontAxes: { wdth: 92 } }
      }]
    }, filePath);
    const archive = await JSZip.loadAsync(await fs.readFile(filePath));
    const xml = await archive.file('ppt/slides/slide1.xml').async('string');
    assert.match(xml, /typeface="IBM Plex Sans"/);
    assert.match(xml, /typeface="Roboto"/);
    assert.match(xml, /sz="3200"/);
    assert.match(xml, /sz="1800"/);
    assert.equal(Object.keys(archive.files).some(name => /\.(?:ttf|otf|woff2?)$/i.test(name)), false);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});


test('Brightdesk project round trip preserves separate title and body typography metadata', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-slide-typography-project-'));
  const filePath = path.join(directory, 'typography.bdesk');
  const titleTypography = {
    fontFamily: 'IBM Plex Sans',
    fontSizePt: 34,
    fontWeight: 700,
    fontStyle: 'italic',
    fontAxes: { opsz: 34, wdth: 92 }
  };
  const bodyTypography = {
    fontFamily: 'Roboto',
    fontSizePt: 18,
    fontWeight: 400,
    fontStyle: 'normal',
    fontAxes: { wdth: 95 }
  };
  const project = {
    title: 'Quarterly results',
    docs: {
      slides: {
        title: 'Quarterly results',
        current: 0,
        slides: [{
          title: 'Performance',
          body: 'Revenue increased.',
          titleTypography,
          bodyTypography
        }]
      }
    }
  };
  try {
    await exportOfficeFile({ project }, filePath);
    const reopened = await openOfficeFile(filePath);
    assert.deepEqual(reopened.docs.slides.slides[0].titleTypography, titleTypography);
    assert.deepEqual(reopened.docs.slides.slides[0].bodyTypography, bodyTypography);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});


test('Brightdesk project validation accepts bounded title and body typography and rejects unsafe values', () => {
  const valid = {
    docs: { slides: {
      slides: [{
        title: 'Heading',
        body: 'Body copy',
        titleTypography: { fontFamily: 'IBM Plex Sans', fontSizePt: 32, fontWeight: 700, fontStyle: 'italic', fontAxes: { opsz: 32 } },
        bodyTypography: { fontFamily: 'Roboto', fontSizePt: 18, fontWeight: 400, fontStyle: 'normal', fontAxes: { wdth: 92 } }
      }]
    } }
  };
  assert.equal(validateProject(valid), valid);
  const invalid = value => ({ docs: { slides: { slides: [{ title: 'Heading', titleTypography: value }] } } });
  assert.throws(() => validateProject(invalid({ fontSizePt: 97 })), /invalid slide typography/i);
  assert.throws(() => validateProject(invalid({ fontWeight: 1001 })), /invalid slide typography/i);
  assert.throws(() => validateProject(invalid({ fontStyle: 'url(x)' })), /invalid slide typography/i);
  assert.throws(() => validateProject(invalid({ fontAxes: { wght: 700 } })), /invalid slide typography/i);
  assert.throws(() => validateProject(invalid({ fontAxes: { opsz: 1001 } })), /invalid slide typography/i);
});

'use strict';

const PptxGenJS = require('pptxgenjs');
const { openOfficeFile } = require('../src/file-service');
const deckcraft = require('../src/deckcraft-native-service');
const { performance } = require('node:perf_hooks');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const SLIDE_COUNT = 180;
const TRIALS = 4;

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

async function createSyntheticPptx(filePath) {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'Brightdesk Stage 1 baseline';
  pptx.subject = 'Synthetic presentation import performance baseline';
  pptx.title = 'Brightdesk Decks Stage 1 baseline';
  for (let index = 0; index < SLIDE_COUNT; index++) {
    const slide = pptx.addSlide();
    slide.addText('Quarterly review — slide ' + (index + 1), {
      x: 0.6, y: 0.5, w: 11, h: 0.5, fontFace: 'Arial', fontSize: 24, bold: true
    });
    slide.addText(
      'Brightdesk Decks local import baseline. This representative slide contains figures, ' +
      'summary notes, dates, and repeated text for presentation parsing. Record ' + index + '.',
      { x: 0.8, y: 1.4, w: 10.5, h: 1.1, fontFace: 'Arial', fontSize: 14 }
    );
  }
  const bytes = await pptx.write({ outputType: 'nodebuffer' });
  if (!Buffer.isBuffer(bytes) || bytes.length === 0) throw new Error('PptxGenJS did not return PPTX bytes.');
  await fs.writeFile(filePath, bytes);
  return bytes.length;
}

async function main() {
  const nativeInfo = deckcraft.engineInfo();
  if (!nativeInfo.available) throw new Error('DeckCraft native addon was not built for this benchmark runner.');

  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-decks-stage1-'));
  const filePath = path.join(directory, 'synthetic-large-presentation.pptx');
  try {
    const inputBytes = await createSyntheticPptx(filePath);
    const warmup = await openOfficeFile(filePath);
    if (warmup.kind !== 'slides' || warmup.slides.length !== SLIDE_COUNT) {
      throw new Error('Decks import did not preserve the synthetic slide count during warm-up.');
    }

    const results = [];
    for (let trial = 1; trial <= TRIALS; trial++) {
      const start = performance.now();
      const opened = await openOfficeFile(filePath);
      const elapsedMs = performance.now() - start;
      if (opened.kind !== 'slides' || opened.slides.length !== SLIDE_COUNT) {
        throw new Error('Decks import changed the slide count in measured trial ' + trial + '.');
      }
      results.push({
        elapsedMs: Number(elapsedMs.toFixed(3)),
        slideCount: opened.slides.length,
        warnings: Array.isArray(opened.warnings) ? opened.warnings.length : null
      });
    }

    process.stdout.write(JSON.stringify({
      benchmark: 'Brightdesk Decks complete PPTX open path (DeckCraft enabled)',
      platform: process.platform,
      architecture: process.arch,
      nativeEngine: nativeInfo,
      syntheticSlides: SLIDE_COUNT,
      inputBytes,
      warmupSlides: warmup.slides.length,
      trials: results,
      medianMs: median(results.map(item => item.elapsedMs)),
      note: 'This measures the complete current import path with the native helper enabled and JavaScript compatibility parsing retained. It is not a standalone Rust-versus-JavaScript speedup claim.'
    }, null, 2) + '\n');
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
}

main().catch(error => {
  process.stderr.write('Decks Stage 1 benchmark failed: ' + error.message + '\n');
  process.exitCode = 1;
});

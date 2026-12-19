'use strict';

// Makes a Word document with the slides and their notes, or with lines to write on.
const fs = require('node:fs/promises');
const path = require('node:path');
const docx = require('docx');

const LAYOUTS = [
  ['notes-beside', 'Notes next to slides'],
  ['lines-beside', 'Blank lines next to slides'],
  ['notes-below', 'Notes below slides'],
  ['lines-below', 'Blank lines below slides'],
  ['outline', 'Outline only']
];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const MAX_PICTURE = 12 * 1024 * 1024;

const isPicture = image => image instanceof Uint8Array && image.length <= MAX_PICTURE && PNG.every((byte, index) => image[index] === byte);
const isWords = value => typeof value === 'string' && value.length <= 100000;

function check({ layout, slides }) {
  const sound =
    LAYOUTS.some(([id]) => id === layout) &&
    Array.isArray(slides) &&
    slides.length >= 1 &&
    slides.length <= 500 &&
    slides.every(slide => [slide?.title, slide?.body, slide?.notes].every(isWords) && (layout === 'outline' || isPicture(slide.image)));
  if (!sound) throw new Error('These handouts cannot be made.');
}

async function makeHandouts({ title, layout, slides }) {
  check({ layout, slides });
  const { Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, BorderStyle, HeadingLevel } = docx;
  const words = (text, more = {}) => text.split('\n').map(line => new Paragraph({ ...more, children: [new TextRun(line)] }));
  const line = {
    style: BorderStyle.SINGLE,
    size: 4,
    color: '8A8A94',
    space: 1
  };
  const lines = count =>
    Array.from(
      { length: count },
      () =>
        new Paragraph({
          border: { bottom: line, between: line },
          spacing: { before: 200, after: 0 },
          children: []
        })
    );
  const picture = (slide, width) =>
    new ImageRun({
      type: 'png',
      data: slide.image,
      transformation: { width, height: Math.round((width * 9) / 16) },
      outline: {
        type: 'solidFill',
        solidFillType: 'rgb',
        value: '77777F',
        width: 9525
      },
      altText: {
        name: slide.title || 'Slide',
        title: slide.title || 'Slide',
        description: slide.title || 'Slide'
      }
    });
  const beside = layout.endsWith('beside');
  const notes = (slide, count) => (layout.startsWith('lines') ? lines(count) : words(slide.notes));

  let children;
  if (layout === 'outline') {
    children = slides.flatMap((slide, index) => [
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        children: [new TextRun(`${index + 1}. ${slide.title || 'Untitled slide'}`)]
      }),
      ...words(slide.body, { indent: { left: 360 } })
    ]);
  } else if (beside) {
    const cell = (width, content) =>
      new TableCell({
        width: { size: width, type: WidthType.DXA },
        margins: { top: 110, bottom: 110, left: 110, right: 110 },
        children: content
      });
    children = [
      new Table({
        width: { size: 9026, type: WidthType.DXA },
        columnWidths: [1000, 4426, 3600],
        rows: slides.map(
          (slide, index) =>
            new TableRow({
              cantSplit: true,
              children: [cell(1000, words(`Slide ${index + 1}`)), cell(4426, [new Paragraph({ children: [picture(slide, 278)] })]), cell(3600, notes(slide, 6))]
            })
        )
      })
    ];
  } else {
    children = slides.flatMap((slide, index) => [
      new Paragraph({
        pageBreakBefore: index > 0,
        spacing: { after: 120 },
        children: [new TextRun({ text: `Slide ${index + 1}`, color: '55555C' })]
      }),
      new Paragraph({
        spacing: { after: 240 },
        children: [picture(slide, 600)]
      }),
      ...notes(slide, 12)
    ]);
  }
  return Packer.toBuffer(
    new Document({
      title: String(title || 'Handouts'),
      creator: 'Brightdesk Decks',
      styles: { default: { document: { run: { font: 'Arial', size: 22 } } } },
      sections: [
        {
          properties: {
            page: {
              size: { width: 11906, height: 16838 },
              margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 }
            }
          },
          children
        }
      ]
    })
  );
}

// Saves one picture for each slide. A file that is already there is never replaced.
async function savePictures(folder, name, images) {
  if (!Array.isArray(images) || !images.length || images.length > 2000 || !images.every(isPicture)) throw new Error('The slides could not be drawn as pictures.');
  const digits = String(images.length).length;
  for (const [index, image] of images.entries()) {
    const start = `${name} slide ${String(index + 1).padStart(digits, '0')}`;
    for (let copy = 1; ; copy += 1) {
      try {
        await fs.writeFile(path.join(folder, `${start}${copy > 1 ? ` (${copy})` : ''}.png`), image, { flag: 'wx' });
        break;
      } catch (error) {
        if (error.code !== 'EEXIST' || copy > 999) throw error;
      }
    }
  }
  return images.length;
}

module.exports = { LAYOUTS, makeHandouts, savePictures };

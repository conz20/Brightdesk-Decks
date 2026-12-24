"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { sheetPreview, slidePreview } = require("../src/template-preview");

test("a spreadsheet template is drawn as its first sheet with letters, numbers and colours", () => {
  const { html, importWarnings } = sheetPreview({
    worksheets: [
      {
        id: "sheet-1",
        cells: [
          ["Budget", "Amount"],
          ["Rent", { formula: "A1", result: 1200 }],
        ],
        styles: { A1: { bold: true, fill: "#1F4E79", color: "#FFFFFF" } },
      },
    ],
    activeWorksheetId: "sheet-1",
    warnings: ["1 picture was left out."],
  });
  assert.match(html, /<th>A<\/th><th>B<\/th>/);
  assert.match(
    html,
    /<th>1<\/th><td style="font-weight:700;background:#1F4E79;color:#FFFFFF">Budget<\/td>/,
  );
  assert.match(html, /<td>1200<\/td>/);
  assert.deepEqual(importWarnings, ["1 picture was left out."]);
});

test("words from the file are shown as words, never as markup, and bad colours are ignored", () => {
  const { html } = sheetPreview({
    cells: [["<img src=x onerror=alert(1)>", '"><script>x</script>']],
    styles: { A1: { fill: "red;background:url(https://x)" } },
  });
  assert.doesNotMatch(html, /<img|<script|onerror=alert\(1\)>|url\(/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
});

test('a presentation template is drawn as its first slides with their own words', () => {
  const { html, importWarnings } = slidePreview({
    slides: [{ title: 'Annual Review', body: 'Prepared by the team' }, { title: 'Highlights', body: 'Growth\nNew customers' }],
    warnings: ['Some animations are not kept.']
  });
  assert.match(html, /<section class="first"><h1>Annual Review<\/h1>/);
  assert.match(html, /<h1>Highlights<\/h1><ul><li>Growth<\/li><li>New customers<\/li><\/ul>/);
  assert.deepEqual(importWarnings, ['Some animations are not kept.']);
});

test('slide words are shown as words, never as markup', () => {
  const { html } = slidePreview({ slides: [{ title: '<script>x</script>', body: '<img src=x onerror=y>' }] });
  assert.doesNotMatch(html, /<script|<img/);
});

test('a slide made of text boxes is drawn with each box where it sits', () => {
  const { html } = slidePreview({ slides: [{ title: '', body: '', objects: [{ type: 'text', text: 'Team Kickoff', x: 76.8, y: 230.4, width: 1123.2, height: 115.2, size: 44, bold: true, align: 'center', colour: '#FFFFFF' }, { type: 'text', text: '<b>x</b>', x: 0, y: 0, width: 10, height: 10, colour: 'url(https://x)' }] }] });
  assert.match(html, /<svg viewBox="0 0 1280 720"/);
  assert.match(html, /<foreignObject x="76.8" y="230.4" width="1123.2" height="115.2"><div xmlns="http:\/\/www.w3.org\/1999\/xhtml" style="font-size:58.7px;font-weight:700;color:#FFFFFF;text-align:center">Team Kickoff<\/div>/);
  assert.match(html, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.doesNotMatch(html, /url\(/);
});

test("a slide without its own colours uses the presentation's own background and text colour", () => {
  const { html } = slidePreview({ master: { background: '#1F3864', colour: '#FFFFFF' }, slides: [{ objects: [{ type: 'text', text: 'Kickoff', x: 0, y: 0, width: 100, height: 50, size: 20 }] }] });
  assert.match(html, /<rect width="1280" height="720" fill="#1F3864"\/>/);
  assert.match(html, /style="font-size:26.7px;color:#FFFFFF"/);
});

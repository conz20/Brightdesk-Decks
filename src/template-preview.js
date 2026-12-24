"use strict";

/*
 * Turns what a product's opener read from an imported template into a small HTML picture for the gallery.
 * The HTML is shown in a frame that runs nothing and fetches nothing; every word from the file is escaped here.
 */

const MAX_ROWS = 40;
const MAX_COLUMNS = 14;
const COLOUR = /^#[0-9a-f]{6}$/i;

const escape = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );

function columnLabel(number) {
  let label = "";
  for (let n = number; n > 0; n = Math.floor((n - 1) / 26))
    label = String.fromCharCode(65 + ((n - 1) % 26)) + label;
  return label;
}

function cellText(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    if ("result" in value) return cellText(value.result);
    if ("text" in value) return cellText(value.text);
    if (value instanceof Date) return value.toISOString().slice(0, 10);
    return "";
  }
  return String(value);
}

function cellStyle(style) {
  if (!style || typeof style !== "object") return "";
  const rules = [];
  if (style.bold) rules.push("font-weight:700");
  if (style.italic) rules.push("font-style:italic");
  if (style.underline) rules.push("text-decoration:underline");
  if (COLOUR.test(style.fill || "")) rules.push(`background:${style.fill}`);
  if (COLOUR.test(style.color || "")) rules.push(`color:${style.color}`);
  if (["left", "center", "right"].includes(style.align))
    rules.push(`text-align:${style.align}`);
  if (
    Number.isFinite(style.fontSize) &&
    style.fontSize >= 6 &&
    style.fontSize <= 72
  )
    rules.push(`font-size:${style.fontSize}px`);
  return rules.join(";");
}

// A spreadsheet's first sheet as a grid with column letters and row numbers, like the top of a workbook.
function sheetPreview(opened) {
  const sheet =
    opened?.worksheets?.find((item) => item.id === opened.activeWorksheetId) ||
    opened?.worksheets?.[0] ||
    opened;
  const rows = Array.isArray(sheet?.cells)
    ? sheet.cells.slice(0, MAX_ROWS)
    : [];
  const width = Math.min(
    MAX_COLUMNS,
    Math.max(6, ...rows.map((row) => (Array.isArray(row) ? row.length : 0))),
  );
  const styles = sheet?.styles || {};
  const head = `<tr><th></th>${Array.from({ length: width }, (_, c) => `<th>${columnLabel(c + 1)}</th>`).join("")}</tr>`;
  const body = Array.from({ length: Math.max(rows.length, 20) }, (_, r) => {
    const row = Array.isArray(rows[r]) ? rows[r] : [];
    const cells = Array.from({ length: width }, (_, c) => {
      const style = cellStyle(styles[`${columnLabel(c + 1)}${r + 1}`]);
      return `<td${style ? ` style="${style}"` : ""}>${escape(cellText(row[c]))}</td>`;
    }).join("");
    return `<tr><th>${r + 1}</th>${cells}</tr>`;
  }).join("");
  const html = `<style>body{margin:0!important}table{border-collapse:collapse;font:13px Calibri,Carlito,'Segoe UI',sans-serif;table-layout:fixed}th{background:#f3f3f3;color:#555;font-weight:400;border:1px solid #d4d4d4;padding:2px 6px;min-width:28px}td{border:1px solid #e1e1e1;padding:2px 6px;min-width:72px;max-width:180px;height:18px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}</style><table>${head}${body}</table>`;
  return {
    html,
    importWarnings: (opened?.warnings || opened?.importWarnings || []).filter(
      (text) => typeof text === "string",
    ),
  };
}

// One slide's text boxes, each where it sits on a 1280 x 720 slide. Sizes are points, as in the file.
function slideBoxes(slide, master = {}) {
  const boxes = (Array.isArray(slide?.objects) ? slide.objects : [])
    .filter(item => item && item.type === 'text' && typeof item.text === 'string' && item.text.trim())
    .slice(0, 40);
  if (!boxes.length) return null;
  const number = (value, low, high, fallback) => (Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback);
  const parts = boxes.map(item => {
    const x = number(item.x, -200, 1480, 0);
    const y = number(item.y, -200, 920, 0);
    const width = number(item.width, 1, 1480, 400);
    const height = number(item.height, 1, 920, 80);
    const size = number(item.size, 6, 120, 18) * (96 / 72);
    const rules = [`font-size:${size.toFixed(1)}px`];
    if (item.bold) rules.push('font-weight:700');
    if (item.italic) rules.push('font-style:italic');
    if (item.underline) rules.push('text-decoration:underline');
    const ink = COLOUR.test(item.colour || '') ? item.colour : COLOUR.test(master.colour || '') ? master.colour : null;
    if (ink) rules.push(`color:${ink}`);
    if (COLOUR.test(item.fill || '')) rules.push(`background:${item.fill}`);
    if (['left', 'center', 'right'].includes(item.align)) rules.push(`text-align:${item.align}`);
    const words = item.text.split(/\r?\n/).slice(0, 20).map(escape).join('<br>');
    return `<foreignObject x="${x}" y="${y}" width="${width}" height="${height}"><div xmlns="http://www.w3.org/1999/xhtml" style="${rules.join(';')}">${words}</div></foreignObject>`;
  });
  const back = COLOUR.test(slide?.background || '') ? slide.background : COLOUR.test(master.background || '') ? master.background : '#ffffff';
  return `<svg viewBox="0 0 1280 720" xmlns="http://www.w3.org/2000/svg"><rect width="1280" height="720" fill="${back}"/>${parts.join('')}</svg>`;
}

// A presentation's first slides as 16:9 cards: their own text boxes where they sit, or their title and words.
function slidePreview(opened) {
  const slides = Array.isArray(opened?.slides) ? opened.slides.slice(0, 6) : [];
  const lines = value => String(value ?? '').split(/\r?\n/).map(line => line.trim()).filter(Boolean).slice(0, 8);
  const cards = slides.map((slide, index) => {
    const drawn = slideBoxes(slide, opened?.master || {});
    if (drawn) return `<section class="drawn">${drawn}</section>`;
    const words = lines(slide?.body).map(line => `<li>${escape(line)}</li>`).join('');
    const title = escape(slide?.title || '');
    return `<section class="${index === 0 ? 'first' : ''}"><h1>${title}</h1>${words ? `<ul>${words}</ul>` : ''}</section>`;
  }).join('');
  const html = `<style>body{margin:24px!important;background:#e9e9e9!important}section{box-sizing:border-box;aspect-ratio:16/9;width:100%;margin:0 0 18px;padding:5% 7%;overflow:hidden;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.25);font-family:Calibri,Carlito,'Segoe UI',sans-serif}section.drawn{padding:0}section.drawn svg{display:block;width:100%;height:100%}section.drawn div{font-family:Calibri,Carlito,'Segoe UI',sans-serif;color:#222;line-height:1.2;overflow:hidden;height:100%}section h1{margin:0 0 4%;font-size:30px;font-weight:600;color:#222}section.first{display:flex;flex-direction:column;justify-content:center;text-align:center}section.first h1{font-size:40px}section ul{margin:0;padding-left:1.2em;font-size:18px;line-height:1.45;color:#333}section.first ul{list-style:none;padding:0}</style>${cards || '<section class="first"><h1></h1></section>'}`;
  return { html, importWarnings: (opened?.warnings || []).filter(item => typeof item === 'string') };
}

module.exports = { sheetPreview, slidePreview, escape };

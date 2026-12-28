"use strict";

// Tables in dark presentations have dark cells with light words (Connor: "everything should have a light and a dark
// mode"). Light tables, and tables in presentations saved before this change, look exactly as they always have.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const JSZip = require("jszip");
const content = require("../src/slide-content.js");
const { items, build, shadeOf } = require("../src/decks-templates");
const slidesService = require("../src/slides-service.js");
const objects = require("../src/slide-objects-service.js");
const {
  exportOfficeFile,
  openOfficeFile,
  validateProject,
} = require("../src/file-service.js");

// WCAG contrast, worked out here on its own so the product's sums are checked, not reused.
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5]
    .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const hueGap = (a, b) => {
  const gap = Math.abs(a - b) % (2 * Math.PI);
  return Math.min(gap, 2 * Math.PI - gap);
};
// The light colours as Decks drew and exported them before dark tables existed.
const oldTint = (accent, share) =>
  [1, 3, 5]
    .map((at) =>
      Math.round(255 - (255 - parseInt(accent.slice(at, at + 2), 16)) * share)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")
    .toUpperCase();
const tablesOf = (deck) =>
  deck.slides.flatMap((slide) =>
    slide.objects.filter((object) => object.type === "table"),
  );
const ACCENTS = [
  "#B24A00",
  "#FFC000",
  "#FFFFFF",
  "#000000",
  "#1F1F24",
  "#4472C4",
  "#70AD47",
  "#E8E8E8",
  "#7F7F7F",
  "#C00000",
  "#00B0F0",
];

function checkDark(accent, label) {
  const colours = content.tableColours({ accent, tone: "dark" });
  for (const band of ["odd", "even"]) {
    assert.ok(
      contrast(colours.ink, colours[band]) >= 4.5,
      `${label}: words on ${band} rows`,
    );
    assert.ok(
      shadeOf(colours[band]).L < 0.4,
      `${label}: ${band} rows are dark`,
    );
  }
  assert.ok(
    contrast(colours.headerInk, colours.header) >= 4.5,
    `${label}: header words`,
  );
  assert.ok(shadeOf(colours.ink).L > 0.9, `${label}: the words are light`);
  const own = shadeOf(accent);
  // A colourful table keeps its hue in the header and the bands.
  if (own.C > 0.04) {
    for (const part of ["header", "odd", "even"])
      assert.ok(
        hueGap(shadeOf(colours[part]).h, own.h) < 0.35,
        `${label}: ${part} keeps the hue`,
      );
  }
  return colours;
}

test("tables in the dark templates have dark cells and readable light words in the template's colours", () => {
  let count = 0;
  for (const { id } of items) {
    for (const table of tablesOf(build(id, { dark: true }))) {
      assert.equal(table.tone, "dark", id);
      checkDark(table.accent, id);
      count += 1;
    }
  }
  assert.ok(count >= 6, "the templates hold tables");
  for (const accent of ACCENTS) checkDark(accent, accent);
});

test("light tables are unchanged: same colours as before, and light templates hold no tone", () => {
  for (const { id } of items)
    for (const table of tablesOf(build(id)))
      assert.equal(table.tone, undefined, id);
  for (const accent of [...ACCENTS, "#1f7a4d"]) {
    for (const tone of [undefined, "light"]) {
      assert.deepEqual(content.tableColours({ accent, tone }), {
        header: accent,
        headerInk: "#FFFFFF",
        odd: `#${oldTint(accent, 0.09)}`,
        even: `#${oldTint(accent, 0.2)}`,
        ink: "#1F1F24",
        line: "#FFFFFF",
      });
    }
  }
});

// A presentation as Decks saved it before dark tables existed (model version 5, a table without a tone).
const OLD_FILE = {
  docs: {
    slides: {
      title: "Old deck",
      theme: "midnight",
      modelVersion: 5,
      current: 0,
      slides: [
        {
          id: "slide-0d4c3e1a-5b6f-4a7e-9c2d-1e3f5a7b9c0d",
          title: "Figures",
          body: "",
          notes: "",
          layout: "title-only",
          objects: [
            {
              id: "shape-old-table",
              type: "table",
              x: 72,
              y: 184,
              width: 600,
              height: 200,
              rotation: 0,
              label: "Table",
              cells: [
                ["Year", "Sales"],
                ["2025", "12"],
              ],
              header: true,
              accent: "#173A7A",
              size: 16,
            },
          ],
        },
      ],
    },
  },
};

test("a presentation saved before dark tables opens exactly as it was, with light cells", () => {
  const project = JSON.parse(JSON.stringify(OLD_FILE));
  validateProject(project);
  assert.deepEqual(project, OLD_FILE);
  assert.equal(
    slidesService.normalizePresentation(project.docs.slides),
    false,
    "nothing to change or save again",
  );
  const [table] = project.docs.slides.slides[0].objects;
  assert.equal(table.tone, undefined);
  assert.equal(content.tableColours(table).odd, `#${oldTint("#173A7A", 0.09)}`);
});

test("a dark table is kept in the saved presentation and reopens the same", () => {
  const deck = build("quarterly-review", { dark: true });
  const project = { docs: { slides: deck } };
  validateProject(project);
  const reopened = JSON.parse(JSON.stringify(project));
  validateProject(reopened);
  assert.deepEqual(reopened, JSON.parse(JSON.stringify(project)));
  assert.deepEqual(
    tablesOf(reopened.docs.slides).map((table) => table.tone),
    ["dark"],
  );
  // Only light and dark are allowed.
  const bad = JSON.parse(JSON.stringify(OLD_FILE));
  bad.docs.slides.slides[0].objects[0].tone = "blue";
  assert.throws(() => validateProject(bad), /not valid: tone/);
});

async function exported(table) {
  const slide = slidesService.createSlide({
    title: "Figures",
    body: "",
    layout: "title-only",
  });
  objects.createSlideObject(slide, "table", table);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "decks-dark-table-"));
  const file = path.join(folder, "deck.pptx");
  try {
    await exportOfficeFile(
      { kind: "slides", title: "Deck", theme: "midnight", slides: [slide] },
      file,
    );
    const zip = await JSZip.loadAsync(fs.readFileSync(file));
    const xml = await zip.file("ppt/slides/slide1.xml").async("string");
    const back = await openOfficeFile(file);
    return {
      xml,
      found: back.slides[0].objects.find((object) => object.type === "table"),
    };
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}
const cellsOf = (xml) =>
  [...xml.matchAll(/<a:tc>([^]*?)<\/a:tc>/g)].map(([, cell]) => ({
    words: /<a:rPr[^>]*>[^]*?<a:srgbClr val="([0-9A-F]{6})"/.exec(cell)?.[1],
    fill:
      /<a:tcPr[^>]*>[^]*?<\/a:lnB>\s*<a:solidFill><a:srgbClr val="([0-9A-F]{6})"/.exec(
        cell,
      )?.[1] ||
      /<a:tcPr[^>]*>(?:(?!<a:ln)[^])*?<a:solidFill><a:srgbClr val="([0-9A-F]{6})"/.exec(
        cell,
      )?.[1],
  }));
const TABLE = {
  cells: [
    ["Year", "Sales"],
    ["2025", "12"],
    ["2026", "15"],
  ],
  accent: "#173A7A",
  x: 72,
  y: 184,
  width: 600,
  height: 200,
};

test("PowerPoint export writes the same dark table colours and opens dark again", async () => {
  const colours = content.tableColours({ accent: "#173A7A", tone: "dark" });
  const { xml, found } = await exported({ ...TABLE, tone: "dark" });
  const cells = cellsOf(xml);
  assert.equal(cells.length, 6);
  const plain = (hex) => hex.slice(1);
  assert.deepEqual(
    cells.map((cell) => cell.words),
    [
      colours.headerInk,
      colours.headerInk,
      colours.ink,
      colours.ink,
      colours.ink,
      colours.ink,
    ].map(plain),
  );
  assert.deepEqual(
    cells.map((cell) => cell.fill),
    [
      colours.header,
      colours.header,
      colours.even,
      colours.even,
      colours.odd,
      colours.odd,
    ].map(plain),
  );
  assert.ok(
    xml.includes(`<a:srgbClr val="${plain(colours.line)}"/>`),
    "the lines between cells are dark",
  );
  assert.equal(found.tone, "dark");
  assert.equal(found.accent, "#173A7A");
});

test("PowerPoint export of a light table is unchanged", async () => {
  const { xml, found } = await exported(TABLE);
  const cells = cellsOf(xml);
  assert.deepEqual(
    cells.map((cell) => cell.words),
    ["FFFFFF", "FFFFFF", "1F1F24", "1F1F24", "1F1F24", "1F1F24"],
  );
  assert.deepEqual(
    cells.map((cell) => cell.fill),
    [
      "173A7A",
      "173A7A",
      oldTint("#173A7A", 0.2),
      oldTint("#173A7A", 0.2),
      oldTint("#173A7A", 0.09),
      oldTint("#173A7A", 0.09),
    ],
  );
  assert.ok(!xml.includes(" dark"), "no dark mark in the file");
  assert.equal(found.tone, undefined);
});

// The slide drawing, with just enough of a page to run it.
function drawTable(object) {
  const element = (tag) => {
    const made = {
      tag,
      children: [],
      rows: [],
      className: "",
      properties: {},
      style: {
        setProperty(name, value) {
          made.properties[name] = value;
        },
      },
      setAttribute() {},
      append(...more) {
        made.children.push(...more);
      },
      insertRow() {
        const row = element("tr");
        made.rows.push(row);
        return row;
      },
      insertCell() {
        const cell = element("td");
        made.children.push(cell);
        return cell;
      },
    };
    made.classList = {
      add: (name) => {
        made.className = `${made.className} ${name}`.trim();
      },
    };
    return made;
  };
  const window = {
    BrightdeskSlideContent: content,
    BrightdeskSlideLooks: { filterOf: () => null },
    BrightdeskSheetCharts: {},
    BrightdeskShapeLibrary: {},
  };
  const document = {
    createElement: element,
    createElementNS: (_, tag) => element(tag),
    adoptedStyleSheets: [],
  };
  const code = fs.readFileSync(
    path.join(__dirname, "..", "src", "slide-content-view.js"),
    "utf8",
  );
  vm.runInNewContext(code, { window, document, DOMParser: class {} });
  const holder = window.BrightdeskSlideContentView.draw({
    type: "table",
    width: 600,
    height: 200,
    size: 16,
    header: true,
    cells: [["a"], ["b"]],
    ...object,
  });
  return holder.children[0];
}

test("on the slide a dark table is drawn with the dark colours and a light one as before", () => {
  const dark = drawTable({ accent: "#173A7A", tone: "dark" });
  const colours = content.tableColours({ accent: "#173A7A", tone: "dark" });
  assert.match(dark.className, /\bis-dark\b/);
  assert.deepEqual(dark.properties, {
    "--table-accent": "#173A7A",
    "--table-head": colours.header,
    "--table-head-ink": colours.headerInk,
    "--table-odd": colours.odd,
    "--table-even": colours.even,
    "--table-ink": colours.ink,
    "--table-line": colours.line,
  });
  const light = drawTable({ accent: "#173A7A" });
  assert.equal(light.className, "slide-table has-header");
  assert.deepEqual(light.properties, { "--table-accent": "#173A7A" });
});

test("a new table in a dark presentation starts dark", () => {
  const tools = fs.readFileSync(
    path.join(__dirname, "..", "src", "deck-tools.js"),
    "utf8",
  );
  const dialog = tools.slice(
    tools.indexOf("function tableDialog"),
    tools.indexOf("/* ---------- typing on the slide"),
  );
  assert.match(
    dialog,
    /deck\(\)\.theme === 'midnight' \? \{ tone: 'dark' \} : \{\}/,
  );
  // The blank presentation and the dark templates in dark mode are "midnight".
  assert.equal(build("quarterly-review", { dark: true }).theme, "midnight");
});

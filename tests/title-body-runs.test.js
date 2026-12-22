const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const JSZip = require("jszip");
const PptxGenJS = require("pptxgenjs");
const { exportOfficeFile, openOfficeFile } = require("../src/file-service.js");
const textStyle = require("../src/slide-text-style.js");
const slidesService = require("../src/slides-service.js");
const { preparePresentation } = require("../src/presentation-session.js");

async function inFolder(work) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "decks-part-runs-"));
  try {
    return await work((name) => path.join(folder, name));
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

const RED = '<a:solidFill><a:srgbClr val="C00000"/></a:solidFill>';
const run = (text, look = "", inside = "") =>
  `<a:r><a:rPr lang="en-GB"${look}>${inside}</a:rPr><a:t>${text}</a:t></a:r>`;
const holder = (id, kind, paragraphs, list = "") =>
  `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Holder ${id}"/><p:cNvSpPr/><p:nvPr><p:ph ${kind}/></p:nvPr></p:nvSpPr><p:spPr/>` +
  `<p:txBody><a:bodyPr/><a:lstStyle/>${paragraphs.map((runs) => `<a:p>${list ? `<a:pPr>${list}</a:pPr>` : ""}${runs}</a:p>`).join("")}</p:txBody></p:sp>`;

// A PowerPoint file with a Georgia and Calibri theme, holding the shapes given.
async function makeFile(file, shapes) {
  const deck = new PptxGenJS();
  deck.theme = { headFontFace: "Georgia", bodyFontFace: "Calibri" };
  deck.addSlide().addText("x", { x: 1, y: 1, w: 1, h: 1 });
  const zip = await JSZip.loadAsync(
    await deck.write({ outputType: "nodebuffer" }),
  );
  const xml = await zip.file("ppt/slides/slide1.xml").async("string");
  zip.file("ppt/slides/slide1.xml", xml.replace(/<p:sp>[^]*<\/p:sp>/, shapes));
  fs.writeFileSync(file, await zip.generateAsync({ type: "nodebuffer" }));
}
const plainOf = (opened) => {
  const {
    deckcraftModelJson: _model,
    deckcraftSourceSnapshot: _source,
    ...plain
  } = opened;
  return plain;
};

test("a PowerPoint title keeps words with two different looks", () =>
  inFolder(async (at) => {
    await makeFile(
      at("in.pptx"),
      holder(2, 'type="title"', [
        run("Quarter ") + run("results", ' i="1"', RED),
      ]),
    );
    const [slide] = (await openOfficeFile(at("in.pptx"))).slides;
    assert.equal(slide.title, "Quarter results");
    assert.deepEqual(slide.textStyle.title.runs, [
      { text: "Quarter " },
      { text: "results", italic: true, colour: "#C00000" },
    ]);
  }));

test("a title whose words all look the same has no runs, as before", () =>
  inFolder(async (at) => {
    await makeFile(
      at("in.pptx"),
      holder(2, 'type="title"', [
        run("Same ", ' i="1"') + run("look", ' i="1"'),
      ]),
    );
    const [slide] = (await openOfficeFile(at("in.pptx"))).slides;
    assert.equal(slide.title, "Same look");
    assert.equal(slide.textStyle.title.italic, true);
    assert.equal(slide.textStyle.title.runs, undefined);
  }));

test("bulleted slide text with mixed looks is read, saved and read again with its bullets", () =>
  inFolder(async (at) => {
    await makeFile(
      at("in.pptx"),
      holder(2, 'type="title"', [run("Plan")]) +
        holder(
          3,
          'idx="1"',
          [
            run("First ") + run("bold", ' b="1"'),
            run("Second ", "", RED) + run("line"),
          ],
          '<a:buChar char="•"/>',
        ),
    );
    const expected = [
      { text: "First " },
      { text: "bold\n", bold: true },
      { text: "Second ", colour: "#C00000" },
      { text: "line" },
    ];
    const first = await openOfficeFile(at("in.pptx"));
    const [slide] = first.slides;
    assert.equal(slide.body, "First bold\nSecond line");
    assert.equal(slide.textStyle.body.list, "bullet");
    assert.deepEqual(slide.textStyle.body.runs, expected);
    assert.equal(slide.textStyle.title.runs, undefined);

    await exportOfficeFile(plainOf(first), at("out.pptx"));
    const xml = await (await JSZip.loadAsync(fs.readFileSync(at("out.pptx"))))
      .file("ppt/slides/slide1.xml")
      .async("string");
    const text = xml
      .split("<p:sp>")
      .find((shape) => shape.includes("Slide text ("));
    // Each line keeps its bullet, written once at the start of the line.
    const lines = [...text.matchAll(/<a:p>([^]*?)<\/a:p>/g)].map(
      ([, inside]) => inside,
    );
    assert.equal(lines.length, 2);
    for (const line of lines) {
      assert.match(line, /^<a:pPr[^>]*>[^]*<a:buChar/);
      assert.equal(line.match(/<a:pPr\b/g).length, 1);
    }
    const [again] = (await openOfficeFile(at("out.pptx"))).slides;
    assert.equal(again.body, "First bold\nSecond line");
    assert.equal(again.textStyle.body.list, "bullet");
    assert.deepEqual(again.textStyle.body.runs, expected);
  }));

// Just enough of a page for drawing the title and text.
function fakePage() {
  const node = (nodeName) => ({
    nodeName,
    nodeType: 1,
    style: {},
    dataset: {},
    className: "",
    childNodes: [],
    replaceChildren(...children) {
      this.childNodes = children;
    },
    get textContent() {
      return this.childNodes
        .map((child) => (child.nodeType === 3 ? child.data : child.textContent))
        .join("");
    },
    set textContent(words) {
      this.childNodes = [
        { nodeType: 3, nodeName: "#text", data: String(words) },
      ];
    },
  });
  return {
    createElement: (name) => node(name.toUpperCase()),
    createTextNode: (data) => ({ nodeType: 3, nodeName: "#text", data }),
  };
}

test("the title and text draw each run as its own piece, with bullets kept", () => {
  const before = globalThis.document;
  globalThis.document = fakePage();
  try {
    const slide = {
      layout: "title-and-content",
      title: "Quarter results",
      body: "One two\nThree",
      textStyle: {
        title: {
          runs: [
            { text: "Quarter " },
            { text: "results", italic: true, colour: "#C00000", size: 60 },
          ],
        },
        body: {
          list: "bullet",
          runs: [{ text: "One " }, { text: "two\nThree", bold: true }],
        },
      },
    };
    const [title, body] = [
      document.createElement("div"),
      document.createElement("div"),
    ];
    textStyle.drawSlide(slide, slidesService.getLayoutOf(slide), title, body);
    const [plain, results] = title.childNodes;
    assert.equal(plain.textContent, "Quarter ");
    assert.equal(plain.style.fontWeight, "700");
    assert.equal(results.dataset.run, "1");
    assert.equal(results.style.fontStyle, "italic");
    assert.equal(results.style.color, "#C00000");
    assert.equal(results.style.fontSize, "2.0000em");
    assert.deepEqual(
      body.childNodes.map((line) => [
        line.dataset.mark,
        line.textContent,
        line.childNodes.map((piece) => piece.style.fontWeight),
      ]),
      [
        ["•", "One two", ["400", "700"]],
        ["•", "Three", ["700"]],
      ],
    );
    // Without runs, the words are drawn as before.
    const old = document.createElement("div");
    textStyle.drawSlide(
      { layout: "title-and-content", title: "Plain", body: "" },
      slidesService.getLayoutOf({ layout: "title-and-content" }),
      old,
      document.createElement("div"),
    );
    assert.deepEqual(old.childNodes, [
      { nodeType: 3, nodeName: "#text", data: "Plain" },
    ]);
  } finally {
    globalThis.document = before;
  }
});

const deckOf = (textStyleOf) => ({
  modelVersion: slidesService.MODEL_VERSION,
  current: 0,
  slides: [
    {
      id: "slide-a",
      title: "Hello there",
      body: "Body",
      notes: "",
      layout: "title-and-content",
      objects: [],
      textStyle: textStyleOf,
    },
  ],
});

test("runs in Decks' own file are checked: mismatching ones are dropped, look-alikes tidied, bad ones refused", () => {
  const loose = deckOf({
    title: { runs: [{ text: "Hello", italic: true }] },
    body: { size: 24, runs: [{ text: "Bo", bold: true }, { text: "dy" }] },
  });
  slidesService.normalizePresentation(loose);
  assert.equal(loose.slides[0].title, "Hello there");
  assert.equal(loose.slides[0].textStyle.title, undefined);
  assert.deepEqual(loose.slides[0].textStyle.body, {
    size: 24,
    runs: [{ text: "Bo", bold: true }, { text: "dy" }],
  });

  // Runs that look like their title are no look of their own.
  const same = deckOf({
    title: {
      runs: [
        { text: "Hello ", bold: true },
        { text: "there", size: 30 },
      ],
    },
  });
  slidesService.normalizePresentation(same);
  assert.equal(same.slides[0].textStyle, undefined);

  assert.throws(
    () =>
      slidesService.normalizePresentation(
        deckOf({ title: { runs: [{ text: "Hello there", size: 500 }] } }),
      ),
    /text style/,
  );
  assert.throws(
    () =>
      slidesService.normalizePresentation(
        deckOf({ title: { runs: [{ text: "Hello there", shadow: true }] } }),
      ),
    /text style/,
  );
  const many = "a".repeat(textStyle.MAX_RUNS + 1);
  const tooMany = deckOf({
    title: {
      runs: [...many].map((letter, index) => ({
        text: letter,
        italic: index % 2 === 0,
      })),
    },
  });
  tooMany.slides[0].title = many;
  assert.throws(
    () => slidesService.normalizePresentation(tooMany),
    /text style/,
  );

  // The slide show checks them too, and keeps the words.
  const [shown] = preparePresentation({
    slides: [
      {
        title: "Hi",
        body: "",
        textStyle: { title: { runs: [{ text: "Bye", bold: true }] } },
      },
    ],
  }).slides;
  assert.equal(shown.title, "Hi");
  assert.equal(shown.textStyle, undefined);
});

test("old files without runs open unchanged", () => {
  const style = {
    title: { bold: false, colour: "#112233" },
    body: { list: "number", size: 24 },
  };
  const presentation = deckOf(JSON.parse(JSON.stringify(style)));
  slidesService.normalizePresentation(presentation);
  assert.deepEqual(presentation.slides[0].textStyle, style);
  assert.equal(presentation.slides[0].title, "Hello there");
  assert.deepEqual(
    textStyle.exportText(
      "Hello there",
      textStyle.readTextStyle(
        presentation.slides[0],
        "title",
        slidesService.getLayoutOf(presentation.slides[0]).title,
      ),
    ),
    {
      text: "Hello there",
      options: {
        bold: false,
        italic: false,
        fontSize: 30,
        align: "left",
        color: "112233",
      },
    },
  );
});

const layoutOf = (slide) => slidesService.getLayoutOf(slide).title;
const boxOf = (slide) => ({
  ...textStyle.readTextStyle(slide, "title", layoutOf(slide)),
  text: slide.title,
});

test("chosen words of the title take a look of their own, and are written to PowerPoint as runs", () => {
  const slide = {
    layout: "title-and-content",
    title: "Big news today",
    body: "",
  };
  const runs = textStyle.applyRunStyle(boxOf(slide), undefined, 4, 8, {
    italic: true,
    colour: "#C00000",
  });
  textStyle.setTextStyle(slide, "title", { runs: runs ?? null });
  assert.deepEqual(slide.textStyle.title.runs, [
    { text: "Big " },
    { text: "news", italic: true, colour: "#C00000" },
    { text: " today" },
  ]);
  assert.deepEqual(
    textStyle.looksIn(boxOf(slide), slide.textStyle.title.runs, 4, 8)[0],
    {
      font: undefined,
      size: 30,
      bold: true,
      italic: true,
      underline: false,
      colour: "#C00000",
    },
  );

  const more = textStyle.applyRunStyle(
    boxOf(slide),
    slide.textStyle.title.runs,
    0,
    3,
    { size: 44 },
  );
  textStyle.setTextStyle(slide, "title", { runs: more });
  const { text } = textStyle.exportText(
    slide.title,
    textStyle.readTextStyle(slide, "title", layoutOf(slide)),
  );
  assert.deepEqual(
    text.map((piece) => [
      piece.text,
      piece.options.fontSize,
      piece.options.italic,
      piece.options.color,
    ]),
    [
      ["Big", 44, false, undefined],
      [" ", 30, false, undefined],
      ["news", 30, true, "C00000"],
      [" today", 30, false, undefined],
    ],
  );

  // Giving every word the look of the title again leaves no runs.
  textStyle.setTextStyle(slide, "title", {
    runs:
      textStyle.applyRunStyle(boxOf(slide), slide.textStyle.title.runs, 0, 14, {
        italic: false,
        colour: null,
        size: 30,
      }) ?? null,
  });
  assert.equal(slide.textStyle, undefined);
});

test("typing in the title or text keeps the looks of the words around it", () => {
  const layout = { fontSize: 30, align: "left" };
  const slide = {
    title: "Big news",
    textStyle: {
      title: { runs: [{ text: "Big " }, { text: "news", italic: true }] },
    },
  };
  // Typed inside or at the end of a word, the words take its look.
  textStyle.typePart(slide, "title", "Big newsy", layout);
  textStyle.typePart(slide, "title", "Big nnewsy", layout);
  assert.equal(slide.title, "Big nnewsy");
  assert.deepEqual(slide.textStyle.title.runs, [
    { text: "Big " },
    { text: "nnewsy", italic: true },
  ]);
  // Typed at the start, the words take the look of the first word.
  textStyle.typePart(slide, "title", "A Big nnewsy", layout);
  assert.deepEqual(slide.textStyle.title.runs, [
    { text: "A Big " },
    { text: "nnewsy", italic: true },
  ]);
  // Words chosen over two looks and typed over take the look before them.
  textStyle.typePart(slide, "title", "A Bxwsy", layout);
  assert.deepEqual(slide.textStyle.title.runs, [
    { text: "A Bx" },
    { text: "wsy", italic: true },
  ]);
  // When the last word with a look of its own goes, so do the runs.
  textStyle.typePart(slide, "title", "A Bx", layout);
  assert.equal(slide.title, "A Bx");
  assert.equal(slide.textStyle, undefined);

  // A part without runs is typed as before.
  const plain = { body: "One", textStyle: { body: { size: 24 } } };
  textStyle.typePart(plain, "body", "One two", { fontSize: 20, align: "left" });
  assert.deepEqual(plain, {
    body: "One two",
    textStyle: { body: { size: 24 } },
  });

  // Line breaks typed in bulleted text keep the looks on each side.
  const list = {
    body: "One two",
    textStyle: {
      body: {
        list: "bullet",
        runs: [{ text: "One " }, { text: "two", bold: true }],
      },
    },
  };
  textStyle.typePart(list, "body", "One\n two", {
    fontSize: 20,
    align: "left",
  });
  assert.deepEqual(list.textStyle.body.runs, [
    { text: "One\n " },
    { text: "two", bold: true },
  ]);
});

test("a change to the whole title with nothing chosen works as before and keeps the words with their own looks", () => {
  const plain = { title: "Hello" };
  textStyle.setTextStyle(plain, "title", { bold: false, size: 40 });
  assert.deepEqual(plain.textStyle, { title: { bold: false, size: 40 } });

  const runs = [{ text: "He" }, { text: "llo", colour: "#C00000" }];
  const mixed = { title: "Hello", textStyle: { title: { runs } } };
  textStyle.setTextStyle(mixed, "title", { italic: true });
  assert.deepEqual(mixed.textStyle.title, { runs, italic: true });
  assert.deepEqual(
    textStyle
      .looksIn(boxOf({ layout: "title-and-content", ...mixed }), runs, 0, 5)
      .map((look) => [look.italic, look.colour]),
    [
      [true, null],
      [true, "#C00000"],
    ],
  );
});

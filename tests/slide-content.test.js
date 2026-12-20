const assert = require("node:assert/strict");
const test = require("node:test");
const content = require("../src/slide-content.js");
const objects = require("../src/slide-objects-service.js");
const slides = require("../src/slides-service.js");
const session = require("../src/presentation-session.js");

const PICTURE = `pic-${"a1".repeat(16)}`;
const DOT = "data:image/png;base64,AAAA";
const newSlide = () => slides.createSlide({ title: "One" });

test("pictures, text boxes, tables, charts and videos can be put on a slide", () => {
  const slide = newSlide();
  const given = { picture: { picture: PICTURE }, video: { video: PICTURE } };
  for (const type of ["picture", "text", "table", "chart", "video"]) {
    const made = objects.createSlideObject(slide, type, given[type] || {});
    assert.equal(made.type, type);
    assert.ok(made.x + made.width <= 1280 && made.y + made.height <= 720);
  }
  assert.equal(slide.objects.length, 5);
  const copy = JSON.parse(
    JSON.stringify({
      slides: [slide],
      modelVersion: slides.MODEL_VERSION,
      current: 0,
    }),
  );
  assert.equal(
    slides.normalizePresentation(copy),
    false,
    "a saved slide opens unchanged",
  );
  assert.deepEqual(copy.slides[0], slide);
});

test("each kind keeps only what it may hold", () => {
  const slide = newSlide();
  const text = objects.createSlideObject(slide, "text", { text: "Hello" });
  objects.updateSlideObject(slide, text.id, {
    size: 28,
    bold: true,
    colour: "#112233",
    align: "center",
    list: "bullet",
  });
  assert.deepEqual(
    [text.size, text.bold, text.colour, text.align, text.list],
    [28, true, "#112233", "center", "bullet"],
  );
  for (const wrong of [
    { size: 4 },
    { colour: "red" },
    { align: "middle" },
    { picture: PICTURE },
    { text: 7 },
    { fill: "url(x)" },
  ]) {
    assert.throws(
      () => objects.updateSlideObject(slide, text.id, wrong),
      undefined,
      JSON.stringify(wrong),
    );
  }
  assert.throws(
    () =>
      objects.createSlideObject(slide, "picture", {
        picture: "https://example.com/a.png",
      }),
    /picture/,
  );
  assert.throws(
    () => objects.createSlideObject(slide, "chart", { kind: "radar" }),
    /chart/,
  );
  assert.throws(
    () =>
      objects.createSlideObject(slide, "table", { cells: [["a"], ["b", "c"]] }),
    /table/,
  );
  const shape = objects.createSlideObject(slide, "rectangle");
  assert.throws(() =>
    objects.updateSlideObject(slide, shape.id, { text: "no" }),
  );
});

test("rows and columns go in and come out of a table", () => {
  const start = [
    ["a", "b"],
    ["c", "d"],
  ];
  assert.deepEqual(content.changeLines(start, "insert", "row", 1), [
    ["a", "b"],
    ["", ""],
    ["c", "d"],
  ]);
  assert.deepEqual(content.changeLines(start, "insert", "column", 2), [
    ["a", "b", ""],
    ["c", "d", ""],
  ]);
  assert.deepEqual(content.changeLines(start, "delete", "row", 0), [
    ["c", "d"],
  ]);
  assert.deepEqual(content.changeLines(start, "delete", "column", 1), [
    ["a"],
    ["c"],
  ]);
  assert.throws(
    () => content.changeLines([["a"]], "delete", "row", 0),
    /one row/,
  );
  assert.deepEqual(start[0], ["a", "b"], "the table given is not changed");
});

test("a chart reads its numbers from its own small table", () => {
  const data = content.chartData({
    cells: [
      ["", "Pens"],
      ["Jan", "1,200"],
      ["Feb", "$3.50"],
      ["Mar", ""],
    ],
  });
  assert.deepEqual(data.categories, ["Jan", "Feb", "Mar"]);
  assert.deepEqual(data.series, [{ name: "Pens", values: [1200, 3.5, null] }]);
});

test("only small, known kinds of picture are kept with a presentation", () => {
  assert.deepEqual(content.checkPictures({ [PICTURE]: DOT }), {
    [PICTURE]: DOT,
  });
  assert.deepEqual(content.checkPictures(undefined), {});
  assert.throws(() => content.checkPictures({ other: DOT }), /picture/);
  assert.throws(
    () => content.checkPictures({ [PICTURE]: "data:text/html;base64,AAAA" }),
    /picture/,
  );
  assert.throws(
    () =>
      content.checkPictures({ [PICTURE]: "data:image/svg+xml;base64,AAAA" }),
    /picture/,
  );
  assert.throws(
    () => content.checkPictures({ [PICTURE]: "https://example.com/a.png" }),
    /picture/,
  );
  const slide = newSlide();
  objects.createSlideObject(slide, "picture", { picture: PICTURE });
  assert.deepEqual(content.picturesOf([slide]), [PICTURE]);
});

test("words are found and replaced everywhere on the slides", () => {
  const slide = newSlide();
  Object.assign(slide, {
    title: "Pen sales",
    body: "A pen. Pens.",
    notes: "pen",
  });
  objects.createSlideObject(slide, "text", { text: "Best pen" });
  objects.createSlideObject(slide, "table", { cells: [["Pen", "x"]] });
  const cells = [
    ["", "Pen"],
    ["a", "1"],
  ];
  objects.createSlideObject(slide, "chart", { title: "Pen", cells });
  assert.equal(content.replaceWords([slide], "pen", "cup", {}), 8);
  assert.equal(slide.title, "cup sales");
  assert.equal(slide.objects[1].cells[0][0], "cup");
  Object.assign(slide, { title: "Pen pen pens", body: "", notes: "" });
  assert.equal(
    content.replaceWords([slide], "pen", "$&", {
      matchCase: true,
      wholeWord: true,
    }),
    1,
  );
  assert.equal(
    slide.title,
    "Pen $& pens",
    "the new words are used exactly as typed",
  );
});

test("two more slide layouts leave out the boxes they do not need", () => {
  assert.equal(slides.getSlideLayoutDefinition("title-only").body.hidden, true);
  assert.equal(slides.getSlideLayoutDefinition("blank").title.hidden, true);
  assert.equal(slides.setSlideLayout(newSlide(), "blank"), "blank");
});

test("the slide show gets the pictures, and the audience gets no names or notes", () => {
  const slide = newSlide();
  slide.notes = "secret";
  objects.createSlideObject(slide, "picture", {
    picture: PICTURE,
    label: "private words",
  });
  objects.createSlideObject(slide, "table", {});
  slide.layout = "blank";
  const show = session.preparePresentation({
    slides: [slide],
    current: 0,
    pictures: { [PICTURE]: DOT },
  });
  assert.equal(show.pictures[PICTURE], DOT);
  const audience = session.prepareAudiencePresentation(show);
  assert.equal(audience.pictures[PICTURE], DOT);
  assert.equal(audience.slides[0].layout, "blank");
  assert.equal(audience.slides[0].objects[0].picture, PICTURE);
  assert.ok(audience.slides[0].objects[1].cells.length);
  assert.doesNotMatch(JSON.stringify(audience.slides), /secret|private words/);
  assert.throws(
    () =>
      session.preparePresentation({
        slides: [slide],
        pictures: { [PICTURE]: "x" },
      }),
    /picture/,
  );
});

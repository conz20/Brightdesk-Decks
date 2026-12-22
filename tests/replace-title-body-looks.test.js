const test = require("node:test");
const assert = require("node:assert/strict");
const content = require("../src/slide-content.js");

const slide = () => ({
  title: "Hello big world",
  body: "First point\nSecond big point",
  textStyle: {
    title: {
      runs: [{ text: "Hello " }, { text: "big", size: 60 }, { text: " world" }],
    },
    body: {
      bold: true,
      runs: [
        { text: "First point\nSecond " },
        { text: "big", colour: "#C00000" },
        { text: " point" },
      ],
    },
  },
  objects: [],
});

test("replacing words in a title keeps each word look", () => {
  const one = slide();
  assert.equal(content.replaceWords([one], "Hello", "Hi"), 1);
  assert.equal(one.title, "Hi big world");
  assert.deepEqual(one.textStyle.title.runs, [
    { text: "Hi " },
    { text: "big", size: 60 },
    { text: " world" },
  ]);
});

test("new words in a body take the look of the words they replace, and lines stay", () => {
  const one = slide();
  assert.equal(content.replaceWords([one], "big", "large"), 2);
  assert.equal(one.body, "First point\nSecond large point");
  assert.deepEqual(one.textStyle.body.runs, [
    { text: "First point\nSecond " },
    { text: "large", colour: "#C00000" },
    { text: " point" },
  ]);
  assert.equal(one.textStyle.body.bold, true);
  assert.deepEqual(one.textStyle.title.runs[1], { text: "large", size: 60 });
});

test("a title without word looks is replaced as before", () => {
  const one = {
    title: "Hello world",
    textStyle: { title: { size: 40 } },
    objects: [],
  };
  content.replaceWords([one], "world", "there");
  assert.deepEqual(one, {
    title: "Hello there",
    textStyle: { title: { size: 40 } },
    objects: [],
  });
});

test("looks that no longer match the words are dropped rather than kept wrong", () => {
  const one = slide();
  one.textStyle.title.runs = [{ text: "Old words" }];
  content.replaceWords([one], "Hello", "Hi");
  assert.equal(one.title, "Hi big world");
  assert.equal(one.textStyle.title.runs, undefined);
});

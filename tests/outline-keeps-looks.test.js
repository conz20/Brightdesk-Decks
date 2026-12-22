const test = require("node:test");
const assert = require("node:assert/strict");
const style = require("../src/slide-text-style.js");

const slide = () => ({
  title: "Hello big world",
  textStyle: {
    title: {
      runs: [{ text: "Hello " }, { text: "big", size: 60 }, { text: " world" }],
    },
  },
});

test("splitting a title keeps the looks of both halves, as Enter does in the outline", () => {
  const one = slide();
  const tail = style.splitPart(one, "title", 6, 6, {});
  assert.equal(one.title, "Hello ");
  assert.equal(one.textStyle?.title?.runs, undefined);
  assert.equal(tail.words, "big world");
  assert.deepEqual(tail.runs, [{ text: "big", size: 60 }, { text: " world" }]);
});

test("the chosen words are dropped when Enter is pressed over them", () => {
  const one = slide();
  const tail = style.splitPart(one, "title", 2, 9, {});
  assert.equal(one.title, "He");
  assert.equal(tail.words, " world");
  assert.equal(tail.runs, undefined);
});

test("a title without word looks splits as before", () => {
  const one = { title: "Hello world" };
  const tail = style.splitPart(one, "title", 5, 5, {});
  assert.equal(one.title, "Hello");
  assert.deepEqual(tail, { words: " world", runs: undefined });
});

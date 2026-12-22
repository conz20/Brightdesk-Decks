const test = require("node:test");
const assert = require("node:assert/strict");
const content = require("../src/slide-content.js");

const box = () => ({
  id: "b1",
  type: "text",
  text: "Big title plain words red end",
  runs: [
    { text: "Big title ", bold: true },
    { text: "plain words " },
    { text: "red end", colour: "#C00000" },
  ],
});

test("replacing words inside one look keeps every look in the box", () => {
  const item = box();
  assert.equal(
    content.replaceWords([{ objects: [item] }], "plain", "simple"),
    1,
  );
  assert.equal(item.text, "Big title simple words red end");
  assert.deepEqual(item.runs, [
    { text: "Big title ", bold: true },
    { text: "simple words " },
    { text: "red end", colour: "#C00000" },
  ]);
});

test("new words take the look of the first word they replace, as in PowerPoint", () => {
  const item = box();
  content.replaceWords([{ objects: [item] }], "words red", "X");
  assert.equal(item.text, "Big title plain X end");
  assert.deepEqual(item.runs, [
    { text: "Big title ", bold: true },
    { text: "plain X" },
    { text: " end", colour: "#C00000" },
  ]);
});

test("every match in a box is replaced and the words always match the runs", () => {
  const item = box();
  assert.equal(content.replaceWords([{ objects: [item] }], "e", "EE"), 3);
  assert.equal(item.runs.map((run) => run.text).join(""), item.text);
  assert.equal(item.runs[2].colour, "#C00000");
});

test("replacing a whole look with nothing drops that piece", () => {
  const item = box();
  content.replaceWords([{ objects: [item] }], "plain words ", "");
  assert.equal(item.text, "Big title red end");
  assert.deepEqual(item.runs, [
    { text: "Big title ", bold: true },
    { text: "red end", colour: "#C00000" },
  ]);
});

test("a box with no runs is replaced as before", () => {
  const item = { id: "b2", type: "text", text: "one two" };
  content.replaceWords([{ objects: [item] }], "two", "three");
  assert.deepEqual(item, { id: "b2", type: "text", text: "one three" });
});

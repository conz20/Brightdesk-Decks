const assert = require("node:assert/strict");
const test = require("node:test");
const { createPictures } = require("../src/deck-pictures.js");

function plainStore(items = []) {
  const kept = new Map(items.map((item) => [item.id, item]));
  return {
    kept,
    all: async () => [...kept.values()],
    put: async (item) => void kept.set(item.id, item),
    remove: async (id) => void kept.delete(id),
  };
}
const A = "data:image/png;base64,AAAA";
const B = "data:image/png;base64,BBBB";

test("the same picture is kept once, under a name slides can hold", async () => {
  const store = plainStore();
  const pictures = createPictures(store);
  const name = await pictures.add(A);
  assert.match(name, /^pic-[0-9a-f]{32}$/);
  assert.equal(await pictures.add(A), name);
  assert.notEqual(await pictures.add(B), name);
  assert.equal(store.kept.size, 2);
  assert.equal(pictures.get(name), A);
  assert.deepEqual(pictures.collect([name, "pic-missing"]), { [name]: A });
  assert.equal(pictures.sizeOf([name]), A.length);
});

test("pictures come back after a restart, and unused ones are cleared away", async () => {
  const store = plainStore();
  const first = createPictures(store);
  const [kept, unused] = [await first.add(A), await first.add(B)];
  const second = createPictures(store);
  await second.begin([
    JSON.stringify({ slides: [{ objects: [{ picture: kept }] }] }),
    "{}",
  ]);
  assert.equal(second.get(kept), A);
  assert.equal(second.get(unused), undefined);
  assert.deepEqual([...store.kept.keys()], [kept]);
});

test("pictures from an opened file are kept under the names its slides use", async () => {
  const store = plainStore();
  const pictures = createPictures(store);
  const name = `pic-${"0f".repeat(16)}`;
  await pictures.take({ [name]: B });
  await pictures.take(undefined);
  assert.equal(pictures.get(name), B);
  assert.equal(store.kept.size, 1);
});

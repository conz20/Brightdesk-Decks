const test = require("node:test");
const assert = require("node:assert/strict");
const style = require("../src/slide-text-style.js");

const key = (key, extra = {}) => ({
  key,
  ctrlKey: true,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...extra,
});

test("Ctrl+B, Ctrl+I and Ctrl+U name the look they switch, as in PowerPoint", () => {
  assert.equal(style.shortcutLook(key("b")), "bold");
  assert.equal(style.shortcutLook(key("i")), "italic");
  assert.equal(style.shortcutLook(key("u")), "underline");
  assert.equal(style.shortcutLook(key("B")), "bold");
});

test("Cmd on a Mac works the same as Ctrl", () => {
  assert.equal(
    style.shortcutLook(key("b", { ctrlKey: false, metaKey: true })),
    "bold",
  );
});

test("other keys and other combinations are left alone", () => {
  assert.equal(style.shortcutLook(key("b", { ctrlKey: false })), null);
  assert.equal(style.shortcutLook(key("b", { shiftKey: true })), null);
  assert.equal(style.shortcutLook(key("b", { altKey: true })), null);
  assert.equal(style.shortcutLook(key("c")), null);
  assert.equal(style.shortcutLook(key("z")), null);
});

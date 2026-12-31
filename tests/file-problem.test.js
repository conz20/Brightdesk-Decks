"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { PROBLEMS, fileProblem } = require("../src/file-problem");
const { openOfficeFile } = require("../src/file-service");

const read = (...names) =>
  fs.readFileSync(path.join(__dirname, "..", "src", ...names), "utf8");

test("a file that cannot be opened gives a plain reason, never the words of a zip reader", async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "brightdesk-test-"));
  const reasonOf = async (name, words) => {
    const file = path.join(directory, name);
    if (words !== undefined) fs.writeFileSync(file, words);
    return openOfficeFile(file).then(() => null, fileProblem);
  };
  try {
    for (const name of ["a.pptx", "a.ppt", "a.pps", "a.bdesk"])
      assert.equal(
        await reasonOf(name, "not a presentation"),
        PROBLEMS.damaged,
        name,
      );
    assert.equal(
      await reasonOf("cut.pptx", Buffer.from("PK\x03\x04 cut short")),
      PROBLEMS.damaged,
    );
    assert.equal(await reasonOf("missing.pptx"), PROBLEMS.unreadable);
    assert.match(
      await reasonOf("a.xyz", "hello"),
      /^Brightdesk cannot open \.xyz yet\./,
    );
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
  assert.equal(
    fileProblem(new Error("This file is over the 50 MB import limit.")),
    PROBLEMS.size,
  );
  assert.equal(
    fileProblem(
      new TypeError("Cannot read properties of null (reading 'async')"),
    ),
    PROBLEMS.damaged,
  );
  assert.equal(
    fileProblem(
      new Error(
        "This presentation is protected with a password. Save it without one in PowerPoint first.",
      ),
    ),
    PROBLEMS.locked,
  );
  const own = "The imported presentation exceeds the 2,000-slide limit.";
  assert.equal(
    fileProblem(new Error(own)),
    own,
    "a reason that Decks wrote itself is kept",
  );
});

test("every plain reason has words in every language", () => {
  for (const file of fs.readdirSync(
    path.join(__dirname, "..", "src", "window-words"),
  )) {
    const words = JSON.parse(read("window-words", file));
    assert.deepEqual(
      Object.values(PROBLEMS).filter((text) => !words[text]),
      [],
      file,
    );
  }
});

test("the window gets only the reason a file did not open, without the technical words around it", async () => {
  let bridge;
  vm.runInNewContext(read("preload.js"), {
    process: { argv: [], platform: "linux", env: {} },
    require: () => ({
      contextBridge: {
        exposeInMainWorld: (_name, value) => {
          bridge = value;
        },
      },
      ipcRenderer: {
        on: () => {},
        invoke: async (channel) => {
          throw new Error(
            `Error invoking remote method '${channel}': Error: The file is damaged or incomplete.`,
          );
        },
      },
    }),
  });
  for (const open of [
    bridge.openFile,
    bridge.openWaitingFile,
    () => bridge.unlockFile("secret"),
  ])
    await assert.rejects(open(), {
      message: "The file is damaged or incomplete.",
    });
});

test("opening a file goes through the plain reasons", () => {
  assert.match(read("main.js"), /throw new Error\(fileProblem\(error\)\);/);
});

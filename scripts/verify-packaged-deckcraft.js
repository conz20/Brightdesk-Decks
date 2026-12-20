#!/usr/bin/env node
"use strict";

// Starts the packaged Brightdesk Decks program without a window and has the packaged DeckCraft Rust engine open and
// save a made-up presentation. Nothing uses the network.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const NAME = "Brightdesk Decks";

function packagedProgram(
  platform,
  output = path.join(root, "release", "apps", "slides"),
) {
  if (platform === "mac") {
    const contents = path.join(
      output,
      "mac-universal",
      `${NAME}.app`,
      "Contents",
    );
    return {
      program: path.join(contents, "MacOS", NAME),
      resources: path.join(contents, "Resources"),
    };
  }
  if (platform === "win") {
    return {
      program: path.join(output, "win-unpacked", `${NAME}.exe`),
      resources: path.join(output, "win-unpacked", "resources"),
    };
  }
  if (platform === "linux") {
    const directory = path.join(output, "linux-unpacked");
    // Electron's own program is by far the largest file that can be started.
    const found = fs.readdirSync(directory).filter((name) => {
      const stat = fs.statSync(path.join(directory, name));
      return (
        stat.isFile() &&
        !name.includes(".") &&
        (stat.mode & 0o111) !== 0 &&
        stat.size > 50 * 1024 * 1024
      );
    });
    if (found.length !== 1)
      throw new Error(
        `Expected one Linux program in ${directory}, found ${found.length}.`,
      );
    return {
      program: path.join(directory, found[0]),
      resources: path.join(directory, "resources"),
    };
  }
  throw new Error("Choose win, mac or linux.");
}

// Runs inside the packaged program.
async function checkInside(resources, report) {
  const archive = path.join(resources, "app.asar");
  const engine = require(
    path.join(archive, "src", "deckcraft-native-service.js"),
  );
  const info = engine.engineInfo();
  assert.equal(
    info.available,
    true,
    "The packaged product fell back to JavaScript.",
  );
  assert.equal(info.networkAccess, false);
  const PptxGenJS = require(path.join(archive, "node_modules", "pptxgenjs"));
  const deck = new PptxGenJS();
  for (const words of ["First slide", "Second slide – Zoë"])
    deck.addSlide().addText(words, { x: 1, y: 1, w: 6, h: 1 });
  const opened = engine.importPptx(
    Buffer.from(await deck.write({ outputType: "nodebuffer" })),
  );
  assert.equal(opened.slides.length, 2);
  const saved = engine.exportPptx(opened.presentationJson);
  const again = engine.importPptx(saved);
  assert.equal(again.slides.length, 2);
  for (const words of ["First slide", "Second slide – Zoë"])
    assert.ok(
      again.presentationJson.includes(words),
      `The saved presentation lost "${words}".`,
    );
  fs.writeFileSync(
    report,
    JSON.stringify({
      info,
      savedBytes: saved.length,
      electron: process.versions.electron,
      arch: process.arch,
      platform: process.platform,
    }),
  );
}

function verifyPackagedDeckcraft(platform, output) {
  const { program, resources } = packagedProgram(platform, output);
  const folder = fs.mkdtempSync(
    path.join(os.tmpdir(), "brightdesk-packaged-decks-"),
  );
  const report = path.join(folder, "report.json");
  try {
    const run = spawnSync(
      program,
      [__filename, "--inside", resources, report],
      {
        cwd: folder,
        encoding: "utf8",
        timeout: 120_000,
        env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
      },
    );
    if (run.error) throw run.error;
    if (run.status !== 0 || !fs.existsSync(report)) {
      throw new Error(
        `The packaged ${NAME} could not use its Rust engine (exit ${run.status}).\n${run.stdout}\n${run.stderr}`,
      );
    }
    const result = JSON.parse(fs.readFileSync(report, "utf8"));
    assert.ok(
      result.electron,
      "The check must run inside the packaged Electron program.",
    );
    console.log(
      `Opened and saved a presentation with Rust inside the packaged ${NAME} on ${platform}: ${JSON.stringify(result)}`,
    );
    return result;
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

if (require.main === module) {
  (async () => {
    if (process.argv[2] === "--inside")
      await checkInside(process.argv[3], process.argv[4]);
    else
      verifyPackagedDeckcraft(
        process.argv[2],
        process.argv[3] && path.resolve(process.argv[3]),
      );
  })().catch((error) => {
    console.error(error.stack || error.message);
    process.exitCode = 1;
  });
}

module.exports = { packagedProgram, verifyPackagedDeckcraft };

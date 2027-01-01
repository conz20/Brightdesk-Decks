const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const read = (name) =>
  fs.readFileSync(path.join(__dirname, "..", "src", name), "utf8");
const scriptsOf = (page) =>
  [...read(page).matchAll(/<script src="([^"]+)"><\/script>/g)].map(
    (found) => found[1],
  );

// The hidden window that makes a video draws the slides with audience.js, the slide show's own page code. audience.js
// uses the pointer, pens and icons as soon as it loads, so a script the slide show loads for it and the video page
// leaves out stops audience.js before it can draw, and no video is ever made.
// Only these may be left out: audience.js uses them behind a check, or only when a slide is clicked.
const NOT_NEEDED_FOR_VIDEO = new Set(["slide-sounds.js", "slide-camera.js"]);

test("the video page loads every script audience.js needs, before audience.js", () => {
  const show = scriptsOf("audience.html");
  const video = scriptsOf("video-maker.html");
  const needed = show
    .slice(0, show.indexOf("audience.js"))
    .filter((name) => !NOT_NEEDED_FOR_VIDEO.has(name));
  const before = video.slice(0, video.indexOf("audience.js"));
  assert.ok(
    video.includes("audience.js"),
    "the video page draws the slides with audience.js",
  );
  assert.deepEqual(
    needed.filter((name) => !before.includes(name)),
    [],
    "scripts the video page is missing before audience.js",
  );
});

test("the scripts the video page may leave out are only used behind a check", () => {
  const audience = read("audience.js");
  assert.match(audience, /window\.BrightdeskSlideSounds\?\.show\(/);
  assert.match(audience, /window\.BrightdeskSlideCamera\?\.keepFor\(/);
  assert.doesNotMatch(audience, /window\.BrightdeskSlideCamera\.(?!\?)/);
});

test("a video shows only the slides, without the slide show buttons", () => {
  assert.match(read("video-maker.css"), /\.show-bar[^{]*\{\s*display:\s*none/);
});

// The video page stands in for the slide show's link to the main program (window.brightdeskAudience). audience.js
// calls these when it loads; one the stand-in lacks stops audience.js before it can draw, and no video is made.
test('the video page stands in for every part of the slide show link that audience.js uses', () => {
  const used = new Set([...read('audience.js').matchAll(/window\.brightdeskAudience\.(\w+)\(/g)].map(found => found[1]));
  const maker = read('video-maker.js');
  const standIn = maker.slice(maker.indexOf('window.brightdeskAudience = {'), maker.indexOf('};', maker.indexOf('window.brightdeskAudience = {')));
  const offered = new Set([...standIn.matchAll(/^\s+(\w+)(?:\(|:)/gm)].map(found => found[1]));
  assert.ok(used.size >= 5, 'audience.js uses the slide show link');
  assert.deepEqual([...used].filter(name => !offered.has(name)), [], 'parts of the slide show link the video page does not stand in for');
});

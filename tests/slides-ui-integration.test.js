'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const read = path => fs.readFileSync(path, 'utf8');

test('Decks loads the versioned slide model before the application renderer', () => {
  const html = read('src/index.html');
  const service = html.indexOf('slides-service.js');
  const app = html.indexOf('app.js');
  assert.ok(service >= 0 && app >= 0 && service < app);
});

test('Decks renders a labelled thumbnail navigator with a single current-slide marker', () => {
  const app = read('src/app.js');
  assert.match(app, /createElement\('nav'\)[\s\S]*?className = 'slide-navigator'/);
  assert.match(app, /setAttribute\('aria-label', 'Presentation slides'\)/);
  assert.match(app, /setAttribute\('aria-current', 'true'\)/);
  assert.match(app, /selectButton\.addEventListener\('click'/);
  assert.match(app, /previewTitle\.textContent = item\.title/);
  assert.doesNotMatch(app, /slide-thumbnail[^\n]*innerHTML/);
});

test('slide navigation exposes add, duplicate, delete and accessible reorder actions', () => {
  const app = read('src/app.js');
  assert.match(app, /addButton\.addEventListener\('click', addSlide\)/);
  assert.match(app, /slideService\.duplicateSlide\(/);
  assert.match(app, /slideService\.deleteSlide\(/);
  assert.match(app, /slideService\.moveSlide\(/);
  assert.match(app, /setAttribute\('aria-label', moveUp\.title\)/);
  assert.match(app, /setAttribute\('aria-label', moveDown\.title\)/);
});

test('slide navigator layout adapts for narrow desktop and mobile workspaces', () => {
  const css = read('src/styles.css');
  assert.match(css, /\.slide-workspace\s*\{[^}]*grid-template-columns:\s*196px minmax\(0,1fr\)/s);
  assert.match(css, /@media\(max-width:720px\)\s*\{\s*\.slide-workspace\s*\{[^}]*grid-template-columns:\s*124px minmax\(0,1fr\)/s);
  assert.match(css, /\.slide-thumbnail\[aria-current="true"\]/);
  assert.match(css, /\.slide-thumbnail:focus-visible/);
});


test('Decks presents a per-slide speaker-notes editor below the slide canvas', () => {
  const app = read('src/app.js');
  assert.match(app, /className = 'slide-notes'/);
  assert.match(app, /className = 'slide-notes-editor'/);
  assert.match(app, /aria-label', t\('slides\.speakerNotes'\)/);
  assert.match(app, /slide\.notes = candidate/);
  assert.match(app, /updateSlideThumbnail/);
});

test('speaker-notes styles keep the notes editor separate from the slide canvas', () => {
  const css = read('src/styles.css');
  assert.match(css, /\.slide-notes\s*\{/);
  assert.match(css, /\.slide-notes-editor\s*\{/);
});


test('Decks provides an accessible slide layout picker and applies layout styles to the canvas', () => {
  const app = read('src/app.js');
  assert.match(app, /function addSlideLayoutSelect\(container\)/);
  assert.match(app, /setSlideLayout\(currentSlide, select\.value\)/);
  assert.match(app, /stage\.dataset\.layout = slide\.layout/);
  assert.match(app, /preview\.dataset\.layout = item\.layout/);
  assert.match(app, /slide-layout-select/);
});

test('Presenter View and the audience display receive layout metadata without exposing speaker notes', () => {
  const session = read('src/presentation-session.js');
  const presenter = read('src/presenter.js');
  const audience = read('src/audience.js');
  assert.match(session, /layout: slide\.layout \|\| DEFAULT_SLIDE_LAYOUT/);
  assert.match(presenter, /currentStage\.dataset\.layout = current\.layout/);
  assert.match(audience, /stage\.dataset\.layout = slide\.layout/);
  assert.match(session, /const notes = slide\.notes \|\| ''/);
});


test('Decks offers accessible shape insertion and shape editing controls', () => {
  const app = read('src/app.js');
  const renderer = read('src/slide-shapes-renderer.js');
  assert.match(app, /insertSlideShape\('rectangle'\)/);
  assert.match(app, /insertSlideShape\('ellipse'\)/);
  assert.match(app, /updateSelectedSlideShape/);
  assert.match(app, /moveSelectedSlideShape/);
  assert.match(app, /deleteSelectedSlideShape/);
  assert.match(renderer, /aria-pressed/);
});

test('shape geometry and renderer load locally in editor, Presenter View and audience display', () => {
  const app = read('src/index.html');
  const presenter = read('src/presenter.html');
  const audience = read('src/audience.html');
  for (const html of [app, presenter, audience]) {
    assert.match(html, /vendor\/brightdesk-common-libs\/shape-geometry\.js/);
    assert.match(html, /slide-shapes-renderer\.js/);
  }
});


test('slide shape selection remains keyboard operable in the renderer', () => {
  const renderer = read('src/slide-shapes-renderer.js');
  assert.match(renderer, /path\.setAttribute\('tabindex', '0'\)/);
  assert.match(renderer, /event\.key === 'Enter' \|\| event\.key === ' '/);
  assert.doesNotMatch(renderer, /svg\.setAttribute\('focusable', 'false'\)/);
});

test('shape metadata is carried into both presentation windows through the sanitised audience snapshot', () => {
  const session = read('src/presentation-session.js');
  const presenter = read('src/presenter.js');
  const audience = read('src/audience.js');
  assert.match(session, /objects: safeObjects/);
  assert.match(session, /objects: Array\.isArray\(slide\.objects\)/);
  assert.match(presenter, /renderSlideShapes\(currentStage, current\.objects/);
  assert.match(audience, /renderSlideShapes\(stage, slide\.objects/);
});


test('selected shapes have direct pointer transform handles and keyboard-editable controls', () => {
  const renderer = read('src/slide-shapes-renderer.js');
  const app = read('src/app.js');
  assert.match(renderer, /data-transform-handle/);
  assert.match(renderer, /pointerdown/);
  assert.match(renderer, /pointermove/);
  assert.match(renderer, /pointerup/);
  assert.match(renderer, /Rotate/);
  assert.match(renderer, /resizeShapeByKeyboard/);
  assert.match(app, /onTransform: updateSelectedSlideShape/);
  assert.match(app, /slides\.shapeRotation/);
});

test('editor loads the local slide transform helper before the interactive renderer', () => {
  const html = read('src/index.html');
  assert.ok(html.indexOf('slide-object-transform-service.js') < html.indexOf('slide-shapes-renderer.js'));
});


test('slide transform service provides bounded pointer, resize and rotation calculations', () => {
  const transforms = read('src/slide-object-transform-service.js');
  assert.match(transforms, /function pointerToSlide/);
  assert.match(transforms, /function moveShapeFromPointer/);
  assert.match(transforms, /function resizeShapeFromPointer/);
  assert.match(transforms, /function rotateShapeFromPointer/);
  assert.match(transforms, /MIN_SHAPE_SIZE = 12/);
});

test('slide rotation is stored in v5 and carried to Presenter View and the audience display', () => {
  const slides = read('src/slides-service.js');
  const objects = read('src/slide-objects-service.js');
  const session = read('src/presentation-session.js');
  const presenter = read('src/presenter.js');
  const audience = read('src/audience.js');
  assert.match(slides, /MODEL_VERSION = 5/);
  assert.match(objects, /rotation/);
  assert.match(session, /rotation: shape\.rotation === undefined \? 0 : shape\.rotation/);
  assert.match(presenter, /renderSlideShapes\(currentStage/);
  assert.match(audience, /renderSlideShapes\(stage/);
});


test('slide grouping and connector editing are wired to the Brightdesk editor', () => {
  const app = read('src/app.js');
  const service = read('src/slide-objects-service.js');
  const renderer = read('src/slide-shapes-renderer.js');
  assert.match(app, /groupSelectedSlideObjects/);
  assert.match(app, /ungroupSelectedSlideObjects/);
  assert.match(app, /createSlideConnector/);
  assert.match(app, /moveSlideObjectGroup/);
  assert.match(service, /function groupSlideObjects/);
  assert.match(service, /function moveSlideObjectGroup/);
  assert.match(renderer, /slide-shape-connector/);
  assert.match(renderer, /data-transform-handle/);
});

test('connector visuals reach the audience without group IDs or editor labels', () => {
  const session = read('src/presentation-session.js');
  assert.match(session, /if \(shape\.type === 'connector'\)/);
  assert.match(session, /startX: shape\.startX/);
  assert.match(session, /endArrow: shape\.endArrow/);
  assert.match(session, /objects: safeObjects/);
});

test('slide model v5 supports grouped slide objects and connector objects', () => {
  const slides = read('src/slides-service.js');
  const objects = read('src/slide-objects-service.js');
  assert.match(slides, /MODEL_VERSION = 5/);
  assert.match(objects, /SLIDE_OBJECT_TYPES.*connector/);
  assert.match(objects, /GROUP_ID_PATTERN/);
});


test('connector arrow setting is editable and grouped deletion does not leave a singleton group', () => {
  const app = read('src/app.js');
  const service = read('src/slide-objects-service.js');
  const renderer = read('src/slide-shapes-renderer.js');
  assert.match(app, /slides\.connectorArrow/);
  assert.match(app, /endArrow: arrowInput\.checked/);
  assert.match(renderer, /shape\.endArrow/);
  assert.match(service, /remaining\.length < 2/);
});


test('PowerPoint import warnings are surfaced after the imported deck is opened', () => {
  const app = read('src/app.js');
  assert.match(app, /return Array\.isArray\(data\.warnings\) \? data\.warnings : \[\]/);
  assert.match(app, /File opened with \$\{warnings\.length\} import warning/);
});

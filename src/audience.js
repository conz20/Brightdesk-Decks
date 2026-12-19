'use strict';

const stage = document.getElementById('audience-stage');
const audienceTitle = document.getElementById('audience-title');
const audienceBody = document.getElementById('audience-body');
const counter = document.getElementById('audience-counter');
let snapshot = null;
let pictures = {};
window.BrightdeskSlideContentView.readPicturesFrom(id => pictures[id]);

// The slide is as large as the screen allows and keeps its shape.
const showStyles = new CSSStyleSheet();
showStyles.replaceSync(`
body { display: grid; place-items: center; background: #000; }
html .audience-stage { width: min(100vw, 177.78vh); height: auto; }
.show-theatre { position: relative; overflow: hidden; }
html .audience-stage > .slide-content { position: static; display: contents; }
html .audience-stage > .audience-counter { position: absolute; right: 24px; bottom: 18px; }`);
document.adoptedStyleSheets = [...document.adoptedStyleSheets, showStyles];
// Slides come and go inside this frame, never over the black around it.
const theatre = document.createElement('div');
theatre.className = 'show-theatre';
stage.replaceWith(theatre);
theatre.append(stage);

function render(data) {
  if (!data || !Array.isArray(data.slides) || !data.slides.length) return;
  const was = snapshot;
  snapshot = data;
  if (data.pictures) pictures = data.pictures;
  const slide = data.slides[data.current];
  const step = data.step || 0;
  const view = window.BrightdeskSlideMotionView;
  if (was && was.current === data.current) {
    void view.showStep(stage, slide, step, { play: step > (was.step || 0) });
    return;
  }
  const isForward = was && data.current > was.current;
  void view.change(stage, isForward ? slide.transition : null, () => drawSlide(data, slide), { before: was?.slides[was.current].objects, after: slide.objects });
}

function drawSlide(data, slide) {
  window.BrightdeskSlideShapesRenderer.renderSlideShapes(stage, slide.objects || [], { decorative: true, playing: true });
  stage.dataset.layout = slide.layout || 'title-and-content';
  stage.dataset.theme = ['lavender', 'midnight', 'paper'].includes(data.theme) ? data.theme : 'lavender';
  stage.style.fontFamily = typeof slide.fontFamily === 'string' && slide.fontFamily
    ? '"' + slide.fontFamily.replace(/["\\]/g, '') + '", Inter, system-ui, sans-serif'
    : 'Inter, system-ui, sans-serif';
  window.BrightdeskSlideTextStyle.drawShowSlide(stage, slide, window.BrightdeskSlidesService.getSlideLayoutDefinition(slide.layout), data.theme, audienceTitle, audienceBody);
  window.BrightdeskSlideMaster.paint(stage, { master: data.master, theme: data.theme, slide, index: data.current, title: audienceTitle, readPicture: id => pictures[id] });
  void window.BrightdeskSlideMotionView.showStep(stage, slide, data.step || 0);
  counter.textContent = `${data.current + 1} / ${data.slides.length}`;
  // The slide master may already show the number in the same corner.
  counter.hidden = data.master?.number === true;
}

function control(action) {
  if (!snapshot) return;
  window.brightdeskAudience.sendControl({ action });
}

window.BrightdeskShowKeys.listen({
  snapshot: () => snapshot,
  send: control => window.brightdeskAudience.sendControl(control),
  end: () => window.brightdeskAudience.end()
});
stage.addEventListener('click', () => control('next'));

window.brightdeskAudience.onInit(render);
window.brightdeskAudience.onUpdate(render);

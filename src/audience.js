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
html .audience-stage > .audience-counter { position: absolute; right: 24px; bottom: 18px; }
.show-address { position: fixed; z-index: 10; bottom: 28px; left: 50%; display: flex; gap: 8px; width: min(620px, 86vw); padding: 10px; background: #fff; border: 1px solid #8a8a94; border-radius: 8px; box-shadow: 0 6px 24px rgb(0 0 0 / .35); translate: -50% 0; }
.show-address input { flex: 1; min-width: 0; padding: 8px; color: #1f1f24; background: #fff; border: 1px solid #c8c8d0; border-radius: 5px; font: 15px Inter, sans-serif; }
.show-address button { padding: 8px 14px; color: #fff; background: #b24a00; border: 0; border-radius: 5px; font: 600 14px Inter, sans-serif; cursor: pointer; }`);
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
  window.BrightdeskSlideMotionView.groupsOf(stage).forEach((group, index) => {
    if (slide.objects?.[index]?.link) group.style.cssText += ';cursor:pointer;pointer-events:auto';
  });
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
// A click on something with a link follows it. Any other click goes to the next slide.
function linkedAt(event) {
  const group = event.target.closest?.('.slide-shapes-layer > g');
  const index = group ? window.BrightdeskSlideMotionView.groupsOf(stage).indexOf(group) : -1;
  return snapshot?.slides[snapshot.current].objects?.[index]?.link ? index : -1;
}
stage.addEventListener('click', event => {
  const index = linkedAt(event);
  if (index < 0) control('next');
  else window.brightdeskAudience.sendControl({ action: 'link', index });
});

// The address of a web link, with a button to copy it. It goes away by itself.
let addressTimer = null;
function showAddress(address) {
  document.querySelector('.show-address')?.remove();
  clearTimeout(addressTimer);
  const words = document.createElement('input');
  Object.assign(words, { type: 'text', readOnly: true, value: address.replace(/^mailto:/, '') });
  words.setAttribute('aria-label', 'Address of this link');
  const copy = document.createElement('button');
  Object.assign(copy, { type: 'button', textContent: 'Copy address' });
  copy.addEventListener('click', () => {
    words.select();
    copy.textContent = document.execCommand('copy') ? 'Copied' : 'Press Ctrl+C';
  });
  const box = document.createElement('div');
  box.className = 'show-address';
  box.setAttribute('role', 'status');
  box.append(words, copy);
  for (const name of ['click', 'pointerdown', 'keydown']) box.addEventListener(name, event => event.stopPropagation());
  document.body.append(box);
  addressTimer = setTimeout(() => box.remove(), 12000);
}
window.brightdeskAudience.onAddress(showAddress);

window.brightdeskAudience.onInit(render);
window.brightdeskAudience.onUpdate(render);

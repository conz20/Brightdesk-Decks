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
.show-words { position: fixed; z-index: 9; left: 50%; max-width: 82vw; padding: 8px 18px; color: #fff; background: rgb(0 0 0 / .82); border-radius: 6px; font: 600 clamp(16px, 2.3vw, 34px)/1.35 Inter, sans-serif; text-align: center; overflow-wrap: anywhere; translate: -50% 0; pointer-events: none; }
.show-words[data-place='bottom'] { bottom: 4vh; }
.show-words[data-place='top'] { top: 4vh; }
html:is(.is-moving, .is-reading) .show-words[data-place='bottom'] { bottom: calc(4vh + 52px); }
.show-bar { position: fixed; z-index: 20; bottom: 14px; left: 14px; display: flex; gap: 3px; padding: 4px; background: rgb(28 28 34 / .88); border-radius: 9px; opacity: 0; transition: opacity .2s; }
html.is-moving .show-bar, .show-bar:focus-within, html.is-reading .show-bar { opacity: 1; }
html.is-reading body { place-items: start center; padding-bottom: 46px; }
html.is-reading .audience-stage { width: min(100vw, calc((100vh - 46px) * 16 / 9)); }
html.is-reading .show-bar { right: 0; bottom: 0; left: 0; justify-content: center; border-radius: 0; background: #26262d; }
.show-address button { padding: 8px 14px; color: #fff; background: #b24a00; border: 0; border-radius: 5px; font: 600 14px Inter, sans-serif; cursor: pointer; }`);
document.adoptedStyleSheets = [...document.adoptedStyleSheets, showStyles];
// Slides come and go inside this frame, never over the black around it.
const theatre = document.createElement('div');
theatre.className = 'show-theatre';
stage.replaceWith(theatre);
theatre.append(stage);
// The laser pointer and the pens lie over the slide, also while slides change.
const pens = window.BrightdeskShowPointer.create({ stage: theatre, send: message => window.brightdeskAudience.sendControl(message) });

function render(data) {
  if (!data || !Array.isArray(data.slides) || !data.slides.length) return;
  const was = snapshot;
  snapshot = data;
  if (data.pictures) pictures = data.pictures;
  document.documentElement.classList.toggle('is-reading', data.reading === true);
  const slide = data.slides[data.current];
  const step = data.step || 0;
  const view = window.BrightdeskSlideMotionView;
  if (was && was.current === data.current) {
    void view.showStep(stage, slide, step, { play: step > (was.step || 0) });
    return;
  }
  const isForward = was && data.current > was.current;
  const spot = was && data.zoom ? { kind: 'spot', seconds: 0.8, ...data.zoom } : null;
  void view.change(stage, spot || (isForward ? slide.transition : null), () => drawSlide(data, slide), {
    before: was?.slides[was.current].objects,
    after: slide.objects
  });
}

function drawSlide(data, slide) {
  window.BrightdeskSlideShapesRenderer.renderSlideShapes(stage, slide.objects || [], { decorative: true, playing: true });
  window.BrightdeskSlideMotionView.groupsOf(stage).forEach((group, index) => {
    const item = slide.objects?.[index];
    if (item?.link || item?.type === 'sound') group.style.cssText += ';cursor:pointer;pointer-events:auto';
    if (item?.hide) group.style.display = 'none';
  });
  stage.dataset.layout = slide.layout || 'title-and-content';
  stage.dataset.theme = ['lavender', 'midnight', 'paper'].includes(data.theme) ? data.theme : 'lavender';
  stage.style.fontFamily =
    typeof slide.fontFamily === 'string' && slide.fontFamily
      ? '"' + slide.fontFamily.replace(/["\\]/g, '') + '", Inter, system-ui, sans-serif'
      : 'Inter, system-ui, sans-serif';
  window.BrightdeskSlideTextStyle.drawShowSlide(stage, slide, window.BrightdeskSlidesService.getLayoutOf(slide), data.theme, audienceTitle, audienceBody);
  window.BrightdeskSlideMaster.paint(stage, {
    master: data.master,
    theme: data.theme,
    slide,
    index: data.current,
    title: audienceTitle,
    readPicture: id => pictures[id]
  });
  void window.BrightdeskSlideMotionView.showStep(stage, slide, data.step || 0);
  window.BrightdeskSlideSounds?.show(slide, id => pictures[id]);
  window.BrightdeskSlideCamera?.keepFor(slide);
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
  pen: name => pens.choose(name),
  end: () => window.brightdeskAudience.end()
});
// A click on something with a link follows it, and a click on a loudspeaker is for its sound. Any other click goes to the next slide.
function clickedAt(event) {
  const group = event.target.closest?.('.slide-shapes-layer > g');
  const index = group ? window.BrightdeskSlideMotionView.groupsOf(stage).indexOf(group) : -1;
  return { index, item: snapshot?.slides[snapshot.current].objects?.[index] };
}
stage.addEventListener('click', event => {
  const { index, item } = clickedAt(event);
  if (item?.link) window.brightdeskAudience.sendControl({ action: 'link', index });
  else if (item?.type === 'sound') window.BrightdeskSlideSounds.press(item, index);
  else control('next');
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

// The bar with the arrows and the pens comes when the mouse moves.
const showBar = document.createElement('div');
showBar.className = 'show-bar show-tools';
for (const [action, icon, caption] of [
  ['previous', 'previous', 'Previous'],
  ['next', 'next', 'Next'],
  ['end', 'close', 'End show']
]) {
  const button = document.createElement('button');
  Object.assign(button, { type: 'button', title: caption });
  button.setAttribute('aria-label', caption);
  button.append(window.BrightdeskFrameIcons.createIcon(icon));
  button.addEventListener('click', () => {
    button.blur();
    if (action === 'end') window.brightdeskAudience.end();
    else control(action);
  });
  showBar.append(button);
}
showBar.insertBefore(pens.makeBar(), showBar.lastChild);
document.body.append(showBar);
let movingTimer = null;
document.addEventListener('mousemove', () => {
  document.documentElement.classList.add('is-moving');
  clearTimeout(movingTimer);
  movingTimer = setTimeout(() => document.documentElement.classList.remove('is-moving'), 2500);
});

// Subtitles stay as long as it takes to read them.
let wordsTimer = null;
function showWords({ text, place }) {
  document.querySelector('.show-words')?.remove();
  clearTimeout(wordsTimer);
  const box = document.createElement('div');
  box.className = 'show-words';
  box.dataset.place = place;
  box.textContent = text;
  document.body.append(box);
  wordsTimer = setTimeout(() => box.remove(), 2500 + text.length * 70);
}
window.brightdeskAudience.onPart(part => {
  if (part.strokes) pens.take(part);
  else if (part.words) showWords(part.words);
  else pens.takeLaser(part.laser || null);
});

window.brightdeskAudience.onInit(render);
window.brightdeskAudience.onUpdate(render);

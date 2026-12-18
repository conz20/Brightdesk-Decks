'use strict';

const stage = document.getElementById('audience-stage');
const audienceTitle = document.getElementById('audience-title');
const audienceBody = document.getElementById('audience-body');
const counter = document.getElementById('audience-counter');
let snapshot = null;

// The slide is as large as the screen allows and keeps its shape.
const showStyles = new CSSStyleSheet();
showStyles.replaceSync(`
body { display: grid; place-items: center; background: #000; }
html .audience-stage { width: min(100vw, 177.78vh); height: auto; }
html .audience-stage > .slide-content { position: static; display: contents; }
html .audience-stage > .audience-counter { position: absolute; right: 24px; bottom: 18px; }`);
document.adoptedStyleSheets = [...document.adoptedStyleSheets, showStyles];

function render(data) {
  if (!data || !Array.isArray(data.slides) || !data.slides.length) return;
  snapshot = data;
  const slide = data.slides[data.current];
  window.BrightdeskSlideShapesRenderer.renderSlideShapes(stage, slide.objects || [], { decorative: true });
  stage.dataset.layout = slide.layout || 'title-and-content';
  stage.dataset.theme = ['lavender', 'midnight', 'paper'].includes(data.theme) ? data.theme : 'lavender';
  stage.style.fontFamily = typeof slide.fontFamily === 'string' && slide.fontFamily
    ? '"' + slide.fontFamily.replace(/["\\]/g, '') + '", Inter, system-ui, sans-serif'
    : 'Inter, system-ui, sans-serif';
  window.BrightdeskSlideTextStyle.drawShowSlide(stage, slide, window.BrightdeskSlidesService.getSlideLayoutDefinition(slide.layout), data.theme, audienceTitle, audienceBody);
  counter.textContent = `${data.current + 1} / ${data.slides.length}`;
}

function control(action) {
  if (!snapshot) return;
  window.brightdeskAudience.sendControl({ action });
}

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    event.preventDefault();
    window.brightdeskAudience.end();
  } else if (event.key === 'ArrowRight' || event.key === 'PageDown' || event.key === ' ') {
    event.preventDefault();
    control('next');
  } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
    event.preventDefault();
    control('previous');
  }
});
stage.addEventListener('click', () => control('next'));

window.brightdeskAudience.onInit(render);
window.brightdeskAudience.onUpdate(render);

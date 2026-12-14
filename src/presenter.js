'use strict';

const $ = id => document.getElementById(id);
const currentStage = $('current-stage');
const currentTitle = $('current-title');
const currentBody = $('current-body');
const nextStage = $('next-stage');
const nextTitle = $('next-title');
const nextBody = $('next-body');
const notes = $('speaker-notes');
const counter = $('slide-counter');
const nextLabel = $('next-label');
let snapshot = null;

function setTheme(element, theme) {
  element.dataset.theme = ['lavender', 'midnight', 'paper'].includes(theme) ? theme : 'lavender';
}

function setSlideFont(element, fontFamily) {
  element.style.fontFamily = typeof fontFamily === 'string' && fontFamily
    ? '"' + fontFamily.replace(/["\\]/g, '') + '", Inter, system-ui, sans-serif'
    : 'Inter, system-ui, sans-serif';
}

function render(data) {
  if (!data || !Array.isArray(data.slides) || !data.slides.length) return;
  snapshot = data;
  const current = data.slides[data.current];
  const next = data.slides[data.current + 1] || null;

  currentTitle.textContent = current.title || '';
  currentBody.textContent = current.body || '';
  notes.textContent = current.notes || 'No speaker notes for this slide.';
  setTheme(currentStage, data.theme);
  setSlideFont(currentStage, current.fontFamily);

  if (next) {
    nextTitle.textContent = next.title || '';
    nextBody.textContent = next.body || '';
    nextStage.hidden = false;
    nextLabel.textContent = 'The next slide in your presentation';
  } else {
    nextTitle.textContent = 'End of presentation';
    nextBody.textContent = 'There are no more slides after this one.';
    nextStage.hidden = false;
    nextLabel.textContent = 'You are on the final slide';
  }
  setTheme(nextStage, data.theme);
  setSlideFont(nextStage, next?.fontFamily || '');
  counter.textContent = `Slide ${data.current + 1} of ${data.slides.length}`;
  $('previous-slide').disabled = data.current === 0;
  $('next-slide').disabled = data.current === data.slides.length - 1;
}

function control(action) {
  if (!snapshot) return;
  window.brightdeskPresenter.sendControl({ action });
}

$('previous-slide').addEventListener('click', () => control('previous'));
$('next-slide').addEventListener('click', () => control('next'));
$('end-presentation').addEventListener('click', () => window.brightdeskPresenter.end());

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    event.preventDefault();
    window.brightdeskPresenter.end();
  } else if (event.key === 'ArrowRight' || event.key === 'PageDown') {
    event.preventDefault();
    control('next');
  } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
    event.preventDefault();
    control('previous');
  }
});

window.brightdeskPresenter.onInit(render);
window.brightdeskPresenter.onUpdate(render);

'use strict';

const WORDS = {
  'en-AU': {
    presenterView: 'PRESENTER VIEW',
    endShow: 'End show',
    currentSlide: 'CURRENT SLIDE',
    previous: '← Previous',
    next: 'Next →',
    upNext: 'UP NEXT',
    nextInPresentation: 'The next slide in your presentation',
    finalSlide: 'You are on the final slide',
    presenterOnly: 'PRESENTER ONLY',
    speakerNotes: 'Speaker notes',
    notShown: 'Not shown to audience',
    noNotes: 'No speaker notes for this slide.',
    endTitle: 'End of presentation',
    endBody: 'There are no more slides after this one.',
    previousHelp: '← Previous slide',
    nextHelp: '→ Next slide',
    escapeHelp: 'Esc End presentation',
    slideCounter: 'Slide {current} of {total}',
    recording: 'Recording',
    rehearsing: 'Rehearsing',
    clock: 'Time on this slide, and in all'
  },
  'de-DE': {
    presenterView: 'PRÄSENTATIONSANSICHT',
    endShow: 'Präsentation beenden',
    currentSlide: 'AKTUELLE FOLIE',
    previous: '← Zurück',
    next: 'Weiter →',
    upNext: 'ALS NÄCHSTES',
    nextInPresentation: 'Die nächste Folie Ihrer Präsentation',
    finalSlide: 'Sie sind auf der letzten Folie',
    presenterOnly: 'NUR FÜR PRÄSENTIERENDE',
    speakerNotes: 'Sprechernotizen',
    notShown: 'Für das Publikum nicht sichtbar',
    noNotes: 'Keine Sprechernotizen für diese Folie.',
    endTitle: 'Ende der Präsentation',
    endBody: 'Es folgen keine weiteren Folien.',
    previousHelp: '← Vorherige Folie',
    nextHelp: '→ Nächste Folie',
    escapeHelp: 'Esc Präsentation beenden',
    slideCounter: 'Folie {current} von {total}',
    recording: 'Aufnahme',
    rehearsing: 'Probe',
    clock: 'Zeit für diese Folie und insgesamt'
  },
  'es-ES': {
    presenterView: 'VISTA DEL PRESENTADOR',
    endShow: 'Finalizar presentación',
    currentSlide: 'DIAPOSITIVA ACTUAL',
    previous: '← Anterior',
    next: 'Siguiente →',
    upNext: 'A CONTINUACIÓN',
    nextInPresentation: 'La siguiente diapositiva de la presentación',
    finalSlide: 'Estás en la última diapositiva',
    presenterOnly: 'SOLO PARA EL PRESENTADOR',
    speakerNotes: 'Notas del orador',
    notShown: 'No se muestran al público',
    noNotes: 'Esta diapositiva no tiene notas del orador.',
    endTitle: 'Fin de la presentación',
    endBody: 'No hay más diapositivas después de esta.',
    previousHelp: '← Diapositiva anterior',
    nextHelp: '→ Diapositiva siguiente',
    escapeHelp: 'Esc Finalizar presentación',
    slideCounter: 'Diapositiva {current} de {total}',
    recording: 'Grabando',
    rehearsing: 'Ensayo',
    clock: 'Tiempo en esta diapositiva y en total'
  },
  'fr-FR': {
    presenterView: 'VUE DU PRÉSENTATEUR',
    endShow: 'Terminer le diaporama',
    currentSlide: 'DIAPOSITIVE ACTUELLE',
    previous: '← Précédente',
    next: 'Suivante →',
    upNext: 'À SUIVRE',
    nextInPresentation: 'La diapositive suivante de votre présentation',
    finalSlide: 'Vous êtes sur la dernière diapositive',
    presenterOnly: 'RÉSERVÉ AU PRÉSENTATEUR',
    speakerNotes: 'Notes du présentateur',
    notShown: 'Non affichées au public',
    noNotes: 'Aucune note pour cette diapositive.',
    endTitle: 'Fin de la présentation',
    endBody: 'Il n’y a pas d’autre diapositive après celle-ci.',
    previousHelp: '← Diapositive précédente',
    nextHelp: '→ Diapositive suivante',
    escapeHelp: 'Esc Terminer le diaporama',
    slideCounter: 'Diapositive {current} sur {total}',
    recording: 'Enregistrement',
    rehearsing: 'Répétition',
    clock: 'Temps sur cette diapositive et au total'
  }
};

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
let pictures = {};
window.BrightdeskSlideContentView.readPicturesFrom(id => pictures[id]);
let words = WORDS['en-AU'];

function applyLanguage(language) {
  words = WORDS[language] || WORDS['en-AU'];
  document.querySelectorAll('[data-i18n]').forEach(element => {
    const key = element.dataset.i18n;
    if (words[key]) element.textContent = words[key];
  });
}

function setTheme(element, theme) {
  element.dataset.theme = ['lavender', 'midnight', 'paper'].includes(theme) ? theme : 'lavender';
}

function setSlideFont(element, fontFamily) {
  element.style.fontFamily =
    typeof fontFamily === 'string' && fontFamily ? '"' + fontFamily.replace(/["\\]/g, '') + '", Inter, system-ui, sans-serif' : 'Inter, system-ui, sans-serif';
}

function paintMaster(stage, data, slide, index, title) {
  window.BrightdeskSlideMaster.paint(stage, { master: data.master, theme: data.theme, slide, index, title, readPicture: id => pictures[id] });
}

function drawStage(stage, slide, theme, title, body) {
  window.BrightdeskSlideTextStyle.drawShowSlide(stage, slide, window.BrightdeskSlidesService.getSlideLayoutDefinition(slide.layout), theme, title, body);
}

// The presenter can point and draw on the small slide, and the big screen shows it.
const pens = window.BrightdeskShowPointer.create({
  stage: currentStage,
  send: message => window.brightdeskPresenter.sendControl(message),
  language: () => snapshot?.language
});
document.querySelector('.slide-controls').insertBefore(pens.makeBar(), $('next-slide'));
window.brightdeskPresenter.onPart(part => {
  if (part.strokes) pens.take(part);
  else if ('laser' in part) pens.takeLaser(part.laser);
});

function render(data) {
  if (!data || !Array.isArray(data.slides) || !data.slides.length) return;
  snapshot = data;
  if (data.pictures) pictures = data.pictures;
  applyLanguage(data.language);
  pens.redrawBar();
  const current = data.slides[data.current];
  const next = data.slides[data.current + 1] || null;

  window.BrightdeskSlideShapesRenderer.renderSlideShapes(currentStage, current.objects || [], { decorative: true });
  currentStage.dataset.layout = current.layout || 'title-and-content';
  notes.textContent = current.notes || words.noNotes;
  setTheme(currentStage, data.theme);
  setSlideFont(currentStage, current.fontFamily);
  drawStage(currentStage, current, data.theme, currentTitle, currentBody);
  paintMaster(currentStage, data, current, data.current, currentTitle);
  window.BrightdeskSlideMotionView.showStep(currentStage, current, data.step || 0);

  if (next) {
    window.BrightdeskSlideShapesRenderer.renderSlideShapes(nextStage, next.objects || [], { decorative: true });
    nextStage.dataset.layout = next.layout || 'title-and-content';
    nextStage.hidden = false;
    nextLabel.textContent = words.nextInPresentation;
  } else {
    window.BrightdeskSlideShapesRenderer.renderSlideShapes(nextStage, [], { decorative: true });
    nextStage.dataset.layout = 'title-and-content';
    nextStage.hidden = false;
    nextLabel.textContent = words.finalSlide;
  }
  setTheme(nextStage, data.theme);
  setSlideFont(nextStage, next?.fontFamily || '');
  drawStage(nextStage, next || { title: words.endTitle, body: words.endBody, layout: 'title-and-content' }, data.theme, nextTitle, nextBody);
  paintMaster(nextStage, data, next || { title: words.endTitle, layout: 'title-slide' }, data.current + 1, nextTitle);
  counter.textContent = words.slideCounter.replace('{current}', String(data.current + 1)).replace('{total}', String(data.slides.length));
  showClock(data);
  const step = data.step || 0;
  $('previous-slide').disabled = data.current === 0 && step === 0;
  $('next-slide').disabled =
    !data.setup?.loop && !data.back && data.current === data.slides.length - 1 && step >= window.BrightdeskSlideMotion.stepsOf(current);
}

// How long this slide and the whole show have taken.
const startedAt = Date.now();
let slideSince = startedAt;
let slideShown = null;
function tick() {
  const now = Date.now();
  const inWords = window.BrightdeskShowTiming.inWords;
  $('show-clock').textContent = `${inWords((now - slideSince) / 1000)} · ${inWords((now - startedAt) / 1000)}`;
}
function showClock(data) {
  if (slideShown !== data.current) {
    slideShown = data.current;
    slideSince = Date.now();
  }
  const isMaking = data.mode === 'record' || data.mode === 'rehearse';
  $('show-mode').hidden = !isMaking;
  $('show-mode').textContent = data.mode === 'record' ? words.recording : words.rehearsing;
  $('show-mode').classList.toggle('is-rehearse', data.mode === 'rehearse');
  $('show-clock').title = words.clock;
  tick();
}
setInterval(tick, 500);

function control(action) {
  if (!snapshot) return;
  window.brightdeskPresenter.sendControl({ action });
}

$('previous-slide').addEventListener('click', () => control('previous'));
$('next-slide').addEventListener('click', () => control('next'));
$('end-presentation').addEventListener('click', () => window.brightdeskPresenter.end());

window.BrightdeskShowKeys.listen({
  snapshot: () => snapshot,
  send: control => window.brightdeskPresenter.sendControl(control),
  pen: name => pens.choose(name),
  end: () => window.brightdeskPresenter.end()
});

window.brightdeskPresenter.onInit(render);
window.brightdeskPresenter.onUpdate(render);

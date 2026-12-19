// How slides change from one to the next, and how things come in on a click. The slide show and PowerPoint files use the same list.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskSlideMotion = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const TRANSITIONS = Object.freeze([
    ['none', 'None'],
    ['morph', 'Morph'],
    ['fade', 'Fade'],
    ['push', 'Push'],
    ['wipe', 'Wipe'],
    ['split', 'Split'],
    ['cover', 'Cover'],
    ['uncover', 'Uncover'],
    ['zoom', 'Zoom']
  ]);
  const EFFECTS = Object.freeze([
    ['appear', 'Appear'],
    ['fade', 'Fade'],
    ['fly', 'Fly in'],
    ['wipe', 'Wipe'],
    ['zoom', 'Zoom']
  ]);
  const MAX_SECONDS = 5;
  const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const hasOnly = (value, names) => isRecord(value) && Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name));
  const isOneOf = (list, value) => list.some(([id]) => id === value);

  function checkTransition(value) {
    if (value === undefined) return;
    const isGood =
      hasOnly(value, ['kind', 'seconds']) &&
      value.kind !== 'none' &&
      isOneOf(TRANSITIONS, value.kind) &&
      Number.isFinite(value.seconds) &&
      value.seconds >= 0.1 &&
      value.seconds <= MAX_SECONDS;
    if (!isGood) throw new Error('The Brightdesk slide contains an invalid transition.');
  }
  function checkEffect(value) {
    if (value === undefined) return;
    const isGood =
      hasOnly(value, ['kind', 'order']) && isOneOf(EFFECTS, value.kind) && Number.isInteger(value.order) && value.order >= 1 && value.order <= 1000;
    if (!isGood) throw new Error('The slide object contains an invalid effect.');
  }

  /* ---------- steps of one slide ---------- */
  const ordersOf = slide => [...new Set((slide.objects || []).filter(item => item.animate).map(item => item.animate.order))].sort((a, b) => a - b);
  const stepsOf = slide => ordersOf(slide).length;
  const stepOf = (slide, item) => (item.animate ? ordersOf(slide).indexOf(item.animate.order) + 1 : 0);
  const isShown = (slide, item, step) => stepOf(slide, item) <= step;

  // Moves the slide show on by one click, or back.
  function advance({ current, step = 0 }, slides, control) {
    const last = slides.length - 1;
    if (control?.action === 'next') {
      if (step < stepsOf(slides[current])) return { current, step: step + 1 };
      return current < last ? { current: current + 1, step: 0 } : { current, step };
    }
    if (control?.action === 'previous') {
      if (step > 0) return { current, step: step - 1 };
      return current > 0 ? { current: current - 1, step: stepsOf(slides[current - 1]) } : { current, step };
    }
    if (control?.action === 'goTo' && Number.isInteger(control.index) && control.index >= 0 && control.index <= last)
      return { current: control.index, step: 0 };
    throw new Error('The presentation control is invalid.');
  }

  /* ---------- changing effects ---------- */
  function tidyOrders(slide) {
    const orders = ordersOf(slide);
    for (const item of slide.objects)
      if (item.animate)
        item.animate = {
          ...item.animate,
          order: orders.indexOf(item.animate.order) + 1
        };
  }
  function setEffect(slide, id, kind) {
    const item = slide.objects.find(object => object.id === id);
    if (!kind) delete item.animate;
    else
      item.animate = {
        kind,
        order: item.animate?.order || Math.max(0, ...ordersOf(slide)) + 1
      };
    checkEffect(item.animate);
    tidyOrders(slide);
  }
  function moveEffect(slide, id, by) {
    const item = slide.objects.find(object => object.id === id);
    const to = item.animate.order + by;
    if (to < 1 || to > stepsOf(slide)) return;
    for (const other of slide.objects) if (other !== item && other.animate?.order === to) other.animate = { ...other.animate, order: item.animate.order };
    item.animate = { ...item.animate, order: to };
    tidyOrders(slide);
  }

  return Object.freeze({
    TRANSITIONS,
    EFFECTS,
    checkTransition,
    checkEffect,
    stepsOf,
    stepOf,
    isShown,
    advance,
    setEffect,
    moveEffect
  });
});

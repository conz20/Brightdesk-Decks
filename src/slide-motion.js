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
  // What a thing can do after it has come in. `emphasis` points it out, `path` moves it, `exit` takes it away.
  const ACTS = Object.freeze({
    emphasis: [
      ['pulse', 'Pulse'],
      ['spin', 'Spin'],
      ['grow', 'Grow'],
      ['teeter', 'Teeter'],
      ['dim', 'Make see-through']
    ],
    path: [
      ['line', 'Straight'],
      ['arc', 'Arc'],
      ['loop', 'Circle']
    ],
    exit: [
      ['disappear', 'Disappear'],
      ['fade', 'Fade'],
      ['fly', 'Fly out'],
      ['wipe', 'Wipe'],
      ['zoom', 'Zoom']
    ]
  });
  const KINDS = ['in', ...Object.keys(ACTS)];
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

  function checkActs(value) {
    if (value === undefined) return;
    const isOrder = order => Number.isInteger(order) && order >= 1 && order <= 1000;
    const isMove = move => Number.isFinite(move) && Math.abs(move) <= 2000;
    const isGood =
      isRecord(value) &&
      Object.keys(value).length > 0 &&
      Object.entries(value).every(
        ([what, act]) =>
          Object.hasOwn(ACTS, what) &&
          hasOnly(act, what === 'path' ? ['kind', 'order', 'dx', 'dy'] : ['kind', 'order']) &&
          isOneOf(ACTS[what], act.kind) &&
          isOrder(act.order) &&
          (what !== 'path' || (isMove(act.dx) && isMove(act.dy) && Math.hypot(act.dx, act.dy) >= 1))
      );
    if (!isGood) throw new Error('The slide object contains an invalid effect.');
  }

  /* ---------- steps of one slide ---------- */
  const effectOf = (item, what) => (what === 'in' ? item.animate : item.acts?.[what]);
  const effectsOf = item => KINDS.filter(what => effectOf(item, what)).map(what => ({ item, what, effect: effectOf(item, what) }));
  const allEffects = slide => (slide.objects || []).flatMap(effectsOf);
  const ordersOf = slide => [...new Set(allEffects(slide).map(({ effect }) => effect.order))].sort((a, b) => a - b);
  const stepsOf = slide => ordersOf(slide).length;
  const stepOf = (slide, item, what = 'in') => (effectOf(item, what) ? ordersOf(slide).indexOf(effectOf(item, what).order) + 1 : 0);
  // Every effect of the slide, in the order they play.
  function eventsOf(slide) {
    const orders = ordersOf(slide);
    return allEffects(slide)
      .map(event => ({ ...event, step: orders.indexOf(event.effect.order) + 1 }))
      .sort((one, two) => one.step - two.step);
  }
  // The last thing that brought it in or took it away decides. Before any of them, it is the opposite of the first.
  function isShown(slide, item, step) {
    const turns = ['in', 'exit']
      .filter(what => effectOf(item, what))
      .map(what => ({ what, step: stepOf(slide, item, what) }))
      .sort((one, two) => one.step - two.step);
    if (!turns.length) return true;
    const last = turns.filter(turn => turn.step <= step).at(-1);
    return last ? last.what === 'in' : turns[0].what === 'exit';
  }

  // The way of a moving thing, as places beside where it stands.
  function pathPoints({ kind, dx, dy }) {
    if (kind === 'line')
      return [
        [0, 0],
        [dx, dy]
      ];
    return Array.from({ length: 25 }, (_, index) => {
      const part = index / 24;
      if (kind === 'loop') {
        const turn = part * 2 * Math.PI;
        const [x, y] = [dx / 2, dy / 2];
        return [x - x * Math.cos(turn) + y * Math.sin(turn), y - y * Math.cos(turn) - x * Math.sin(turn)];
      }
      const bend = 4 * part * (1 - part) * 0.35;
      return [dx * part + dy * bend, dy * part - dx * bend];
    });
  }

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
    for (const { item, what, effect } of allEffects(slide)) put(item, what, { ...effect, order: orders.indexOf(effect.order) + 1 });
  }
  function put(item, what, effect) {
    if (what === 'in') {
      if (effect) item.animate = effect;
      else delete item.animate;
      return;
    }
    const acts = { ...item.acts, [what]: effect };
    if (!effect) delete acts[what];
    if (Object.keys(acts).length) item.acts = acts;
    else delete item.acts;
  }
  function setEffect(slide, id, kind, what = 'in', more = {}) {
    const item = slide.objects.find(object => object.id === id);
    const order = effectOf(item, what)?.order || Math.max(0, ...ordersOf(slide)) + 1;
    put(item, what, kind ? { kind, order, ...more } : undefined);
    checkEffect(item.animate);
    checkActs(item.acts);
    tidyOrders(slide);
  }
  function moveEffect(slide, id, by, what = 'in') {
    const item = slide.objects.find(object => object.id === id);
    const from = effectOf(item, what).order;
    const to = from + by;
    if (to < 1 || to > stepsOf(slide)) return;
    for (const other of allEffects(slide)) if (other.effect.order === to) put(other.item, other.what, { ...other.effect, order: from });
    put(item, what, { ...effectOf(item, what), order: to });
    tidyOrders(slide);
  }

  return Object.freeze({
    TRANSITIONS,
    EFFECTS,
    ACTS,
    checkTransition,
    checkEffect,
    checkActs,
    effectOf,
    eventsOf,
    pathPoints,
    stepsOf,
    stepOf,
    isShown,
    advance,
    setEffect,
    moveEffect
  });
});

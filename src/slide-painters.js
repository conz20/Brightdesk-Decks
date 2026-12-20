// The Format Painter and the Animation Painter: what is copied from one thing, and what another thing can take of it.
((root, factory) => {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(
    isNode ? require('./slide-content.js') : root.BrightdeskSlideContent,
    isNode ? require('./slide-looks.js') : root.BrightdeskSlideLooks,
    isNode ? require('./slide-motion.js') : root.BrightdeskSlideMotion
  );
  if (isNode) module.exports = api;
  else root.BrightdeskSlidePainters = api;
})(typeof window === 'undefined' ? globalThis : window, (content, looks, motion) => {
  'use strict';

  const LETTERS = ['size', 'bold', 'italic', 'underline', 'colour', 'font', 'align', 'list'];
  const PAINTS = ['fill', 'stroke', 'strokeWidth', ...looks.FIELDS];
  const PLAIN_SHAPES = ['rectangle', 'ellipse', 'polygon', 'star'];
  const TAKES = {
    connector: ['stroke', 'strokeWidth', 'endArrow', 'startArrow'],
    text: [...LETTERS, 'fill', 'shadow', 'glow'],
    form: [...LETTERS, ...PAINTS],
    drawn: [...LETTERS, ...PAINTS],
    wordart: [...LETTERS, ...PAINTS, 'bend'],
    equation: ['size', 'colour', 'shadow', 'glow'],
    table: ['accent', 'size', 'header', 'shadow', 'glow'],
    diagram: ['accent', 'colours', 'shadow', 'glow']
  };
  const takenBy = type => {
    const names = PLAIN_SHAPES.includes(type) ? PAINTS : TAKES[type] || ['shadow', 'glow'];
    return content.isContent(type) ? names.filter(name => ['shadow', 'glow'].includes(name) || content.fieldsOf(type).includes(name)) : names;
  };
  // These may be missing, and missing is then part of the look.
  const MAY_MISS = new Set([...looks.FIELDS, 'font', 'startArrow']);

  const copyLook = item => ({
    names: takenBy(item.type),
    look: Object.fromEntries(takenBy(item.type).map(name => [name, item[name]]))
  });
  function lookFor({ names, look }, item) {
    const changes = {};
    for (const name of takenBy(item.type)) {
      if (!names.includes(name) || (look[name] === undefined && !MAY_MISS.has(name))) continue;
      // A plain shape always has a colour of its own.
      if (name === 'fill' && look.fill === null && PLAIN_SHAPES.includes(item.type)) continue;
      if (look[name] === undefined && item[name] === undefined) continue;
      changes[name] = look[name];
    }
    return changes;
  }

  function copyEffects(slide, item) {
    const own = motion.eventsOf(slide).filter(event => event.item === item);
    if (!own.length) throw new Error('There are no effects to copy from this. Choose something that has an effect.');
    return own.map(({ what, effect: { order: _order, kind, ...more } }) => ({
      what,
      kind,
      more
    }));
  }
  function paintEffects(slide, effects, id) {
    const item = slide.objects.find(object => object.id === id);
    delete item.animate;
    delete item.acts;
    for (const { what, kind, more } of effects) motion.setEffect(slide, id, kind, what, more);
  }

  return Object.freeze({ copyLook, lookFor, copyEffects, paintEffects });
});

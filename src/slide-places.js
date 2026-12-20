// Where the title and the text of one slide are, what is behind them, and slide layouts people make themselves.
((root, factory) => {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? require('./slide-looks.js') : root.BrightdeskSlideLooks);
  if (isNode) module.exports = api;
  else root.BrightdeskSlidePlaces = api;
})(typeof window === 'undefined' ? globalThis : window, looks => {
  'use strict';

  const PARTS = Object.freeze(['title', 'body']);
  const INCH = 96;
  const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const isPlace = value =>
    isRecord(value) &&
    Object.keys(value).length === 4 &&
    ['x', 'y', 'width', 'height'].every(name => Number.isFinite(value[name])) &&
    value.x >= 0 &&
    value.y >= 0 &&
    value.width >= 40 &&
    value.height >= 24 &&
    value.x + value.width <= 1280.5 &&
    value.y + value.height <= 720.5;
  const isColour = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

  function check(slide) {
    const { places, backdrop } = slide;
    const hasGoodPlaces = places === undefined || (isRecord(places) && Object.entries(places).every(([part, place]) => PARTS.includes(part) && isPlace(place)));
    if (!hasGoodPlaces) throw new Error('The place of the title or text on this slide is not valid.');
    const names = isRecord(backdrop) ? Object.keys(backdrop).join() : '';
    const hasGoodBackdrop =
      backdrop === undefined || (names === 'colour' && isColour(backdrop.colour)) || (names === 'gradient' && looks.RULES.gradient(backdrop.gradient));
    if (!hasGoodBackdrop) throw new Error('The background of this slide is not valid.');
  }

  // The slide layout, with the places this slide has of its own.
  function layoutFor(slide, layout) {
    if (!slide?.places) return layout;
    const made = {};
    for (const part of PARTS) {
      const own = slide.places[part];
      made[part] = own
        ? {
            ...layout[part],
            x: own.x / INCH,
            y: own.y / INCH,
            w: own.width / INCH,
            h: own.height / INCH,
            hidden: layout[part].hidden
          }
        : layout[part];
    }
    return made;
  }
  const placeOf = ({ x, y, w, h }) => {
    const tidy = value => Math.round(value * INCH * 100) / 100;
    return { x: tidy(x), y: tidy(y), width: tidy(w), height: tidy(h) };
  };
  const isSame = (one, two) => ['x', 'y', 'width', 'height'].every(name => Math.abs(one[name] - two[name]) < 5);

  const cssOf = ({ kind, angle, stops }) => {
    const list = stops.map(([at, colour]) => `${colour} ${at}%`).join(', ');
    return kind === 'round' ? `radial-gradient(circle, ${list})` : `linear-gradient(${angle + 90}deg, ${list})`;
  };
  const backdropCss = ({ colour, gradient }) => colour || cssOf(gradient);

  /* ---------- layouts people make themselves ---------- */
  const isLayout = value =>
    isRecord(value) &&
    typeof value.id === 'string' &&
    /^layout-[a-z0-9-]{1,60}$/.test(value.id) &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0 &&
    value.name.length <= 80 &&
    typeof value.layout === 'string' &&
    Array.isArray(value.objects);
  const readLayouts = given => (Array.isArray(given) ? given.filter(isLayout).slice(0, 100) : []);
  const copy = value => JSON.parse(JSON.stringify(value));
  const FIELDS = ['places', 'backdrop', 'textStyle', 'fontFamily'];

  // Keeps how a slide is laid out, without its words.
  function makeLayout(slide, name, id) {
    const objects = (slide.objects || []).map(({ animate: _animate, acts: _acts, ...item }) => item);
    const made = {
      id,
      name: name.trim().slice(0, 80),
      layout: slide.layout || 'title-and-content',
      objects: copy(objects)
    };
    for (const field of FIELDS) if (slide[field]) made[field] = copy(slide[field]);
    return made;
  }
  // The things that belong to the layout are added once, with new names.
  function useLayout(slide, own, makeId) {
    slide.layout = own.layout;
    for (const field of FIELDS) {
      if (own[field]) slide[field] = copy(own[field]);
      else if (field !== 'fontFamily') delete slide[field];
    }
    const names = new Map(own.objects.map(item => [item.id, makeId()]));
    const added = copy(own.objects).map(item => ({
      ...item,
      id: names.get(item.id),
      ...(item.from?.id ? { from: { ...item.from, id: names.get(item.from.id) } } : {}),
      ...(item.to?.id ? { to: { ...item.to, id: names.get(item.to.id) } } : {})
    }));
    slide.objects = [...added, ...(slide.objects || [])];
    return slide;
  }

  return Object.freeze({
    PARTS,
    check,
    layoutFor,
    placeOf,
    isPlace,
    isSame,
    cssOf,
    backdropCss,
    readLayouts,
    makeLayout,
    useLayout
  });
});

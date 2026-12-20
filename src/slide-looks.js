// Gradients, see-through colours, shadows and glow: what each may hold, how it is drawn, and how PowerPoint writes it.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskSlideLooks = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const FIELDS = Object.freeze(['gradient', 'clear', 'shadow', 'glow']);
  const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const isColour = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
  const isWithin = (value, least, most) => typeof value === 'number' && Number.isFinite(value) && value >= least && value <= most;
  const hasExactly = (value, names) => isRecord(value) && Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name));

  const isGradient = value =>
    hasExactly(value, ['kind', 'angle', 'stops']) &&
    ['linear', 'round'].includes(value.kind) &&
    isWithin(value.angle, 0, 360) &&
    Array.isArray(value.stops) &&
    value.stops.length >= 2 &&
    value.stops.length <= 10 &&
    value.stops.every(
      (stop, index) => Array.isArray(stop) && stop.length === 2 && isWithin(stop[0], index ? value.stops[index - 1][0] : 0, 100) && isColour(stop[1])
    );
  // How much of what lies behind it can be seen, in parts of a hundred.
  const isClear = value => isWithin(value, 0, 100);
  const isShadow = value =>
    hasExactly(value, ['colour', 'strength', 'blur', 'distance', 'angle']) &&
    isColour(value.colour) &&
    isWithin(value.strength, 1, 100) &&
    isWithin(value.blur, 0, 100) &&
    isWithin(value.distance, 0, 200) &&
    isWithin(value.angle, 0, 360);
  const isGlow = value =>
    hasExactly(value, ['colour', 'strength', 'size']) && isColour(value.colour) && isWithin(value.strength, 1, 100) && isWithin(value.size, 1, 100);
  const RULES = {
    gradient: isGradient,
    clear: isClear,
    shadow: isShadow,
    glow: isGlow
  };
  function check(item) {
    for (const [name, isGood] of Object.entries(RULES))
      if (item[name] !== undefined && !isGood(item[name])) throw new Error(`The look of something on this slide is not valid: ${name}.`);
  }

  /* ---------- ready-made looks ---------- */
  const channels = colour => [1, 3, 5].map(at => parseInt(colour.slice(at, at + 2), 16));
  const write = values =>
    `#${values
      .map(value =>
        Math.max(0, Math.min(255, Math.round(value)))
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
      .toUpperCase()}`;
  const blend = (colour, other, share) => {
    const to = channels(other);
    return write(channels(colour).map((value, index) => value + (to[index] - value) * share));
  };
  // Light and dark of one colour, in every direction.
  const gradientsOf = colour => {
    const [light, dark] = [blend(colour, '#FFFFFF', 0.55), blend(colour, '#000000', 0.35)];
    const linear = angle => ({
      kind: 'linear',
      angle,
      stops: [
        [0, light],
        [100, dark]
      ]
    });
    return [
      ['Light to dark, down', linear(90)],
      ['Light to dark, up', linear(270)],
      ['Light to dark, across', linear(0)],
      ['Light to dark, slanting', linear(45)],
      [
        'Light in the middle',
        {
          kind: 'linear',
          angle: 90,
          stops: [
            [0, dark],
            [50, light],
            [100, dark]
          ]
        }
      ],
      [
        'From the middle out',
        {
          kind: 'round',
          angle: 0,
          stops: [
            [0, light],
            [100, dark]
          ]
        }
      ]
    ];
  };
  const PRESET_GRADIENTS = Object.freeze([
    [
      'Sunrise',
      {
        kind: 'linear',
        angle: 45,
        stops: [
          [0, '#F9C74F'],
          [55, '#F3722C'],
          [100, '#B5179E']
        ]
      }
    ],
    [
      'Lagoon',
      {
        kind: 'linear',
        angle: 45,
        stops: [
          [0, '#80ED99'],
          [100, '#0A665E']
        ]
      }
    ],
    [
      'Evening',
      {
        kind: 'linear',
        angle: 90,
        stops: [
          [0, '#22304A'],
          [60, '#7C50C0'],
          [100, '#F4A6C0']
        ]
      }
    ],
    [
      'Deep sea',
      {
        kind: 'linear',
        angle: 90,
        stops: [
          [0, '#4CC9F0'],
          [100, '#22304A']
        ]
      }
    ],
    [
      'Silver',
      {
        kind: 'linear',
        angle: 90,
        stops: [
          [0, '#F5F5F7'],
          [50, '#B9BAC4'],
          [100, '#E4E4EA']
        ]
      }
    ],
    [
      'Gold',
      {
        kind: 'linear',
        angle: 45,
        stops: [
          [0, '#FFF0B3'],
          [45, '#D9A441'],
          [100, '#8A6100']
        ]
      }
    ]
  ]);
  const shade = (blur, distance, angle, strength = 40) => ({
    colour: '#000000',
    strength,
    blur,
    distance,
    angle
  });
  const SHADOWS = Object.freeze([
    ['Below, to the right', shade(8, 8, 45)],
    ['Below', shade(8, 8, 90)],
    ['Below, to the left', shade(8, 8, 135)],
    ['Above', shade(8, 8, 270)],
    ['All around', shade(16, 0, 0, 50)],
    ['Soft and far', shade(28, 18, 90, 35)],
    ['Sharp', shade(0, 10, 45, 45)]
  ]);
  const GLOWS = Object.freeze([
    ['Small', 8],
    ['Medium', 16],
    ['Large', 28]
  ]);

  /* ---------- drawing ---------- */
  const alpha = (colour, strength) => `rgb(${channels(colour).join(' ')} / ${Math.round(strength) / 100})`;
  const tidy = value => Math.round(value * 100) / 100;
  // A shadow falls the same way however its shape is turned.
  function filterOf({ shadow, glow, rotation = 0 }) {
    const parts = [];
    // Two layers, because one alone is almost invisible at its edge.
    if (glow) for (const share of [0.35, 0.65]) parts.push(`drop-shadow(0 0 ${tidy(glow.size * share)}px ${alpha(glow.colour, glow.strength)})`);
    if (shadow) {
      const turn = ((shadow.angle - rotation) * Math.PI) / 180;
      const [x, y] = [tidy(shadow.distance * Math.cos(turn)), tidy(shadow.distance * Math.sin(turn))];
      parts.push(`drop-shadow(${x}px ${y}px ${tidy(shadow.blur / 2)}px ${alpha(shadow.colour, shadow.strength)})`);
    }
    return parts.join(' ');
  }
  let last = 0;
  // Puts the gradient beside what is drawn, and answers with the paint to use.
  function paint(place, { gradient, fill }) {
    if (!gradient) return fill;
    const made = (name, values) => {
      const element = document.createElementNS('http://www.w3.org/2000/svg', name);
      for (const [key, value] of Object.entries(values)) element.setAttribute(key, String(value));
      return element;
    };
    last += 1;
    const id = `slide-gradient-${last}`;
    const isRound = gradient.kind === 'round';
    const layer = made(isRound ? 'radialGradient' : 'linearGradient', {
      id,
      ...(isRound ? { cx: 0.5, cy: 0.5, r: 0.7 } : { gradientTransform: `rotate(${gradient.angle} .5 .5)` })
    });
    layer.append(...gradient.stops.map(([offset, colour]) => made('stop', { offset: `${offset}%`, 'stop-color': colour })));
    const holder = made('defs', {});
    holder.append(layer);
    place.append(holder);
    return `url(#${id})`;
  }

  /* ---------- PowerPoint ---------- */
  const EMU = 9525;
  const colourXml = (colour, strength) =>
    `<a:srgbClr val="${colour.slice(1).toUpperCase()}">${strength < 100 ? `<a:alpha val="${Math.round(strength * 1000)}"/>` : ''}</a:srgbClr>`;
  function fillXml({ gradient, fill, clear = 0 }) {
    const strength = 100 - clear;
    if (!gradient) return fill ? `<a:solidFill>${colourXml(fill, strength)}</a:solidFill>` : '<a:noFill/>';
    const isRound = gradient.kind === 'round';
    const stops = gradient.stops.map(([offset, colour]) => `<a:gs pos="${Math.round(offset * 1000)}">${colourXml(colour, strength)}</a:gs>`);
    const way = isRound
      ? '<a:path path="circle"><a:fillToRect l="50000" t="50000" r="50000" b="50000"/></a:path>'
      : `<a:lin ang="${Math.round((gradient.angle % 360) * 60000)}" scaled="0"/>`;
    return `<a:gradFill rotWithShape="1"><a:gsLst>${stops.join('')}</a:gsLst>${way}</a:gradFill>`;
  }
  function effectsXml({ shadow, glow }) {
    const parts = [
      glow && `<a:glow rad="${Math.round(glow.size * EMU)}">${colourXml(glow.colour, glow.strength)}</a:glow>`,
      shadow &&
        `<a:outerShdw blurRad="${Math.round(shadow.blur * EMU)}" dist="${Math.round(shadow.distance * EMU)}" dir="${Math.round((shadow.angle % 360) * 60000)}" algn="ctr" rotWithShape="0">${colourXml(shadow.colour, shadow.strength)}</a:outerShdw>`
    ].filter(Boolean);
    return parts.length ? `<a:effectLst>${parts.join('')}</a:effectLst>` : '';
  }
  const list = value => (value === undefined ? [] : Array.isArray(value) ? value : [value]);
  const numberOf = (value, name, usual = 0) =>
    Number.isFinite(Number(value?.[`@_${name}`])) && value?.[`@_${name}`] !== undefined ? Number(value[`@_${name}`]) : usual;
  const keep = (value, least, most) => Math.max(least, Math.min(most, tidy(value)));
  const turnOf = value => keep((((value / 60000) % 360) + 360) % 360, 0, 360);
  // Reads the fill and effects of one shape. `colourOf` answers with a colour, or null when it is not known.
  function readXml(properties, colourOf) {
    const found = {};
    const strengthOf = holder => {
      const colour = holder && Object.values(holder).find(isRecord);
      return colour?.['a:alpha'] === undefined ? 100 : keep(numberOf(colour['a:alpha'], 'val', 100000) / 1000, 0, 100);
    };
    const shades = properties?.['a:gradFill'];
    if (shades) {
      const stops = list(shades['a:gsLst']?.['a:gs'])
        .map(stop => [keep(numberOf(stop, 'pos') / 1000, 0, 100), colourOf(stop), strengthOf(stop)])
        .filter(([, colour]) => colour)
        .sort((one, two) => one[0] - two[0])
        .slice(0, 10);
      if (stops.length > 1) {
        const isRound = shades['a:path'] !== undefined;
        found.gradient = {
          kind: isRound ? 'round' : 'linear',
          angle: isRound ? 0 : turnOf(numberOf(shades['a:lin'], 'ang')),
          stops: stops.map(([at, colour]) => [at, colour])
        };
        found.fill = stops[0][1];
        const clear = 100 - Math.max(...stops.map(([, , strength]) => strength));
        if (clear) found.clear = tidy(clear);
      }
    } else if (properties?.['a:solidFill']) {
      const clear = 100 - strengthOf(properties['a:solidFill']);
      if (clear) found.clear = tidy(clear);
    }
    const effects = properties?.['a:effectLst'];
    const outer = effects?.['a:outerShdw'];
    if (outer) {
      const strength = strengthOf(outer);
      if (strength >= 1)
        found.shadow = {
          colour: colourOf(outer) || '#000000',
          strength,
          blur: keep(numberOf(outer, 'blurRad') / EMU, 0, 100),
          distance: keep(numberOf(outer, 'dist') / EMU, 0, 200),
          angle: turnOf(numberOf(outer, 'dir'))
        };
    }
    const halo = effects?.['a:glow'];
    if (halo && numberOf(halo, 'rad') > 0 && strengthOf(halo) >= 1)
      found.glow = {
        colour: colourOf(halo) || '#F4C25D',
        strength: strengthOf(halo),
        size: keep(numberOf(halo, 'rad') / EMU, 1, 100)
      };
    return found;
  }

  return Object.freeze({
    FIELDS,
    RULES,
    check,
    blend,
    gradientsOf,
    PRESET_GRADIENTS,
    SHADOWS,
    GLOWS,
    filterOf,
    paint,
    fillXml,
    effectsXml,
    readXml
  });
});

// WordArt: large words with colours, outlines and bends. What it may hold, how it bends, and the ready-made looks.
((root, factory) => {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? require('./slide-looks.js') : root.BrightdeskSlideLooks);
  if (isNode) module.exports = api;
  else root.BrightdeskSlideWordArt = api;
})(typeof window === 'undefined' ? globalThis : window, looks => {
  'use strict';

  // Our name, the words for people, and the name PowerPoint has for the same bend.
  const BENDS = Object.freeze([
    ['none', 'Straight', 'textNoShape'],
    ['up', 'Arch up', 'textArchUp'],
    ['down', 'Arch down', 'textArchDown'],
    ['circle', 'Circle', 'textCircle'],
    ['wave', 'Wave', 'textWave1'],
    ['rise', 'Rising', 'textSlantUp'],
    ['fall', 'Falling', 'textSlantDown']
  ]);
  const isBend = value => BENDS.some(([id]) => id === value);
  const presetOf = bend => BENDS.find(([id]) => id === bend)[2];
  const bendOf = preset => BENDS.find(([, , name]) => name === preset)?.[0] || 'none';

  const tidy = value => Math.round(value * 100) / 100;
  // The line the letters stand on, in a box of this size. Null for straight words.
  function lineOf(bend, width, height, size) {
    const high = size * (4 / 3);
    const top = Math.min(height * 0.9, high * 0.85);
    if (bend === 'up') return `M0 ${height}A${tidy(width / 2)} ${tidy(Math.max(1, height - top))} 0 0 1 ${width} ${height}`;
    if (bend === 'down') return `M0 ${tidy(top)}A${tidy(width / 2)} ${tidy(Math.max(1, height - top - high * 0.25))} 0 0 0 ${width} ${tidy(top)}`;
    if (bend === 'circle') {
      const [rx, ry] = [tidy(Math.max(1, width / 2 - top)), tidy(Math.max(1, height / 2 - top))];
      const middle = tidy(height / 2);
      // It begins at the bottom, so the middle of the words is at the top.
      const across = tidy(width / 2);
      return `M${across} ${tidy(middle + ry)}A${rx} ${ry} 0 0 1 ${across} ${tidy(middle - ry)}A${rx} ${ry} 0 0 1 ${across} ${tidy(middle + ry)}`;
    }
    const middle = height / 2 + high * 0.35;
    const swing = Math.max(0, (height - high) / 2);
    if (bend === 'wave')
      return `M0 ${tidy(middle)}C${tidy(width * 0.18)} ${tidy(middle - swing * 1.8)} ${tidy(width * 0.32)} ${tidy(middle - swing * 1.8)} ${tidy(width / 2)} ${tidy(middle)}S${tidy(width * 0.82)} ${tidy(middle + swing * 1.8)} ${width} ${tidy(middle)}`;
    if (bend === 'rise') return `M0 ${tidy(middle + swing)}L${width} ${tidy(middle - swing)}`;
    if (bend === 'fall') return `M0 ${tidy(middle - swing)}L${width} ${tidy(middle + swing)}`;
    return null;
  }

  const sunrise = looks.PRESET_GRADIENTS[0][1];
  const second = looks.PRESET_GRADIENTS[1][1];
  const third = looks.PRESET_GRADIENTS[2][1];
  const shadow = looks.SHADOWS[0][1];
  const glow = { colour: '#F2994A', strength: 80, size: 18 };
  // Every look says everything, so going from one to another leaves nothing behind.
  const look = (caption, given) => [
    caption,
    {
      fill: '#B24A00',
      stroke: '#1F1F24',
      strokeWidth: 0,
      bold: true,
      italic: false,
      gradient: undefined,
      shadow: undefined,
      glow: undefined,
      ...given
    }
  ];
  const STYLES = Object.freeze([
    look('Plain orange', {}),
    look('Ink', { fill: '#1F1F24' }),
    look('White with an orange edge', {
      fill: '#FFFFFF',
      stroke: '#B24A00',
      strokeWidth: 3
    }),
    look('Only an edge', { fill: null, stroke: '#2B52C0', strokeWidth: 3 }),
    look('Blue with a shadow', { fill: '#2B52C0', shadow }),
    look('Orange with a dark edge', {
      fill: '#F2994A',
      stroke: '#7A2E00',
      strokeWidth: 2,
      shadow
    }),
    look('Many colours', { fill: '#F2994A', gradient: sunrise }),
    look('Many colours with a shadow', {
      fill: '#F2994A',
      gradient: sunrise,
      shadow
    }),
    look('Cool colours', { fill: '#2B52C0', gradient: second }),
    look('Soft colours', {
      fill: '#107C41',
      gradient: third,
      stroke: '#1F1F24',
      strokeWidth: 1
    }),
    look('Glowing', {
      fill: '#FFFFFF',
      stroke: '#B24A00',
      strokeWidth: 1,
      glow
    }),
    look('Green, leaning', { fill: '#107C41', italic: true, shadow })
  ]);

  return Object.freeze({ BENDS, isBend, presetOf, bendOf, lineOf, STYLES });
});

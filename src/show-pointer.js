// The laser pointer, pens and eraser of the slide show. The big screen and the presenter's screen show the same.
(() => {
  'use strict';

  const ink = window.BrightdeskShowInk;
  const SVG = 'http://www.w3.org/2000/svg';
  const TOOLS = [
    ['arrow', 'pointer', 'Ctrl+A'],
    ['laser', 'laser', 'Ctrl+L'],
    ['pen', 'draw', 'Ctrl+P'],
    ['highlighter', 'highlighter', 'Ctrl+I'],
    ['eraser', 'eraser', 'Ctrl+E']
  ];
  const WORDS = {
    'en-AU': {
      arrow: 'Arrow',
      laser: 'Laser pointer',
      pen: 'Pen',
      highlighter: 'Highlighter',
      eraser: 'Eraser',
      wipe: 'Rub out everything on this slide',
      colours: 'Pen colour',
      bar: 'Pens and pointer'
    },
    'de-DE': {
      arrow: 'Pfeil',
      laser: 'Laserpointer',
      pen: 'Stift',
      highlighter: 'Textmarker',
      eraser: 'Radierer',
      wipe: 'Alles auf dieser Folie löschen',
      colours: 'Stiftfarbe',
      bar: 'Stifte und Zeiger'
    },
    'es-ES': {
      arrow: 'Flecha',
      laser: 'Puntero láser',
      pen: 'Lápiz',
      highlighter: 'Marcador',
      eraser: 'Borrador',
      wipe: 'Borrar todo en esta diapositiva',
      colours: 'Color del lápiz',
      bar: 'Lápices y puntero'
    },
    'fr-FR': {
      arrow: 'Flèche',
      laser: 'Pointeur laser',
      pen: 'Stylo',
      highlighter: 'Surligneur',
      eraser: 'Gomme',
      wipe: 'Tout effacer sur cette diapositive',
      colours: 'Couleur du stylo',
      bar: 'Stylos et pointeur'
    }
  };
  const STYLES = `
.show-ink { position: absolute; inset: 0; z-index: 8; width: 100%; height: 100%; overflow: hidden; pointer-events: none; }
.show-ink polyline { fill: none; stroke-linecap: round; stroke-linejoin: round; }
.show-ink.is-on { pointer-events: auto; touch-action: none; cursor: crosshair; }
.show-ink.is-laser, html:has(.show-ink.is-laser) .show-ink.is-laser { cursor: none; }
.show-ink.is-eraser { cursor: cell; }
.show-laser { fill: #ff2a2a; filter: drop-shadow(0 0 7px #ff2a2a) drop-shadow(0 0 16px #ff6a6a); }
.show-tools { display: flex; align-items: center; gap: 3px; }
.show-tools button { display: grid; place-items: center; width: 32px; height: 32px; min-height: 0; padding: 0; color: #f4f4f8; background: transparent; border: 1px solid transparent; border-radius: 6px; cursor: pointer; }
.show-tools button:hover { background: #ffffff24; }
.show-tools button[aria-pressed='true'] { background: #ffffff33; border-color: #ffffff80; }
.show-tools button:focus-visible { outline: 2px solid #ffb07a; outline-offset: 1px; }
.show-tools svg { width: 19px; height: 19px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.show-tools .show-colour { width: 24px; }
.show-tools .show-colour::before { width: 15px; height: 15px; content: ''; background: var(--ink); border: 1px solid #ffffff90; border-radius: 50%; }
.show-tools i { width: 1px; height: 20px; margin: 0 4px; background: #ffffff40; }`;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(STYLES);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];

  const draw = (name, attributes) => {
    const made = document.createElementNS(SVG, name);
    for (const [key, value] of Object.entries(attributes)) made.setAttribute(key, value);
    return made;
  };

  // `send` gives a message to the other window. `stage` is the slide.
  function create({ stage, send, language = () => 'en-AU' }) {
    let tool = 'arrow';
    let colour = ink.COLOURS[0][0];
    let strokes = [];
    let laser = null;
    let points = null;
    const layer = draw('svg', {
      class: 'show-ink',
      viewBox: '0 0 1280 720',
      'aria-hidden': 'true'
    });
    const words = () => WORDS[language()] || WORDS['en-AU'];

    const lineOf = ({ pen, colour: stroke, points: at }) => {
      const { width, clear } = ink.PENS[pen];
      const shown = at.length > 1 ? at : [at[0], [at[0][0] + 0.1, at[0][1]]];
      return draw('polyline', {
        points: shown.map(point => point.join(',')).join(' '),
        stroke,
        'stroke-width': width,
        'stroke-opacity': 1 - clear / 100
      });
    };
    function paint() {
      const shown = points ? [...strokes, { pen: tool, colour, points }] : strokes;
      layer.replaceChildren(...shown.map(lineOf));
      if (laser)
        layer.append(
          draw('circle', {
            class: 'show-laser',
            cx: laser[0],
            cy: laser[1],
            r: 8
          })
        );
      if (!layer.isConnected) stage.append(layer);
    }
    const placeOf = event => {
      const box = layer.getBoundingClientRect();
      const tidy = value => Math.round(value * 10) / 10;
      return [tidy(((event.clientX - box.left) / box.width) * 1280), tidy(((event.clientY - box.top) / box.height) * 720)];
    };
    const stepsOf = event => (event.getCoalescedEvents?.().length ? event.getCoalescedEvents() : [event]).map(placeOf);

    // The other window needs the laser only as often as the screen is drawn.
    let isWaiting = false;
    function moveLaser(at) {
      laser = at;
      paint();
      if (isWaiting) return;
      isWaiting = true;
      requestAnimationFrame(() => {
        isWaiting = false;
        send({ action: 'laser', at: laser });
      });
    }
    let rubbedAt = null;
    function rub(at) {
      // Everything on the way is rubbed out, also when the hand is quick.
      const from = rubbedAt || at;
      const count = Math.max(1, Math.ceil(Math.hypot(at[0] - from[0], at[1] - from[1]) / 12));
      for (let step = 1; step <= count; step += 1) {
        const place = [0, 1].map(axis => from[axis] + ((at[axis] - from[axis]) * step) / count);
        const left = ink.change({ 0: strokes }, 0, {
          does: 'rub',
          at: place
        })[0];
        if (left.length < strokes.length) send({ action: 'ink', does: 'rub', at: place });
        strokes = left;
      }
      rubbedAt = at;
      paint();
    }
    layer.addEventListener('pointerdown', event => {
      if (tool === 'arrow' || event.button !== 0) return;
      event.preventDefault();
      if (tool === 'laser') return;
      layer.setPointerCapture(event.pointerId);
      if (tool === 'eraser') {
        rubbedAt = null;
        rub(placeOf(event));
      } else {
        points = [placeOf(event)];
        paint();
      }
    });
    layer.addEventListener('pointermove', event => {
      if (tool === 'laser') moveLaser(placeOf(event));
      else if (points) {
        points.push(...stepsOf(event));
        paint();
      } else if (rubbedAt) rub(placeOf(event));
    });
    const finish = () => {
      rubbedAt = null;
      if (!points) return;
      const stroke = { pen: tool, colour, points: points.slice(0, 5000) };
      points = null;
      strokes = [...strokes, stroke];
      send({ action: 'ink', does: 'stroke', stroke });
      paint();
    };
    layer.addEventListener('pointerup', finish);
    layer.addEventListener('pointercancel', finish);
    layer.addEventListener('pointerleave', () => {
      if (tool === 'laser') moveLaser(null);
    });
    // With a pen in hand a click draws. With the laser it still goes to the next slide.
    layer.addEventListener('click', event => {
      event.stopPropagation();
      if (tool === 'laser') send({ action: 'next' });
    });

    let bar = null;
    function choose(name) {
      if (name === 'wipe') {
        strokes = [];
        send({ action: 'ink', does: 'wipe' });
        paint();
        return;
      }
      finish();
      tool = tool === name ? 'arrow' : name;
      if (tool !== 'laser' && laser) moveLaser(null);
      layer.setAttribute('class', `show-ink${tool === 'arrow' ? '' : ` is-on is-${tool}`}`);
      paint();
      drawBar();
    }
    function drawBar() {
      if (!bar) return;
      const button = (caption, isPressed, action) => {
        const made = document.createElement('button');
        Object.assign(made, { type: 'button', title: caption });
        made.setAttribute('aria-label', caption);
        if (isPressed !== null) made.setAttribute('aria-pressed', String(isPressed));
        made.addEventListener('click', event => {
          event.stopPropagation();
          action();
          made.blur();
        });
        return made;
      };
      const say = words();
      bar.setAttribute('aria-label', say.bar);
      const tools = TOOLS.map(([name, icon, keys]) => {
        const made = button(`${say[name]} (${keys})`, tool === name, () => choose(name));
        made.append(window.BrightdeskFrameIcons.createIcon(icon));
        return made;
      });
      const wipe = button(`${say.wipe} (E)`, null, () => choose('wipe'));
      wipe.append(window.BrightdeskFrameIcons.createIcon('trash'));
      const colours = ink.COLOURS.map(([value, name]) => {
        const made = button(`${say.colours}: ${name}`, colour === value, () => {
          colour = value;
          if (!ink.PENS[tool]) choose('pen');
          drawBar();
        });
        made.className = 'show-colour';
        made.style.setProperty('--ink', value);
        return made;
      });
      bar.replaceChildren(...tools, wipe, document.createElement('i'), ...(ink.PENS[tool] ? colours : []));
    }
    function makeBar() {
      bar = document.createElement('div');
      bar.className = 'show-tools';
      bar.setAttribute('role', 'toolbar');
      drawBar();
      return bar;
    }

    return Object.freeze({
      choose,
      makeBar,
      redrawBar: drawBar,
      // What the other window did, or what is on the slide that is shown now.
      take({ strokes: given }) {
        strokes = given;
        paint();
      },
      takeLaser(at) {
        laser = at;
        paint();
      }
    });
  }

  window.BrightdeskShowPointer = Object.freeze({ create });
})();

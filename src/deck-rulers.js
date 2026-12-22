// Rulers along the top and left of the slide, in centimetres from the middle of the slide.
(() => {
  'use strict';

  const CM_PER_INCH = 2.54;
  const THICK = 20;
  const STYLES = `
@media screen {
html.bd-slides .deck-board { position: relative; display: flex; flex: 1; min-height: 0; }
html.bd-slides .deck-board.has-rulers { padding: ${THICK}px 0 0 ${THICK}px; }
html.bd-slides .deck-ruler { position: absolute; display: block; background: var(--bd-bar); }
html.bd-slides .deck-ruler.is-across { top: 0; left: ${THICK}px; border-bottom: 1px solid var(--bd-rule); }
html.bd-slides .deck-ruler.is-down { top: ${THICK}px; left: 0; border-right: 1px solid var(--bd-rule); }
html.bd-slides .deck-board .deck-canvas { min-width: 0; }
html.bd-slides .deck-canvas :is(.slide-title, .slide-body):placeholder-shown:not(:focus) { border-color: #9a9aa5; }
html.bd-slides .deck-marks { position: absolute; z-index: 1; box-sizing: border-box; border: 1px solid transparent; line-height: 1.2; white-space: pre-wrap; overflow: hidden; overflow-wrap: break-word; pointer-events: none; }
html.bd-slides .deck-marks .slide-list-line { color: transparent; }
html.bd-slides .deck-canvas :is(.slide-title, .slide-body).has-runs { -webkit-text-fill-color: transparent; }
html.bd-slides .deck-marks.has-runs .slide-list-line { color: inherit; }
html.bd-slides .deck-marks .slide-list-line::before { color: var(--mark-colour); }
}`;

  function makeRuler(direction) {
    const ruler = document.createElement('canvas');
    ruler.className = `deck-ruler is-${direction}`;
    ruler.setAttribute('aria-hidden', 'true');
    return ruler;
  }

  function draw(ruler, { across, length, from, size, inches }) {
    const sharp = window.devicePixelRatio || 1;
    const [width, height] = across ? [length, THICK - 1] : [THICK - 1, length];
    ruler.width = Math.round(width * sharp);
    ruler.height = Math.round(height * sharp);
    ruler.style.width = `${width}px`;
    ruler.style.height = `${height}px`;
    const pen = ruler.getContext('2d');
    const colours = getComputedStyle(document.documentElement);
    pen.scale(sharp, sharp);
    // The part over the slide is lighter than the part past its edges.
    pen.fillStyle = colours.getPropertyValue('--bd-field');
    if (across) pen.fillRect(from, 0, size, height);
    else pen.fillRect(0, from, width, size);
    pen.fillStyle = colours.getPropertyValue('--bd-quiet');
    pen.font = '10px Inter, system-ui, sans-serif';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    const cm = size / (inches * CM_PER_INCH);
    const middle = from + size / 2;
    const most = Math.floor((inches * CM_PER_INCH) / 2);
    const gap = cm < 15 ? 2 : 1;
    for (let half = -most * 2; half <= most * 2; half++) {
      const place = middle + (half * cm) / 2;
      const number = half / 2;
      pen.save();
      if (across) pen.translate(place, height / 2);
      else {
        pen.translate(width / 2, place);
        pen.rotate(-Math.PI / 2);
      }
      if (Number.isInteger(number) && number % gap === 0) pen.fillText(String(Math.abs(number)), 0, 0.5);
      else pen.fillRect(-0.5, -2, 1, 4);
      pen.restore();
    }
  }

  // Puts the slide area on a board with its rulers and keeps them in step with scrolling and zoom.
  let styled = false;
  function addStyles() {
    if (styled) return;
    styled = true;
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }

  function create(canvas, slide) {
    addStyles();
    const across = makeRuler('across');
    const down = makeRuler('down');
    const board = document.createElement('div');
    board.className = 'deck-board';
    board.append(across, down, canvas);
    const refresh = shown => {
      if (shown !== undefined) {
        board.classList.toggle('has-rulers', shown);
        across.hidden = down.hidden = !shown;
        across.style.display = down.style.display = shown ? '' : 'none';
      }
      const stage = canvas.querySelector('.slide-stage');
      if (across.hidden || !stage || !canvas.clientWidth) return;
      const area = canvas.getBoundingClientRect();
      const place = stage.getBoundingClientRect();
      draw(across, {
        across: true,
        length: canvas.clientWidth,
        from: place.left - area.left,
        size: place.width,
        inches: slide.width
      });
      draw(down, {
        across: false,
        length: canvas.clientHeight,
        from: place.top - area.top,
        size: place.height,
        inches: slide.height
      });
    };
    canvas.addEventListener('scroll', () => refresh());
    return { board, refresh };
  }

  window.BrightdeskDeckRulers = Object.freeze({ create });
})();

// Draws pictures, text boxes, tables, charts and videos. The editor, small pictures, slide show, paper and PDF all use this.
(() => {
  'use strict';

  const SVG = 'http://www.w3.org/2000/svg';
  const CHART_SCALE = 1.6;
  const content = window.BrightdeskSlideContent;
  const charts = window.BrightdeskSheetCharts;
  const library = window.BrightdeskShapeLibrary;
  const looks = window.BrightdeskSlideLooks;
  const isDark = colour => [1, 3, 5].reduce((sum, at, index) => sum + parseInt(colour.slice(at, at + 2), 16) * [0.299, 0.587, 0.114][index], 0) < 140;
  let readPicture = () => undefined;
  let lastLine = 0;

  const STYLES = `
.slide-content-box { box-sizing: border-box; width: 100%; height: 100%; margin: 0; line-height: 1.2; overflow: hidden; overflow-wrap: anywhere; white-space: pre-wrap; }
.slide-text-box { padding: 5px 10px; }
.slide-equation { display: grid; place-content: center; line-height: normal; white-space: normal; }
.slide-text-box.has-list { padding-left: 10px; }
.slide-table { width: 100%; height: 100%; border-collapse: collapse; table-layout: fixed; color: #1f1f24; line-height: 1.2; }
.slide-table td { box-sizing: border-box; padding: 4px 10px; border: 1px solid #fff; background: color-mix(in srgb, var(--table-accent) 9%, #fff); overflow: hidden; overflow-wrap: anywhere; text-align: left; vertical-align: middle; white-space: pre-wrap; }
.slide-table tr:nth-child(even) td { background: color-mix(in srgb, var(--table-accent) 20%, #fff); }
.slide-table.has-header tr:first-child td { color: #fff; background: var(--table-accent); font-weight: 700; }
.slide-table.is-dark { color: var(--table-ink); }
.slide-table.is-dark td { border-color: var(--table-line); background: var(--table-odd); }
.slide-table.is-dark tr:nth-child(even) td { background: var(--table-even); }
.slide-table.is-dark.has-header tr:first-child td { color: var(--table-head-ink); background: var(--table-head); }
.slide-content-box[contenteditable], .slide-table [contenteditable] { cursor: text; outline: 0; user-select: text; }
.slide-table [contenteditable]:focus { box-shadow: inset 0 0 0 2px #2b52c0; }
.slide-form-text.is-left { text-align: left; }
.slide-form-text { display: grid; align-content: center; padding: 5px 10px; text-align: center; }
.slide-chart { --chart-ink: currentColor; --chart-quiet: currentColor; --chart-grid: rgb(128 128 128 / .28); --chart-axis: rgb(128 128 128 / .7); --chart-surface: var(--slide-surface, #fff); }`;
  if (typeof CSSStyleSheet === 'function') {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }

  function svg(name, values = {}) {
    const element = document.createElementNS(SVG, name);
    for (const [key, value] of Object.entries(values)) element.setAttribute(key, String(value));
    return element;
  }
  function page(object, child) {
    const holder = svg('foreignObject', {
      x: 0,
      y: 0,
      width: object.width,
      height: object.height
    });
    holder.append(child);
    return holder;
  }
  function missing(object, words) {
    const place = svg('g');
    const text = svg('text', {
      x: object.width / 2,
      y: object.height / 2,
      fill: '#5c5c66',
      'font-size': 18,
      'text-anchor': 'middle'
    });
    text.textContent = words;
    place.append(
      svg('rect', {
        width: object.width,
        height: object.height,
        fill: '#e9e9ee'
      }),
      text
    );
    return place;
  }
  const image = (object, data) =>
    svg('image', {
      width: object.width,
      height: object.height,
      preserveAspectRatio: 'none',
      href: data
    });

  const DRAW = {
    form(object) {
      const { d, more, open } =
        object.type === 'drawn'
          ? { d: window.BrightdeskSlideOutlines.pathsOf(object.way, object.width, object.height), open: object.open }
          : library.pathsOf(object.form, object.width, object.height, object.strokeWidth);
      const seen = 1 - (object.clear || 0) / 100;
      const look = {
        stroke: object.strokeWidth ? object.stroke : 'none',
        'stroke-width': object.strokeWidth,
        'stroke-linejoin': 'round',
        'stroke-linecap': 'round',
        ...(open ? { 'stroke-opacity': seen } : {})
      };
      const place = svg('g');
      const fill = open || !object.fill ? 'none' : looks.paint(place, object);
      place.append(svg('path', { d, fill, 'fill-opacity': seen, 'fill-rule': 'evenodd', ...look }));
      if (more) place.append(svg('path', { d: more, fill: 'none', ...look }));
      const box = document.createElement('div');
      box.className = 'slide-content-box slide-form-text';
      box.textContent = object.text;
      Object.assign(box.style, {
        fontSize: `${(object.size * 4) / 3}px`,
        fontWeight: object.bold ? '700' : '400',
        fontStyle: object.italic ? 'italic' : 'normal',
        // Words without a colour of their own stay readable on the shape.
        color: object.colour || (object.fill ? (isDark(object.fill) ? '#FFFFFF' : '#1F1F24') : 'currentColor'),
        ...(object.font ? { fontFamily: `"${object.font}", Inter, sans-serif` } : {})
      });
      place.append(page(object, box));
      return place;
    },
    drawn: object => DRAW.form(object),
    diagram(object) {
      const place = svg('g');
      for (const part of window.BrightdeskSlideDiagrams.partsOf(object)) {
        const holder = svg('g', { transform: `translate(${part.x} ${part.y}) rotate(${part.rotation} ${part.width / 2} ${part.height / 2})` });
        const d =
          window.BrightdeskSlideDiagrams.wayOf(part)?.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => `${(x * part.width) / 100} ${(y * part.height) / 100}`) ||
          library.pathsOf(part.form, part.width, part.height).d;
        holder.append(
          svg('path', { d, fill: part.fill, 'fill-opacity': part.seeThrough || 1, stroke: part.stroke || 'none', 'stroke-width': part.strokeWidth })
        );
        if (part.text) {
          const box = document.createElement('div');
          box.className = `slide-content-box slide-form-text${part.align === 'left' ? ' is-left' : ''}`;
          box.textContent = part.text;
          Object.assign(box.style, {
            fontSize: `${(part.size * 4) / 3}px`,
            color: isDark(part.fill) ? '#FFFFFF' : '#1F1F24',
            paddingInline: `${part.inset + 8}px`,
            ...(part.isLow ? { alignContent: 'end' } : {})
          });
          holder.append(page(part, box));
        }
        place.append(holder);
      }
      return place;
    },
    picture(object) {
      const data = readPicture(object.picture);
      if (!data) return missing(object, 'This picture could not be found');
      if (!object.crop && !object.mask) return image(object, data);
      const { left, top, right, bottom } = object.crop || { left: 0, top: 0, right: 0, bottom: 0 };
      const [width, height] = [object.width / (1 - left - right), object.height / (1 - top - bottom)];
      const whole = image({ width, height }, data);
      whole.setAttribute('x', -left * width);
      whole.setAttribute('y', -top * height);
      // The inner drawing shows only what is inside its own edges.
      const inside = svg('svg', { width: object.width, height: object.height });
      // The outline starts at the corner of the inner drawing, not at the corner of the whole picture.
      const cut = svg('g');
      cut.append(whole);
      if (object.mask) cut.style.clipPath = `path(evenodd, "${library.pathsOf(object.mask, object.width, object.height).d}") view-box`;
      inside.append(cut);
      const place = svg('g');
      place.append(inside);
      return place;
    },
    video(object, { playing }) {
      const data = readPicture(object.video);
      const poster = object.poster && readPicture(object.poster);
      if (playing && data) {
        const player = document.createElement('video');
        Object.assign(player, {
          src: data,
          controls: true,
          autoplay: true,
          playsInline: true
        });
        window.BrightdeskMediaPart?.keep(player, object);
        if (poster) player.poster = poster;
        player.style.cssText = 'display:block;width:100%;height:100%;background:#000;object-fit:contain;pointer-events:auto';
        // A click on the video is for the video, not for the next slide.
        for (const name of ['click', 'pointerdown', 'keydown']) player.addEventListener(name, event => event.stopPropagation());
        return page(object, player);
      }
      const place = svg('g');
      place.append(
        poster
          ? image(object, poster)
          : svg('rect', {
              width: object.width,
              height: object.height,
              fill: '#1f1f24'
            })
      );
      const size = Math.min(object.width, object.height, 180) * 0.22;
      const [x, y] = [object.width / 2, object.height / 2];
      place.append(
        svg('circle', {
          cx: x,
          cy: y,
          r: size,
          fill: '#000',
          'fill-opacity': 0.6
        }),
        svg('path', {
          d: `M${x - size * 0.35} ${y - size * 0.5}L${x + size * 0.55} ${y}L${x - size * 0.35} ${y + size * 0.5}Z`,
          fill: '#fff'
        })
      );
      return place;
    },
    camera(object, { playing }) {
      const place = svg('g');
      const outline = library.pathsOf(object.mask, object.width, object.height).d;
      if (playing) {
        // A video made from the slides has no camera.
        if (!window.BrightdeskSlideCamera) return place;
        const player = document.createElement('video');
        Object.assign(player, { autoplay: true, muted: true, playsInline: true });
        player.setAttribute('aria-label', 'Camera');
        player.style.cssText = `display:block;width:100%;height:100%;object-fit:cover${object.mirror ? ';transform:scaleX(-1)' : ''}`;
        window.BrightdeskSlideCamera.show(player);
        // The box around the picture is cut out, not the picture itself: that left a thin line beside it.
        const box = document.createElement('div');
        box.style.cssText = `width:100%;height:100%;overflow:hidden;background:#2a2a33;clip-path:path(evenodd, "${outline}")`;
        box.append(player);
        return page(object, box);
      }
      const size = Math.min(object.width, object.height) * 0.4;
      const drawing = svg('g', { transform: `translate(${(object.width - size) / 2} ${(object.height - size) / 2}) scale(${size / 24})` });
      drawing.append(
        svg('path', {
          d: 'M4 6.500h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM16 10.500l6-3v9l-6-3z',
          fill: 'none',
          stroke: '#fff',
          'stroke-width': 1.4,
          'stroke-linejoin': 'round'
        })
      );
      place.append(svg('path', { d: outline, fill: '#4a4a57', 'fill-rule': 'evenodd' }), drawing);
      return place;
    },
    sound(object) {
      const size = Math.min(object.width, object.height);
      const place = svg('g', { transform: `translate(${(object.width - size) / 2} ${(object.height - size) / 2}) scale(${size / 24})` });
      place.append(
        svg('circle', { cx: 12, cy: 12, r: 11.5, fill: '#B24A00' }),
        svg('path', { d: 'M6 10v4h2.700L12.500 17V7L8.700 10z', fill: '#fff' }),
        svg('path', {
          d: 'M14.800 9.500a3.500 3.500 0 0 1 0 5M16.700 7.500a6.400 6.400 0 0 1 0 9',
          fill: 'none',
          stroke: '#fff',
          'stroke-width': 1.3,
          'stroke-linecap': 'round'
        })
      );
      return place;
    },
    text(object) {
      const box = document.createElement('div');
      window.BrightdeskSlideTextStyle.paint(box, object, object.text, object.runs);
      box.className = `slide-content-box slide-text-box${object.list ? ' has-list' : ''}`;
      box.style.fontSize = `${(object.size * 4) / 3}px`;
      box.style.background = object.fill || 'none';
      return page(object, box);
    },
    wordart(object) {
      const place = svg('g');
      const pixels = (object.size * 4) / 3;
      const fill = object.fill || object.gradient ? looks.paint(place, object) : 'none';
      const letters = {
        fill,
        'fill-opacity': 1 - (object.clear || 0) / 100,
        stroke: object.strokeWidth ? object.stroke : 'none',
        'stroke-width': object.strokeWidth,
        'stroke-linejoin': 'round',
        'paint-order': 'stroke',
        'font-size': pixels,
        'font-weight': object.bold ? 700 : 400,
        'font-style': object.italic ? 'italic' : 'normal',
        'text-anchor': 'middle'
      };
      const line = window.BrightdeskSlideWordArt.lineOf(object.bend, object.width, object.height, object.size);
      const text = svg('text', letters);
      // Without a font of its own, WordArt has the font of its slide.
      if (object.font) text.style.fontFamily = `"${object.font}", Inter, sans-serif`;
      if (line) {
        lastLine += 1;
        const holder = svg('defs');
        holder.append(svg('path', { id: `slide-word-line-${lastLine}`, d: line }));
        const along = svg('textPath', { href: `#slide-word-line-${lastLine}`, startOffset: '50%' });
        along.textContent = object.text.replace(/\s*\n\s*/g, ' ');
        text.append(along);
        place.append(holder, text);
        return place;
      }
      const lines = object.text.split('\n');
      const high = pixels * 1.15;
      lines.forEach((words, index) => {
        const part = svg('tspan', { x: object.width / 2, y: object.height / 2 + pixels * 0.35 + (index - (lines.length - 1) / 2) * high });
        part.textContent = words;
        text.append(part);
      });
      place.append(text);
      return place;
    },
    equation(object) {
      const box = document.createElement('div');
      box.className = 'slide-content-box slide-equation';
      // The words were read and made safe when the equation was read.
      box.innerHTML = window.BrightdeskEquations.toMathml(object.words);
      Object.assign(box.style, { fontSize: `${(object.size * 4) / 3}px`, ...(object.colour ? { color: object.colour } : {}) });
      return page(object, box);
    },
    table(object) {
      const table = document.createElement('table');
      table.className = `slide-table${object.header ? ' has-header' : ''}`;
      table.style.setProperty('--table-accent', object.accent);
      // A dark table (in a dark presentation) has dark cells with light words. A light one looks as it always has.
      if (object.tone === 'dark') {
        const colours = content.tableColours(object);
        table.classList.add('is-dark');
        for (const [name, colour] of Object.entries({ head: colours.header, 'head-ink': colours.headerInk, odd: colours.odd, even: colours.even, ink: colours.ink, line: colours.line }))
          table.style.setProperty(`--table-${name}`, colour);
      }
      table.style.fontSize = `${(object.size * 4) / 3}px`;
      for (const row of object.cells) {
        const line = table.insertRow();
        for (const words of row) line.insertCell().textContent = words;
      }
      return page(object, table);
    },
    chart(object) {
      const size = {
        width: object.width / CHART_SCALE,
        height: object.height / CHART_SCALE
      };
      const markup = charts.draw({ type: object.kind, title: object.title }, content.chartData(object), size);
      const drawing = document.importNode(new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement, true);
      drawing.setAttribute('width', object.width);
      drawing.setAttribute('height', object.height);
      drawing.setAttribute('class', 'slide-chart');
      return drawing;
    }
  };

  window.BrightdeskSlideContentView = Object.freeze({
    draw(object, choices = {}) {
      const made = DRAW[object.type](object, choices);
      const filter = looks.filterOf(object);
      if (!filter) return made;
      const place = svg('g');
      place.style.filter = filter;
      place.append(made);
      return place;
    },
    // The editor reads pictures from this computer, and the slide show from what it was given.
    readPicturesFrom(read) {
      readPicture = read;
    }
  });
})();

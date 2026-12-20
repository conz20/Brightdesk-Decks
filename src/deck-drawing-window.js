// Drawing by hand, merging shapes, gradients and effects, the selection pane, smart guides and the painters.
/* global state, activeDoc, persist, renderSlides, renderToolbar, selectedSlideObject, selectedSlideObjects, selectSlideShape, groupSelectedSlideObjects, ungroupSelectedSlideObjects, slideObjectsService */
(() => {
  'use strict';

  const outlines = window.BrightdeskSlideOutlines;
  const looks = window.BrightdeskSlideLooks;
  const painters = window.BrightdeskSlidePainters;
  const GUIDES_KEY = 'brightdesk-decks-guides';
  const PENS_KEY = 'brightdesk-decks-pens';
  const SVG = 'http://www.w3.org/2000/svg';
  const frame = () => window.BrightdeskFrame;
  const say = words => frame().showMessage(words);
  const slideNow = () => activeDoc().slides[activeDoc().current];
  const keep = words => {
    persist();
    renderSlides();
    renderToolbar();
    if (words) say(words);
  };
  const choose = ids => {
    state.selectedSlideObjectIds = ids;
    state.selectedSlideObjectId = ids.at(-1) || null;
    state.selectedSlideObjectSlideId = slideNow().id;
  };
  const attempt = work => {
    try {
      work();
      return true;
    } catch (error) {
      say(error.message);
      return false;
    }
  };

  const STYLES = `
html.bd-slides .deck-pen-layer { position: absolute; inset: 0; z-index: 7; width: 100%; height: 100%; cursor: crosshair; touch-action: none; }
html.bd-slides .deck-pen-layer.is-eraser { cursor: cell; }
html.bd-slides .slide-stage.is-painting :is(.slide-shape-path, .slide-shape-connector) { cursor: copy; }
html.bd-slides .deck-layer { display: flex; align-items: center; gap: 2px; padding: 3px 4px; background: var(--bd-field); border: 1px solid var(--bd-rule); border-radius: 5px; }
html.bd-slides .deck-layer.is-current { border-color: var(--bd-accent2); box-shadow: inset 3px 0 0 var(--bd-accent2); }
html.bd-slides .deck-layer.is-target { border-style: dashed; border-color: var(--bd-accent2); }
html.bd-slides .deck-comments .deck-layer button { display: grid; flex: none; place-items: center; width: 28px; min-height: 28px; padding: 0; background: none; border: 0; }
html.bd-slides .deck-comments .deck-layer .deck-layer-name { flex: 1; justify-items: start; width: auto; min-width: 0; overflow: hidden; text-align: left; text-overflow: ellipsis; white-space: nowrap; }
html.bd-slides .deck-comments .deck-layer button[aria-pressed="false"] { opacity: .4; }
html.bd-slides .deck-comments .deck-layer button:is(:hover, :focus-visible) { background: var(--bd-tint); opacity: 1; }`;
  if (typeof CSSStyleSheet === 'function') {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }

  /* ---------- pens ---------- */
  const PENS = [
    {
      id: 'pen',
      caption: 'Pen',
      icon: 'draw',
      colour: '#1F1F24',
      width: 3,
      clear: 0
    },
    {
      id: 'pencil',
      caption: 'Thin pen',
      icon: 'draftView',
      colour: '#2B52C0',
      width: 1.5,
      clear: 0
    },
    {
      id: 'marker',
      caption: 'Marker',
      icon: 'marker',
      colour: '#B3261E',
      width: 8,
      clear: 0
    },
    {
      id: 'highlighter',
      caption: 'Highlighter',
      icon: 'highlighter',
      colour: '#FFD400',
      width: 22,
      clear: 50
    }
  ];
  const INKS = [
    ['Black', '#1F1F24'],
    ['Grey', '#5C5C66'],
    ['White', '#FFFFFF'],
    ['Red', '#B3261E'],
    ['Amber', '#B24A00'],
    ['Yellow', '#FFD400'],
    ['Green', '#1F7A4D'],
    ['Light green', '#7BE495'],
    ['Teal', '#0A665E'],
    ['Blue', '#2B52C0'],
    ['Light blue', '#7CC7FF'],
    ['Violet', '#7C50C0'],
    ['Pink', '#F48FB1']
  ];
  let mode = null;
  let isShaping = false;
  let last = { id: null, pen: null, time: 0 };
  const penNow = () => {
    const pen = PENS.find(({ id }) => id === mode);
    let own = {};
    try {
      own = JSON.parse(localStorage.getItem(PENS_KEY) || '{}')[mode] || {};
    } catch {
      /* Pens that cannot be read start as they came. */
    }
    return pen && { ...pen, ...own };
  };
  function changePen(changes) {
    let all = {};
    try {
      all = JSON.parse(localStorage.getItem(PENS_KEY) || '{}');
    } catch {
      /* The other pens start as they came. */
    }
    localStorage.setItem(PENS_KEY, JSON.stringify({ ...all, [mode]: { ...all[mode], ...changes } }));
    renderToolbar();
  }
  function setMode(next) {
    mode = mode === next ? null : next;
    last = { id: null, pen: null, time: 0 };
    if (mode) choose([]);
    renderSlides();
    renderToolbar();
  }
  function addStroke(points) {
    const { id, colour, width, clear } = penNow();
    const slide = slideNow();
    const pen = [id, colour, width, clear].join();
    attempt(() => {
      const made = outlines.drawStroke(points, { close: isShaping });
      const before = slide.objects.at(-1);
      const isNext = made.open && before?.id === last.id && last.pen === pen && Date.now() - last.time < 1500 && !before.locked;
      if (isNext) slideObjectsService.updateSlideObject(slide, before.id, outlines.joinStrokes(before, made));
      else {
        const item = slideObjectsService.createSlideObject(slide, 'drawn', {
          ...made,
          fill: made.open ? null : colour,
          stroke: colour,
          strokeWidth: width,
          ...(clear ? { clear } : {}),
          label: made.open ? 'Drawing' : 'Drawn shape'
        });
        last.id = item.id;
      }
      last = { id: last.id, pen, time: Date.now() };
      persist();
      renderSlides();
    });
  }
  // A clear sheet over the slide takes the pen while a pen is chosen.
  function holdPen(stage) {
    stage.classList.toggle('is-painting', Boolean(painting));
    if (!mode) return;
    if (state.ribbonTab !== 'draw') {
      mode = null;
      return;
    }
    const sheet = document.createElementNS(SVG, 'svg');
    sheet.setAttribute('viewBox', '0 0 1280 720');
    sheet.setAttribute('preserveAspectRatio', 'none');
    sheet.setAttribute('class', `deck-pen-layer${mode === 'eraser' ? ' is-eraser' : ''}`);
    sheet.setAttribute('aria-label', mode === 'eraser' ? 'Rub out drawings' : 'Draw on the slide');
    let points = null;
    let line = null;
    let isErased = false;
    const placeOf = event => {
      const box = sheet.getBoundingClientRect();
      return [((event.clientX - box.left) / box.width) * 1280, ((event.clientY - box.top) / box.height) * 720];
    };
    let rubbed = null;
    // The eraser takes everything on its way, also when the mouse is quick.
    const erase = place => {
      const from = rubbed || place;
      rubbed = place;
      const steps = Math.max(1, Math.ceil(Math.hypot(place[0] - from[0], place[1] - from[1]) / 8));
      for (let step = 1; step <= steps; step += 1) rubAt(from.map((value, axis) => value + ((place[axis] - value) * step) / steps));
    };
    const rubAt = place => {
      const slide = slideNow();
      for (const item of slide.objects.filter(one => one.type === 'drawn' && one.open && !one.locked && !one.hidden)) {
        const left = outlines.eraseStrokes(item, place, 8 + item.strokeWidth / 2);
        if (left === item) continue;
        isErased = true;
        if (left) slideObjectsService.updateSlideObject(slide, item.id, left);
        else slideObjectsService.deleteSlideObject(slide, item.id);
        stage.querySelector(`[data-shape-id="${item.id}"]`)?.setAttribute('opacity', '.25');
      }
    };
    sheet.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      sheet.setPointerCapture(event.pointerId);
      points = [placeOf(event)];
      if (mode === 'eraser') {
        erase(points[0]);
        return;
      }
      const { colour, width, clear } = penNow();
      line = document.createElementNS(SVG, 'polyline');
      for (const [name, value] of Object.entries({
        fill: 'none',
        stroke: colour,
        'stroke-width': width,
        'stroke-opacity': 1 - clear / 100,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round'
      }))
        line.setAttribute(name, String(value));
      sheet.append(line);
    });
    sheet.addEventListener('pointermove', event => {
      if (!points) return;
      const steps = event.getCoalescedEvents?.() || [];
      for (const step of steps.length ? steps : [event]) {
        const place = placeOf(step);
        if (mode === 'eraser') erase(place);
        else points.push(place);
      }
      line?.setAttribute('points', points.map(place => place.join()).join(' '));
    });
    const stop = () => {
      const drawn = points;
      points = null;
      rubbed = null;
      if (!drawn) return;
      if (mode !== 'eraser') addStroke(drawn);
      else if (isErased) keep();
    };
    sheet.addEventListener('pointerup', stop);
    sheet.addEventListener('pointercancel', stop);
    stage.append(sheet);
  }

  const widths = [1, 1.5, 2, 3, 5, 8, 12, 18, 22];
  function drawTab(toolbar) {
    const { group, large, stack, tool, menu } = frame();
    const tools = group(toolbar, 'Tools');
    large(tools, 'select', 'Choose', () => setMode(null), {
      pressed: !mode,
      hint: 'Choose and move things again (Esc)'
    });
    large(tools, 'eraser', 'Eraser', () => setMode('eraser'), {
      pressed: mode === 'eraser',
      hint: 'Rub out drawn lines'
    });
    const pens = group(toolbar, 'Pens');
    PENS.forEach(({ id, caption, icon }) => large(pens, icon, caption, () => setMode(id), { pressed: mode === id }));
    const look = stack(group(toolbar, 'This pen'));
    const pen = penNow();
    const hint = pen ? undefined : { hint: 'Choose a pen first' };
    tool(look, {
      icon: 'palette',
      caption: 'Ink colour',
      size: 'small',
      menu: true,
      disabled: !pen,
      ...hint,
      action: button =>
        menu(
          button,
          'Ink colour',
          INKS.map(([caption, colour]) => ({
            caption,
            swatch: colour,
            current: pen.colour === colour,
            pick: () => changePen({ colour })
          }))
        )
    });
    tool(look, {
      icon: 'lineSpacing',
      caption: 'Thickness',
      size: 'small',
      menu: true,
      disabled: !pen,
      ...hint,
      action: button =>
        menu(
          button,
          'Thickness',
          widths.map(width => ({
            caption: String(width),
            current: pen.width === width,
            pick: () => changePen({ width })
          }))
        )
    });
    tool(look, {
      icon: 'check',
      caption: 'Closed lines become shapes',
      size: 'small',
      pressed: isShaping,
      hint: 'A line that ends where it began is filled, and can be merged with other shapes',
      action: () => {
        isShaping = !isShaping;
        renderToolbar();
      }
    });
    const more = group(toolbar, 'Shapes');
    addMerge(more);
  }

  /* ---------- merging ---------- */
  function mergeChosen(how) {
    const slide = slideNow();
    // In the order they were chosen, because the first one decides the look and what is cut.
    const items = state.selectedSlideObjectIds.map(id => slide.objects.find(item => item.id === id)).filter(Boolean);
    attempt(() => {
      if (items.some(item => item.locked)) throw new Error('One of these is locked. Unlock it first.');
      const made = outlines.merge(items, how);
      const [first] = items;
      const at = Math.min(...items.map(item => slide.objects.indexOf(item)));
      const words = items.map(item => item.text).find(text => text?.trim()) || '';
      const look = painters.lookFor(
        painters.copyLook(
          first.type === 'text'
            ? {
                ...first,
                stroke: '#39366E',
                strokeWidth: 0,
                fill: first.fill || '#F4C25D'
              }
            : first
        ),
        {
          type: 'drawn'
        }
      );
      const before = [...slide.objects];
      for (const item of items) slideObjectsService.deleteSlideObject(slide, item.id);
      try {
        const ids = made.map(
          (place, index) =>
            slideObjectsService.createSlideObject(slide, 'drawn', {
              fill: '#F4C25D',
              ...Object.fromEntries(Object.entries(look).filter(([, value]) => value !== undefined)),
              ...place,
              open: false,
              text: index ? '' : words,
              label: 'Merged shape'
            }).id
        );
        const own = slide.objects.splice(slide.objects.length - ids.length, ids.length);
        slide.objects.splice(at, 0, ...own);
        choose(ids);
      } catch (error) {
        slide.objects = before;
        throw error;
      }
      keep();
    });
  }
  function addMerge(place) {
    const chosen = selectedSlideObjects();
    frame().large(
      place,
      'merge',
      'Merge shapes',
      button =>
        frame().menu(
          button,
          'Merge shapes',
          outlines.MERGES.map(([how, caption, about]) => ({
            caption: `${caption}: ${about.toLowerCase()}`,
            pick: () => mergeChosen(how)
          }))
        ),
      {
        menu: true,
        disabled: chosen.length < 2,
        hint: chosen.length < 2 ? 'Hold Shift and click to choose two or more shapes first' : 'Make one shape of several'
      }
    );
  }

  /* ---------- gradients and effects ---------- */
  const set = changes => {
    const slide = slideNow();
    const isDone = attempt(() => {
      for (const item of selectedSlideObjects()) slideObjectsService.updateSlideObject(slide, item.id, changes(item));
    });
    if (isDone) keep();
  };
  const FILLED = ['form', 'drawn', 'rectangle', 'ellipse', 'polygon', 'star'];
  const isFilled = item => FILLED.includes(item.type) && !item.open;
  const cssOf = ({ kind, angle, stops }) =>
    `${kind === 'round' ? 'radial-gradient(circle' : `linear-gradient(${angle + 90}deg`}, ${stops.map(([at, colour]) => `${colour} ${at}%`).join(', ')})`;
  const isSame = (one, two) => JSON.stringify(one) === JSON.stringify(two);
  function gradientMenu(button) {
    const item = selectedSlideObject();
    const take = gradient => set(one => (isFilled(one) ? { gradient, ...(gradient ? { fill: gradient.stops[0][1] } : {}) } : {}));
    frame().menu(button, 'Gradient', [
      {
        caption: 'No gradient',
        swatch: '',
        current: !item.gradient,
        pick: () => take(undefined)
      },
      ...[...looks.gradientsOf(item.gradient ? item.gradient.stops.at(-1)[1] : item.fill || '#F4C25D'), ...looks.PRESET_GRADIENTS].map(
        ([caption, gradient]) => ({
          caption,
          swatch: cssOf(gradient),
          current: isSame(gradient, item.gradient),
          pick: () => take(gradient)
        })
      ),
      { caption: 'My own colours…', pick: () => gradientDialog(item, take) }
    ]);
  }
  function gradientDialog(item, take) {
    const { make, dialog } = frame();
    const now = item.gradient || looks.gradientsOf(item.fill || '#F4C25D')[0][1];
    const pick = (caption, value) => {
      const field = make('input', {
        type: 'color',
        value: value.toLowerCase()
      });
      return { field, label: make('label', {}, [caption, field]) };
    };
    const from = pick('First colour', now.stops[0][1]);
    const to = pick('Last colour', now.stops.at(-1)[1]);
    const kind = make(
      'select',
      {},
      [
        ['linear', 'In a straight line'],
        ['round', 'From the middle out']
      ].map(([value, text]) => make('option', { value, text }))
    );
    kind.value = now.kind;
    const angle = make('input', {
      type: 'number',
      min: 0,
      max: 360,
      value: now.angle
    });
    dialog({
      title: 'Gradient',
      content: [from.label, to.label, make('label', {}, ['Direction', kind]), make('label', {}, ['Angle, from 0 to 360', angle])],
      action: 'Use',
      onAction: () => {
        take({
          kind: kind.value,
          angle: kind.value === 'round' ? 0 : Math.max(0, Math.min(360, Number(angle.value) || 0)),
          stops: [
            [0, from.field.value.toUpperCase()],
            [100, to.field.value.toUpperCase()]
          ]
        });
      }
    });
  }
  function clearMenu(button) {
    const item = selectedSlideObject();
    frame().menu(
      button,
      'See-through',
      [0, 10, 25, 40, 50, 60, 75, 90].map(clear => ({
        caption: clear ? `${clear} %` : 'Not see-through',
        current: (item.clear || 0) === clear,
        pick: () => set(one => (FILLED.includes(one.type) ? { clear: clear || undefined } : {}))
      }))
    );
  }
  function shadowMenu(button) {
    const item = selectedSlideObject();
    const take = shadow => set(one => (one.type === 'connector' ? {} : { shadow }));
    frame().menu(button, 'Shadow', [
      {
        caption: 'No shadow',
        current: !item.shadow,
        pick: () => take(undefined)
      },
      ...looks.SHADOWS.map(([caption, shadow]) => ({
        caption,
        current: isSame(shadow, item.shadow),
        pick: () => take(shadow)
      }))
    ]);
  }
  function glowMenu(button) {
    const item = selectedSlideObject();
    const take = glow => set(one => (one.type === 'connector' ? {} : { glow }));
    const colours = INKS.filter(([name]) => ['Yellow', 'Amber', 'Green', 'Blue', 'Violet', 'Pink'].includes(name));
    frame().menu(button, 'Glow', [
      { caption: 'No glow', current: !item.glow, pick: () => take(undefined) },
      ...colours.flatMap(([name, colour]) =>
        looks.GLOWS.map(([size, width]) => {
          const glow = { colour, strength: 45, size: width };
          return {
            caption: `${name}, ${size.toLowerCase()}`,
            swatch: colour,
            current: isSame(glow, item.glow),
            pick: () => take(glow)
          };
        })
      )
    ]);
  }
  function addLooks(toolbar) {
    const item = selectedSlideObject();
    if (!item || item.type === 'connector' || item.type === 'sound') return;
    const { group, stack, tool } = frame();
    const place = group(toolbar, 'Effects');
    if (FILLED.includes(item.type)) {
      const paints = stack(place);
      if (isFilled(item))
        tool(paints, {
          icon: 'gradient',
          caption: 'Gradient',
          size: 'small',
          menu: true,
          action: gradientMenu
        });
      tool(paints, {
        icon: 'seeThrough',
        caption: 'See-through',
        size: 'small',
        menu: true,
        action: clearMenu
      });
    }
    const effects = stack(place);
    tool(effects, {
      icon: 'shadow',
      caption: 'Shadow',
      size: 'small',
      menu: true,
      action: shadowMenu
    });
    tool(effects, {
      icon: 'emphasis',
      caption: 'Glow',
      size: 'small',
      menu: true,
      action: glowMenu
    });
  }

  /* ---------- the painters ---------- */
  let painting = null;
  let pressedAt = 0;
  function stopPainting() {
    if (!painting) return;
    painting = null;
    renderSlides();
    renderToolbar();
  }
  // One press paints once. A second press right away keeps the brush until Esc.
  function startPainting(kind) {
    const now = performance.now();
    if (painting?.kind === kind) {
      if (now - pressedAt < 600) {
        painting.isKept = true;
        say('Click everything that should look the same. Press Esc when you are done');
        renderToolbar();
      } else stopPainting();
      return;
    }
    pressedAt = now;
    const item = selectedSlideObject();
    attempt(() => {
      if (!item) throw new Error('Choose what to copy from first.');
      painting = {
        kind,
        from: item.id,
        isKept: false,
        data: kind === 'look' ? painters.copyLook(item) : painters.copyEffects(slideNow(), item)
      };
      say(kind === 'look' ? 'Now click the thing that should look the same' : 'Now click the thing that should get the same effects');
      renderSlides();
      renderToolbar();
    });
  }
  // Answers whether the click was for the brush.
  function paintOn(id) {
    if (!painting) return false;
    const { kind, data, from, isKept } = painting;
    if (id === from) return false;
    const slide = slideNow();
    const item = slide.objects.find(one => one.id === id);
    if (!item) return false;
    attempt(() => {
      if (kind === 'look') slideObjectsService.updateSlideObject(slide, id, painters.lookFor(data, item));
      else painters.paintEffects(slide, data, id);
      if (!isKept) painting = null;
      choose([id]);
      keep();
    });
    return true;
  }
  const addPainter = (place, kind) =>
    frame().large(place, 'painter', kind === 'look' ? 'Format Painter' : 'Animation Painter', () => startPainting(kind), {
      pressed: painting?.kind === kind,
      disabled: !selectedSlideObject() && painting?.kind !== kind,
      hint: `${kind === 'look' ? 'Copy colours, lines, text looks and effects to another thing' : 'Copy the effects of this to another thing'}. Press twice to paint several`
    });

  /* ---------- locks, order and the selection pane ---------- */
  let isPaneOpen = false;
  const nameOf = item => item.label || item.text || { form: 'Shape', connector: 'Line' }[item.type] || item.type;
  function toggle(ids, field) {
    const slide = slideNow();
    const items = slide.objects.filter(item => ids.includes(item.id));
    const value = items.every(item => item[field]) ? undefined : true;
    attempt(() =>
      items.forEach(item =>
        slideObjectsService.updateSlideObject(slide, item.id, {
          [field]: value
        })
      )
    );
    keep();
  }
  function moveChosen(direction) {
    const item = selectedSlideObject();
    if (!item) return;
    attempt(() => slideObjectsService.moveSlideObject(slideNow(), item.id, direction));
    keep();
  }
  function drawPane() {
    if (!isPaneOpen) return null;
    const { make, icon, ask } = frame();
    const slide = slideNow();
    const button = (drawing, caption, action, pressed) => {
      const made = make('button', { type: 'button', title: caption }, [icon(drawing, 16)]);
      made.setAttribute('aria-label', caption);
      if (pressed !== undefined) made.setAttribute('aria-pressed', String(pressed));
      made.addEventListener('click', event => {
        event.stopPropagation();
        action();
      });
      return made;
    };
    const pane = make('aside', { className: 'deck-comments' }, [make('header', {}, ['Selection', button('close', 'Close the selection pane', togglePane)])]);
    pane.setAttribute('aria-label', 'Selection pane');
    const all = (caption, hidden) => {
      const made = make('button', {
        type: 'button',
        text: caption,
        disabled: !slide.objects.length
      });
      made.addEventListener('click', () => {
        slide.objects.forEach(item => {
          if (hidden) item.hidden = true;
          else delete item.hidden;
        });
        keep();
      });
      return made;
    };
    pane.append(make('div', { className: 'deck-comment-buttons' }, [all('Show all', false), all('Hide all', true)]));
    if (!slide.objects.length)
      pane.append(
        make('p', {
          className: 'is-quiet',
          text: 'This slide has only its title and text.'
        })
      );
    // What lies on top comes first.
    [...slide.objects].reverse().forEach(item => {
      const title = nameOf(item);
      const name = make('button', {
        type: 'button',
        className: 'deck-layer-name',
        text: title.split('\n')[0].slice(0, 80),
        title: 'Press twice to change the name'
      });
      name.addEventListener('click', event => {
        if (event.detail === 2) return;
        selectSlideShape(item.id, event);
        renderToolbar();
      });
      const rename = async () => {
        const words = await ask('Name of this, also read out to people who cannot see it', item.label || '', { action: 'Save' });
        if (words === null || !words.trim()) return;
        attempt(() =>
          slideObjectsService.updateSlideObject(slide, item.id, {
            label: words.trim().slice(0, 120)
          })
        );
        keep();
      };
      name.addEventListener('dblclick', () => void rename());
      name.addEventListener('keydown', event => {
        if (event.key === 'F2') void rename();
      });
      const row = make('div', { className: 'deck-layer', draggable: true }, [
        name,
        button(item.locked ? 'lock' : 'unlock', `${item.locked ? 'Unlock' : 'Lock'} ${title}`, () => toggle([item.id], 'locked'), Boolean(item.locked)),
        button('eye', `${item.hidden ? 'Show' : 'Hide'} ${title}`, () => toggle([item.id], 'hidden'), !item.hidden)
      ]);
      row.classList.toggle('is-current', state.selectedSlideObjectIds.includes(item.id));
      row.addEventListener('dragstart', event => {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('application/x-brightdesk-layer', item.id);
      });
      row.addEventListener('dragover', event => {
        if (!event.dataTransfer.types.includes('application/x-brightdesk-layer')) return;
        event.preventDefault();
        row.classList.add('is-target');
      });
      row.addEventListener('dragleave', () => row.classList.remove('is-target'));
      row.addEventListener('drop', event => {
        event.preventDefault();
        const from = slide.objects.findIndex(one => one.id === event.dataTransfer.getData('application/x-brightdesk-layer'));
        const to = slide.objects.indexOf(item);
        if (from < 0 || from === to) return;
        slide.objects.splice(to, 0, ...slide.objects.splice(from, 1));
        keep();
      });
      pane.append(row);
    });
    const order = selectedSlideObject();
    if (order)
      pane.append(
        make(
          'div',
          { className: 'deck-comment-buttons' },
          [
            ['front', 'To the front'],
            ['forward', 'Up'],
            ['backward', 'Down'],
            ['back', 'To the back']
          ].map(([direction, caption]) => {
            const made = make('button', { type: 'button', text: caption });
            made.addEventListener('click', () => moveChosen(direction));
            return made;
          })
        )
      );
    pane.addEventListener('keydown', event => {
      if (!(event.ctrlKey || event.metaKey) && event.key !== 'Escape') event.stopPropagation();
    });
    return pane;
  }
  function togglePane() {
    isPaneOpen = !isPaneOpen;
    renderSlides();
    renderToolbar();
  }
  const ORDERS = [
    ['forward', 'forward', 'Bring forward'],
    ['front', 'forward', 'Bring to front'],
    ['backward', 'backward', 'Send backward'],
    ['back', 'backward', 'Send to back']
  ];
  // On the Home tab, one button with everything about order.
  function addArrangeMenu(place) {
    const item = selectedSlideObject();
    const chosen = selectedSlideObjects();
    frame().large(
      place,
      'forward',
      'Arrange',
      button =>
        frame().menu(button, 'Arrange', [
          ...(item ? ORDERS.map(([direction, , caption]) => ({ caption, pick: () => moveChosen(direction) })) : []),
          ...(chosen.length > 1 ? [{ caption: 'Group', pick: groupSelectedSlideObjects }] : []),
          ...(chosen.some(one => one.groupId) ? [{ caption: 'Ungroup', pick: ungroupSelectedSlideObjects }] : []),
          ...(item ? [{ caption: item.locked ? 'Unlock' : 'Lock', pick: () => toggle(state.selectedSlideObjectIds, 'locked') }] : []),
          { caption: isPaneOpen ? 'Close the selection pane' : 'Selection pane', pick: togglePane }
        ]),
      { menu: true }
    );
  }
  function addArrangeTools(place) {
    const { stack, tool } = frame();
    const [up, down] = [stack(place), stack(place)];
    ORDERS.forEach(([direction, icon, caption]) => tool(icon === 'forward' ? up : down, { icon, caption, size: 'small', action: () => moveChosen(direction) }));
    const chosen = selectedSlideObjects();
    tool(up, {
      icon: 'groupItems',
      caption: 'Group',
      size: 'small',
      disabled: chosen.length < 2,
      hint: 'Hold Shift and click to choose more than one thing',
      action: groupSelectedSlideObjects
    });
    tool(down, { icon: 'groupItems', caption: 'Ungroup', size: 'small', disabled: !chosen.some(item => item.groupId), action: ungroupSelectedSlideObjects });
    const more = stack(place);
    const isLocked = chosen.length > 0 && chosen.every(item => item.locked);
    tool(more, {
      icon: isLocked ? 'unlock' : 'lock',
      caption: isLocked ? 'Unlock' : 'Lock',
      size: 'small',
      disabled: !chosen.length,
      hint: 'Keep it where it is, so it cannot be moved or deleted by accident',
      action: () =>
        toggle(
          chosen.map(item => item.id),
          'locked'
        )
    });
    tool(more, {
      icon: 'listPanel',
      caption: 'Selection pane',
      size: 'small',
      pressed: isPaneOpen,
      action: togglePane
    });
  }

  /* ---------- smart guides ---------- */
  const usesGuides = () => localStorage.getItem(GUIDES_KEY) !== 'off';
  function toggleGuides() {
    localStorage.setItem(GUIDES_KEY, usesGuides() ? 'off' : 'on');
    keepView(usesGuides() ? 'Things snap to each other now. Hold Alt to move freely' : 'Things move freely now');
  }
  function keepView(words) {
    renderSlides();
    renderToolbar();
    say(words);
  }

  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    if (mode) setMode(null);
    stopPainting();
  });

  window.BrightdeskDeckDrawing = Object.freeze({
    drawTab,
    holdPen,
    addMerge,
    addLooks,
    addPainter,
    startPainting,
    paintOn,
    drawPane,
    togglePane,
    moveChosen,
    addArrangeTools,
    addArrangeMenu,
    usesGuides,
    toggleGuides
  });
})();

// The Transitions and Animations tabs, and the slide master.
/* global state, activeDoc, persist, renderSlides, renderToolbar, selectedSlideObject */
(() => {
  'use strict';

  const motion = window.BrightdeskSlideMotion;
  const view = window.BrightdeskSlideMotionView;
  const frame = () => window.BrightdeskFrame;
  const deck = () => activeDoc();
  const slideNow = () => deck().slides[deck().current];
  const SVG = 'http://www.w3.org/2000/svg';
  const keep = words => {
    persist();
    renderSlides();
    renderToolbar();
    if (words) frame().showMessage(words);
  };

  // Small drawings of each change, made for Brightdesk.
  const ICONS = {
    none: 'slideLayout',
    morph: 'groupItems',
    fade: 'light',
    push: 'forward',
    wipe: 'fillRight',
    split: 'columnAdd',
    cover: 'duplicate',
    uncover: 'backward',
    zoom: 'zoomIn',
    appear: 'star',
    fly: 'up'
  };

  /* ---------- transitions ---------- */
  async function previewTransition() {
    const slide = slideNow();
    const before = deck().slides[deck().current - 1];
    const stage = document.querySelector('.deck-canvas .slide-stage');
    if (!slide.transition || !stage) return;
    // The slide before is shown for a moment, and then changes to this one.
    const pages = window.BrightdeskProductWindow.printedSlides([before || { ...slide, title: '', body: '', objects: [] }, slide]);
    const box = frame().make('div', { className: 'deck-preview' });
    const [from, to] = pages;
    Object.assign(box.style, {
      left: `${stage.offsetLeft}px`,
      top: `${stage.offsetTop}px`,
      width: `${stage.offsetWidth}px`,
      height: `${stage.offsetHeight}px`
    });
    box.append(from);
    stage.after(box);
    await new Promise(resolve => setTimeout(resolve, 350));
    const keyed = item => ({ ...item, key: item.id });
    await view.change(
      from,
      slide.transition,
      () => {
        from.replaceChildren(...to.childNodes);
        from.style.cssText = to.style.cssText;
      },
      {
        before: (before?.objects || []).map(keyed),
        after: slide.objects.map(keyed)
      }
    );
    await new Promise(resolve => setTimeout(resolve, 250));
    box.remove();
  }
  function chooseTransition(kind) {
    const slide = slideNow();
    if (kind === 'none') delete slide.transition;
    else
      slide.transition = {
        kind,
        seconds: slide.transition?.seconds || (kind === 'morph' ? 1.5 : 0.7)
      };
    keep(kind === 'morph' ? 'Duplicate a slide, then move things on the copy' : undefined);
    void previewTransition();
  }
  function transitionsTab(toolbar) {
    const { group, large, stack, choice, tool } = frame();
    const now = slideNow().transition;
    const list = group(toolbar, 'Transition to this slide');
    motion.TRANSITIONS.forEach(([kind, caption]) =>
      large(list, ICONS[kind], caption, () => chooseTransition(kind), {
        pressed: (now?.kind || 'none') === kind
      })
    );
    const timing = stack(group(toolbar, 'Timing'));
    const choices = [...new Set([0.3, 0.5, 0.7, 1, 1.5, 2, 3, 5, now?.seconds || 0.7])].sort((a, b) => a - b);
    const seconds = choice(timing, {
      caption: 'How long it takes',
      width: 120,
      value: String(now?.seconds || 0.7),
      choices: choices.map(value => [String(value), `${value} seconds`]),
      pick: value => {
        slideNow().transition = {
          ...slideNow().transition,
          seconds: Number(value)
        };
        keep();
      }
    });
    seconds.disabled = !now;
    window.BrightdeskDeckMedia.addTimingChoice(timing);
    tool(timing, {
      icon: 'duplicate',
      caption: 'Apply to every slide',
      size: 'small',
      action: () => {
        deck().slides.forEach(slide => {
          if (now) slide.transition = { ...now };
          else delete slide.transition;
        });
        keep('Every slide changes the same way now');
      }
    });
    large(group(toolbar, 'Preview'), 'play', 'Preview', () => void previewTransition(), { disabled: !now });
  }

  /* ---------- effects ---------- */
  const PLACES = { in: 'Comes in', emphasis: 'Stands out', path: 'Moves', exit: 'Goes out' };
  const HOLDERS = { in: 'play', emphasis: 'emphasis', path: 'motionPath', exit: 'goOut' };
  const MOVES = [
    ['Left', { kind: 'line', dx: -300, dy: 0 }],
    ['Right', { kind: 'line', dx: 300, dy: 0 }],
    ['Up', { kind: 'line', dx: 0, dy: -200 }],
    ['Down', { kind: 'line', dx: 0, dy: 200 }],
    ['Slanting', { kind: 'line', dx: 300, dy: -200 }],
    ['Arc', { kind: 'arc', dx: 300, dy: 0 }],
    ['Circle', { kind: 'loop', dx: 0, dy: -200 }]
  ];
  let isListOpen = false;
  const captionOf = (what, kind) => (what === 'in' ? motion.EFFECTS : motion.ACTS[what]).find(([id]) => id === kind)[1];
  const nameOf = item => {
    const words = item.text || item.title || item.form || '';
    const kind = { form: 'shape', text: 'text box', connector: 'line' }[item.type] || item.type;
    return (words.trim().split('\n')[0] || item.label || kind).slice(0, 40);
  };

  // Plays everything, or only one effect of one thing.
  async function previewEffects(only, what) {
    const slide = slideNow();
    const stage = document.querySelector('.deck-canvas .slide-stage');
    stage.querySelectorAll('.deck-path-mark').forEach(mark => mark.remove());
    if (only) {
      const index = slide.objects.findIndex(item => item.id === only.id);
      await view.play(view.groupsOf(stage)[index], slide.objects[index], what);
    } else {
      view.showStep(stage, slide, 0);
      for (let step = 1; step <= motion.stepsOf(slide) && stage.isConnected; step += 1) {
        await new Promise(resolve => setTimeout(resolve, 200));
        await view.showStep(stage, slide, step, { play: true });
      }
      await new Promise(resolve => setTimeout(resolve, 300));
    }
    // Drawing again puts the handles back.
    if (stage.isConnected) renderSlides();
  }
  function chooseEffect(kind, what = 'in', more = {}) {
    const item = selectedSlideObject();
    motion.setEffect(slideNow(), item.id, kind, what, more);
    keep();
    if (kind) void previewEffects(item, what);
  }
  function addMenu(place, what, caption, choices) {
    const item = selectedSlideObject();
    const now = item?.acts?.[what];
    const isNow = given => Boolean(now) && Object.entries(given).every(([name, value]) => now[name] === value);
    const button = frame().large(
      place,
      HOLDERS[what],
      caption,
      () =>
        frame().menu(button, caption, [
          { caption: 'None', current: !now, pick: () => chooseEffect(null, what) },
          ...choices.map(([name, { kind, ...more }]) => ({
            caption: name,
            current: isNow({ kind, ...more }),
            pick: () => chooseEffect(kind, what, more)
          }))
        ]),
      { disabled: !item, pressed: Boolean(now), ...(item ? {} : { hint: 'Choose something on the slide first' }) }
    );
  }
  const plain = what => motion.ACTS[what].map(([kind, caption]) => [caption, { kind }]);
  function animationsTab(toolbar) {
    const { group, large, stack, tool } = frame();
    const item = selectedSlideObject();
    const hint = item ? undefined : 'Choose something on the slide first';
    const list = group(toolbar, 'How it comes in');
    const add = (kind, caption) =>
      large(list, ICONS[kind || 'none'], caption, () => chooseEffect(kind), {
        pressed: Boolean(item) && (item.animate?.kind || null) === kind,
        disabled: !item,
        ...(hint ? { hint } : {})
      });
    add(null, 'None');
    motion.EFFECTS.forEach(([kind, caption]) => add(kind, caption));
    const after = group(toolbar, 'Once it is there');
    addMenu(after, 'emphasis', 'Emphasis', plain('emphasis'));
    addMenu(after, 'path', 'Motion path', MOVES);
    addMenu(after, 'exit', 'Exit', plain('exit'));
    window.BrightdeskDeckDrawing.addPainter(after, 'effects');
    const steps = motion.stepsOf(slideNow());
    const order = stack(group(toolbar, 'Order'));
    const own = item ? motion.eventsOf(slideNow()).filter(event => event.item === item) : [];
    const move = (icon, caption, by, event) =>
      tool(order, {
        icon,
        caption,
        size: 'small',
        disabled: own.length !== 1 || event.step === (by < 0 ? 1 : steps),
        ...(own.length > 1 ? { hint: 'Use the animation pane to move one of several effects' } : {}),
        action: () => {
          motion.moveEffect(slideNow(), item.id, by, event.what);
          keep();
        }
      });
    move('up', 'Move earlier', -1, own[0]);
    move('down', 'Move later', 1, own[0]);
    large(
      group(toolbar, 'All effects'),
      'listPanel',
      'Animation pane',
      () => {
        isListOpen = !isListOpen;
        renderSlides();
        renderToolbar();
      },
      { pressed: isListOpen }
    );
    large(group(toolbar, 'Preview'), 'play', 'Preview', () => void previewEffects(), { disabled: !steps });
  }

  // Every effect of the slide in the order they play.
  function drawList() {
    if (!isListOpen || state.ribbonTab !== 'animations') return null;
    const { make, icon } = frame();
    const slide = slideNow();
    const close = make('button', { type: 'button', title: 'Close' }, [icon('close', 16)]);
    close.setAttribute('aria-label', 'Close the animation pane');
    close.addEventListener('click', () => {
      isListOpen = false;
      renderSlides();
      renderToolbar();
    });
    const pane = make('aside', { className: 'deck-comments' }, [make('header', {}, ['Animation pane', close])]);
    pane.setAttribute('aria-label', 'Animation pane');
    const events = motion.eventsOf(slide);
    const steps = motion.stepsOf(slide);
    if (!events.length)
      pane.append(make('p', { className: 'is-quiet', text: 'Nothing on this slide has an effect yet. Choose something, then choose an effect above.' }));
    events.forEach(({ item, what, effect, step }) => {
      const button = (caption, action, isOff) => {
        const made = make('button', { type: 'button', text: caption, disabled: Boolean(isOff) });
        made.setAttribute('aria-label', `${caption}: ${nameOf(item)}, ${captionOf(what, effect.kind)}`);
        made.addEventListener('click', event => {
          event.stopPropagation();
          action();
        });
        return made;
      };
      const move = by => () => {
        motion.moveEffect(slide, item.id, by, what);
        keep();
      };
      const row = make('div', { className: 'deck-comment' }, [
        make('strong', { text: `${step}. ${nameOf(item)}` }),
        make('span', { className: 'is-quiet', text: `${PLACES[what]}: ${captionOf(what, effect.kind)}` }),
        make('div', { className: 'deck-comment-buttons' }, [
          button('Play', () => void previewEffects(item, what)),
          button('Earlier', move(-1), step === 1),
          button('Later', move(1), step === steps),
          button('Remove', () => {
            motion.setEffect(slide, item.id, null, what);
            keep();
          })
        ])
      ]);
      row.classList.toggle('is-current', state.selectedSlideObjectId === item.id);
      row.addEventListener('click', () => {
        state.selectedSlideObjectId = item.id;
        state.selectedSlideObjectIds = [item.id];
        renderSlides();
        renderToolbar();
      });
      pane.append(row);
    });
    pane.addEventListener('keydown', event => event.stopPropagation());
    return pane;
  }

  const draw = (name, about) => {
    const made = document.createElementNS(SVG, name);
    for (const [key, value] of Object.entries(about)) made.setAttribute(key, value);
    return made;
  };
  // The way of a moving thing. The round handle at its end can be dragged.
  function markPath(stage, item) {
    const act = item.acts.path;
    const layer = stage.querySelector('.slide-shapes-layer');
    const [x, y] =
      item.type === 'connector' ? [(item.startX + item.endX) / 2, (item.startY + item.endY) / 2] : [item.x + item.width / 2, item.y + item.height / 2];
    const wayOf = given =>
      motion
        .pathPoints(given)
        .map(([dx, dy], index) => `${index ? 'L' : 'M'}${x + dx} ${y + dy}`)
        .join(' ');
    const line = draw('path', {
      class: 'deck-path-mark',
      d: wayOf(act),
      fill: 'none',
      stroke: '#B24A00',
      'stroke-width': 3,
      'stroke-dasharray': '9 7',
      'pointer-events': 'none'
    });
    layer.append(line);
    if (item.id !== state.selectedSlideObjectId) return;
    const end = draw('circle', { class: 'deck-path-mark', cx: x + act.dx, cy: y + act.dy, r: 11, fill: '#FFFFFF', stroke: '#B24A00', 'stroke-width': 4 });
    end.style.cssText = 'cursor: move; pointer-events: auto; touch-action: none';
    end.setAttribute('aria-label', 'End of the motion path');
    let now = null;
    end.addEventListener('pointerdown', event => {
      event.preventDefault();
      event.stopPropagation();
      end.setPointerCapture(event.pointerId);
      now = act;
    });
    end.addEventListener('pointermove', event => {
      if (!now) return;
      const box = stage.getBoundingClientRect();
      const dx = Math.round(((event.clientX - box.left) / box.width) * 1280 - x);
      const dy = Math.round(((event.clientY - box.top) / box.height) * 720 - y);
      if (Math.hypot(dx, dy) < 10 || Math.hypot(dx, dy) > 1900) return;
      now = { ...act, dx, dy };
      line.setAttribute('d', wayOf(now));
      end.setAttribute('cx', x + dx);
      end.setAttribute('cy', y + dy);
    });
    end.addEventListener('pointerup', () => {
      if (!now) return;
      item.acts = { ...item.acts, path: now };
      now = null;
      keep();
    });
    layer.append(end);
  }
  // On the Animations tab small numbers show which click starts each effect.
  function mark(stage) {
    if (state.ribbonTab !== 'animations') return;
    const slide = slideNow();
    const events = motion.eventsOf(slide);
    const groups = view.groupsOf(stage);
    slide.objects.forEach((item, index) => {
      const own = events.filter(event => event.item === item);
      if (!own.length || !groups[index]) return;
      const place = draw('g', { 'pointer-events': 'none' });
      const [x, y] = item.type === 'connector' ? [Math.min(item.startX, item.endX), Math.min(item.startY, item.endY)] : [0, 0];
      own.forEach(({ step }, row) => {
        const words = draw('text', { x: x - 20, y: y + 20 + row * 32, fill: '#FFFFFF', 'font-size': 18, 'font-weight': 700, 'text-anchor': 'middle' });
        words.textContent = String(step);
        place.append(draw('rect', { x: x - 34, y: y + row * 32, width: 28, height: 28, rx: 4, fill: '#B24A00' }), words);
      });
      groups[index].append(place);
    });
    slide.objects.filter(item => item.acts?.path).forEach(item => markPath(stage, item));
  }

  /* ---------- the slide master ---------- */
  function masterDialog() {
    const { make } = frame();
    const now = deck().master || {};
    const look = window.BrightdeskSlideMaster.lookOf(now, state.slideTheme);
    const tick = (checked, caption) => {
      const input = make('input', {
        type: 'checkbox',
        checked: Boolean(checked)
      });
      return {
        input,
        label: make('label', { className: 'deck-tick' }, [input, caption])
      };
    };
    const colour = (name, caption, usual) => {
      const own = make('input', {
        type: 'checkbox',
        checked: Boolean(now[name])
      });
      const value = make('input', {
        type: 'color',
        value: (now[name] || usual).toLowerCase()
      });
      value.addEventListener('input', () => (own.checked = true));
      own.setAttribute('aria-label', `Use my own ${caption.toLowerCase()}`);
      value.setAttribute('aria-label', caption);
      return {
        read: () => (own.checked ? value.value.toUpperCase() : undefined),
        label: make('div', { className: 'deck-master-colour' }, [own, caption, value])
      };
    };
    const colours = {
      background: colour('background', 'Background', look.background),
      titleColour: colour('titleColour', 'Titles', look.titleInk),
      colour: colour('colour', 'Text', look.ink)
    };
    const font = make(
      'select',
      {},
      [['', 'Theme font (Inter)'], ...window.BrightdeskSlideTypography.FONT_FAMILIES.map(name => [name, name])].map(([value, text]) =>
        make('option', { value, text })
      )
    );
    font.value = now.font || '';
    const footer = make('input', {
      type: 'text',
      maxLength: 200,
      value: now.footer || ''
    });
    const number = tick(now.number, 'Slide number');
    const date = tick(now.date, 'Today’s date');
    const skipTitle = tick(now.skipTitle, 'Leave these off title slides');
    let { logo } = now;
    const logoWords = make('span', {});
    const pick = make('button', { type: 'button', text: 'Choose a picture…' });
    const drop = make('button', { type: 'button', text: 'Remove' });
    const showLogo = () => {
      logoWords.textContent = logo ? 'A logo is at the top right of every slide.' : 'No logo';
      drop.hidden = !logo;
    };
    pick.addEventListener('click', async () => {
      try {
        logo = (await window.BrightdeskDeckTools.pickPicture()) || logo;
        showLogo();
      } catch (error) {
        frame().showMessage(error.message);
      }
    });
    drop.addEventListener('click', () => {
      logo = undefined;
      showLogo();
    });
    showLogo();
    const heading = text => make('h3', { text });
    const box = frame().dialog({
      title: 'Slide master',
      content: [
        make('p', { text: 'What you choose here is on every slide.' }),
        heading('Colours'),
        ...Object.values(colours).map(item => item.label),
        make('label', {}, ['Font', font]),
        heading('At the bottom of each slide'),
        make('label', {}, ['Footer', footer]),
        number.label,
        date.label,
        skipTitle.label,
        heading('Logo'),
        make('div', { className: 'deck-master-logo' }, [logoWords, pick, drop])
      ],
      action: 'Apply to every slide',
      onAction: () => {
        const next = {
          background: colours.background.read(),
          titleColour: colours.titleColour.read(),
          colour: colours.colour.read(),
          font: font.value || undefined,
          footer: footer.value.trim() || undefined,
          number: number.input.checked || undefined,
          date: date.input.checked || undefined,
          skipTitle: skipTitle.input.checked || undefined,
          logo
        };
        Object.keys(next).forEach(name => next[name] === undefined && delete next[name]);
        if (Object.keys(next).length) deck().master = next;
        else delete deck().master;
        keep('Every slide now follows the slide master');
      }
    });
    box.classList.add('deck-master-dialog');
  }

  window.BrightdeskDeckMotionTools = Object.freeze({
    transitionsTab,
    animationsTab,
    masterDialog,
    mark,
    drawList
  });
})();

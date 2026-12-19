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
  async function previewEffects(only) {
    const slide = slideNow();
    const stage = document.querySelector('.deck-canvas .slide-stage');
    const groups = view.groupsOf(stage);
    const items = slide.objects
      .map((item, index) => ({ item, group: groups[index] }))
      .filter(({ item, group }) => group && item.animate && (!only || item === only));
    items.forEach(({ group }) => (group.style.visibility = 'hidden'));
    for (let step = 1; step <= motion.stepsOf(slide); step += 1) {
      const now = items.filter(({ item }) => motion.stepOf(slide, item) === step);
      now.forEach(({ group }) => (group.style.visibility = ''));
      await Promise.all(now.map(({ group, item }) => view.enter(group, item)));
    }
    // Drawing again puts the handles back.
    renderSlides();
  }
  function chooseEffect(kind) {
    const item = selectedSlideObject();
    motion.setEffect(slideNow(), item.id, kind);
    keep();
    if (kind) void previewEffects(item);
  }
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
    const steps = motion.stepsOf(slideNow());
    const order = stack(group(toolbar, 'Order'));
    const move = (icon, caption, by, isEnd) =>
      tool(order, {
        icon,
        caption,
        size: 'small',
        disabled: !item?.animate || isEnd,
        action: () => {
          motion.moveEffect(slideNow(), item.id, by);
          keep();
        }
      });
    move('up', 'Move earlier', -1, item?.animate?.order === 1);
    move('down', 'Move later', 1, item?.animate?.order === steps);
    large(group(toolbar, 'Preview'), 'play', 'Preview', () => void previewEffects(), { disabled: !steps });
  }
  // On the Animations tab a small number shows which click brings each thing in.
  function mark(stage) {
    if (state.ribbonTab !== 'animations') return;
    const slide = slideNow();
    view.groupsOf(stage).forEach((group, index) => {
      const item = slide.objects[index];
      if (!item?.animate) return;
      const place = document.createElementNS(SVG, 'g');
      const [x, y] = item.type === 'connector' ? [Math.min(item.startX, item.endX), Math.min(item.startY, item.endY)] : [0, 0];
      const box = document.createElementNS(SVG, 'rect');
      const words = document.createElementNS(SVG, 'text');
      for (const [name, value] of Object.entries({
        x: x - 34,
        y,
        width: 28,
        height: 28,
        rx: 4,
        fill: '#B24A00'
      }))
        box.setAttribute(name, value);
      for (const [name, value] of Object.entries({
        x: x - 20,
        y: y + 20,
        fill: '#FFFFFF',
        'font-size': 18,
        'font-weight': 700,
        'text-anchor': 'middle'
      }))
        words.setAttribute(name, value);
      words.textContent = String(motion.stepOf(slide, item));
      place.setAttribute('pointer-events', 'none');
      place.append(box, words);
      group.append(place);
    });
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
    mark
  });
})();

// The shapes gallery, cropping, links, comments and sections of the Decks window.
/* global state, activeDoc, persist, renderSlides, renderToolbar, selectedSlideObject, updateSelectedSlideShape, insertSlideShape, slideObjectsService, slideService, clone */
(() => {
  'use strict';

  const library = window.BrightdeskShapeLibrary;
  const links = window.BrightdeskSlideLinks;
  const comments = window.BrightdeskSlideComments;
  const sections = window.BrightdeskSlideSections;
  const REVIEWER = 'brightdesk-decks-reviewer';
  const frame = () => window.BrightdeskFrame;
  const deck = () => activeDoc();
  const slideNow = () => deck().slides[deck().current];
  const keep = words => {
    persist();
    renderSlides();
    renderToolbar();
    if (words) frame().showMessage(words);
  };
  const drawing = (name, size = { width: 34, height: 26, weight: 1.5 }) => {
    const svg = new DOMParser().parseFromString(library.draw(name, { ...size, fill: '#dfe7fb', line: '#39366e' }), 'image/svg+xml').documentElement;
    svg.setAttribute('aria-hidden', 'true');
    return document.importNode(svg, true);
  };

  const STYLES = `
html.bd-slides .bd-dialog.deck-shapes-dialog { width: min(660px, 94vw); max-width: none; }
html.bd-slides .deck-shapes { max-height: 56vh; margin-top: 10px; overflow: auto; }
html.bd-slides .deck-shapes h3 { margin: 12px 0 5px; font-size: 13px; font-weight: 600; }
html.bd-slides .deck-shapes-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(46px, 1fr)); gap: 4px; }
html.bd-slides .bd-dialog .deck-shapes-list button { display: grid; place-items: center; height: 40px; min-height: 0; margin: 0; padding: 0; background: #fff; border: 1px solid var(--bd-rule); border-radius: 4px; cursor: pointer; }
html.bd-slides .bd-dialog .deck-shapes-list button:is(:hover, :focus-visible) { border-color: var(--bd-accent2); box-shadow: 0 0 0 1px var(--bd-accent2); }
html.bd-slides .bd-dialog.deck-crop-dialog { width: min(760px, 94vw); max-width: none; }
html.bd-slides .deck-crop { position: relative; margin: 12px auto; user-select: none; touch-action: none; }
html.bd-slides .deck-crop img { display: block; width: 100%; height: 100%; }
html.bd-slides .deck-crop-frame { position: absolute; box-sizing: border-box; border: 2px solid #fff; outline: 1px solid #1f1f24; cursor: move; }
html.bd-slides .deck-crop-shade { position: absolute; box-shadow: 0 0 0 4000px rgb(0 0 0 / .55); }
html.bd-slides .deck-crop-clip { position: absolute; inset: 0; overflow: hidden; }
html.bd-slides .deck-crop-frame span { position: absolute; width: 16px; height: 16px; margin: -8px; background: #fff; border: 2px solid #1f1f24; border-radius: 3px; }
html.bd-slides .deck-crop-row { display: flex; flex-wrap: wrap; gap: 12px; }
html.bd-slides .deck-record-clock { margin: 10px 0; font-size: 34px; font-variant-numeric: tabular-nums; text-align: center; }
html.bd-slides .bd-dialog progress { width: 100%; height: 14px; margin: 12px 0; accent-color: var(--bd-accent2); }
html.bd-slides .deck-comment-mark { position: absolute; z-index: 6; display: grid; place-items: center; box-sizing: border-box; width: 26px; height: 24px; min-height: 0; margin: 0; padding: 0; color: #3a2a00; background: #ffd75e; border: 1.5px solid #8a6500; border-radius: 7px 7px 7px 1px; font: 600 12px/1 Inter, sans-serif; cursor: pointer; translate: -50% -50%; }
html.bd-slides .deck-comment-mark.is-done { opacity: .5; }
html.bd-slides .deck-comment-mark.is-current { outline: 3px solid var(--bd-accent2); }
html.bd-slides .deck-comments { display: flex; flex-direction: column; gap: 10px; min-height: 0; padding: 14px; overflow-y: auto; color: var(--bd-ink2); background: var(--bd-ribbon); border-left: 1px solid var(--bd-rule); font-size: 13px; }
html.bd-slides .deck-comments header { display: flex; align-items: center; justify-content: space-between; font-size: 16px; font-weight: 600; }
html.bd-slides .deck-comments p { margin: 0; overflow-wrap: anywhere; white-space: pre-wrap; }
html.bd-slides .deck-comments .is-quiet { color: var(--bd-quiet); font-size: 12px; }
html.bd-slides .deck-comment { display: grid; gap: 7px; padding: 10px; background: var(--bd-field); border: 1px solid var(--bd-rule); border-radius: 6px; }
html.bd-slides .deck-comment.is-current { border-color: var(--bd-accent2); box-shadow: inset 3px 0 0 var(--bd-accent2); }
html.bd-slides .deck-comment.is-done { opacity: .72; }
html.bd-slides .deck-comment-answer { padding-left: 10px; border-left: 2px solid var(--bd-rule); }
html.bd-slides .deck-comments :is(textarea, input) { box-sizing: border-box; width: 100%; min-height: 34px; padding: 6px 8px; resize: vertical; color: var(--bd-ink2); background: var(--bd-field); border: 1px solid var(--bd-rule); border-radius: 4px; font: inherit; }
html.bd-slides .deck-comments button { min-height: 28px; padding: 0 10px; color: var(--bd-ink2); background: var(--bd-field); border: 1px solid var(--bd-rule); border-radius: 4px; font: inherit; font-size: 12.5px; cursor: pointer; }
html.bd-slides .deck-comments button:hover { background: var(--bd-tint); }
html.bd-slides .deck-comments header button { border: 0; background: none; }
html.bd-slides .deck-comment-buttons { display: flex; flex-wrap: wrap; gap: 6px; }
html.bd-slides .slide-workspace.is-sorter .deck-comments { display: none; }
html.bd-slides .deck-section { display: flex; align-items: center; gap: 4px; margin: 4px 0 8px; padding-top: 6px; border-top: 1px solid var(--bd-rule); list-style: none; }
html.bd-slides .deck-section button { min-height: 0; height: 26px; padding: 0 6px; color: var(--bd-ink2); background: none; border: 0; border-radius: 4px; font: inherit; font-size: 12.5px; cursor: pointer; }
html.bd-slides .deck-section button:is(:hover, :focus-visible) { background: var(--bd-tint); }
html.bd-slides .deck-section-name { flex: 1; min-width: 0; overflow: hidden; font-weight: 600 !important; text-align: left; text-overflow: ellipsis; white-space: nowrap; }
html.bd-slides .deck-section-name svg { margin-right: 5px; vertical-align: -3px; }
html.bd-slides .deck-section-name[aria-expanded="false"] svg { rotate: -90deg; }
html.bd-slides .is-sorter .deck-section { grid-column: 1 / -1; }`;
  if (typeof CSSStyleSheet === 'function') {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }

  /* ---------- shapes ---------- */
  const LINES = {
    Line: {},
    Arrow: { endArrow: true },
    'Arrow at both ends': { startArrow: true, endArrow: true },
    Elbow: { kind: 'elbow' },
    'Elbow arrow': { kind: 'elbow', endArrow: true },
    Curve: { kind: 'curve' },
    'Curved line arrow': { kind: 'curve', endArrow: true }
  };
  function insertLine(look) {
    const slide = slideNow();
    const chosen = (state.selectedSlideObjectIds || []).map(id => slide.objects.find(item => item.id === id)).filter(item => item && item.type !== 'connector');
    // With two things chosen, the line joins them.
    let ends = {
      startX: 400,
      startY: 280,
      endX: 880,
      endY: look.kind ? 480 : 280
    };
    if (chosen.length === 2) {
      const [from, to] = chosen;
      const [dx, dy] = [to.x + to.width / 2 - from.x - from.width / 2, to.y + to.height / 2 - from.y - from.height / 2];
      const sides = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? ['e', 'w'] : ['w', 'e']) : dy >= 0 ? ['s', 'n'] : ['n', 's'];
      ends = {
        from: { id: from.id, side: sides[0] },
        to: { id: to.id, side: sides[1] }
      };
    }
    try {
      const made = slideObjectsService.createSlideConnector(slide, {
        ...look,
        ...ends
      });
      state.selectedSlideObjectId = made.id;
      state.selectedSlideObjectIds = [made.id];
      state.selectedSlideObjectSlideId = slide.id;
      state.ribbonTab = 'shape';
      keep(chosen.length === 2 ? 'The line stays joined when you move things' : 'Drag an end onto the side of something to join them');
    } catch (error) {
      frame().showMessage(error.message);
    }
  }
  function insertForm(name) {
    if (LINES[name]) insertLine(LINES[name]);
    else if (name === 'Rectangle') insertSlideShape('rectangle');
    else if (name.startsWith('Button: ')) {
      const link = links.ofButton(name);
      insertSlideShape('form', {
        form: name,
        label: name.replace('Button: ', 'Button, '),
        width: 90,
        height: 64,
        x: 1150,
        y: 620,
        fill: '#E9E8FB',
        ...(link ? { link } : {})
      });
      // A button that cannot know where to go asks for it.
      if (!link && selectedSlideObject()?.form === name) linkDialog();
    } else insertSlideShape('form', { form: name, label: name });
  }
  // Every shape in its group, with a box to look for one by name.
  function openShapes({ title = 'Shapes', groups = library.GROUPS, pick = insertForm } = {}) {
    const { make } = frame();
    const search = make('input', {
      type: 'search',
      placeholder: 'Search shapes'
    });
    search.setAttribute('aria-label', 'Search shapes');
    const place = make('div', { className: 'deck-shapes' });
    const box = frame().dialog({ title, content: [search, place] });
    const draw = () => {
      const words = search.value.trim().toLowerCase();
      const parts = groups.flatMap(group => {
        // A shape is found by its name in the chosen language and by its English name.
        const names = library.names(group).filter(name => `${name}\n${window.BrightdeskWindowWords.say(name)}`.toLowerCase().includes(words));
        if (!names.length) return [];
        const list = make('div', { className: 'deck-shapes-list' });
        names.forEach(name => {
          const button = make('button', { type: 'button', title: name }, [drawing(name)]);
          button.setAttribute('aria-label', name);
          button.addEventListener('click', () => {
            box.close();
            pick(name);
          });
          list.append(button);
        });
        return [make('h3', { text: group }), list];
      });
      place.replaceChildren(...(parts.length ? parts : [make('p', { text: 'No shape has those words.' })]));
    };
    search.addEventListener('input', draw);
    draw();
    box.classList.add('deck-shapes-dialog');
    search.focus();
  }

  /* ---------- cropping ---------- */
  const RATIOS = [
    ['', 'Any shape'],
    ['1', 'Square (1:1)'],
    [String(16 / 9), 'Wide (16:9)'],
    [String(4 / 3), '4:3'],
    [String(3 / 2), '3:2'],
    [String(3 / 4), 'Tall (3:4)']
  ];
  function cropDialog() {
    const item = selectedSlideObject();
    const data = window.BrightdeskDeckTools.pictureAt(item?.picture);
    if (!data) return;
    const { make } = frame();
    const was = item.crop || { left: 0, top: 0, right: 0, bottom: 0 };
    // The whole picture, at the scale it has on the slide now.
    const whole = {
      width: item.width / (1 - was.left - was.right),
      height: item.height / (1 - was.top - was.bottom)
    };
    const scale = Math.min(680 / whole.width, (window.innerHeight * 0.46) / whole.height);
    const [wide, high] = [whole.width * scale, whole.height * scale];
    let now = { ...was };
    const cut = make('div', { className: 'deck-crop-frame', tabIndex: 0 });
    cut.setAttribute('role', 'group');
    cut.setAttribute('aria-label', 'The part of the picture that stays. Move it with the arrow keys.');
    const corners = {
      nw: [0, 0],
      n: [50, 0],
      ne: [100, 0],
      e: [100, 50],
      se: [100, 100],
      s: [50, 100],
      sw: [0, 100],
      w: [0, 50]
    };
    for (const [name, [x, y]] of Object.entries(corners)) {
      const grip = make('span', {});
      grip.dataset.grip = name;
      grip.style.cssText = `left:${x}%;top:${y}%;cursor:${name}-resize`;
      cut.append(grip);
    }
    const shade = make('div', { className: 'deck-crop-shade' });
    const image = make('img', { src: data, alt: '', draggable: false });
    const place = make('div', { className: 'deck-crop' }, [image, make('div', { className: 'deck-crop-clip' }, [shade]), cut]);
    place.style.cssText = `width:${wide}px;height:${high}px`;
    const show = () => {
      const edges = {
        left: `${now.left * 100}%`,
        top: `${now.top * 100}%`,
        right: `${now.right * 100}%`,
        bottom: `${now.bottom * 100}%`
      };
      Object.assign(cut.style, edges);
      Object.assign(shade.style, edges);
    };
    const choose = (caption, choices, value) => {
      const select = make(
        'select',
        {},
        choices.map(([id, text]) => make('option', { value: id, text }))
      );
      select.value = value;
      return { select, label: make('label', {}, [caption, select]) };
    };
    const ratio = choose('Proportions', RATIOS, '');
    const groups = library.GROUPS.filter(group => !['Lines', 'Callouts', 'Action buttons'].includes(group));
    const mask = choose(
      'Shape of the picture',
      [
        ['', 'Rectangle'],
        ...groups
          .flatMap(group => library.names(group))
          .filter(name => name !== 'Rectangle' && !library.get(name).open)
          .map(name => [name, name])
      ],
      item.mask || ''
    );
    const SMALLEST = 0.04;
    const fit = () => {
      const want = Number(ratio.select.value);
      if (!want) return;
      let [w, h] = [(1 - now.left - now.right) * wide, (1 - now.top - now.bottom) * high];
      const [x, y] = [now.left * wide + w / 2, now.top * high + h / 2];
      if (w / h > want) w = h * want;
      else h = w / want;
      const left = Math.max(0, Math.min(wide - w, x - w / 2)) / wide;
      const top = Math.max(0, Math.min(high - h, y - h / 2)) / high;
      now = {
        left,
        top,
        right: Math.max(0, 1 - left - w / wide),
        bottom: Math.max(0, 1 - top - h / high)
      };
    };
    const shift = (from, dx, dy) => {
      const x = Math.max(-from.left, Math.min(from.right, dx));
      const y = Math.max(-from.top, Math.min(from.bottom, dy));
      now = {
        left: from.left + x,
        right: from.right - x,
        top: from.top + y,
        bottom: from.bottom - y
      };
    };
    cut.addEventListener('pointerdown', event => {
      const grip = event.target.dataset.grip || '';
      const [x, y, from] = [event.clientX, event.clientY, { ...now }];
      const view = place.getBoundingClientRect();
      cut.setPointerCapture(event.pointerId);
      event.preventDefault();
      cut.focus();
      const move = next => {
        const [dx, dy] = [(next.clientX - x) / view.width, (next.clientY - y) / view.height];
        if (!grip) shift(from, dx, dy);
        else {
          now = { ...from };
          const hold = (side, value, other) => (now[side] = Math.max(0, Math.min(1 - SMALLEST - from[other], value)));
          if (grip.includes('w')) hold('left', from.left + dx, 'right');
          if (grip.includes('e')) hold('right', from.right - dx, 'left');
          if (grip.includes('n')) hold('top', from.top + dy, 'bottom');
          if (grip.includes('s')) hold('bottom', from.bottom - dy, 'top');
          fit();
        }
        show();
      };
      const stop = () => {
        cut.removeEventListener('pointermove', move);
        cut.removeEventListener('pointerup', stop);
      };
      cut.addEventListener('pointermove', move);
      cut.addEventListener('pointerup', stop);
    });
    cut.addEventListener('keydown', event => {
      const way = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1]
      }[event.key];
      if (!way) return;
      event.preventDefault();
      event.stopPropagation();
      const step = event.shiftKey ? 0.05 : 0.01;
      // Ctrl makes the part smaller or larger instead.
      if (event.ctrlKey || event.metaKey) {
        now.right = Math.max(0, Math.min(1 - SMALLEST - now.left, now.right - way[0] * step));
        now.bottom = Math.max(0, Math.min(1 - SMALLEST - now.top, now.bottom - way[1] * step));
        fit();
      } else shift({ ...now }, way[0] * step, way[1] * step);
      show();
    });
    ratio.select.addEventListener('change', () => {
      fit();
      show();
    });
    const reset = make('button', {
      type: 'button',
      text: 'Show the whole picture'
    });
    reset.addEventListener('click', () => {
      now = { left: 0, top: 0, right: 0, bottom: 0 };
      ratio.select.value = '';
      show();
    });
    show();
    const box = frame().dialog({
      title: 'Crop picture',
      content: [
        place,
        make('div', { className: 'deck-crop-row' }, [ratio.label, mask.label]),
        reset,
        make('p', {
          text: 'Nothing is thrown away. You can bring back the parts you cut at any time.'
        })
      ],
      action: 'Crop',
      onAction: () => {
        const neat = Object.fromEntries(Object.entries(now).map(([side, value]) => [side, Math.round(value * 10000) / 10000]));
        const isCut = Object.values(neat).some(Boolean);
        // What stays keeps its size and its place on the slide, as far as the slide has room.
        const width = Math.max(8, Math.min(1280, whole.width * (1 - neat.left - neat.right)));
        const height = Math.max(8, Math.min(720, whole.height * (1 - neat.top - neat.bottom)));
        updateSelectedSlideShape(item.id, {
          crop: isCut ? neat : undefined,
          mask: mask.select.value || undefined,
          width,
          height,
          x: Math.max(0, Math.min(1280 - width, item.x + (neat.left - was.left) * whole.width)),
          y: Math.max(0, Math.min(720 - height, item.y + (neat.top - was.top) * whole.height))
        });
      }
    });
    box.classList.add('deck-crop-dialog');
    cut.focus();
  }

  /* ---------- links ---------- */
  function linkDialog() {
    const item = selectedSlideObject();
    if (!item) {
      frame().showMessage('Choose a shape, picture or text box first');
      return;
    }
    const { make } = frame();
    const { slides } = deck();
    const now = item.link;
    const select = choices =>
      make(
        'select',
        {},
        choices.map(([value, text]) => make('option', { value, text }))
      );
    const to = select([['web', 'Web page or email'], ['slide', 'A slide in this presentation'], ...links.MOVES]);
    const address = make('input', {
      type: 'text',
      placeholder: 'https://… or name@example.com',
      value: now?.to === 'web' ? now.address : ''
    });
    const slide = select(slides.map((one, index) => [one.id, `${index + 1}. ${one.title || 'Untitled slide'}`]));
    if (now) to.value = now.to;
    if (now?.to === 'slide') slide.value = now.slide;
    const addressLine = make('label', {}, ['Address', address]);
    const slideLine = make('label', {}, ['Slide', slide]);
    const show = () => {
      addressLine.hidden = to.value !== 'web';
      slideLine.hidden = to.value !== 'slide';
    };
    to.addEventListener('change', show);
    show();
    const drop = make('button', {
      type: 'button',
      text: 'Remove link',
      hidden: !now
    });
    const box = frame().dialog({
      title: 'Link',
      content: [
        make('p', {
          text: 'What happens when this is clicked in the slide show. For a web page or email, the address is shown so you can copy it.'
        }),
        make('label', {}, ['Go to', to]),
        addressLine,
        slideLine,
        drop
      ],
      action: now ? 'Update' : 'Add link',
      onAction: () => {
        let link = { to: to.value };
        if (to.value === 'web') {
          const full = links.readAddress(address.value);
          if (!full) return 'Write a web address, such as example.com, or an email address.';
          link = { to: 'web', address: full };
        }
        if (to.value === 'slide') link = { to: 'slide', slide: slide.value };
        updateSelectedSlideShape(item.id, { link });
        renderToolbar();
        return undefined;
      }
    });
    drop.addEventListener('click', () => {
      box.close();
      updateSelectedSlideShape(item.id, { link: undefined });
      renderToolbar();
    });
  }
  const addLinkTool = place => {
    const item = selectedSlideObject();
    frame().large(place, 'link', 'Link', linkDialog, {
      pressed: Boolean(item?.link),
      hint: item?.link ? `Goes to: ${links.describe(item.link, deck().slides)}` : 'Go to another slide, or show an address, with a click (Ctrl+K)'
    });
  };

  /* ---------- comments ---------- */
  let isOpen = false;
  let current = null;
  let isWriting = false;
  const reviewer = () => localStorage.getItem(REVIEWER)?.trim() || 'Author';
  const timeOf = at =>
    new Date(at).toLocaleString([], {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit'
    });

  function showComment(index, id) {
    isOpen = true;
    isWriting = false;
    current = id;
    deck().current = index;
    renderSlides();
    renderToolbar();
  }
  function startComment() {
    isOpen = true;
    isWriting = true;
    renderSlides();
    renderToolbar();
    document.querySelector('.deck-comments textarea')?.focus();
  }
  function stepComment(by) {
    const list = comments.all(deck().slides);
    if (!list.length) {
      frame().showMessage('There are no comments');
      return;
    }
    const at = list.findIndex(({ item }) => item.id === current);
    const beyond = list.findIndex(({ index }) => index >= deck().current);
    const next = at < 0 ? (by > 0 ? Math.max(0, beyond) : list.length - 1) : (at + by + list.length) % list.length;
    showComment(list[next].index, list[next].item.id);
  }
  function writeBox(caption, action, done, cancel) {
    const { make } = frame();
    const words = make('textarea', {
      maxLength: comments.MOST_WORDS,
      placeholder: caption
    });
    words.setAttribute('aria-label', caption);
    const save = make('button', { type: 'button', text: action });
    const send = () => {
      if (words.value.trim()) done(words.value);
      else words.focus();
    };
    save.addEventListener('click', send);
    words.addEventListener('keydown', event => {
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        send();
      }
    });
    const buttons = make('div', { className: 'deck-comment-buttons' }, [save]);
    if (cancel) {
      const stop = make('button', { type: 'button', text: 'Cancel' });
      stop.addEventListener('click', cancel);
      buttons.append(stop);
    }
    return [words, buttons];
  }
  const saidBy = ({ by, at, text }, className = '') => {
    const { make } = frame();
    return make('div', { className }, [
      make('p', {}, [make('b', { text: by }), make('span', { className: 'is-quiet', text: ` ${timeOf(at)}` })]),
      make('p', { text })
    ]);
  };
  function drawComment(item) {
    const { make } = frame();
    const slide = slideNow();
    const isCurrent = item.id === current;
    const card = make(
      'section',
      {
        className: `deck-comment${isCurrent ? ' is-current' : ''}${item.done ? ' is-done' : ''}`
      },
      [saidBy(item), ...item.answers.map(answer => saidBy(answer, 'deck-comment-answer'))]
    );
    card.addEventListener('click', event => {
      if (isCurrent || event.target.closest('button, textarea')) return;
      showComment(deck().current, item.id);
    });
    if (isCurrent && !item.done)
      card.append(
        ...writeBox('Answer', 'Answer', text => {
          comments.answer(slide, item.id, { by: reviewer(), text });
          keep();
        })
      );
    const button = (text, action) => {
      const made = make('button', { type: 'button', text });
      made.addEventListener('click', action);
      return made;
    };
    card.append(
      make('div', { className: 'deck-comment-buttons' }, [
        button(item.done ? 'Open again' : 'Resolve', () => {
          if (item.done) delete item.done;
          else item.done = true;
          keep();
        }),
        button('Delete', () => {
          comments.remove(slide, item.id);
          keep('Comment deleted. Ctrl+Z brings it back');
        })
      ])
    );
    return card;
  }
  function drawPane() {
    const { make } = frame();
    const slide = slideNow();
    const close = make('button', { type: 'button', title: 'Close comments' }, [frame().icon('close', 16)]);
    close.setAttribute('aria-label', 'Close comments');
    close.addEventListener('click', toggleComments);
    const pane = make('aside', { className: 'deck-comments' }, [make('header', {}, ['Comments', close])]);
    pane.setAttribute('aria-label', 'Comments');
    if (isWriting)
      pane.append(
        ...writeBox(
          'Write a comment about this slide',
          'Comment',
          text => {
            const item = selectedSlideObject();
            const [x, y] = !item ? [] : item.type === 'connector' ? [item.endX, item.endY] : [item.x + item.width, item.y];
            isWriting = false;
            try {
              current = comments.add(slide, { by: reviewer(), text, x, y }).id;
              keep();
            } catch (error) {
              frame().showMessage(error.message);
            }
          },
          () => {
            isWriting = false;
            renderSlides();
          }
        )
      );
    else {
      const add = make('button', { type: 'button', text: 'New comment' });
      add.addEventListener('click', startComment);
      pane.append(add);
    }
    const list = slide.comments || [];
    pane.append(...list.map(drawComment));
    const others = comments.all(deck().slides).length - list.length;
    if (!list.length)
      pane.append(
        make('p', {
          className: 'is-quiet',
          text: 'This slide has no comments.'
        })
      );
    if (others)
      pane.append(
        make('p', {
          className: 'is-quiet',
          text: `${others} more on other slides.`
        })
      );
    const name = make('input', {
      type: 'text',
      maxLength: 100,
      value: reviewer()
    });
    name.addEventListener('change', () => localStorage.setItem(REVIEWER, name.value));
    pane.append(make('label', { className: 'is-quiet' }, ['Your name on comments', name]));
    // Typing here is not for the slide.
    pane.addEventListener('keydown', event => event.stopPropagation());
    return pane;
  }
  function toggleComments() {
    isOpen = !isOpen;
    isWriting = false;
    renderSlides();
    renderToolbar();
  }
  function addCommentTools(toolbar) {
    const { group, large, stack, tool } = frame();
    const place = group(toolbar, 'Comments');
    large(place, 'comment', 'New comment', startComment, {
      hint: 'Comment on this slide, or on what is chosen (Ctrl+Alt+M)'
    });
    large(place, 'comments', 'Show comments', toggleComments, {
      pressed: isOpen
    });
    const steps = stack(place);
    tool(steps, {
      icon: 'up',
      caption: 'Previous',
      size: 'small',
      action: () => stepComment(-1)
    });
    tool(steps, {
      icon: 'down',
      caption: 'Next',
      size: 'small',
      action: () => stepComment(1)
    });
  }

  /* ---------- sections ---------- */
  async function askName(title, name) {
    const words = await frame().ask(title, name, { action: 'Save' });
    return words === null ? null : words.trim();
  }
  async function addSection() {
    const name = await askName('Name of the section that starts here', 'New section');
    if (name === null) return;
    sections.add(deck(), deck().current, name);
    keep();
  }
  function openSectionMenu(button, section) {
    const list = deck().sections;
    const at = list.findIndex(item => item.id === section.id);
    const { slides } = deck();
    const choices = [
      {
        caption: 'Rename…',
        pick: async () => {
          const name = await askName('Name of the section', section.name);
          if (name === null) return;
          sections.rename(deck(), section.id, name);
          keep();
        }
      },
      {
        caption: 'Remove section, keep slides',
        pick: () => {
          sections.remove(deck(), section.id);
          keep();
        }
      }
    ];
    const go = (by, caption) => ({
      caption,
      pick: () => {
        const { id } = slideNow();
        sections.move(deck(), section.id, by);
        deck().current = deck().slides.findIndex(slide => slide.id === id);
        keep();
      }
    });
    if (section.count < slides.length)
      choices.push({
        caption: 'Delete section and its slides',
        pick: () => {
          deck().slides = slides.filter(slide => slide.section !== section.id);
          sections.tidy(deck());
          deck().current = Math.min(deck().current, deck().slides.length - 1);
          keep('Section and slides deleted. Ctrl+Z brings them back');
        }
      });
    if (at > 0) choices.push(go(-1, 'Move section up'));
    if (at < list.length - 1) choices.push(go(1, 'Move section down'));
    frame().menu(button, section.name, choices);
  }
  const closeAll = isClosed => {
    deck().sections.forEach(item => {
      if (isClosed) item.closed = true;
      else delete item.closed;
    });
    keep();
  };
  function addSectionTool(place) {
    frame().tool(place, {
      icon: 'list',
      caption: 'Section',
      size: 'small',
      menu: true,
      action: button => {
        const list = sections.list(deck());
        const now = list.find(item => item.id === slideNow().section);
        frame().menu(button, 'Section', [
          {
            caption: 'Add section before this slide…',
            pick: () => void addSection()
          },
          ...(now
            ? [
                {
                  caption: `Change “${now.name}”…`,
                  pick: () => openSectionMenu(button, now)
                },
                { caption: 'Close all sections', pick: () => closeAll(true) },
                { caption: 'Open all sections', pick: () => closeAll(false) }
              ]
            : [])
        ]);
      }
    });
  }
  function drawSections(workspace) {
    const { make, icon } = frame();
    const items = [...workspace.querySelectorAll('.slide-thumbnail-item')];
    for (const section of sections.list(deck())) {
      const first = items[section.from];
      if (!first) continue;
      const name = make('button', { type: 'button', className: 'deck-section-name', title: section.name }, [
        icon('down', 14),
        `${section.name} (${section.count})`
      ]);
      name.setAttribute('aria-expanded', String(!section.closed));
      name.addEventListener('click', () => {
        const own = deck().sections.find(item => item.id === section.id);
        if (own.closed) delete own.closed;
        else own.closed = true;
        keep();
      });
      const more = make('button', {
        type: 'button',
        text: '…',
        title: `Change ${section.name}`
      });
      more.setAttribute('aria-label', `Change ${section.name}`);
      more.addEventListener('click', () => openSectionMenu(more, section));
      first.before(make('li', { className: 'deck-section' }, [name, more]));
      if (section.closed) items.slice(section.from, section.from + section.count).forEach(item => (item.hidden = true));
    }
  }

  /* ---------- drawing with the slide ---------- */
  function arrange({ workspace, stage, pane }) {
    sections.tidy(deck());
    drawSections(workspace);
    workspace.querySelectorAll('.deck-comments').forEach(item => item.remove());
    const open = isOpen ? drawPane() : window.BrightdeskDeckMotionTools.drawList() || window.BrightdeskDeckDrawing.drawPane();
    window.BrightdeskDeckDrawing.holdPen(stage);
    if (open) {
      pane.hidden = true;
      workspace.classList.add('has-pane');
      workspace.append(open);
    }
    (slideNow().comments || []).forEach((item, index) => {
      const mark = frame().make('button', {
        type: 'button',
        className: 'deck-comment-mark',
        text: String(index + 1),
        title: `${item.by}: ${item.text.slice(0, 200)}`
      });
      mark.setAttribute('aria-label', `Comment ${index + 1} by ${item.by}`);
      mark.classList.toggle('is-done', item.done === true);
      mark.classList.toggle('is-current', isOpen && item.id === current);
      mark.style.left = `${(item.x / 1280) * 100}%`;
      mark.style.top = `${(item.y / 720) * 100}%`;
      mark.addEventListener('pointerdown', event => event.stopPropagation());
      mark.addEventListener('click', () => showComment(deck().current, item.id));
      stage.append(mark);
    });
  }

  window.BrightdeskDeckExtras = Object.freeze({
    arrange,
    openShapes,
    insertForm,
    insertLine,
    cropDialog,
    linkDialog,
    addLinkTool,
    addCommentTools,
    startComment,
    addSectionTool,
    addSection
  });
})();

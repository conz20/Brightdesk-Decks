// Layout ideas, slide layouts of your own, the place of the title and text, the background, and the accessibility checker.
/* global activeDoc, persist, renderSlides, renderToolbar, selectSlideShape, slideObjectsService, slideService, slideShapesRenderer, state */
(() => {
  'use strict';

  const places = window.BrightdeskSlidePlaces;
  const checker = window.BrightdeskDeckChecker;
  const frame = () => window.BrightdeskFrame;
  const say = words => frame().showMessage(words);
  const slideNow = () => activeDoc().slides[activeDoc().current];
  const look = () => window.BrightdeskSlideMaster.lookOf(activeDoc().master, state.slideTheme);
  const keep = words => {
    persist();
    renderSlides();
    renderToolbar();
    if (words) say(words);
  };

  // A small picture of a slide that is not in the presentation yet.
  function drawSmall(slide) {
    const { make } = frame();
    const preview = make('span', { className: `slide-thumbnail-preview theme-${state.slideTheme}` }, [
      make('span', { className: 'slide-thumbnail-preview-title' }),
      make('span', { className: 'slide-thumbnail-preview-body' })
    ]);
    preview.dataset.layout = slide.layout;
    slideShapesRenderer.renderSlideShapes(preview, slide.objects || [], {
      decorative: true
    });
    window.BrightdeskProductWindow.drawPreview(preview, slide);
    return preview;
  }

  /* ---------- layout ideas ---------- */
  function ready({ name, slide: { added, ...slide } }) {
    for (const item of added) slideObjectsService.createSlideObject(slide, item.type, (({ type: _type, ...rest }) => rest)(item));
    return { name, slide };
  }
  function ideasDialog() {
    const { make, dialog } = frame();
    const accent = look().titleInk !== look().ink ? look().titleInk : '#B24A00';
    const ideas = window.BrightdeskSlideIdeas.ideasFor(slideNow(), {
      accent,
      paper: look().background
    }).map(ready);
    if (!ideas.length) {
      say('There are no ideas for this slide. They come for slides with a title, text, or up to eight pictures and nothing else.');
      return;
    }
    let chosen = 0;
    const buttons = ideas.map(({ name, slide }, index) => {
      const button = make('button', { type: 'button' }, [drawSmall(slide), make('span', { text: name })]);
      button.addEventListener('click', () => {
        chosen = index;
        mark();
      });
      button.addEventListener('dblclick', () => box.querySelector('form').requestSubmit());
      return button;
    });
    const mark = () => buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(index === chosen)));
    mark();
    const box = dialog({
      title: 'Layout ideas',
      content: [
        make('p', {
          text: 'Other ways to show what is on this slide. Your words and pictures stay, and Undo brings the slide back.'
        }),
        make('div', { className: 'deck-ideas' }, buttons)
      ],
      action: 'Use this one',
      onAction: () => {
        activeDoc().slides[activeDoc().current] = ideas[chosen].slide;
        state.selectedSlideObjectIds = [];
        keep(`${ideas[chosen].name}. Press Undo to go back`);
      }
    });
    box.classList.add('deck-design-dialog');
  }

  /* ---------- layouts of your own ---------- */
  const layouts = () => places.readLayouts(activeDoc().layouts);
  const makeId = () => `layout-${crypto.randomUUID()}`;
  async function saveLayout() {
    const name = await frame().ask('Name of this slide layout', `My layout ${layouts().length + 1}`);
    if (!name?.trim()) return;
    activeDoc().layouts = [...layouts(), places.makeLayout(slideNow(), name, makeId())];
    keep('Saved. Find it under Layouts, for this presentation');
  }
  function useOn(slide, own) {
    places.useLayout(slide, own, slideObjectsService.createShapeId);
    return slide;
  }
  function useLayout(own) {
    useOn(slideNow(), own);
    keep(`This slide has the layout ${own.name}`);
  }
  function newSlide(own) {
    const doc = activeDoc();
    doc.slides.splice(doc.current + 1, 0, useOn(slideService.createSlide({ title: '', body: '' }), own));
    doc.current += 1;
    keep();
  }
  function layoutsDialog() {
    const { make, dialog } = frame();
    const rows = layouts().map(own => {
      const button = (text, action) => {
        const made = make('button', { type: 'button', text });
        made.setAttribute('aria-label', `${text}: ${own.name}`);
        made.addEventListener('click', () => {
          box.close();
          action();
        });
        return made;
      };
      const sample = useOn({ title: 'Title', body: 'Text', objects: [] }, own);
      return make('div', { className: 'deck-layout-row' }, [
        drawSmall(sample),
        make('b', { text: own.name }),
        button('New slide', () => newSlide(own)),
        button('Use here', () => useLayout(own)),
        button('Delete', () => {
          activeDoc().layouts = layouts().filter(({ id }) => id !== own.id);
          if (!activeDoc().layouts.length) delete activeDoc().layouts;
          keep('The layout is gone. Slides made with it stay as they are');
        })
      ]);
    });
    const make1 = make('button', {
      type: 'button',
      text: 'Make a layout from this slide…'
    });
    const move = make('button', {
      type: 'button',
      text: 'Move the title and text of this slide'
    });
    const box = dialog({
      title: 'My slide layouts',
      content: [
        make('p', {
          text: 'Arrange a slide the way you like: move its title and text, choose a background, and add shapes or a logo. Then save it as a layout, and use it for new slides.'
        }),
        ...rows,
        make('div', { className: 'deck-layout-actions' }, [move, make1])
      ]
    });
    box.classList.add('deck-design-dialog');
    make1.addEventListener('click', () => {
      box.close();
      void saveLayout();
    });
    move.addEventListener('click', () => {
      box.close();
      togglePlacing();
    });
  }

  /* ---------- the place of the title and the text ---------- */
  let isPlacing = false;
  const definitionOf = slide => slideService.getSlideLayoutDefinition(slide.layout);
  function togglePlacing() {
    isPlacing = !isPlacing;
    keep(isPlacing ? 'Drag the boxes of the title and text, or their corners. Press Esc when you are done' : '');
  }
  function drawPlaces(stage) {
    if (!isPlacing) return;
    const { make } = frame();
    const slide = slideNow();
    const now = places.layoutFor(slide, definitionOf(slide));
    for (const [part, caption] of [
      ['title', 'Title'],
      ['body', 'Text']
    ]) {
      if (now[part].hidden) continue;
      const start = places.placeOf(now[part]);
      const box = make('div', { className: 'deck-place', tabIndex: 0 }, [
        make('span', { text: caption }),
        ...['nw', 'ne', 'sw', 'se'].map(corner => make('i', { className: `is-${corner}` }))
      ]);
      box.setAttribute('role', 'group');
      box.setAttribute('aria-label', `${caption} box. Arrow keys move it, and Shift with arrow keys makes it larger or smaller`);
      const show = at =>
        Object.assign(box.style, {
          left: `${at.x / 12.8}%`,
          top: `${at.y / 7.2}%`,
          width: `${at.width / 12.8}%`,
          height: `${at.height / 7.2}%`
        });
      show(start);
      const tidy = at => {
        const width = Math.max(40, Math.min(1280, at.width));
        const height = Math.max(24, Math.min(720, at.height));
        return {
          x: Math.round(Math.max(0, Math.min(1280 - width, at.x))),
          y: Math.round(Math.max(0, Math.min(720 - height, at.y))),
          width: Math.round(width),
          height: Math.round(height)
        };
      };
      const save = at => {
        slide.places = { ...slide.places, [part]: tidy(at) };
        keep();
      };
      box.addEventListener('pointerdown', event => {
        event.preventDefault();
        event.stopPropagation();
        box.setPointerCapture(event.pointerId);
        const corner = event.target.className.replace('is-', '');
        const scale = 1280 / stage.getBoundingClientRect().width;
        const [x0, y0] = [event.clientX, event.clientY];
        let at = start;
        const move = going => {
          const [dx, dy] = [(going.clientX - x0) * scale, (going.clientY - y0) * scale];
          at =
            corner.length !== 2
              ? { ...start, x: start.x + dx, y: start.y + dy }
              : {
                  x: corner[1] === 'w' ? start.x + dx : start.x,
                  y: corner[0] === 'n' ? start.y + dy : start.y,
                  width: start.width + (corner[1] === 'w' ? -dx : dx),
                  height: start.height + (corner[0] === 'n' ? -dy : dy)
                };
          at = tidy(at);
          show(at);
        };
        box.addEventListener('pointermove', move);
        box.addEventListener(
          'pointerup',
          () => {
            box.removeEventListener('pointermove', move);
            if (at !== start) save(at);
          },
          { once: true }
        );
      });
      box.addEventListener('keydown', event => {
        const [dx, dy] =
          {
            ArrowLeft: [-10, 0],
            ArrowRight: [10, 0],
            ArrowUp: [0, -10],
            ArrowDown: [0, 10]
          }[event.key] || [];
        if (dx === undefined) return;
        event.preventDefault();
        event.stopPropagation();
        save(event.shiftKey ? { ...start, width: start.width + dx, height: start.height + dy } : { ...start, x: start.x + dx, y: start.y + dy });
        document.querySelectorAll('.deck-place')[part === 'title' ? 0 : document.querySelectorAll('.deck-place').length - 1]?.focus();
      });
      stage.append(box);
    }
  }
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && isPlacing && !document.querySelector('dialog[open]')) togglePlacing();
  });

  /* ---------- background of one slide ---------- */
  const setBackdrop = backdrop => {
    const slide = slideNow();
    if (backdrop) slide.backdrop = backdrop;
    else delete slide.backdrop;
    keep();
  };
  const COLOURS = [
    ['White', '#FFFFFF'],
    ['Soft orange', '#F6EDE6'],
    ['Soft blue', '#DCE9FA'],
    ['Soft green', '#DDF1E4'],
    ['Soft yellow', '#FFF4CE'],
    ['Orange', '#B24A00'],
    ['Blue', '#2B52C0'],
    ['Green', '#107C41'],
    ['Navy', '#1B2A4E'],
    ['Black', '#1F1F24']
  ];
  function backgroundMenu(button) {
    const now = slideNow().backdrop;
    const same = backdrop => JSON.stringify(now) === JSON.stringify(backdrop);
    frame().menu(button, 'Background of this slide', [
      {
        caption: 'As the theme',
        swatch: '',
        current: !now,
        pick: () => setBackdrop(null)
      },
      ...COLOURS.map(([caption, colour]) => ({
        caption,
        swatch: colour,
        current: same({ colour }),
        pick: () => setBackdrop({ colour })
      })),
      ...window.BrightdeskSlideLooks.PRESET_GRADIENTS.map(([caption, gradient]) => ({
        caption,
        swatch: places.cssOf(gradient),
        current: same({ gradient }),
        pick: () => setBackdrop({ gradient })
      })),
      ...window.BrightdeskDeckWords.moreColours(colour => setBackdrop({ colour }), now?.colour),
      {
        caption: 'Use on every slide',
        pick: () => {
          for (const slide of activeDoc().slides) {
            if (now) slide.backdrop = structuredClone(now);
            else delete slide.backdrop;
          }
          keep('Every slide has this background');
        }
      }
    ]);
  }
  function addDesignTools(toolbar) {
    const { group, large } = frame();
    const custom = group(toolbar, 'This slide');
    large(custom, 'palette', 'Background', backgroundMenu, {
      menu: true,
      pressed: Boolean(slideNow().backdrop)
    });
    large(custom, 'move', 'Move title and text', togglePlacing, {
      pressed: isPlacing,
      hint: 'Put the title and text of this slide somewhere else'
    });
    const ideas = group(toolbar, 'Layouts');
    large(ideas, 'idea', 'Layout ideas', ideasDialog, {
      hint: 'Other ways to show what is on this slide, worked out on this computer'
    });
    large(ideas, 'slideLayout', 'My layouts', layoutsDialog, {
      hint: 'Make slide layouts of your own and use them for new slides'
    });
  }

  /* ---------- accessibility checker ---------- */
  let panel = null;
  function putRight(problem) {
    const slide = activeDoc().slides[problem.slide];
    const item = problem.item && slide.objects.find(({ id }) => id === problem.item);
    const set = changes => {
      if (item) slideObjectsService.updateSlideObject(slide, item.id, changes);
      else window.BrightdeskSlideTextStyle.setTextStyle(slide, problem.part, changes);
    };
    if (problem.fix === 'header') set({ header: true });
    if (problem.fix === 'sound') set({ auto: false });
    if (problem.fix === 'size') set({ size: problem.size });
    if (problem.fix === 'contrast') set({ colour: checker.bestInk(problem.behind) });
  }
  function go(problem) {
    activeDoc().current = problem.slide;
    renderSlides();
    if (problem.item) selectSlideShape(problem.item);
    renderToolbar();
  }
  async function fix(problem) {
    go(problem);
    if (problem.fix === 'describe') {
      const item = slideNow().objects.find(({ id }) => id === problem.item);
      const words = await frame().ask('Describe this for people who cannot see it', '', { lines: 3 });
      if (!words?.trim()) return;
      slideObjectsService.updateSlideObject(slideNow(), item.id, {
        label: words.trim().slice(0, 500)
      });
    } else putRight(problem);
    keep();
    drawProblems();
  }
  function drawProblems() {
    const { make } = frame();
    const found = checker.check(activeDoc(), state.slideTheme);
    const many = `${found.length} ${found.length === 1 ? 'thing' : 'things'} to look at`;
    const rows = found.slice(0, 200).map(problem => {
      const button = (text, action) => {
        const made = make('button', { type: 'button', text });
        made.setAttribute('aria-label', `${text}: slide ${problem.slide + 1}, ${problem.problem}`);
        made.addEventListener('click', action);
        return made;
      };
      return make('li', {}, [
        make('b', { text: `Slide ${problem.slide + 1}: ${problem.problem}` }),
        make('p', { text: problem.why }),
        make('div', {}, [
          button('Show', () => go(problem)),
          ...(problem.fix ? [button(problem.fix === 'describe' ? 'Describe…' : 'Put it right', () => void fix(problem))] : [])
        ])
      ]);
    });
    panel.querySelector('[role=status]').textContent = found.length
      ? many
      : 'Nothing was found. Do listen to the slides yourself too: a checker does not see everything.';
    panel.querySelector('ul').replaceChildren(...rows);
  }
  function toggleChecker() {
    if (panel) {
      panel.remove();
      panel = null;
      renderToolbar();
      return;
    }
    const { make, icon } = frame();
    const close = make('button', { type: 'button', title: 'Close' }, [icon('close', 16)]);
    close.setAttribute('aria-label', 'Close the accessibility checker');
    close.addEventListener('click', toggleChecker);
    const again = make('button', { type: 'button', text: 'Check again' });
    again.addEventListener('click', drawProblems);
    const status = make('p', {});
    status.setAttribute('role', 'status');
    panel = make('section', { className: 'deck-checker' }, [make('header', {}, [make('h2', { text: 'Accessibility' }), close]), status, make('ul', {}), again]);
    panel.setAttribute('aria-label', 'Accessibility checker');
    document.body.append(panel);
    drawProblems();
    renderToolbar();
  }
  const addCheckerTool = toolbar =>
    frame().large(frame().group(toolbar, 'Accessibility'), 'accessibility', 'Check accessibility', toggleChecker, {
      pressed: Boolean(panel),
      hint: 'Finds what some people could not see, read or use'
    });

  const STYLES = `
html.bd-slides .bd-dialog.deck-design-dialog { width: min(820px, 94vw); max-width: none; }
html.bd-slides .deck-ideas { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; max-height: 58vh; padding: 3px; overflow: auto; }
html.bd-slides .bd-dialog .deck-ideas button { display: grid; gap: 6px; height: auto; min-height: 0; margin: 0; padding: 6px; text-align: center; border: 2px solid transparent; border-radius: 6px; }
html.bd-slides .bd-dialog .deck-ideas button[aria-pressed='true'] { border-color: var(--bd-accent2); }
html.bd-slides :is(.deck-ideas, .deck-layout-row) .slide-thumbnail-preview { position: relative; display: block; width: 100%; aspect-ratio: 16 / 9; overflow: hidden; border: 1px solid var(--bd-rule); container-type: inline-size; }
html.bd-slides .deck-layout-row { display: grid; grid-template-columns: 150px 1fr auto auto auto; gap: 8px; align-items: center; padding: 8px 0; border-bottom: 1px solid var(--bd-rule); }
html.bd-slides .deck-layout-row b { overflow-wrap: anywhere; }
html.bd-slides .bd-dialog :is(.deck-layout-row, .deck-layout-actions) button { margin: 0; }
html.bd-slides .deck-layout-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
html.bd-slides .deck-place { position: absolute; z-index: 30; box-sizing: border-box; background: rgb(43 82 192 / .07); border: 2px dashed #2b52c0; cursor: move; touch-action: none; }
html.bd-slides .deck-place:focus-visible { outline: 3px solid #f2994a; outline-offset: 2px; }
html.bd-slides .deck-place span { position: absolute; top: 2px; left: 4px; padding: 1px 6px; color: #fff; background: #2b52c0; border-radius: 3px; font: 600 11px Inter, sans-serif; pointer-events: none; }
html.bd-slides .deck-place i { position: absolute; width: 14px; height: 14px; background: #fff; border: 2px solid #2b52c0; border-radius: 50%; }
html.bd-slides .deck-place .is-nw { top: -8px; left: -8px; cursor: nwse-resize; }
html.bd-slides .deck-place .is-ne { top: -8px; right: -8px; cursor: nesw-resize; }
html.bd-slides .deck-place .is-sw { bottom: -8px; left: -8px; cursor: nesw-resize; }
html.bd-slides .deck-place .is-se { right: -8px; bottom: -8px; cursor: nwse-resize; }
html.bd-slides .deck-checker { position: fixed; z-index: 40; top: 200px; right: 14px; bottom: 50px; display: flex; flex-direction: column; gap: 8px; width: 330px; padding: 14px; color: var(--bd-ink2); background: var(--bd-field); border: 1px solid var(--bd-rule); border-radius: 8px; box-shadow: 0 10px 30px rgb(0 0 0 / .22); font-size: 13px; }
html.bd-slides .deck-checker header { display: flex; align-items: center; justify-content: space-between; }
html.bd-slides .deck-checker h2 { margin: 0; font-size: 16px; }
html.bd-slides .deck-checker p { margin: 0; }
html.bd-slides .deck-checker ul { flex: 1; margin: 0; padding: 0; overflow: auto; list-style: none; }
html.bd-slides .deck-checker li { display: grid; gap: 5px; padding: 10px 2px; border-top: 1px solid var(--bd-rule); }
html.bd-slides .deck-checker li p { color: var(--bd-quiet); }
html.bd-slides .deck-checker li div { display: flex; gap: 6px; }
html.bd-slides .deck-checker button { min-height: 28px; padding: 3px 10px; color: var(--bd-ink2); background: var(--bd-field); border: 1px solid var(--bd-rule); border-radius: 5px; font: inherit; cursor: pointer; }
html.bd-slides .deck-checker button:hover { background: var(--bd-hover); }
html.bd-slides .deck-checker header button { display: grid; place-items: center; width: 30px; padding: 0; border: 0; }`;
  if (typeof CSSStyleSheet === 'function') {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }

  window.BrightdeskDeckDesign = Object.freeze({
    drawSmall,
    drawPlaces,
    togglePlacing,
    ideasDialog,
    layoutsDialog,
    layouts,
    useLayout,
    addDesignTools,
    toggleChecker,
    addCheckerTool
  });
})();

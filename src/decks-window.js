// The separate Brightdesk Decks window: ribbon, slide pane, large slide, shape pane, notes and bottom bar.
(() => {
  'use strict';

  const frame = window.BrightdeskFrame;
  const { make, tool, group, stack, choice, menu, large } = frame;
  const SLIDE_WIDTH = 13.333;
  const SLIDE_HEIGHT = 7.5;
  const THEMES = [
    ['midnight', 'Midnight', '#242746'],
    ['paper', 'Paper', '#ffffff'],
    ['lavender', 'Lavender', '#e9e8fb']
  ];
  const ZOOM = { min: 40, max: 200, step: 10 };
  let zoom = 100;
  let showNotes = true;
  let sorter = false;
  let shownObject = null;
  let status = null;

  const deck = () => activeDoc();
  const slideNow = () => deck().slides[deck().current];

  /* ---------- the same places and sizes as the PowerPoint file that Decks saves ---------- */
  function placeWords(element, part) {
    const { x, y, w, h, fontSize, align, valign } = part;
    Object.assign(element.style, {
      left: `${(x / SLIDE_WIDTH) * 100}%`,
      top: `${(y / SLIDE_HEIGHT) * 100}%`,
      width: `${(w / SLIDE_WIDTH) * 100}%`,
      height: `${(h / SLIDE_HEIGHT) * 100}%`,
      fontSize: `${((fontSize / 72 / SLIDE_WIDTH) * 100).toFixed(3)}cqw`,
      textAlign: align,
      alignContent: valign === 'mid' ? 'center' : 'start'
    });
  }

  function placeSlide(stage, layout, title, body) {
    const parts = slideService.getSlideLayoutDefinition(layout || slideService.DEFAULT_SLIDE_LAYOUT);
    placeWords(title, parts.title);
    placeWords(body, parts.body);
  }

  /* ---------- screen ---------- */
  function fitSlide() {
    const canvas = slideWrap.querySelector('.deck-canvas');
    const stage = canvas?.querySelector('.slide-stage');
    if (!stage) return;
    const width = Math.min(canvas.clientWidth - 48, ((canvas.clientHeight - 40) * 16) / 9);
    stage.style.width = `${Math.max(240, (width * zoom) / 100)}px`;
  }

  function setZoom(value) {
    zoom = Math.max(ZOOM.min, Math.min(ZOOM.max, value));
    fitSlide();
    showStatus();
  }

  function showStatus() {
    if (!status) return;
    const doc = deck();
    status.place.textContent = `Slide ${doc.current + 1} of ${doc.slides.length}`;
    const words = `${slideNow().title} ${slideNow().body}`.match(/\S+/g)?.length || 0;
    status.words.textContent = `${words} word${words === 1 ? '' : 's'}`;
    status.zoom.value = String(zoom);
    status.percent.textContent = `${zoom}%`;
    status.notes.setAttribute('aria-pressed', String(showNotes));
    status.normal.setAttribute('aria-pressed', String(!sorter));
    status.sorter.setAttribute('aria-pressed', String(sorter));
  }

  function arrange() {
    const workspace = slideWrap.querySelector('.slide-workspace');
    const main = workspace.querySelector('.slide-main');
    const stage = main.querySelector('.slide-stage');
    placeSlide(stage, stage.dataset.layout, stage.querySelector('.slide-title'), stage.querySelector('.slide-body'));
    stage.querySelector('.slide-title').placeholder = 'Click to add a title';
    stage.querySelector('.slide-body').placeholder = 'Click to add text';
    const canvas = make('div', { className: 'deck-canvas' }, [stage]);
    canvas.addEventListener('pointerdown', event => {
      if (event.target !== canvas && event.target !== stage) return;
      if (!state.selectedSlideObjectIds.length) return;
      state.selectedSlideObjectId = null;
      state.selectedSlideObjectIds = [];
      renderSlides();
      renderToolbar();
    });
    const notes = main.querySelector('.slide-notes');
    notes.hidden = !showNotes;
    notes.querySelector('textarea').placeholder = 'Click to add notes';
    main.prepend(canvas);
    workspace.classList.toggle('is-sorter', sorter);
    const pane = main.querySelector('.slide-object-controls');
    pane.hidden = !selectedSlideObject();
    workspace.classList.toggle('has-pane', !pane.hidden);
    workspace.append(pane);

    const doc = deck();
    workspace.querySelectorAll('.slide-thumbnail-item').forEach((item, index) => {
      const preview = item.querySelector('.slide-thumbnail-preview');
      const slide = doc.slides[index];
      preview.classList.add(`theme-${state.slideTheme}`);
      preview.style.fontFamily = slideTypography.fontFamilyStack(slide.fontFamily);
      placeSlide(
        preview,
        preview.dataset.layout,
        preview.querySelector('.slide-thumbnail-preview-title'),
        preview.querySelector('.slide-thumbnail-preview-body')
      );
      item.querySelector('.slide-thumbnail-caption').textContent = String(index + 1);
      item.draggable = true;
      item.addEventListener('dblclick', () => showSorter(false));
      item.addEventListener('dragstart', event => {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('application/x-brightdesk-slide', String(index));
      });
      item.addEventListener('dragover', event => {
        if (!event.dataTransfer.types.includes('application/x-brightdesk-slide')) return;
        event.preventDefault();
        item.classList.add('is-target');
      });
      item.addEventListener('dragleave', () => item.classList.remove('is-target'));
      item.addEventListener('drop', event => {
        const from = event.dataTransfer.getData('application/x-brightdesk-slide');
        if (from === '') return;
        event.preventDefault();
        if (Number(from) !== index) reorderSlide(Number(from), index);
      });
    });
    workspace.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
    fitSlide();
    showStatus();
    // The Shape Format tab appears with a chosen shape and goes away with it.
    if (Boolean(shownObject) !== Boolean(state.selectedSlideObjectId)) {
      if (state.selectedSlideObjectId) state.ribbonTab = 'shape';
      else if (state.ribbonTab === 'shape') state.ribbonTab = 'home';
      shownObject = state.selectedSlideObjectId;
      renderToolbar();
    }
  }

  function addBottomBar() {
    const part = (tag, properties) => make(tag, properties);
    const step = (caption, sign, by) => {
      const button = make('button', {
        type: 'button',
        text: sign,
        title: caption
      });
      button.setAttribute('aria-label', caption);
      button.addEventListener('click', () => setZoom(zoom + by));
      return button;
    };
    const view = (icon, caption, action) => {
      const button = make('button', { type: 'button', title: caption }, [frame.icon(icon, 16)]);
      button.setAttribute('aria-label', caption);
      button.addEventListener('click', action);
      return button;
    };
    status = {
      normal: view('slideLayout', 'Normal view', () => showSorter(false)),
      sorter: view('grid', 'Slide sorter', () => showSorter(true)),
      place: part('span', {}),
      words: part('span', {}),
      notes: make('button', { type: 'button', text: 'Notes' }),
      show: view('play', 'Slide show from this slide', () => void presentSlides()),
      zoom: make('input', {
        type: 'range',
        min: ZOOM.min,
        max: ZOOM.max,
        step: ZOOM.step,
        value: 100
      }),
      percent: part('span', {})
    };
    status.zoom.setAttribute('aria-label', 'Zoom');
    status.zoom.addEventListener('input', () => setZoom(Number(status.zoom.value)));
    status.notes.addEventListener('click', toggleNotes);
    const fit = make('button', { type: 'button', text: 'Fit' });
    fit.title = 'Fit the slide to the window';
    fit.addEventListener('click', () => setZoom(100));
    const bar = make('div', { className: 'bd-bottom' }, [
      status.place,
      status.words,
      make('span', { className: 'bd-bottom-space' }),
      status.notes,
      status.normal,
      status.sorter,
      status.show,
      step('Zoom out', '−', -ZOOM.step),
      status.zoom,
      step('Zoom in', '+', ZOOM.step),
      status.percent,
      fit
    ]);
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Slide and zoom');
    $('workspace').append(bar);
  }

  function showSorter(value) {
    sorter = value;
    renderSlides();
    renderToolbar();
  }

  function toggleNotes() {
    showNotes = !showNotes;
    renderSlides();
    renderToolbar();
  }

  /* ---------- commands ---------- */
  function useClipboard(command) {
    if (!document.activeElement?.matches('textarea, input')) {
      frame.showMessage('Click in the words first.');
      return;
    }
    void window.brightdesk.useClipboard(command);
  }

  async function findWords() {
    const words = (await frame.ask('Find in this presentation', '', { action: 'Find' }))?.trim().toLowerCase();
    if (!words) return;
    const doc = deck();
    const order = doc.slides.map((_, index) => (doc.current + 1 + index) % doc.slides.length);
    const found = order.find(index => `${doc.slides[index].title} ${doc.slides[index].body} ${doc.slides[index].notes || ''}`.toLowerCase().includes(words));
    if (found === undefined) {
      frame.showMessage('Nothing matches that.');
      return;
    }
    doc.current = found;
    renderSlides();
    renderToolbar();
    frame.showMessage(`Found on slide ${found + 1}`);
  }

  async function presentFrom(index) {
    deck().current = index;
    renderSlides();
    await presentSlides();
  }

  const SHAPES = [
    ['rectangle', 'Rectangle', () => insertSlideShape('rectangle')],
    ['ellipse', 'Ellipse', () => insertSlideShape('ellipse')],
    [
      'triangle',
      'Triangle',
      () =>
        insertSlideShape('polygon', {
          sides: 3,
          label: t('slides.shapeTriangle')
        })
    ],
    ['star', 'Star', () => insertSlideShape('star')],
    [
      'arrow',
      'Arrow',
      () => {
        insertSlideConnector();
        updateSelectedSlideShape(state.selectedSlideObjectId, { endArrow: true });
      }
    ]
  ];

  const colours = (button, caption, key) =>
    menu(
      button,
      caption,
      [
        ['Amber', '#B24A00'],
        ['Violet', '#7C50C0'],
        ['Blue', '#2B52C0'],
        ['Green', '#1F7A4D'],
        ['Teal', '#0A665E'],
        ['Red', '#B3261E'],
        ['Navy', '#22304A'],
        ['Grey', '#9A9AA5'],
        ['White', '#FFFFFF']
      ].map(([name, value]) => ({
        caption: name,
        swatch: value,
        pick: () =>
          updateSelectedSlideShape(state.selectedSlideObjectId, {
            [key]: value
          })
      }))
    );

  /* ---------- ribbon ---------- */
  const ribbon = {
    home(toolbar) {
      const clipboard = group(toolbar, 'Clipboard');
      large(clipboard, 'paste', 'Paste', () => useClipboard('paste'));
      const clips = stack(clipboard);
      tool(clips, {
        icon: 'cut',
        caption: 'Cut',
        size: 'small',
        action: () => useClipboard('cut')
      });
      tool(clips, {
        icon: 'copy',
        caption: 'Copy',
        size: 'small',
        action: () => useClipboard('copy')
      });
      const slides = group(toolbar, 'Slides');
      large(slides, 'slideAdd', 'New slide', addSlide);
      const more = stack(slides);
      choice(more, {
        caption: 'Slide layout',
        width: 138,
        value: slideNow().layout || slideService.DEFAULT_SLIDE_LAYOUT,
        choices: [
          ['title-slide', t('slides.layoutTitleSlide')],
          ['title-and-content', t('slides.layoutTitleContent')],
          ['section-header', t('slides.layoutSectionHeader')]
        ],
        pick: layout => {
          slideService.setSlideLayout(slideNow(), layout);
          persist();
          renderSlides();
        }
      });
      tool(more, {
        icon: 'duplicate',
        caption: 'Duplicate',
        size: 'small',
        action: duplicateSlide
      });
      tool(more, {
        icon: 'trash',
        caption: 'Delete',
        size: 'small',
        action: deleteSlide,
        disabled: deck().slides.length < 2
      });
      choice(group(toolbar, 'Font'), {
        caption: 'Slide font',
        width: 168,
        value: slideTypography.getSlideFontFamily(slideNow()) || '',
        choices: [['', 'Theme font (Inter)'], ...slideTypography.FONT_FAMILIES.map(name => [name, name])],
        pick: family => {
          const doc = deck();
          doc.slides[doc.current] = slideTypography.setSlideFontFamily(slideNow(), family);
          persist();
          renderSlides();
        }
      });
      const drawing = group(toolbar, 'Drawing');
      large(
        drawing,
        'rectangle',
        'Shapes',
        button =>
          menu(
            button,
            'Shapes',
            SHAPES.map(([, caption, pick]) => ({ caption, pick }))
          ),
        { menu: true }
      );
      large(group(toolbar, 'Editing'), 'find', 'Find', () => void findWords());
      window.BrightdeskDictation.addTool(group(toolbar, 'Voice'));
    },
    insert(toolbar) {
      const slides = group(toolbar, 'Slides');
      large(slides, 'slideAdd', 'New slide', addSlide);
      large(slides, 'slideLayout', 'Title slide', () => {
        addSlideWithContent('Title', 'Add a subtitle');
        slideService.setSlideLayout(slideNow(), 'title-slide');
        persist();
        renderSlides();
      });
      const shapes = group(toolbar, 'Shapes');
      SHAPES.forEach(([icon, caption, action]) => large(shapes, icon, caption, action));
    },
    design(toolbar) {
      const themes = group(toolbar, 'Themes');
      THEMES.forEach(([id, caption, colour]) => {
        const button = tool(themes, {
          mark: 'Aa',
          caption,
          size: 'large',
          pressed: state.slideTheme === id,
          action: () => chooseTheme(id)
        });
        button.classList.add('deck-theme');
        button.querySelector('.bd-mark').style.cssText = `background:${colour};color:${id === 'midnight' ? '#fff' : '#232327'}`;
      });
    },
    slideShow(toolbar) {
      const show = group(toolbar, 'Start slide show');
      large(show, 'play', 'From beginning', () => void presentFrom(0));
      large(show, 'play', 'From this slide', () => void presentSlides());
    },
    review(toolbar) {
      frame.addReviewTab(toolbar, {
        check: checkCurrentDocumentSpelling,
        dictionaries: state.installedDictionaries.length,
        words: 'the slides'
      });
    },
    view(toolbar) {
      frame.addAppearance(toolbar);
      const size = group(toolbar, 'Zoom');
      large(size, 'zoomOut', 'Zoom out', () => setZoom(zoom - ZOOM.step));
      large(size, 'zoomFit', 'Fit', () => setZoom(100));
      large(size, 'zoomIn', 'Zoom in', () => setZoom(zoom + ZOOM.step));
      const views = group(toolbar, 'Presentation views');
      large(views, 'slideLayout', 'Normal', () => showSorter(false), { pressed: !sorter });
      large(views, 'grid', 'Slide sorter', () => showSorter(true), { pressed: sorter });
      large(group(toolbar, 'Show'), 'page', 'Notes', toggleNotes, {
        pressed: showNotes
      });
    },
    help(toolbar) {
      frame.addHelpTab(toolbar, 'Brightdesk Decks', 'Your presentations stay on this device.');
    },
    shape(toolbar) {
      const line = selectedSlideObject()?.type === 'connector';
      const insert = group(toolbar, 'Insert shapes');
      large(
        insert,
        'rectangle',
        'Shapes',
        button =>
          menu(
            button,
            'Shapes',
            SHAPES.map(([, caption, pick]) => ({ caption, pick }))
          ),
        { menu: true }
      );
      const styles = stack(group(toolbar, 'Shape styles'));
      tool(styles, {
        icon: 'fill',
        caption: 'Shape fill',
        size: 'small',
        menu: true,
        disabled: line,
        action: button => colours(button, 'Shape fill', 'fill')
      });
      tool(styles, {
        icon: 'rectangle',
        caption: 'Shape outline',
        size: 'small',
        menu: true,
        action: button => colours(button, 'Shape outline', 'stroke')
      });
      const arrange = group(toolbar, 'Arrange');
      large(arrange, 'forward', 'Bring forward', () => moveSelectedSlideShape('forward'));
      large(arrange, 'backward', 'Send backward', () => moveSelectedSlideShape('backward'));
      const chosen = selectedSlideObjects();
      large(arrange, 'groupItems', 'Group', groupSelectedSlideObjects, {
        disabled: chosen.length < 2,
        hint: 'Hold Shift and click to choose more than one shape'
      });
      large(arrange, 'groupItems', 'Ungroup', ungroupSelectedSlideObjects, {
        disabled: !chosen.some(item => item.groupId)
      });
      large(group(toolbar, 'Remove'), 'trash', 'Delete', deleteSelectedSlideShape);
    }
  };

  function chooseTheme(id) {
    deck().theme = id;
    setSlideTheme(id);
    persist();
    renderToolbar();
  }

  /* ---------- paper, PDF and email ---------- */
  function printed() {
    return deck().slides.map(slide => {
      const title = make('div', {
        className: 'slide-title',
        text: slide.title || ''
      });
      const body = make('div', {
        className: 'slide-body',
        text: slide.body || ''
      });
      const page = make('section', { className: `slide-stage theme-${state.slideTheme}` }, [title, body]);
      page.style.fontFamily = slideTypography.fontFamilyStack(slide.fontFamily);
      placeSlide(page, slide.layout, title, body);
      slideShapesRenderer.renderSlideShapes(page, slide.objects || [], {
        decorative: true
      });
      return page;
    });
  }

  const asText = () =>
    deck()
      .slides.map((slide, index) =>
        [`${index + 1}. ${slide.title || 'Untitled slide'}`, slide.body, slide.notes && `Notes: ${slide.notes}`].filter(Boolean).join('\n')
      )
      .join('\n\n');

  // Moving between slides is not a change to save.
  const read = () => JSON.stringify(state.docs, (key, value) => (key === 'current' ? undefined : value));

  function start() {
    state.slideTheme = THEMES.some(([id]) => id === deck().theme) ? deck().theme : 'paper';
    slideService.normalizePresentation(deck());
    frame.start({
      id: 'slides',
      exportCaption: 'Save as PowerPoint file…',
      read,
      write: storeDocuments,
      restore: text => {
        const { current } = deck();
        state.docs = JSON.parse(text);
        deck().current = Math.min(current, deck().slides.length - 1);
        state.slideTheme = deck().theme || 'paper';
        render();
      },
      emailText: asText,
      printed,
      tabs: () => window.BrightdeskProductWindow.tabs,
      currentTab: () => state.ribbonTab,
      openTab: id => {
        state.ribbonTab = id;
        renderToolbar();
      },
      renderRibbon: () => renderToolbar()
    });
    addBottomBar();
    new ResizeObserver(fitSlide).observe(slideWrap);
    document.addEventListener('keydown', event => {
      if (event.target.matches?.('input, textarea, select') || document.querySelector('dialog[open]')) return;
      if ((event.key === 'Delete' || event.key === 'Backspace') && state.selectedSlideObjectIds.length) {
        event.preventDefault();
        deleteSelectedSlideShape();
      } else if (event.key === 'PageDown' || event.key === 'PageUp') {
        const next = deck().current + (event.key === 'PageDown' ? 1 : -1);
        if (!deck().slides[next]) return;
        event.preventDefault();
        deck().current = next;
        renderSlides();
        renderToolbar();
      } else if (event.key === 'F5') {
        event.preventDefault();
        void (event.shiftKey ? presentSlides() : presentFrom(0));
      }
    });
  }

  window.BrightdeskProductWindow = Object.freeze({
    start,
    arrange,
    get tabs() {
      const tabs = [
        ['home', 'Home'],
        ['insert', 'Insert'],
        ['design', 'Design'],
        ['slideShow', 'Slide Show'],
        ['review', 'Review'],
        ['view', 'View'],
        ['help', 'Help']
      ];
      return state.selectedSlideObjectId ? [...tabs, ['shape', 'Shape Format']] : tabs;
    },
    renderRibbon: (toolbar, tab) => (ribbon[tab] || ribbon.home)(toolbar)
  });
})();

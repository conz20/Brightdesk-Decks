// The separate Brightdesk Decks window: ribbon, slide pane, large slide, shape pane, notes and bottom bar.
(() => {
  'use strict';

  const frame = window.BrightdeskFrame;
  const { make, tool, group, stack, choice, menu, large } = frame;
  const textStyle = window.BrightdeskSlideTextStyle;
  const SLIDE = { width: 13.333, height: 7.5 };
  const RULER_KEY = 'brightdesk-decks-ruler';
  const THEMES = [
    ['midnight', 'Midnight', '#242746'],
    ['paper', 'Paper', '#ffffff'],
    ['lavender', 'Lavender', '#e9e8fb']
  ];
  const COLOURS = [
    ['Amber', '#B24A00'],
    ['Violet', '#7C50C0'],
    ['Blue', '#2B52C0'],
    ['Green', '#1F7A4D'],
    ['Teal', '#0A665E'],
    ['Red', '#B3261E'],
    ['Navy', '#22304A'],
    ['Grey', '#9A9AA5'],
    ['White', '#FFFFFF']
  ];
  const ZOOM = { min: 40, max: 200, step: 10 };
  let zoom = 100;
  let showNotes = true;
  let sorter = false;
  let shownObject = null;
  let status = null;
  let rulers = null;
  let showRuler = localStorage.getItem(RULER_KEY) !== 'off';
  // Dark slides while editing: off until chosen, kept on this device, and on the editing screen only.
  const darkView = window.BrightdeskSlideDarkView;
  let darkSlides = darkView.isOn(localStorage);
  darkView.apply(document.documentElement, darkSlides);
  // The box on the slide that the Font and Paragraph buttons change.
  let part = null;
  let partSlide = null;

  const deck = () => activeDoc();
  const slideNow = () => deck().slides[deck().current];

  /* ---------- the same places, sizes and look as the slide show and the PowerPoint file ---------- */
  const layoutOf = slide => slideService.getLayoutOf(slide);
  const paintMaster = (stage, slide, title) =>
    window.BrightdeskSlideMaster.paint(stage, {
      master: deck().master,
      theme: state.slideTheme,
      slide,
      index: deck().slides.indexOf(slide),
      title,
      readPicture: id => window.BrightdeskDeckTools.pictureAt(id)
    });
  // Only the slide being edited and the small pictures beside it are marked; paper, PDF and the show never are.
  const markTone = (element, slide) => darkView.mark(element, { slide, master: deck().master, theme: state.slideTheme });
  function drawPreview(preview, slide) {
    const title = preview.querySelector('.slide-thumbnail-preview-title');
    textStyle.drawSlide(slide, layoutOf(slide), title, preview.querySelector('.slide-thumbnail-preview-body'));
    paintMaster(preview, slide, title);
    markTone(preview, slide);
  }

  function drawStage() {
    const stage = slideWrap.querySelector('.deck-canvas .slide-stage');
    const slide = slideNow();
    const title = stage.querySelector('.slide-title');
    const body = stage.querySelector('.slide-body');
    textStyle.drawSlide(slide, layoutOf(slide), title, body, { own: true });
    // The title and text show their own words with their looks and bullets, where they are typed.
    title.redraw();
    body.redraw();
    paintMaster(stage, slide, title);
    markTone(stage, slide);
    window.BrightdeskDeckDesign.drawPlaces(stage);
  }

  /* ---------- screen ---------- */
  function fitSlide() {
    const canvas = slideWrap.querySelector('.deck-canvas');
    const stage = canvas?.querySelector('.slide-stage');
    if (!stage) return;
    const width = Math.min(canvas.clientWidth - 48, ((canvas.clientHeight - 40) * 16) / 9);
    stage.style.width = `${Math.max(240, (width * zoom) / 100)}px`;
    rulers.refresh();
  }

  function toggleRuler() {
    showRuler = !showRuler;
    localStorage.setItem(RULER_KEY, showRuler ? 'on' : 'off');
    rulers.refresh(showRuler);
    fitSlide();
    renderToolbar();
  }

  function toggleDarkSlides() {
    darkSlides = !darkSlides;
    darkView.setOn(localStorage, darkSlides);
    darkView.apply(document.documentElement, darkSlides);
    renderToolbar();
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
    const words =
      [slideNow().title, slideNow().body, ...(slideNow().objects || []).map(window.BrightdeskSlideContent.wordsOf)].join(' ').match(/\S+/g)?.length || 0;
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
    stage.querySelector('.slide-title').placeholder = window.BrightdeskWindowWords.say('Click to add title');
    stage.querySelector('.slide-body').placeholder = window.BrightdeskWindowWords.say(slideNow().layout === 'title-slide' ? 'Click to add subtitle' : 'Click to add text');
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
    notes.querySelector('textarea').placeholder = window.BrightdeskWindowWords.say('Click to add notes');
    rulers = window.BrightdeskDeckRulers.create(canvas, SLIDE);
    main.prepend(rulers.board);
    rulers.refresh(showRuler);
    if (partSlide !== slideNow().id) part = null;
    partSlide = slideNow().id;
    drawStage();
    stage.addEventListener('focusin', event => {
      const chosen = event.target.matches('.slide-title') ? 'title' : event.target.matches('.slide-body') ? 'body' : null;
      if (!chosen || chosen === part) return;
      part = chosen;
      renderToolbar();
    });
    stage.addEventListener('keydown', event => {
      const name = { b: 'bold', i: 'italic', u: 'underline' }[event.key.toLowerCase()];
      if (!name || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || !part) return;
      event.preventDefault();
      // With words chosen, only those words change, as in a text box.
      const words = window.BrightdeskDeckTools.chosenWords();
      if (words && window.BrightdeskDeckTools.styleWords({ [name]: !words.allOn(name) })) return;
      changeText({ [name]: !textNow()[name] });
    });
    workspace.classList.toggle('is-sorter', sorter);
    const pane = main.querySelector('.slide-object-controls');
    pane.hidden = !selectedSlideObject();
    workspace.classList.toggle('has-pane', !pane.hidden);
    workspace.append(pane);
    window.BrightdeskDeckExtras.arrange({ workspace, stage, pane });

    const doc = deck();
    workspace.querySelectorAll('.slide-thumbnail-item').forEach((item, index) => {
      const preview = item.querySelector('.slide-thumbnail-preview');
      const slide = doc.slides[index];
      preview.classList.add(`theme-${state.slideTheme}`);
      preview.style.fontFamily = slideTypography.fontFamilyStack(slide.fontFamily);
      drawPreview(preview, slide);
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
    window.BrightdeskDeckOutline.arrange(workspace);
    fitSlide();
    showStatus();
    window.BrightdeskDeckMotionTools.mark(stage);
    // The Shape Format tab appears with a chosen shape and goes away with it.
    if (shownObject !== state.selectedSlideObjectId) {
      if (state.selectedSlideObjectId && !shownObject && state.ribbonTab !== 'animations') state.ribbonTab = 'shape';
      else if (!state.selectedSlideObjectId && state.ribbonTab === 'shape') state.ribbonTab = 'home';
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
    const smaller = step('Zoom out', '−', -ZOOM.step);
    const larger = step('Zoom in', '+', ZOOM.step);
    const bar = make('div', { className: 'bd-bottom' }, [
      status.place,
      status.words,
      make('span', { className: 'bd-bottom-space' }),
      status.notes,
      status.normal,
      status.sorter,
      status.show,
      smaller,
      status.zoom,
      larger,
      status.percent,
      fit
    ]);
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Slide and zoom');
    $('workspace').append(bar);
    // The bottom bar is made after the language is chosen, so it is translated here.
    window.BrightdeskWindowWords.show(bar);
    window.BrightdeskStatusMenu.attach({
      bar,
      key: 'decks',
      locksAfter: status.words,
      items: [
        { id: 'place', caption: 'Slide number', parts: [status.place], value: () => status.place.textContent },
        { id: 'words', caption: 'Word count', parts: [status.words], value: () => status.words.textContent },
        {},
        { id: 'caps', caption: 'Caps Lock', lock: 'CapsLock', off: true },
        { id: 'num', caption: 'Num Lock', lock: 'NumLock', off: true },
        {},
        { id: 'notes', caption: 'Notes', parts: [status.notes] },
        { id: 'views', caption: 'View shortcuts', parts: [status.normal, status.sorter, status.show] },
        { id: 'slider', caption: 'Zoom slider', parts: [smaller, status.zoom, larger] },
        { id: 'zoom', caption: 'Zoom', parts: [status.percent], value: () => status.percent.textContent },
        { id: 'fit', caption: 'Zoom to fit', parts: [fit] }
      ]
    });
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
  const textNow = () => textStyle.readTextStyle(slideNow(), part || 'body', layoutOf(slideNow())[part || 'body']);

  function changeText(changes) {
    if (!part) return;
    textStyle.setTextStyle(slideNow(), part, changes);
    persist();
    drawStage();
    drawPreview(slideWrap.querySelectorAll('.slide-thumbnail-preview')[deck().current], slideNow());
    renderToolbar();
  }

  function addFontTools(toolbar) {
    const font = stack(group(toolbar, 'Font'), 'bd-rows');
    const names = stack(font, 'bd-row');
    // With words chosen in a text box while typing, the font tools are for those words only.
    const tools = window.BrightdeskDeckTools;
    const words = tools.chosenWords();
    // With the cursor in the title or text, the font is for those words. Otherwise it is for the whole slide.
    const fontNow = words ? words.look.font || '' : (part && textNow().font) || slideTypography.getSlideFontFamily(slideNow()) || '';
    // The shared font list finds its menus by this name, because their labels change with the language.
    choice(names, {
      caption: 'Slide font',
      width: 152,
      value: fontNow,
      choices: [['', 'Theme font (Inter)'], ...[...new Set([fontNow, ...slideTypography.FONT_FAMILIES])].filter(Boolean).map(name => [name, name])],
      pick: family => {
        if (tools.styleWords({ font: family || null })) return;
        if (part) {
          changeText({ font: family || null });
          return;
        }
        const doc = deck();
        doc.slides[doc.current] = slideTypography.setSlideFontFamily(slideNow(), family);
        for (const own of ['title', 'body']) if (slideNow().textStyle?.[own]?.font) textStyle.setTextStyle(slideNow(), own, { font: null });
        for (const item of slideNow().objects || []) delete item.font;
        persist();
        renderSlides();
      }
    }).dataset.fontMenu = 'font';
    const now = textNow();
    const look = words ? words.look : now;
    const usable = Boolean(words || part);
    const changeLook = changes => tools.styleWords(changes) || changeText(changes);
    const sizes = [...new Set([...textStyle.SIZES, look.size])].sort((one, two) => one - two);
    const size = choice(names, {
      caption: 'Text size',
      width: 74,
      value: String(look.size),
      choices: sizes.map(value => [String(value), String(value)]),
      pick: value => changeLook({ size: Number(value) })
    });
    size.dataset.fontMenu = 'size';
    size.disabled = !usable;
    const hint = caption => (usable ? caption : 'Click in the title or text first');
    const step = (container, mark, caption, by) =>
      tool(container, { mark, caption, hint: hint(caption), disabled: !usable, action: () => changeLook({ size: textStyle.stepSize(look.size, by) }) });
    step(names, 'A+', 'Larger text', 1);
    step(names, 'A−', 'Smaller text', -1);
    const looks = stack(font, 'bd-row');
    [
      ['bold', 'B', 'Bold'],
      ['italic', 'I', 'Italic'],
      ['underline', 'U', 'Underline']
    ].forEach(([name, mark, caption]) =>
      tool(looks, {
        mark,
        markClass: `is-${name}`,
        caption,
        hint: hint(caption),
        pressed: look[name],
        disabled: !usable,
        // Chosen words are switched on unless every one of them is on already.
        action: () => {
          const chosen = tools.chosenWords();
          changeLook({ [name]: chosen ? !chosen.allOn(name) : !now[name] });
        }
      })
    );
    tool(looks, {
      mark: 'A',
      markClass: 'is-coloured',
      caption: 'Text colour',
      hint: hint('Text colour'),
      menu: true,
      disabled: !usable,
      action: button =>
        menu(button, 'Text colour', [
          ...[['Theme colour', null], ...COLOURS].map(([caption, colour]) => ({
            caption,
            swatch: colour || '',
            current: look.colour === colour,
            pick: () => changeLook({ colour })
          })),
          ...window.BrightdeskDeckWords.moreColours(colour => changeLook({ colour }), look.colour)
        ])
    });
    const paragraph = stack(group(toolbar, 'Paragraph'), 'bd-rows');
    const lists = stack(paragraph, 'bd-row');
    [
      ['bullet', 'bullets', 'Bullets'],
      ['number', 'numbering', 'Numbering']
    ].forEach(([list, icon, caption]) =>
      tool(lists, {
        icon,
        caption,
        hint: hint(caption),
        pressed: now.list === list,
        disabled: !part,
        action: () => changeText({ list: now.list === list ? null : list })
      })
    );
    const sides = stack(paragraph, 'bd-row');
    [
      ['left', 'alignLeft', 'Align left'],
      ['center', 'alignCentre', 'Centre'],
      ['right', 'alignRight', 'Align right']
    ].forEach(([align, icon, caption]) =>
      tool(sides, { icon, caption, hint: hint(caption), pressed: now.align === align, disabled: !part, action: () => changeText({ align }) })
    );
  }

  function useClipboard(command) {
    if (!document.activeElement?.matches('textarea, input, .slide-title, .slide-body')) {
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
    ['rectangle', 'Rectangle'],
    ['ellipse', 'Ellipse', () => insertSlideShape('ellipse')],
    ['triangle', 'Triangle', () => insertSlideShape('polygon', { sides: 3, label: t('slides.shapeTriangle') })],
    ['star', 'Star', () => insertSlideShape('star')],
    ['line', 'Line'],
    ['arrow', 'Arrow'],
    ['elbow', 'Elbow arrow']
  ].map(([icon, caption, pick]) => [icon, caption, pick || (() => window.BrightdeskDeckExtras.insertForm(caption))]);
  const openShapes = () => window.BrightdeskDeckExtras.openShapes();

  const colours = (button, caption, key) => {
    const paint = value => updateSelectedSlideShape(state.selectedSlideObjectId, { [key]: value, ...(key === 'fill' ? { gradient: undefined } : {}) });
    menu(button, caption, [
      ...COLOURS.map(([name, value]) => ({ caption: name, swatch: value, pick: () => paint(value) })),
      ...window.BrightdeskDeckWords.moreColours(paint, selectedSlideObject()?.[key])
    ]);
  };

  function addShapeStyles(toolbar, item) {
    large(group(toolbar, 'Insert shapes'), 'rectangle', 'Shapes', openShapes);
    const styles = stack(group(toolbar, 'Shape styles'));
    tool(styles, {
      icon: 'fill',
      caption: 'Shape fill',
      size: 'small',
      menu: true,
      disabled: item?.type === 'connector',
      action: button => colours(button, 'Shape fill', 'fill')
    });
    tool(styles, { icon: 'rectangle', caption: 'Shape outline', size: 'small', menu: true, action: button => colours(button, 'Shape outline', 'stroke') });
  }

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
      window.BrightdeskDeckDrawing.addPainter(clipboard, 'look');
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
          ['section-header', t('slides.layoutSectionHeader')],
          ['title-only', 'Title only'],
          ['blank', 'Blank'],
          ...window.BrightdeskDeckDesign.layouts().map(own => [own.id, own.name])
        ],
        pick: layout => {
          const own = window.BrightdeskDeckDesign.layouts().find(({ id }) => id === layout);
          if (own) {
            window.BrightdeskDeckDesign.useLayout(own);
            return;
          }
          delete slideNow().places;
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
      window.BrightdeskDeckExtras.addSectionTool(stack(slides));
      addFontTools(toolbar);
      const drawing = group(toolbar, 'Drawing');
      large(drawing, 'rectangle', 'Shapes', openShapes);
      window.BrightdeskDeckDrawing.addArrangeMenu(drawing);
      const editing = group(toolbar, 'Editing');
      large(editing, 'find', 'Find', () => void findWords());
      large(editing, 'replace', 'Replace', window.BrightdeskDeckTools.replaceDialog);
      window.BrightdeskDictation.addTool(group(toolbar, 'Voice'));
    },
    insert(toolbar) {
      const slides = group(toolbar, 'Slides');
      large(slides, 'slideAdd', 'New slide', addSlide);
      const more = stack(slides);
      tool(more, {
        icon: 'slideLayout',
        caption: 'Title slide',
        size: 'small',
        action: () => {
          addSlideWithContent('', '');
          slideService.setSlideLayout(slideNow(), 'title-slide');
          persist();
          renderSlides();
        }
      });
      tool(more, { icon: 'pageNumber', caption: 'Footer and number', size: 'small', action: window.BrightdeskDeckMotionTools.masterDialog });
      tool(more, { icon: 'duplicate', caption: 'Reuse slides', size: 'small', action: () => void window.BrightdeskDeckFiles.reuseDialog() });
      const shapes = group(toolbar, 'Shapes');
      large(shapes, 'grid', 'All shapes', openShapes, { hint: 'More than 150 shapes, with a search box' });
      // The gallery has every other shape and line.
      const usual = [stack(shapes), stack(shapes)];
      SHAPES.slice(0, 6).forEach(([icon, caption, action], index) => tool(usual[Math.floor(index / 3)], { icon, caption, action, size: 'small' }));
      window.BrightdeskDeckTools.addInsertTools(toolbar);
    },
    draw: toolbar => window.BrightdeskDeckDrawing.drawTab(toolbar),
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
      window.BrightdeskDeckDesign.addDesignTools(toolbar);
    },
    transitions: toolbar => window.BrightdeskDeckMotionTools.transitionsTab(toolbar),
    animations: toolbar => window.BrightdeskDeckMotionTools.animationsTab(toolbar),
    slideShow(toolbar) {
      const show = group(toolbar, 'Start slide show');
      large(show, 'play', 'From beginning', () => void presentFrom(0));
      large(show, 'play', 'From this slide', () => void presentSlides());
      window.BrightdeskDeckShows.addShowTool(show);
      const setup = group(toolbar, 'Set up');
      const { showSetup = {} } = deck();
      large(setup, 'settings', 'Set up show', window.BrightdeskDeckShows.setupDialog, {
        pressed: Object.keys(showSetup).length > 0,
        hint: 'Let the show repeat, show it in a window, or show it without movement'
      });
      window.BrightdeskDeckSubtitles.addTool(setup);
      window.BrightdeskDeckMedia.addShowTools(toolbar);
    },
    review(toolbar) {
      frame.addReviewTab(toolbar, {
        check: checkCurrentDocumentSpelling,
        dictionaries: state.installedDictionaries.length,
        words: 'the slides'
      });
      window.BrightdeskDeckExtras.addCommentTools(toolbar);
      window.BrightdeskDeckDesign.addCheckerTool(toolbar);
      large(group(toolbar, 'Compare'), 'compare', 'Compare', () => void window.BrightdeskDeckFiles.compareDialog(), {
        hint: 'Shows what is different in another presentation, and takes over what you choose'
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
      large(views, 'list', 'Outline', window.BrightdeskDeckOutline.toggle, {
        pressed: window.BrightdeskDeckOutline.isOpen(),
        hint: 'The words of every slide in one list'
      });
      large(views, 'page', 'Reading view', () => void window.BrightdeskDeckShows.read(), { hint: 'Read the slides in a window, with their movement' });
      const show = group(toolbar, 'Show');
      large(show, 'ruler', 'Ruler', toggleRuler, { pressed: showRuler });
      large(show, 'page', 'Notes', toggleNotes, { pressed: showNotes });
      large(show, 'margins', 'Smart guides', window.BrightdeskDeckDrawing.toggleGuides, {
        pressed: window.BrightdeskDeckDrawing.usesGuides(),
        hint: 'Things you drag snap to the edges, middles and gaps of others (Alt+F9)'
      });
      large(show, 'theme-dark', 'Dark slides while editing', toggleDarkSlides, {
        pressed: darkSlides,
        hint: 'In dark mode, light slides show dark on screen while you edit. Files, printing and the slide show keep their colours'
      });
      large(group(toolbar, 'Master'), 'slideLayout', 'Slide master', window.BrightdeskDeckMotionTools.masterDialog);
    },
    developer: toolbar => addDecksMacroTools(toolbar),
    help(toolbar) {
      frame.addHelpTab(toolbar, 'Brightdesk Decks', 'Your presentations stay on this device.');
    },
    shape(toolbar) {
      const item = selectedSlideObject();
      const own = window.BrightdeskDeckTools.tabs[item?.type];
      if (own) own(toolbar, item);
      else addShapeStyles(toolbar, item);
      window.BrightdeskDeckDrawing.addLooks(toolbar);
      window.BrightdeskDeckZoom.addTools(toolbar, item);

      window.BrightdeskDeckExtras.addLinkTool(group(toolbar, 'Links'));
      const arrange = group(toolbar, 'Arrange');
      window.BrightdeskDeckDrawing.addArrangeTools(arrange);
      window.BrightdeskDeckDrawing.addMerge(arrange);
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
  const printLayouts = window.BrightdeskDecksPrintLayouts;
  let printLayout = null;
  const chooseLayout = (id, chosen) => {
    printLayout = id ? { id, chosen } : null;
  };

  function printed() {
    const drawn = printedSlides();
    if (!printLayout) return drawn;
    return printLayouts.build({ ...printLayout, slides: deck().slides, make, drawSlide: index => drawn[index] });
  }

  function printedSlides(list = deck().slides) {
    return list.map(slide => {
      const title = make('div', { className: 'slide-title' });
      const body = make('div', { className: 'slide-body' });
      const page = make('section', { className: `slide-stage theme-${state.slideTheme}` }, [title, body]);
      page.style.fontFamily = slideTypography.fontFamilyStack(slide.fontFamily);
      textStyle.drawSlide(slide, layoutOf(slide), title, body);
      paintMaster(page, slide, title);
      slideShapesRenderer.renderSlideShapes(page, slide.objects || [], {
        decorative: true
      });
      return page;
    });
  }

  const asText = () =>
    deck()
      .slides.map((slide, index) =>
        [
          `${index + 1}. ${slide.title || 'Untitled slide'}`,
          slide.body,
          ...(slide.objects || []).map(window.BrightdeskSlideContent.wordsOf),
          slide.notes && `Notes: ${slide.notes}`
        ]
          .filter(Boolean)
          .join('\n')
      )
      .join('\n\n');

  // Moving between slides is not a change to save.
  const read = () => JSON.stringify(state.docs, (key, value) => (key === 'current' ? undefined : value));

  const readDeck = () => JSON.stringify(state.docs.slides, (key, value) => (key === 'current' ? undefined : value));
  // Dark mode only chooses how new work starts: a template or blank presentation made in dark mode is dark, one made in
  // light mode is light. A presentation that is already made keeps the colours it was saved with in either mode.
  const isDarkMode = () => document.documentElement.classList.contains('bd-dark');
  const blankDeck = () => ({ ...clone(defaults.slides), ...(isDarkMode() ? { theme: 'midnight' } : {}) });

  function showDeck(presentation) {
    state.docs.slides = presentation;
    slideService.normalizePresentation(deck());
    deck().current = 0;
    state.selectedSlideObjectIds = [];
    state.slideTheme = THEMES.some(([id]) => id === deck().theme) ? deck().theme : 'paper';
    render();
  }

  // The tabs somebody hid or made under File, Options, Customise the ribbon.
  let ownRibbon = null;

  function start() {
    ownRibbon = window.BrightdeskOwnRibbon.create({
      id: 'slides',
      developerTab: decksDeveloperTab,
      usual: () => window.BrightdeskProductWindow.tabs,
      currentTab: () => state.ribbonTab,
      openTab: id => {
        state.ribbonTab = id;
        renderToolbar();
      }
    });
    const printStyles = new CSSStyleSheet();
    printStyles.replaceSync(printLayouts.STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, printStyles];
    state.slideTheme = THEMES.some(([id]) => id === deck().theme) ? deck().theme : 'paper';
    const ribbon = {
      currentTab: () => state.ribbonTab,
      openTab: id => {
        state.ribbonTab = id;
        renderToolbar();
      }
    };
    startDecksMacros();
    slideService.normalizePresentation(deck());
    startDecksMiniToolbar();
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
      pageWord: 'slide',
      exportItems: [
        {
          caption: 'File with a password',
          about: 'Locks a copy of the presentation, so only people with the password can open it.',
          drawing: 'slide',
          action: 'Lock',
          pick: () => window.BrightdeskDeckFiles.passwordDialog()
        },
        {
          caption: 'Handouts',
          about: 'Puts your slides and notes in a Word document, with the notes beside or below each slide, or lines to write on.',
          drawing: 'handout',
          action: 'Create',
          pick: () => window.BrightdeskDecksHandouts.create({ frame, title: deck().title, slides: deck().slides, chooseLayout })
        },
        {
          caption: 'Pictures of the slides',
          about: 'Saves every slide as a PNG picture in a folder you choose.',
          drawing: 'slide',
          action: 'Save',
          pick: () => window.BrightdeskDecksHandouts.savePictures({ frame, title: deck().title, chooseLayout })
        },
        {
          caption: 'Video',
          about: 'Makes an MP4 video with your transitions, animations, timings, voice and sounds.',
          drawing: 'slide',
          action: 'Create',
          pick: () => window.BrightdeskDeckMedia.videoDialog()
        },
        {
          caption: 'Animated GIF',
          about: 'Makes one moving picture of the slides, without sound, to put in a message or on a page.',
          drawing: 'slide',
          action: 'Create',
          pick: () => window.BrightdeskDeckMedia.videoDialog('gif')
        }
      ],
      layouts: {
        list: printLayouts.list,
        options: printLayouts.options,
        choose: chooseLayout
      },
      facts: () => [
        ['Slides', String(deck().slides.length)],
        ['Slides with notes', String(deck().slides.filter(slide => slide.notes?.trim()).length)]
      ],
      templates: {
        items: window.BrightdeskDecksTemplates.items,
        // The pictures on the New page stay light; the template opens in the version that matches the mode.
        build: id => window.BrightdeskDecksTemplates.build(id, { dark: isDarkMode() }),
        shape: '16 / 9',
        width: 250,
        first: 4,
        // Templates someone imported. One opens as a new presentation, through the same checks as any PowerPoint file.
        own: window.brightdesk.templates && {
          list: () => window.brightdesk.templates.list(),
          import: () => window.brightdesk.templates.import(),
          open: id => openFile(() => window.brightdesk.templates.open(id)),
          preview: id => window.brightdesk.templates.preview(id),
          remove: id => window.brightdesk.templates.remove(id),
          findOnline: () => window.brightdesk.templates.findOnline()
        }
      },
      documents: {
        store: 'brightdesk-decks-documents',
        caption: 'Blank presentation',
        read: readDeck,
        isBlank: text => JSON.parse(text).slides.every(slide => !slide.title?.trim() && !slide.body?.trim() && !slide.notes?.trim() && !slide.objects?.length),
        blank: () => showDeck(blankDeck()),
        restore: text => showDeck(JSON.parse(text)),
        open: openFile
      },
      settings: [
        {
          title: 'View',
          group: 'Display',
          drawing: 'view',
          items: ['Ruler', 'Notes', 'Smart guides', 'Dark slides while editing'].map(caption => window.BrightdeskSettingsPages.fromRibbon(ribbon, 'view', caption))
        },
        {
          title: 'Slide Show',
          group: 'Document',
          items: [window.BrightdeskSettingsPages.fromRibbon(ribbon, 'slideShow', 'Use timings and recordings')]
        },
        decksDeveloperTab.setting()
      ],
      developerTab: decksDeveloperTab,
      ownRibbon,
      tabs: () => window.BrightdeskProductWindow.tabs,
      currentTab: () => state.ribbonTab,
      openTab: id => {
        // The small numbers of the effects are only on the slide while their tab is open.
        const isMarked = [state.ribbonTab, id].includes('animations') && state.ribbonTab !== id;
        state.ribbonTab = id;
        renderToolbar();
        if (isMarked) renderSlides();
      },
      renderRibbon: () => renderToolbar()
    });
    addBottomBar();
    window.BrightdeskDeckTools.listen(slideWrap);
    window.BrightdeskDeckMedia.begin();
    window.BrightdeskDeckShows.begin();
    window.BrightdeskDeckZoom.begin({ chooseLayout });
    window.BrightdeskDeckTools.begin('brightdesk-decks-documents').catch(error => {
      console.error('The pictures could not be read.', error);
      frame.showMessage('The pictures in this presentation could not be read.');
    });
    new ResizeObserver(fitSlide).observe(slideWrap);
    document.addEventListener('keydown', event => {
      if (window.BrightdeskDeckTools.isTyping(event.target) || document.querySelector('dialog[open]')) return;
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

  // The small formatting bar over words chosen with the mouse, as in PowerPoint. Its buttons are worked
  // out as the Home ribbon's font and list tools are, so the bar and the ribbon always do the same thing.
  // The title and text of a slide are text fields, where the page has no selection to measure, so the
  // bar is placed at the mouse, as PowerPoint places it.
  function startDecksMiniToolbar() {
    const mini = window.BrightdeskMiniToolbar;
    const tools = window.BrightdeskDeckTools;
    if (!mini || !tools?.hasChosenWords) return;
    mini.start({
      editor: slideWrap,
      chosenBox: point => (point && tools.hasChosenWords() ? { left: point.x, top: point.y - 14, width: 0, height: 28 } : null),
      fill: bar => {
        const words = tools.chosenWords();
        const now = textNow();
        const look = words ? words.look : now;
        const changeLook = changes => tools.styleWords(changes) || changeText(changes);
        const step = (mark, caption, by) => tool(bar, { mark, caption, action: () => changeLook({ size: textStyle.stepSize(look.size, by) }) });
        step('A+', 'Larger text', 1);
        step('A−', 'Smaller text', -1);
        [
          ['bold', 'B', 'Bold'],
          ['italic', 'I', 'Italic'],
          ['underline', 'U', 'Underline']
        ].forEach(([name, mark, caption]) =>
          tool(bar, {
            mark,
            markClass: `is-${name}`,
            caption,
            pressed: look[name],
            // Chosen words are switched on unless every one of them is on already, as on the ribbon.
            action: () => {
              const chosen = tools.chosenWords();
              changeLook({ [name]: chosen ? !chosen.allOn(name) : !now[name] });
            }
          })
        );
        tool(bar, {
          mark: 'A',
          markClass: 'is-coloured',
          caption: 'Text colour',
          menu: true,
          action: button =>
            menu(button, 'Text colour', [
              ...[['Theme colour', null], ...COLOURS].map(([caption, colour]) => ({
                caption,
                swatch: colour || '',
                current: look.colour === colour,
                pick: () => changeLook({ colour })
              })),
              ...window.BrightdeskDeckWords.moreColours(colour => changeLook({ colour }), look.colour)
            ])
        });
        if (part)
          [
            ['bullet', 'bullets', 'Bullets'],
            ['number', 'numbering', 'Numbering']
          ].forEach(([list, icon, caption]) =>
            tool(bar, { icon, caption, pressed: now.list === list, action: () => changeText({ list: now.list === list ? null : list }) })
          );
      }
    });
  }

  window.BrightdeskProductWindow = Object.freeze({
    start,
    arrange,
    drawPreview,
    printedSlides,
    chooseLayout,
    get tabs() {
      const usual = [
        ['home', 'Home'],
        ['insert', 'Insert'],
        ['draw', 'Draw'],
        ['design', 'Design'],
        ['transitions', 'Transitions'],
        ['animations', 'Animations'],
        ['slideShow', 'Slide Show'],
        ['review', 'Review'],
        ['view', 'View'],
        ['help', 'Help']
      ];
      const tabs = decksDeveloperTab.among(usual, [window.BrightdeskDeveloperTab.ID, window.BrightdeskDeveloperTab.NAME]);
      return state.selectedSlideObjectId ? [...tabs, ['shape', window.BrightdeskDeckTools.tabName(selectedSlideObject())]] : tabs;
    },
    shownTabs: () => ownRibbon.tabs(window.BrightdeskProductWindow.tabs),
    renderRibbon: (toolbar, tab) => {
      if (!ownRibbon.draw(toolbar, tab)) (ribbon[tab] || ribbon.home)(toolbar);
      rulers?.refresh();
    }
  });
})();

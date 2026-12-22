// Outline view: the words of every slide in one list, next to the slide. What is typed here is on the slide at once.
/* global activeDoc, persist, renderSlides, renderToolbar, slideService */
(() => {
  'use strict';

  const KEY = 'brightdesk-decks-outline';
  const frame = () => window.BrightdeskFrame;
  const textStyle = () => window.BrightdeskSlideTextStyle;
  const isOpen = () => localStorage.getItem(KEY) === 'on';
  const FIELDS = [
    ['title', 'Title'],
    ['body', 'Text']
  ];
  let panel = null;
  // Where the person was typing, to go on there after the slide was drawn again.
  let typing = null;
  let isDrawing = false;
  function redraw(withTools = false) {
    isDrawing = true;
    renderSlides();
    isDrawing = false;
    if (withTools) renderToolbar();
  }

  function grow(box) {
    box.style.height = 'auto';
    box.style.height = `${box.scrollHeight}px`;
  }
  function fieldFor(slide, index, [name, caption]) {
    const { make } = frame();
    const box = make('textarea', {
      className: `deck-outline-${name}`,
      rows: 1,
      value: slide[name] || '',
      placeholder: caption,
      spellcheck: true,
      maxLength: name === 'title' ? 2000 : 100000
    });
    box.setAttribute('aria-label', `${caption} of slide ${index + 1}`);
    box.addEventListener('focus', () => {
      typing = { id: slide.id, name };
      if (activeDoc().current === index) return;
      activeDoc().current = index;
      typing.at = [box.selectionStart, box.selectionEnd];
      redraw(true);
    });
    box.addEventListener('input', () => {
      // Words with looks of their own keep them, as in the slide itself.
      textStyle().typePart(slide, name, box.value, slideService.getLayoutOf(slide)[name]);
      grow(box);
      persist();
      typing.at = [box.selectionStart, box.selectionEnd];
      redraw();
    });
    box.addEventListener('blur', () => {
      if (document.hasFocus() && !isDrawing) typing = null;
    });
    box.addEventListener('keydown', event => {
      // Undo, find and the other keys of the window go on working.
      if (event.key !== 'Enter' || name !== 'title' || event.shiftKey || event.isComposing) return;
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) {
        panel.querySelectorAll('.deck-outline-body')[index]?.focus();
        return;
      }
      // Like in other outlines, Enter after a title makes the next slide.
      const rest = textStyle().splitPart(slide, 'title', box.selectionStart, box.selectionEnd, slideService.getLayoutOf(slide).title);
      const made = slideService.createSlide({ title: rest.words });
      if (rest.runs) textStyle().setTextStyle(made, 'title', { runs: rest.runs });
      activeDoc().slides.splice(index + 1, 0, made);
      activeDoc().current = index + 1;
      typing = { id: made.id, name: 'title', at: [0, 0] };
      persist();
      redraw(true);
    });
    return box;
  }
  function draw() {
    const { make } = frame();
    const { slides, current } = activeDoc();
    panel.replaceChildren(
      ...slides.map((slide, index) => {
        const go = make('button', { type: 'button', text: String(index + 1) });
        go.setAttribute('aria-label', `Go to slide ${index + 1}`);
        go.addEventListener('click', () => {
          activeDoc().current = index;
          redraw(true);
        });
        const item = make('li', {}, [
          go,
          make(
            'div',
            {},
            FIELDS.map(field => fieldFor(slide, index, field))
          )
        ]);
        if (index === current) item.setAttribute('aria-current', 'true');
        return item;
      })
    );
  }
  // Puts the outline where the small slides are. Called every time the window is drawn.
  function arrange(workspace) {
    const list = workspace.querySelector('.slide-thumbnail-item')?.parentElement;
    if (!list) return;
    list.hidden = isOpen();
    workspace.classList.toggle('has-outline', isOpen());
    if (!isOpen()) return;
    panel = frame().make('ol', { className: 'deck-outline' });
    panel.setAttribute('aria-label', 'Outline');
    draw();
    list.after(panel);
    panel.querySelectorAll('textarea').forEach(grow);
    const index = typing ? activeDoc().slides.findIndex(slide => slide.id === typing.id) : -1;
    if (index >= 0) {
      const box = panel.querySelectorAll(`.deck-outline-${typing.name}`)[index];
      const { at } = typing;
      box.focus({ preventScroll: true });
      if (at) box.setSelectionRange(...at);
    }
    panel.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }
  function toggle() {
    localStorage.setItem(KEY, isOpen() ? 'off' : 'on');
    typing = null;
    renderSlides();
    renderToolbar();
  }

  const STYLES = `
html.bd-slides .deck-outline { display: grid; gap: 10px; align-content: start; margin: 0; padding: 12px 10px 24px; overflow: auto; list-style: none; }
html.bd-slides .deck-outline li { display: grid; grid-template-columns: 26px minmax(0, 1fr); gap: 4px; padding: 5px; border: 1px solid transparent; border-radius: 5px; }
html.bd-slides .deck-outline li[aria-current] { background: var(--bd-field); border-color: var(--bd-accent2); }
html.bd-slides .deck-outline button { min-height: 24px; margin: 0; padding: 0; color: var(--bd-quiet); background: none; border: 0; font-size: 12px; cursor: pointer; }
html.bd-slides .deck-outline textarea { display: block; width: 100%; min-height: 24px; margin: 0; padding: 3px 5px; overflow: hidden; color: var(--bd-ink2); background: transparent; border: 1px solid transparent; border-radius: 4px; font: 13px/1.45 inherit; font-family: inherit; resize: none; }
html.bd-slides .deck-outline textarea:hover { border-color: var(--bd-rule); }
html.bd-slides .deck-outline textarea:focus { background: var(--bd-field); border-color: var(--bd-accent2); outline: 0; }
html.bd-slides .deck-outline .deck-outline-title { font-weight: 700; }`;
  if (typeof CSSStyleSheet === 'function') {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }

  window.BrightdeskDeckOutline = Object.freeze({ arrange, toggle, isOpen });
})();

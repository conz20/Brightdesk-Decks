// Macros in Brightdesk Decks: what the shared macro window has to know about slides and the things on them.
// Loaded after the shortcuts and before app.js, whose helpers it uses once the window has started.
/* global state, activeDoc, persist, renderSlides, renderToolbar, slideService */
/* exported startDecksMacros, addDecksMacroTools, decksDeveloperTab */

function startDecksMacros() {
  const macros = window.BrightdeskMacros;
  const frame = window.BrightdeskFrame;
  const slideNow = () => activeDoc().slides[activeDoc().current];
  const chosen = () => {
    const ids = state.selectedSlideObjectIds || [];
    return (slideNow().objects || []).flatMap((object, index) => (ids.includes(object.id) ? [index] : []));
  };
  const same = (one, other) => one.length === other.length && one.every((value, index) => value === other[index]);
  const draw = () => {
    renderSlides();
    renderToolbar();
  };

  macros.start({
    store: 'brightdesk-decks-macros',
    groups: window.BrightdeskDecksShortcuts.groups,
    work: '#slide-wrap, .slide-wrap',
    undoButtons: '.bd-quick > button:not(.bd-quick-more)',
    dialog: frame.dialog,
    say: words => frame.showMessage(words),
    tabs: () => window.BrightdeskProductWindow.tabs.map(([id]) => id),
    currentTab: () => state.ribbonTab,
    openTab: id => {
      state.ribbonTab = id;
      renderToolbar();
    },
    redraw: () => renderToolbar(),
    // The next slide is the next slide wherever the macro runs, and the third thing on a slide is the third thing.
    place: () => ({ slide: activeDoc().current, objects: chosen() }),
    placeSteps: (from, to) => {
      const by = to.slide - from.slide;
      const isNew = by ? to.objects.length > 0 : !same(from.objects, to.objects);
      return [...(by ? [{ do: 'slide', by }] : []), ...(isNew ? [{ do: 'objects', list: to.objects }] : [])];
    },
    steps: {
      slide: ({ by }) => {
        const doc = activeDoc();
        if (!doc.slides[doc.current + by]) return false;
        doc.current += by;
        state.selectedSlideObjectIds = [];
        state.selectedSlideObjectId = null;
        draw();
        return true;
      },
      objects: ({ list }) => {
        const objects = slideNow().objects || [];
        if (list.some(index => !objects[index])) return false;
        state.selectedSlideObjectIds = list.map(index => objects[index].id);
        state.selectedSlideObjectId = state.selectedSlideObjectIds.at(-1) || null;
        state.selectedSlideObjectSlideId = slideNow().id;
        draw();
        return true;
      },
      part: ({ part, text }) => {
        const slide = slideNow();
        if (part === 'notes') slide.notes = text;
        else window.BrightdeskSlideTextStyle.typePart(slide, part, text, slideService.getLayoutOf(slide)[part]);
        persist();
        draw();
      },
      // Typed into the box itself, so its height and the looks of its words follow as they do by hand.
      words: ({ at, text }) => {
        const object = slideNow().objects?.[at];
        if (typeof object?.text !== 'string') return false;
        const tools = window.BrightdeskDeckTools;
        const box = () => document.querySelector(`.deck-canvas [data-shape-id="${object.id}"] [contenteditable]`);
        if (!box()) tools.startEditing(object.id);
        const place = box();
        if (!place) return false;
        place.focus({ preventScroll: true });
        window.getSelection().selectAllChildren(place);
        document.execCommand(text ? 'insertText' : 'delete', false, text);
        tools.finishEditing();
        renderToolbar();
        return true;
      }
    },
    detail: step => (step.do === 'slide' ? `${step.by > 0 ? '+' : '−'}${Math.abs(step.by)}` : step.list.map(index => index + 1).join(', ') || '—'),
    // Undo takes the whole macro back at once.
    asOne: frame.asOne
  });

  // Words are typed straight on the slide, so they are written down from the slide itself, after it has kept them.
  document.addEventListener('input', event => {
    if (!macros.isRecording()) return;
    const part = ['title', 'body'].find(name => event.target.matches?.(`.slide-${name}`));
    if (part) macros.note({ do: 'part', part, text: slideNow()[part] || '' });
    else if (event.target.matches?.('.slide-notes-editor')) macros.note({ do: 'part', part: 'notes', text: slideNow().notes || '' });
    else {
      const id = event.target.closest?.('[data-shape-id]')?.dataset.shapeId;
      const at = (slideNow().objects || []).findIndex(object => object.id === id && typeof object.text === 'string');
      if (at >= 0)
        macros.note({
          do: 'words',
          at,
          text: event.target.innerText.replace(/\n$/, '')
        });
    }
  });
}

// The tab with the macro buttons, which somebody turns on under File, Options.
const decksDeveloperTab = window.BrightdeskDeveloperTab.create({
  storage: localStorage,
  store: 'brightdesk-decks-developer-tab',
  changed(on) {
    if (!on && state.ribbonTab === window.BrightdeskDeveloperTab.ID) state.ribbonTab = 'home';
    renderToolbar();
  }
});

function addDecksMacroTools(toolbar) {
  const { group, tool } = window.BrightdeskFrame;
  const place = group(toolbar, 'Macros');
  window.BrightdeskMacros.addTools(choices => tool(place, { size: 'large', ...choices }));
}

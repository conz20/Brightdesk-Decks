// The keyboard shortcuts of Brightdesk Decks. They follow the keys people already know from similar programs.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.BrightdeskDecksShortcuts = api;
    root.BrightdeskShortcuts.begin({
      name: 'Brightdesk Decks',
      groups: api.groups,
      window: {
        tabs: () => root.BrightdeskProductWindow.tabs.map(([id]) => id),
        currentTab: () => state.ribbonTab,
        openTab: id => {
          state.ribbonTab = id;
          renderToolbar();
        },
        work: '.slide-wrap',
        say: words => root.BrightdeskFrame.showMessage(words)
      }
    });
  }
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  function move(step) {
    const { current, slides } = activeDoc();
    const to = Math.min(slides.length - 1, Math.max(0, current + step));
    if (to !== current) reorderSlide(current, to);
  }
  // Tab goes round everything on the slide, as it does in other presentation programs.
  function chooseNext(by) {
    const objects = activeDoc().slides[activeDoc().current].objects || [];
    if (!objects.length) return;
    const now = objects.findIndex(object => object.id === state.selectedSlideObjectId);
    const start = by > 0 ? -1 : 0;
    selectSlideShape(objects[((now < 0 ? start : now) + by + objects.length) % objects.length].id);
    renderToolbar();
  }
  const onSlide = event => event.target === document.body || Boolean(event.target.closest?.('#slide-wrap, #slides-wrap, .slide-stage'));
  function chooseAll() {
    const objects = activeDoc().slides[activeDoc().current].objects || [];
    if (!objects.length) return;
    state.selectedSlideObjectIds = objects.map(object => object.id);
    state.selectedSlideObjectId = state.selectedSlideObjectIds.at(-1);
    renderSlides();
    renderToolbar();
  }

  const groups = [
    {
      name: 'Slides',
      entries: [
        { keys: 'Mod+M', does: 'New slide', press: 'New slide' },
        { keys: 'Mod+Shift+D', does: 'Copy this slide', press: 'Duplicate' },
        { keys: 'PageDown', does: 'Next slide', builtIn: true },
        { keys: 'PageUp', does: 'Previous slide', builtIn: true },
        { keys: 'Mod+ArrowUp', does: 'Move this slide up', run: () => move(-1), notWriting: true },
        { keys: 'Mod+ArrowDown', does: 'Move this slide down', run: () => move(1), notWriting: true },
        { keys: 'Mod+Shift+ArrowUp', does: 'Move this slide to the start', run: () => move(-Infinity), notWriting: true },
        { keys: 'Mod+Shift+ArrowDown', does: 'Move this slide to the end', run: () => move(Infinity), notWriting: true }
      ]
    },
    {
      name: 'Text',
      entries: [
        { keys: 'Mod+B', does: 'Bold', press: 'Bold' },
        { keys: 'Mod+I', does: 'Italic', press: 'Italic' },
        { keys: 'Mod+U', does: 'Underline', press: 'Underline' },
        { keys: ['Mod+Shift+.', 'Mod+]'], does: 'Larger text', press: 'Larger text' },
        { keys: ['Mod+Shift+,', 'Mod+['], does: 'Smaller text', press: 'Smaller text' },
        { keys: 'Mod+L', does: 'Align left', press: 'Align left' },
        { keys: 'Mod+E', does: 'Centre', press: 'Centre' },
        { keys: 'Mod+R', does: 'Align right', press: 'Align right' }
      ]
    },
    {
      name: 'Shapes and pictures',
      entries: [
        { keys: 'Mod+G', does: 'Group', press: 'Group' },
        { keys: 'Mod+Shift+G', does: 'Ungroup', press: 'Ungroup' },
        { keys: 'Mod+Shift+]', does: 'Bring forward', press: 'Bring forward' },
        { keys: 'Mod+Shift+[', does: 'Send backward', press: 'Send backward' },
        { keys: 'Mod+A', does: 'Choose everything on the slide', run: chooseAll, notWriting: true },
        { keys: 'Tab', does: 'Choose the next thing on the slide', run: () => chooseNext(1), notWriting: true, when: onSlide },
        { keys: 'Shift+Tab', does: 'Choose the thing before', run: () => chooseNext(-1), notWriting: true, when: onSlide },
        { keys: ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], does: 'Move what is chosen', builtIn: true },
        { keys: 'Delete', does: 'Delete what is chosen', builtIn: true },
        { keys: 'Alt+F10', does: 'Selection pane', run: () => window.BrightdeskDeckDrawing.togglePane() },
        { keys: 'Mod+Shift+C', does: 'Format Painter', run: () => window.BrightdeskDeckDrawing.startPainting('look') },
        { keys: 'Alt+Shift+C', does: 'Animation Painter', run: () => window.BrightdeskDeckDrawing.startPainting('effects') },
        { keys: 'Alt+=', does: 'Equation', run: () => window.BrightdeskDeckWords.equationDialog(null) },
        { keys: 'Mod+K', does: 'Link what is chosen', run: () => window.BrightdeskDeckExtras.linkDialog() }
      ]
    },
    {
      name: 'Present',
      entries: [
        { keys: 'F5', does: 'From beginning', builtIn: true },
        { keys: 'Shift+F5', does: 'From this slide', builtIn: true },
        { keys: 'Alt+F5', does: 'With your notes in front of you', run: () => void presentSlides() },
        { keys: 'Alt+Shift+F5', does: 'Reading view', run: () => void window.BrightdeskDeckShows.read() },
        { keys: 'Mod+Shift+F5', does: 'Rehearse timings', run: () => void window.BrightdeskDeckMedia.rehearse() }
      ]
    },
    {
      name: 'While presenting',
      elsewhere: true,
      entries: [
        { keys: ['ArrowRight', 'Space', 'N', 'Enter'], does: 'Next slide', builtIn: true },
        { keys: ['ArrowLeft', 'Backspace', 'P'], does: 'Previous slide', builtIn: true },
        { keys: 'Home', does: 'First slide', builtIn: true },
        { keys: 'End', does: 'Last slide', builtIn: true },
        { keys: ['B', '.'], does: 'Black screen', builtIn: true },
        { keys: ['W', ','], does: 'White screen', builtIn: true },
        { keys: 'Enter', does: 'Type a slide number, then Enter to go there', builtIn: true },
        { keys: 'Mod+H', does: 'Hide or show the pointer', builtIn: true },
        { keys: 'Mod+L', does: 'Laser pointer', builtIn: true },
        { keys: 'Mod+P', does: 'Pen', builtIn: true },
        { keys: 'Mod+I', does: 'Highlighter', builtIn: true },
        { keys: 'Mod+E', does: 'Eraser', builtIn: true },
        { keys: 'Mod+A', does: 'Arrow again', builtIn: true },
        { keys: 'E', does: 'Rub out everything on the slide', builtIn: true },
        { keys: 'Escape', does: 'End the show', builtIn: true }
      ]
    },
    {
      name: 'View and find',
      entries: [
        { keys: 'Mod+F', does: 'Find', press: 'Find' },
        { keys: 'Mod+H', does: 'Find and replace', press: 'Replace' },
        { keys: 'F7', does: 'Spelling', press: 'Spelling' },
        { keys: 'Alt+F7', does: 'Check accessibility', run: () => window.BrightdeskDeckDesign.toggleChecker() },
        { keys: 'Mod+Alt+M', does: 'New comment', press: 'New comment' },
        { keys: 'Shift+F9', does: 'Ruler', press: 'Ruler' },
        { keys: 'Alt+F9', does: 'Smart guides', press: 'Smart guides' },
        { keys: 'Mod+Shift+Tab', does: 'Outline of every slide', run: () => window.BrightdeskDeckOutline.toggle() },
        { keys: 'Mod+Alt+O', does: 'Fit the slide to the window', press: 'Fit' },
        { keys: ['Mod++', 'Mod+='], does: 'Zoom in', press: 'Zoom in' },
        { keys: 'Mod+-', does: 'Zoom out', press: 'Zoom out' },
        { keys: 'Alt+F8', does: 'Macros', run: () => window.BrightdeskMacros.showList() },
        { keys: 'Mod+Shift+E', does: 'Email as text', press: 'Email text' }
      ]
    }
  ];
  return Object.freeze({ groups });
});

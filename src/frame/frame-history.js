// Undo and Redo for the shared window. Each step is the whole work as text, so any change can be taken back.
(() => {
  'use strict';

  const LIMIT = 80;
  const TYPING_PAUSE = 700;

  // read() returns the work as text; restore(text) shows that work again.
  function createHistory({ read, restore, isTyping = () => false, now = () => Date.now() }) {
    let shown = read();
    let lastChange = 0;
    const past = [];
    const future = [];

    function note() {
      const next = read();
      if (next === shown) return;
      // Quick typing counts as one step. Every other action is a step of its own.
      if (!isTyping() || now() - lastChange > TYPING_PAUSE || !past.length) past.push(shown);
      if (past.length > LIMIT) past.shift();
      lastChange = isTyping() ? now() : 0;
      shown = next;
      future.length = 0;
    }

    function step(from, to) {
      note();
      if (!from.length) return false;
      to.push(shown);
      shown = from.pop();
      lastChange = 0;
      restore(shown);
      return true;
    }

    return Object.freeze({
      note,
      undo: () => step(past, future),
      redo: () => step(future, past)
    });
  }

  const api = Object.freeze({ createHistory });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.BrightdeskFrameHistory = api;
})();

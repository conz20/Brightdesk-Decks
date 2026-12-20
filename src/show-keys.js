// The keys that run a slide show. The big screen and the presenter's screen use the same ones.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskShowKeys = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const NEXT = new Set(['arrowright', 'arrowdown', 'pagedown', ' ', 'enter', 'n']);
  const PREVIOUS = new Set(['arrowleft', 'arrowup', 'pageup', 'backspace', 'p']);
  const PENS = { l: 'laser', p: 'pen', i: 'highlighter', e: 'eraser', a: 'arrow' };
  const COVERS = { b: 'black', '.': 'black', w: 'white', ',': 'white' };

  function createShowKeys({ position, send, end, cover, pointer, pen = () => {} }) {
    let digits = '';
    let covered = null;
    const setCover = colour => {
      covered = colour;
      cover(colour);
    };

    // Returns true when the key was used.
    function press(event) {
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && key === 'h') {
        pointer();
        return true;
      }
      if ((event.ctrlKey || event.metaKey) && !event.altKey && PENS[key]) {
        pen(PENS[key]);
        return true;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return false;
      if (/^\d$/.test(key)) {
        digits = (digits + key).slice(-4);
        return true;
      }
      const number = Number(digits);
      digits = '';
      if (key === 'escape') end();
      else if (key === 'e') pen('wipe');
      else if (COVERS[key]) setCover(covered ? null : COVERS[key]);
      else if (key === 'enter' && number) {
        if (covered) setCover(null);
        send({ action: 'goTo', index: Math.min(position().total, number) - 1 });
      } else if (covered && (NEXT.has(key) || PREVIOUS.has(key))) setCover(null);
      else if (NEXT.has(key)) send({ action: 'next' });
      else if (PREVIOUS.has(key)) send({ action: 'previous' });
      else if (key === 'home') send({ action: 'goTo', index: 0 });
      else if (key === 'end') send({ action: 'goTo', index: position().total - 1 });
      else return false;
      return true;
    }
    return { press };
  }

  function listen({ snapshot, send, end, pen }) {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`
.show-cover { position: fixed; inset: 0; z-index: 50; }
html.is-pointer-hidden, html.is-pointer-hidden * { cursor: none !important; }`);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    const keys = createShowKeys({
      position: () => ({
        current: snapshot().current,
        total: snapshot().slides.length
      }),
      send,
      end,
      pen,
      cover: colour => {
        document.querySelector('.show-cover')?.remove();
        if (!colour) return;
        const part = document.createElement('div');
        part.className = 'show-cover';
        part.style.background = colour;
        part.addEventListener('click', event => {
          event.stopPropagation();
          keys.press({ key: 'b' });
        });
        document.body.append(part);
      },
      pointer: () => document.documentElement.classList.toggle('is-pointer-hidden')
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        return void end();
      }
      // A button that has the focus still answers to Space and Enter.
      if (!snapshot() || (event.target.matches?.('button, input, select, textarea') && [' ', 'Enter'].includes(event.key))) return;
      if (keys.press(event)) event.preventDefault();
    });
  }

  return Object.freeze({ createShowKeys, listen });
});

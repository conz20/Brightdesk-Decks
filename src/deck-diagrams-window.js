// Choosing, writing and changing diagrams in the Decks window.
/* global renderToolbar, updateSelectedSlideShape */
(() => {
  'use strict';

  const diagrams = window.BrightdeskSlideDiagrams;
  const frame = () => window.BrightdeskFrame;

  if (typeof CSSStyleSheet === 'function') {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`
html.bd-slides .bd-dialog.deck-diagram-dialog { width: min(860px, 94vw); max-width: none; }
html.bd-slides .deck-diagram { display: grid; grid-template-columns: 1fr 300px; gap: 18px; }
html.bd-slides .deck-diagram-kinds { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; max-height: 54vh; overflow: auto; }
html.bd-slides .bd-dialog .deck-diagram-kinds button { display: grid; gap: 4px; justify-items: center; height: auto; margin: 2px; padding: 8px 6px; color: var(--bd-ink2); background: var(--bd-field); border: 1px solid var(--bd-rule); border-radius: 6px; font: inherit; font-size: 12px; cursor: pointer; }
html.bd-slides .bd-dialog .deck-diagram-kinds button:is(:hover, :focus-visible, [aria-pressed="true"]) { border-color: var(--bd-accent2); box-shadow: 0 0 0 1px var(--bd-accent2); }
html.bd-slides .deck-diagram-kinds svg { width: 100%; height: 74px; background: #fff; border-radius: 4px; }
html.bd-slides .deck-diagram textarea { box-sizing: border-box; width: 100%; height: 38vh; tab-size: 3; }
html.bd-slides .deck-diagram small { color: var(--bd-quiet); }`);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }

  // A small picture of a layout, drawn the same way as on the slide but without words.
  function preview(kind) {
    const SVG = 'http://www.w3.org/2000/svg';
    const picture = document.createElementNS(SVG, 'svg');
    picture.setAttribute('viewBox', '-10 -10 320 190');
    picture.setAttribute('aria-hidden', 'true');
    for (const part of diagrams.partsOf({
      kind,
      text: diagrams.startOf(kind),
      accent: '#B24A00',
      colours: 'one',
      width: 300,
      height: 170
    })) {
      const path = document.createElementNS(SVG, 'path');
      const d =
        window.BrightdeskSlideDiagrams.wayOf(part)?.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => `${(x * part.width) / 100} ${(y * part.height) / 100}`) ||
        window.BrightdeskShapeLibrary.pathsOf(part.form, part.width, part.height).d;
      for (const [name, value] of Object.entries({
        d,
        fill: part.fill,
        'fill-opacity': part.seeThrough || 1,
        transform: `translate(${part.x} ${part.y}) rotate(${part.rotation} ${part.width / 2} ${part.height / 2})`
      }))
        path.setAttribute(name, value);
      picture.append(path);
    }
    return picture;
  }

  // The Tab key puts lines further in, and Shift and Tab bring them back.
  function moveIn(box, event) {
    if (event.key !== 'Tab') return;
    event.preventDefault();
    const { value, selectionStart, selectionEnd } = box;
    const from = value.lastIndexOf('\n', selectionStart - 1) + 1;
    const lines = value.slice(from, selectionEnd).split('\n');
    const next = lines.map(line => (event.shiftKey ? line.replace(/^\t/, '') : `\t${line}`)).join('\n');
    box.setRangeText(next, from, selectionEnd, 'preserve');
    if (selectionStart === selectionEnd) box.selectionStart = box.selectionEnd = Math.max(from, selectionStart + (next.length - (selectionEnd - from)));
  }

  function openDialog(item) {
    const { make, dialog } = frame();
    let kind = item?.kind || 'process';
    const box = make('textarea', {
      value: item?.text || diagrams.startOf(kind),
      spellcheck: true
    });
    box.setAttribute('aria-label', 'Words of the diagram');
    box.addEventListener('keydown', event => moveIn(box, event));
    const buttons = diagrams.NAMES.map(([id, name]) => {
      const button = make('button', { type: 'button' }, [preview(id), name]);
      button.addEventListener('click', () => {
        // Example words change with the layout, and words of your own stay.
        if (box.value === diagrams.startOf(kind)) box.value = diagrams.startOf(id);
        kind = id;
        mark();
      });
      return { id, button };
    });
    const mark = () => buttons.forEach(({ id, button }) => button.setAttribute('aria-pressed', String(id === kind)));
    mark();
    const made = dialog({
      title: item ? 'Change the diagram' : 'Diagram',
      content: [
        make('div', { className: 'deck-diagram' }, [
          make(
            'div',
            { className: 'deck-diagram-kinds' },
            buttons.map(({ button }) => button)
          ),
          make('div', {}, [
            make('label', {}, ['Words', box]),
            make('small', {
              text: 'One line for each box. Press Tab to put a line under the one above, and Shift+Tab to bring it back. Press Escape to close.'
            })
          ])
        ])
      ],
      action: item ? 'Change' : 'Put on the slide',
      onAction: () => {
        if (!box.value.trim()) return 'Write at least one line.';
        if (!diagrams.check(box.value)) return 'A diagram can hold up to 60 lines.';
        const changes = { kind, text: box.value.replace(/\s+$/, '') };
        if (item) {
          updateSelectedSlideShape(item.id, changes);
          renderToolbar();
        } else window.BrightdeskDeckTools.put('diagram', { ...changes, y: 210 });
        return undefined;
      }
    });
    made.classList.add('deck-diagram-dialog');
    box.focus();
    box.select();
  }

  function diagramTab(toolbar, item, colourMenu) {
    const { group, large, menu } = frame();
    const set = changes => {
      updateSelectedSlideShape(item.id, changes);
      renderToolbar();
    };
    const words = group(toolbar, 'Diagram');
    large(words, 'rename', 'Edit words', () => openDialog(item));
    large(
      words,
      'groupItems',
      'Layout',
      button =>
        menu(
          button,
          'Layout',
          diagrams.NAMES.map(([kind, caption]) => ({
            caption,
            current: item.kind === kind,
            pick: () => set({ kind })
          }))
        ),
      { menu: true }
    );
    const colours = group(toolbar, 'Colours');
    large(colours, 'fill', 'One colour', button => colourMenu(button, 'Diagram colour', 'accent'), { menu: true, pressed: item.colours === 'one' });
    large(colours, 'palette', 'Many colours', () => set({ colours: item.colours === 'many' ? 'one' : 'many' }), { pressed: item.colours === 'many' });
  }

  window.BrightdeskDeckDiagrams = Object.freeze({ openDialog, diagramTab });
})();

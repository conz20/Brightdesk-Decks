// How a presentation is put on paper: whole slides, slides with their notes, an outline, or handouts.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskDecksPrintLayouts = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const LAYOUT = 'Print layout';
  const HANDOUTS = 'Handouts';
  const handout = (count, across, note) => ({
    id: `handout-${count}`,
    short: `${count} ${count === 1 ? 'slide' : 'slides'}`,
    caption: `${count} ${count === 1 ? 'slide' : 'slides'}`,
    note: note || `Handouts (${count} ${count === 1 ? 'slide' : 'slides'} per page)`,
    group: HANDOUTS,
    drawing: 'handout',
    sheetWord: true,
    count,
    across
  });
  const list = [
    {
      id: 'full',
      caption: 'Full page slides',
      note: 'Print 1 slide per page',
      group: LAYOUT,
      drawing: 'slide',
      landscape: true,
      ownPages: true
    },
    {
      id: 'notes',
      caption: 'Notes pages',
      note: 'Print slides with notes',
      group: LAYOUT,
      drawing: 'notesPage'
    },
    {
      id: 'outline',
      caption: 'Outline',
      note: 'Print the words only',
      group: LAYOUT,
      drawing: 'outline',
      sheetWord: true
    },
    handout(1, 1),
    handout(2, 1),
    handout(3, 1, 'Handouts with lines for writing'),
    handout(4, 2),
    handout(6, 2),
    handout(9, 3)
  ];
  const options = [
    { id: 'frame', caption: 'Frame slides', on: true },
    { id: 'fit', caption: 'Scale to fit paper', on: true },
    { id: 'numbers', caption: 'Print slide numbers', on: true }
  ];
  const find = id => list.find(layout => layout.id === id);

  function groupSlides(count, perPage) {
    const pages = [];
    for (let start = 0; start < count; start += perPage) pages.push(Array.from({ length: Math.min(perPage, count - start) }, (_, index) => start + index));
    return pages;
  }

  // Most home printers cannot reach the last few millimetres of the paper, so a slide scaled to fit stays inside them.
  const EDGE = '6.4mm';
  const STYLES = `
@media print {
#bd-print .deck-paper { box-sizing: border-box; display: flex; flex-direction: column; height: 99.6vh; break-after: page; break-inside: avoid; overflow: hidden; }
#bd-print .deck-paper:last-child { break-after: auto; }
#bd-print .deck-paper .slide-stage { width: 100%; height: auto; aspect-ratio: 16 / 9; break-after: auto; page: auto; }
#bd-print .deck-paper.is-framed .slide-stage { outline: 1px solid #55555c; outline-offset: -1px; }
#bd-print .deck-paper.is-full { justify-content: center; }
#bd-print .deck-paper.is-fitted { padding: ${EDGE}; }
#bd-print .deck-notes { flex: 1; min-height: 0; margin: 22px 4px 0; overflow: hidden; font-size: 15px; line-height: 1.5; white-space: pre-wrap; }
#bd-print .deck-number { color: #55555c; font-size: 12px; text-align: right; }
#bd-print .deck-grid { display: grid; flex: 1; align-items: center; gap: 10px 26px; min-height: 0; }
#bd-print .deck-grid figure { margin: 0; }
#bd-print .deck-grid figcaption { margin-top: 3px; color: #55555c; font-size: 11px; text-align: center; }
#bd-print .deck-grid .is-lined { display: grid; grid-template-columns: 1.15fr 1fr; gap: 24px; }
#bd-print .deck-lines { display: flex; flex-direction: column; justify-content: space-between; }
#bd-print .deck-lines i { flex: 1; border-bottom: 1px solid #77777f; }
#bd-print .deck-outline { break-inside: avoid; }
#bd-print .deck-outline h2 { margin-bottom: 3px; }
#bd-print .deck-outline p { margin-left: 22px; }
}`;

  // `drawSlide(index)` gives one finished slide. Answers the paper, page by page.
  function build({ id, chosen, slides, make, drawSlide }) {
    const layout = find(id);
    const framed = chosen.includes('frame') ? ' is-framed' : '';
    const number = text => (chosen.includes('numbers') ? [make('div', { className: 'deck-number', text: String(text) })] : []);
    const fitted = chosen.includes('fit') ? ' is-fitted' : '';
    if (id === 'full') return slides.map((_, index) => make('section', { className: `deck-paper is-full${fitted}${framed}` }, [drawSlide(index)]));
    if (id === 'notes')
      return slides.map((slide, index) =>
        make('section', { className: `deck-paper${framed}` }, [
          drawSlide(index),
          make('div', { className: 'deck-notes', text: slide.notes || '' }),
          ...number(index + 1)
        ])
      );
    if (id === 'outline')
      return slides.map((slide, index) =>
        make('section', { className: 'deck-outline' }, [
          make('h2', {
            text: `${chosen.includes('numbers') ? `${index + 1}. ` : ''}${slide.title || 'Untitled slide'}`
          }),
          make('p', { text: slide.body || '' })
        ])
      );
    return groupSlides(slides.length, layout.count).map((group, page) => {
      const grid = make(
        'div',
        { className: 'deck-grid' },
        group.map(index => {
          const figure = make('figure', {}, [drawSlide(index), ...(chosen.includes('numbers') ? [make('figcaption', { text: String(index + 1) })] : [])]);
          return layout.count === 3
            ? make('div', { className: 'is-lined' }, [
                figure,
                make(
                  'div',
                  { className: 'deck-lines' },
                  Array.from({ length: 6 }, () => make('i'))
                )
              ])
            : figure;
        })
      );
      grid.style.gridTemplateRows = `repeat(${layout.count / layout.across}, minmax(0, 1fr))`;
      grid.style.gridTemplateColumns = `repeat(${layout.across}, minmax(0, 1fr))`;
      // Two large slides would be taller than the paper at full width.
      if (layout.count <= 2) grid.style.padding = layout.count === 2 ? '0 9%' : '0';
      return make('section', { className: `deck-paper${framed}` }, [grid, ...number(page + 1)]);
    });
  }

  return Object.freeze({ list, options, find, groupSlides, build, STYLES });
});

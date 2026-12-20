// Custom shows in the Decks window: making them, changing them and starting them.
/* global activeDoc, persist, renderToolbar, presentSlides, renderSlides, slideObjectsService */
(() => {
  'use strict';

  const shows = window.BrightdeskSlideShows;
  const frame = () => window.BrightdeskFrame;
  const say = words => frame().showMessage(words);
  let next = null;
  let isReading = false;
  const path = window.BrightdeskShowPath;

  // What the slide show plays: every slide, or the slides of a custom show that was just started.
  function take(doc) {
    const show = next;
    next = null;
    const setup = { ...path.readSetup(doc.showSetup), ...(isReading ? { reading: true } : {}) };
    isReading = false;
    const slides = show && shows.slidesOf(doc, show);
    return slides?.length
      ? {
          slides,
          setup,
          current: 0,
          title: `${doc.title || 'Presentation'}: ${show.name}`
        }
      : { slides: doc.slides || [], current: doc.current, setup };
  }
  async function start(show) {
    if (!shows.slidesOf(activeDoc(), show).length) {
      say('Every slide of this show was deleted. Change the show first.');
      return;
    }
    next = show;
    try {
      await presentSlides();
    } finally {
      next = null;
    }
  }

  const titleOf = (slide, index) => `${index + 1}. ${slide.title?.split('\n')[0] || 'Untitled slide'}`;
  function editDialog(show) {
    const { make, dialog, icon } = frame();
    const { slides } = activeDoc();
    const name = make('input', {
      type: 'text',
      maxLength: 100,
      value: show?.name || `Custom show ${shows.read(activeDoc().shows).length + 1}`,
      required: true
    });
    let chosen = show ? show.slides.filter(id => slides.some(slide => slide.id === id)) : [];
    const list = make('ol', { className: 'deck-show-list' });
    list.setAttribute('aria-label', 'Slides in this show');
    const button = (drawing, caption, action, disabled = false) => {
      const made = make('button', { type: 'button', title: caption, disabled }, [icon(drawing, 15)]);
      made.setAttribute('aria-label', caption);
      made.addEventListener('click', action);
      return made;
    };
    const draw = () => {
      list.replaceChildren(
        ...chosen.map((id, place) => {
          const index = slides.findIndex(slide => slide.id === id);
          const title = titleOf(slides[index], index);
          const move = by => () => {
            chosen.splice(place + by, 0, ...chosen.splice(place, 1));
            draw();
          };
          return make('li', {}, [
            make('span', { text: title }),
            button('up', `Move up: ${title}`, move(-1), place === 0),
            button('down', `Move down: ${title}`, move(1), place === chosen.length - 1),
            button('close', `Take out: ${title}`, () => {
              chosen.splice(place, 1);
              draw();
            })
          ]);
        })
      );
      if (!chosen.length)
        list.append(
          make('li', {
            className: 'is-quiet',
            text: 'Press a slide above to add it.'
          })
        );
    };
    const all = make(
      'div',
      { className: 'deck-show-slides' },
      slides.map((slide, index) => {
        const made = make('button', {
          type: 'button',
          text: titleOf(slide, index)
        });
        made.addEventListener('click', () => {
          chosen.push(slide.id);
          draw();
        });
        return made;
      })
    );
    const whole = make('button', { type: 'button', text: 'Add every slide' });
    whole.addEventListener('click', () => {
      chosen = [...chosen, ...slides.map(slide => slide.id)];
      draw();
    });
    draw();
    const box = dialog({
      title: show ? 'Change this show' : 'New custom show',
      content: [make('label', {}, ['Name', name]), make('h3', { text: 'All slides' }), all, whole, make('h3', { text: 'In this show, in this order' }), list],
      action: 'Save',
      onAction: () => {
        try {
          shows.save(activeDoc(), {
            id: show?.id,
            name: name.value,
            slides: chosen
          });
          persist();
          renderToolbar();
          setTimeout(openList);
          return undefined;
        } catch (error) {
          return error.message;
        }
      }
    });
    box.classList.add('deck-show-dialog');
  }
  function openList() {
    const { make, dialog } = frame();
    const known = shows.read(activeDoc().shows);
    const rows = known.map(show => {
      const count = shows.slidesOf(activeDoc(), show).length;
      const button = (text, action) => {
        const made = make('button', { type: 'button', text });
        made.setAttribute('aria-label', `${text}: ${show.name}`);
        made.addEventListener('click', () => {
          box.close();
          action();
        });
        return made;
      };
      return make('div', { className: 'deck-show-row' }, [
        make('span', {}, [make('b', { text: show.name }), ` ${count} ${count === 1 ? 'slide' : 'slides'}`]),
        button('Start', () => void start(show)),
        button('Change', () => editDialog(show)),
        button('Delete', () => {
          shows.remove(activeDoc(), show.id);
          persist();
          renderToolbar();
          say('The show is gone. Its slides are still here');
        })
      ]);
    });
    const add = make('button', { type: 'button', text: 'New show…' });
    const box = dialog({
      title: 'Custom shows',
      content: [
        make('p', {
          text: 'A custom show plays only some of your slides, in the order you choose. The slides themselves stay as they are.'
        }),
        ...rows,
        add
      ]
    });
    box.classList.add('deck-show-dialog');
    add.addEventListener('click', () => {
      box.close();
      editDialog(null);
    });
  }
  // Reading view shows the slides in a window, for the person alone.
  async function read() {
    isReading = true;
    try {
      await presentSlides();
    } finally {
      isReading = false;
    }
  }
  const CHOICES = [
    ['loop', 'Start again after the last slide, until Esc is pressed'],
    ['reading', 'Show in a window, for one person to read'],
    ['still', 'Show without transitions and animations']
  ];
  function setupDialog() {
    const { make, dialog } = frame();
    const now = path.readSetup(activeDoc().showSetup);
    const ticks = CHOICES.map(([name, caption]) => {
      const box = make('input', { type: 'checkbox', checked: now[name] === true });
      return { name, box, label: make('label', { className: 'deck-tick' }, [box, caption]) };
    });
    dialog({
      title: 'Set up slide show',
      content: [
        make('p', { text: 'These choices belong to this presentation. Rehearse the timings to let the show go on by itself.' }),
        ...ticks.map(({ label }) => label)
      ],
      action: 'Save',
      onAction: () => {
        const setup = path.readSetup(Object.fromEntries(ticks.map(({ name, box }) => [name, box.checked])));
        if (Object.keys(setup).length) activeDoc().showSetup = setup;
        else delete activeDoc().showSetup;
        persist();
        renderToolbar();
        say(setup.loop ? 'The show starts again after its last slide' : 'The slide show is set up');
      }
    });
  }

  // After the show: what was drawn can stay on the slides.
  function offerDrawing(drawn) {
    if (!Array.isArray(drawn) || !drawn.length) return;
    const { make, dialog } = frame();
    const { slides } = activeDoc();
    dialog({
      title: 'Keep what you drew?',
      content: [
        make('p', {
          text: `You drew on ${drawn.length} ${drawn.length === 1 ? 'slide' : 'slides'} during the show. Keep it, and it stays on the slides as drawings you can move, change and delete.`
        })
      ],
      action: 'Keep',
      onAction: () => {
        try {
          for (const { slide: id, strokes } of drawn) {
            const slide = slides.find(one => one.id === id);
            if (slide) for (const item of window.BrightdeskShowInk.toObjects(strokes)) slideObjectsService.createSlideObject(slide, 'drawn', item);
          }
          say('Your drawing is on the slides now');
        } catch (error) {
          say(error.message);
        }
        persist();
        renderSlides();
      }
    });
  }
  function begin() {
    window.brightdesk.onPresentationEnded(result => {
      void window.BrightdeskDeckSubtitles.end();
      offerDrawing(result?.drawn);
    });
  }

  function addShowTool(place) {
    const known = shows.read(activeDoc().shows);
    const { large, menu } = frame();
    large(
      place,
      'list',
      'Custom show',
      button =>
        known.length
          ? menu(button, 'Custom show', [
              ...known.map(show => ({
                caption: show.name,
                pick: () => void start(show)
              })),
              { caption: 'Make or change shows…', pick: openList }
            ])
          : openList(),
      {
        menu: known.length > 0,
        hint: 'Show only some slides, in an order of their own'
      }
    );
  }

  const STYLES = `
html.bd-slides .bd-dialog.deck-show-dialog { width: min(560px, 94vw); max-width: none; }
html.bd-slides .deck-show-dialog h3 { margin: 12px 0 5px; font-size: 13px; font-weight: 600; }
html.bd-slides .deck-show-slides { display: grid; gap: 3px; max-height: 24vh; overflow: auto; }
html.bd-slides .bd-dialog .deck-show-slides button { min-height: 30px; margin: 0; overflow: hidden; text-align: left; text-overflow: ellipsis; white-space: nowrap; }
html.bd-slides .deck-show-list { display: grid; gap: 3px; max-height: 24vh; margin: 0; padding: 0; overflow: auto; list-style: none; }
html.bd-slides .deck-show-list li { display: flex; align-items: center; gap: 4px; }
html.bd-slides .deck-show-list span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
html.bd-slides .bd-dialog .deck-show-list button { display: grid; place-items: center; width: 28px; min-height: 28px; margin: 0; padding: 0; }
html.bd-slides .deck-show-row { display: flex; align-items: center; gap: 6px; padding: 6px 0; border-bottom: 1px solid var(--bd-rule); }
html.bd-slides .deck-show-row > span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
html.bd-slides .bd-dialog .deck-show-row button { min-height: 30px; margin: 0; }`;
  if (typeof CSSStyleSheet === 'function') {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }

  window.BrightdeskDeckShows = Object.freeze({
    take,
    start,
    begin,
    read,
    setupDialog,
    openList,
    addShowTool
  });
})();

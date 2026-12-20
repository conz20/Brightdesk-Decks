// Files with a password, slides from another presentation, and comparing two presentations.
/* global activeDoc, docsWithPictures, exportPayload, persist, render, slideService, state, takeSlidePictures */
(() => {
  'use strict';

  const compare = window.BrightdeskDeckCompare;
  const frame = () => window.BrightdeskFrame;
  const say = words => frame().showMessage(words);

  /* ---------- passwords ---------- */
  function field(caption, kind = 'password') {
    const { make } = frame();
    const input = make('input', { type: kind });
    input.autocomplete = 'off';
    return {
      input,
      label: make('label', { className: 'deck-field' }, [make('span', { text: caption }), input])
    };
  }
  function askPassword({ name, wrong }) {
    return new Promise(resolve => {
      const { make, dialog } = frame();
      const { input, label } = field('Password');
      let answer = null;
      const box = dialog({
        title: 'This file has a password',
        content: [
          make('p', {
            text: wrong ? `That is not the password of “${name}”. Try again. Capital letters count.` : `Type the password of “${name}” to open it.`
          }),
          label
        ],
        action: 'Open',
        onAction: () => {
          if (!input.value) return 'Type the password.';
          answer = input.value;
        }
      });
      box.addEventListener('close', () => resolve(answer));
      input.focus();
    });
  }
  // Asks for the password until it is right, or until the person stops.
  async function unlocked(given) {
    let data = given;
    while (data?.locked) {
      const password = await askPassword(data);
      if (password === null) return null;
      data = await window.brightdesk.unlockFile(password);
    }
    return data;
  }
  function passwordDialog() {
    const { make, dialog } = frame();
    const first = field('Password');
    const second = field('The same password again');
    const kinds = [
      ['pptx', 'PowerPoint file', 'Opens in PowerPoint, LibreOffice and Brightdesk Decks'],
      ['bdesk', 'Brightdesk file', 'Keeps everything, and opens in Brightdesk Decks']
    ];
    const options = kinds.map(([id, name, about], index) => {
      const input = make('input', {
        type: 'radio',
        name: 'deck-lock',
        value: id
      });
      input.checked = index === 0;
      return make('label', { className: 'deck-choice' }, [input, make('span', {}, [make('b', { text: name }), make('small', { text: about })])]);
    });
    const box = dialog({
      title: 'Save a file with a password',
      content: [
        ...options,
        first.label,
        second.label,
        make('p', {
          className: 'deck-hint',
          text: 'Keep the password somewhere safe. Nobody can open the file without it, and Brightdesk cannot find it for you. The presentation you are working on here stays as it is, without a password.'
        })
      ],
      action: 'Save',
      onAction: () => {
        if (!first.input.value) return 'Type a password.';
        if (first.input.value.length > 255) return 'A password has up to 255 letters.';
        if (first.input.value !== second.input.value) return 'The two passwords are not the same.';
        void saveLocked(box.querySelector('[name="deck-lock"]:checked').value, first.input.value);
      }
    });
    first.input.focus();
  }
  async function saveLocked(kind, password) {
    try {
      const given = exportPayload();
      const result =
        kind === 'pptx'
          ? await window.brightdesk.exportFile(await window.BrightdeskDeckMedia.forOffice(given), password)
          : await window.brightdesk.saveProject({ title: given.title, docs: docsWithPictures() }, password);
      if (!result?.canceled) say('The file is saved with a password');
    } catch (error) {
      say(`The file could not be saved: ${error.message}`);
    }
  }

  /* ---------- another presentation ---------- */
  async function openOther() {
    const data = await unlocked(await window.brightdesk.openFile());
    if (!data) return null;
    if (data.kind && data.kind !== 'slides') throw new Error('Choose a presentation: a PowerPoint file or a Brightdesk Decks file.');
    const given = data.docs ? data.docs.slides : data;
    if (!Array.isArray(given?.slides) || !given.slides.length) throw new Error('There are no slides in this file.');
    await takeSlidePictures(data);
    const slides = Array.isArray(data.nativeSlideSummaries)
      ? window.BrightdeskDeckCraftAdapter.mapNativeSlideSummaries(data.nativeSlideSummaries, given.slides)
      : given.slides;
    const other = {
      title: given.title || data.title || 'The other presentation',
      slides
    };
    slideService.normalizePresentation(other);
    return other;
  }
  async function withOther(action) {
    try {
      const other = await openOther();
      if (other) action(other);
    } catch (error) {
      say(error.message);
    }
  }
  const show = words => {
    persist();
    render();
    say(words);
  };
  const picture = slide => window.BrightdeskDeckDesign.drawSmall(slide);
  const many = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

  const reuseDialog = () =>
    withOther(other => {
      const { make, dialog } = frame();
      const buttons = other.slides.map((slide, index) => {
        const button = make('button', { type: 'button' }, [
          picture(slide),
          make('span', {
            text: `${index + 1}. ${slide.title || 'Without a title'}`
          })
        ]);
        button.setAttribute('aria-pressed', 'false');
        button.addEventListener('click', () => {
          button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
          tell();
        });
        return button;
      });
      const chosen = () => buttons.flatMap((button, index) => (button.getAttribute('aria-pressed') === 'true' ? [index] : []));
      const all = make('button', { type: 'button', text: 'Choose all' });
      const count = make('span', { className: 'deck-hint' });
      count.setAttribute('role', 'status');
      const tell = () => {
        const { length } = chosen();
        count.textContent = length ? `${many(length, 'slide')} chosen` : 'Click the slides you want';
        all.textContent = length === buttons.length ? 'Choose none' : 'Choose all';
      };
      all.addEventListener('click', () => {
        const next = String(chosen().length !== buttons.length);
        for (const button of buttons) button.setAttribute('aria-pressed', next);
        tell();
      });
      tell();
      const box = dialog({
        title: `Slides from “${other.title}”`,
        content: [
          make('p', {
            text: 'They are put after the slide you are on, and take the design of this presentation.'
          }),
          make('div', { className: 'deck-lock-row' }, [all, count]),
          make('div', { className: 'deck-ideas' }, buttons)
        ],
        action: 'Put in',
        onAction: () => {
          const indexes = chosen();
          if (!indexes.length) return 'Click the slides you want first.';
          const doc = activeDoc();
          if (doc.slides.length + indexes.length > slideService.MAX_SLIDES) return `A presentation can hold up to ${slideService.MAX_SLIDES} slides.`;
          doc.slides.splice(doc.current + 1, 0, ...compare.reuse(other.slides, indexes));
          doc.current += 1;
          state.selectedSlideObjectIds = [];
          show(`${many(indexes.length, 'slide')} put in`);
        }
      });
      box.classList.add('deck-design-dialog');
    });

  const KINDS = {
    changed: 'Changed',
    added: 'New',
    removed: 'Not there',
    moved: 'Moved'
  };
  const DOES = {
    changed: 'Use the other version of this slide',
    added: 'Put this slide in',
    removed: 'Take this slide out',
    moved: 'Move this slide to where it is over there'
  };
  const compareDialog = () =>
    withOther(other => {
      const { make, dialog } = frame();
      const doc = activeDoc();
      const found = compare.compare(doc.slides, other.slides);
      if (!found.changes.length) {
        say(`“${other.title}” has the same slides as this presentation`);
        return;
      }
      const side = (caption, slide) =>
        make('figure', {}, [slide ? picture(slide) : make('span', { className: 'deck-no-slide', text: 'No slide' }), make('figcaption', { text: caption })]);
      const ticks = [];
      const rows = found.changes.map(change => {
        const tick = make('input', { type: 'checkbox' });
        ticks.push(tick);
        const [mine, theirs] = [doc.slides[change.mine], other.slides[change.theirs]];
        return make('li', {}, [
          make('div', { className: 'deck-sides' }, [
            side(mine ? `Here, slide ${change.mine + 1}` : 'Here', mine),
            side(theirs ? `Over there, slide ${change.theirs + 1}` : 'Over there', theirs)
          ]),
          make('div', {}, [
            make('b', {
              text: `${KINDS[change.kind]}: ${(mine || theirs).title || 'Slide without a title'}`
            }),
            make(
              'ul',
              {},
              change.words.map(words => make('li', { text: words }))
            ),
            make('label', {}, [tick, make('span', { text: DOES[change.kind] })])
          ])
        ]);
      });
      const all = make('button', { type: 'button', text: 'Tick everything' });
      all.addEventListener('click', () => {
        const next = !ticks.every(tick => tick.checked);
        for (const tick of ticks) tick.checked = next;
        all.textContent = next ? 'Tick nothing' : 'Tick everything';
      });
      const box = dialog({
        title: `Compared with “${other.title}”`,
        content: [
          make('div', { className: 'deck-lock-row' }, [
            make('span', {
              text: `${many(found.changes.length, 'difference')}. Tick what you want to take over.`
            }),
            all
          ]),
          make('ol', { className: 'deck-differences' }, rows)
        ],
        action: 'Take over',
        onAction: () => {
          const chosen = found.changes.filter((_, index) => ticks[index].checked);
          if (!chosen.length) return 'Tick at least one difference, or press Cancel to keep everything as it is.';
          try {
            const next = compare.takeOver(doc.slides, other.slides, found, chosen);
            if (next.length > slideService.MAX_SLIDES) return `A presentation can hold up to ${slideService.MAX_SLIDES} slides.`;
            const here = doc.slides[doc.current].id;
            doc.slides = next;
            doc.current = Math.max(
              0,
              next.findIndex(slide => slide.id === here)
            );
            slideService.normalizePresentation(doc);
            state.selectedSlideObjectIds = [];
            show(`${many(chosen.length, 'difference')} taken over. Undo brings everything back.`);
          } catch (error) {
            return error.message;
          }
        }
      });
      box.classList.add('deck-design-dialog');
    });

  const STYLES = `
html.bd-slides .bd-dialog .deck-field { display: grid; gap: 4px; margin: 10px 0; }
html.bd-slides .bd-dialog .deck-choice { display: flex; gap: 9px; align-items: center; margin: 8px 0; cursor: pointer; }
html.bd-slides .bd-dialog .deck-choice input { width: auto; min-height: 0; margin: 0; }
html.bd-slides .bd-dialog .deck-choice span { display: grid; gap: 1px; }
html.bd-slides .bd-dialog :is(.deck-choice small, .deck-hint) { color: var(--bd-quiet); font-size: 12.500px; }
html.bd-slides .deck-lock-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 8px 0; }
html.bd-slides .bd-dialog .deck-lock-row button { margin: 0; }
html.bd-slides .deck-differences { max-height: 58vh; margin: 0; padding: 0; overflow: auto; list-style: none; }
html.bd-slides .deck-differences > li { display: grid; grid-template-columns: 380px 1fr; gap: 16px; padding: 12px 2px; border-top: 1px solid var(--bd-rule); }
html.bd-slides .deck-differences ul { margin: 6px 0; padding-left: 18px; color: var(--bd-quiet); overflow-wrap: anywhere; }
html.bd-slides .deck-differences label { display: flex; gap: 7px; align-items: center; cursor: pointer; }
html.bd-slides .bd-dialog .deck-differences label input { width: auto; margin: 0; }
html.bd-slides .deck-sides { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; align-items: start; }
html.bd-slides .deck-sides figure { margin: 0; }
html.bd-slides .deck-sides figcaption { margin-top: 3px; color: var(--bd-quiet); font-size: 12px; text-align: center; }
html.bd-slides .deck-sides .slide-thumbnail-preview { position: relative; display: block; width: 100%; aspect-ratio: 16 / 9; overflow: hidden; border: 1px solid var(--bd-rule); container-type: inline-size; }
html.bd-slides .deck-no-slide { display: grid; place-items: center; aspect-ratio: 16 / 9; color: var(--bd-quiet); border: 1px dashed var(--bd-rule); font-size: 12px; }`;
  if (typeof CSSStyleSheet === 'function') {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }

  window.BrightdeskDeckFiles = Object.freeze({
    unlocked,
    passwordDialog,
    reuseDialog,
    compareDialog
  });
})();

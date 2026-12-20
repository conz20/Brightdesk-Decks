// WordArt, equations, the icon library and picking a colour from the screen, in the Decks window.
/* global renderToolbar, updateSelectedSlideShape, state */
(() => {
  'use strict';

  const art = window.BrightdeskSlideWordArt;
  const equations = window.BrightdeskEquations;
  const frame = () => window.BrightdeskFrame;
  const tools = () => window.BrightdeskDeckTools;
  const say = words => frame().showMessage(words);

  /* ---------- colours ---------- */
  // Two more choices for every list of colours: any colour at all, and one from the screen.
  function moreColours(apply, now) {
    const any = () => {
      const box = frame().make('input', {
        type: 'color',
        value: now || '#B24A00'
      });
      box.style.cssText = 'position:fixed;left:50%;top:30%;width:0;height:0;opacity:0';
      document.body.append(box);
      box.addEventListener('change', () => apply(box.value.toUpperCase()));
      box.addEventListener('blur', () => box.remove());
      box.focus();
      box.showPicker?.();
    };
    const fromScreen = async () => {
      try {
        const { sRGBHex } = await new window.EyeDropper().open();
        const colour = sRGBHex.slice(0, 7).toUpperCase();
        apply(colour);
        say(`Colour ${colour}`);
      } catch (error) {
        if (error.name !== 'AbortError') say('A colour cannot be picked from this screen.');
      }
    };
    return [{ caption: 'More colours…', pick: any }, ...(window.EyeDropper ? [{ caption: 'Pick from the screen…', pick: () => void fromScreen() }] : [])];
  }

  /* ---------- WordArt ---------- */
  const set = changes => {
    updateSelectedSlideShape(state.selectedSlideObjectId, changes);
    renderToolbar();
  };
  const sample = (look, words = 'Aa') => {
    const picture = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    picture.setAttribute('viewBox', '0 0 150 76');
    picture.setAttribute('aria-hidden', 'true');
    picture.append(
      window.BrightdeskSlideContentView.draw({
        type: 'wordart',
        width: 150,
        height: 76,
        text: words,
        size: 38,
        bend: 'none',
        ...look
      })
    );
    return picture;
  };
  function wordArtDialog(item) {
    const { make, dialog } = frame();
    const words = make('textarea', {
      rows: 2,
      maxLength: 500,
      value: item?.text || 'Your words here',
      spellcheck: true
    });
    let chosen = item ? null : 0;
    const buttons = art.STYLES.map(([caption, look], index) => {
      const button = make('button', { type: 'button', title: caption }, [sample(look)]);
      button.setAttribute('aria-label', caption);
      button.addEventListener('click', () => {
        chosen = index;
        mark();
      });
      return button;
    });
    const mark = () => buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(index === chosen)));
    mark();
    const made = dialog({
      title: item ? 'Change the WordArt' : 'WordArt',
      content: [make('label', {}, ['Words', words]), make('div', { className: 'deck-art-styles' }, buttons)],
      action: item ? 'Change' : 'Put on the slide',
      onAction: () => {
        const text = words.value.trim();
        if (!text) return 'Write some words first.';
        const look = chosen === null ? {} : art.STYLES[chosen][1];
        if (item) set({ text, ...look });
        else {
          const longest = Math.max(...text.split('\n').map(line => line.length));
          const width = Math.max(360, Math.min(1180, longest * 44));
          tools().put('wordart', {
            text,
            width,
            ...JSON.parse(JSON.stringify(look))
          });
        }
        return undefined;
      }
    });
    made.classList.add('deck-words-dialog');
    words.focus();
    words.select();
  }
  function wordArtTab(toolbar, item, { colourMenu, weightMenu, addSize }) {
    const { group, large, menu, stack, tool } = frame();
    const words = group(toolbar, 'WordArt');
    large(words, 'rename', 'Edit words', () => wordArtDialog(item), {
      hint: 'Change the words, or choose another look'
    });
    const font = stack(words, 'bd-rows');
    addSize(stack(font, 'bd-row'), item);
    const row = stack(font, 'bd-row');
    for (const [name, mark, caption] of [
      ['bold', 'B', 'Bold'],
      ['italic', 'I', 'Italic']
    ])
      tool(row, {
        mark,
        markClass: `is-${name}`,
        caption,
        pressed: item[name],
        action: () => set({ [name]: !item[name] })
      });
    large(
      words,
      'bend',
      'Bend',
      button =>
        menu(
          button,
          'Bend',
          art.BENDS.map(([bend, caption]) => ({
            caption,
            current: item.bend === bend,
            // A circle needs about as much height as width.
            pick: () =>
              set({
                bend,
                ...(bend === 'circle' && item.height < item.width * 0.6 ? { height: Math.min(720 - item.y, item.width * 0.8) } : {})
              })
          }))
        ),
      { menu: true }
    );
    const pens = stack(group(toolbar, 'Letters'));
    tool(pens, {
      icon: 'fill',
      caption: 'Letter fill',
      size: 'small',
      menu: true,
      action: button => colourMenu(button, 'Letter fill', 'fill', 'No colour')
    });
    tool(pens, {
      icon: 'rectangle',
      caption: 'Letter outline',
      size: 'small',
      menu: true,
      action: button => colourMenu(button, 'Letter outline', 'stroke')
    });
    tool(pens, {
      icon: 'lineSpacing',
      caption: 'Outline width',
      size: 'small',
      menu: true,
      action: button => weightMenu(button, item)
    });
  }

  /* ---------- equations ---------- */
  function equationDialog(item) {
    const { make, dialog } = frame();
    const words = make('textarea', {
      rows: 2,
      maxLength: 1000,
      spellcheck: false,
      value: item?.words || ''
    });
    const shown = make('div', { className: 'deck-equation-preview' });
    shown.setAttribute('aria-live', 'polite');
    const show = () => {
      try {
        shown.innerHTML = equations.toMathml(words.value);
        shown.classList.remove('is-problem');
      } catch (error) {
        shown.textContent = words.value.trim() ? error.message : 'The equation appears here.';
        shown.classList.add('is-problem');
      }
    };
    const parts = make(
      'div',
      { className: 'deck-equation-parts' },
      equations.PARTS.map(([sign, caption, text]) => {
        const button = make('button', {
          type: 'button',
          text: sign,
          title: caption
        });
        button.setAttribute('aria-label', caption);
        button.addEventListener('mousedown', event => event.preventDefault());
        button.addEventListener('click', () => {
          words.setRangeText(text, words.selectionStart, words.selectionEnd, 'end');
          words.focus();
          show();
        });
        return button;
      })
    );
    const known = make(
      'select',
      {},
      [['Choose…', ''], ...equations.KNOWN].map(([text, value]) => make('option', { text, value }))
    );
    known.addEventListener('change', () => {
      if (known.value) words.value = known.value;
      show();
    });
    words.addEventListener('input', show);
    const made = dialog({
      title: item ? 'Change the equation' : 'Equation',
      content: [shown, make('label', {}, ['Write it the way you say it', words]), parts, make('label', {}, ['Or start with one of these', known])],
      action: item ? 'Change' : 'Put on the slide',
      onAction: () => {
        try {
          equations.readEquation(words.value);
        } catch (error) {
          return error.message;
        }
        if (item) set({ words: words.value });
        else tools().put('equation', { words: words.value });
        return undefined;
      }
    });
    made.classList.add('deck-words-dialog');
    show();
    words.focus();
  }
  function equationTab(toolbar, item, { colourMenu, addSize }) {
    const { group, large, stack } = frame();
    const place = group(toolbar, 'Equation');
    large(place, 'equation', 'Edit equation', () => equationDialog(item));
    addSize(stack(stack(place, 'bd-rows'), 'bd-row'), item);
    large(place, 'fill', 'Colour', button => colourMenu(button, 'Equation colour', 'colour', 'Theme colour'), { menu: true });
  }

  /* ---------- icons ---------- */
  // The library is large, so it is read only when it is needed.
  let library = null;
  function readLibrary() {
    library ||= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'vendor/tabler-icons/icons.js';
      script.addEventListener('load', () => resolve(window.BrightdeskIconLibrary));
      script.addEventListener('error', () => {
        library = null;
        reject(new Error('The icons are missing from this copy.'));
      });
      document.head.append(script);
    });
    return library;
  }
  const MOST_SHOWN = 240;
  async function iconDialog() {
    const { make, dialog } = frame();
    let groups;
    try {
      groups = await readLibrary();
    } catch (error) {
      say(error.message);
      return;
    }
    const all = Object.entries(groups).flatMap(([kind, icons]) =>
      icons.map(([name, tags, way, filled]) => ({
        kind,
        name,
        tags,
        way,
        filled
      }))
    );
    const search = make('input', {
      type: 'search',
      placeholder: 'Search, such as house, heart or car'
    });
    search.setAttribute('aria-label', 'Search icons');
    const kind = make(
      'select',
      {},
      ['All kinds', ...Object.keys(groups)].map((text, index) => make('option', { text, value: index ? text : '' }))
    );
    kind.setAttribute('aria-label', 'Kind of icon');
    const solid = make('input', { type: 'checkbox' });
    const list = make('div', { className: 'deck-icons' });
    list.setAttribute('role', 'group');
    list.setAttribute('aria-label', 'Icons');
    const count = make('small', {});
    count.setAttribute('aria-live', 'polite');
    const chosen = new Map();
    const drawing = icon => {
      const picture = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      picture.setAttribute('viewBox', '-4 -4 108 108');
      picture.setAttribute('aria-hidden', 'true');
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      const isFilled = solid.checked && icon.filled;
      line.setAttribute('d', isFilled ? icon.filled : icon.way);
      line.setAttribute('class', isFilled ? 'is-filled' : '');
      picture.append(line);
      return picture;
    };
    const show = () => {
      const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
      const found = all.filter(
        icon =>
          (!kind.value || icon.kind === kind.value) &&
          (!solid.checked || icon.filled) &&
          words.every(word => icon.name.includes(word) || icon.tags.toLowerCase().includes(word))
      );
      // Names that begin with the word come first.
      if (words.length) found.sort((a, b) => Number(b.name.startsWith(words[0])) - Number(a.name.startsWith(words[0])));
      count.textContent =
        found.length > MOST_SHOWN
          ? `${found.length} icons. The first ${MOST_SHOWN} are shown, so search for more.`
          : `${found.length} ${found.length === 1 ? 'icon' : 'icons'}`;
      list.replaceChildren(
        ...found.slice(0, MOST_SHOWN).map(icon => {
          const caption = icon.name.replaceAll('-', ' ');
          const button = make('button', { type: 'button', title: caption }, [drawing(icon)]);
          button.setAttribute('aria-label', caption);
          button.setAttribute('aria-pressed', String(chosen.has(icon.name)));
          button.addEventListener('click', () => {
            if (chosen.has(icon.name)) chosen.delete(icon.name);
            else if (chosen.size < 12)
              chosen.set(icon.name, {
                icon,
                isFilled: solid.checked && Boolean(icon.filled)
              });
            button.setAttribute('aria-pressed', String(chosen.has(icon.name)));
          });
          return button;
        })
      );
    };
    for (const box of [search, kind, solid]) box.addEventListener('input', show);
    show();
    const made = dialog({
      title: 'Icons',
      content: [make('div', { className: 'deck-icon-search' }, [search, kind, make('label', { className: 'deck-tick' }, [solid, 'Filled'])]), list, count],
      action: 'Put on the slide',
      onAction: () => {
        if (!chosen.size) return 'Choose an icon first.';
        insertIcons([...chosen.values()]);
        return undefined;
      }
    });
    made.classList.add('deck-words-dialog', 'deck-icon-dialog');
    search.focus();
  }
  function insertIcons(chosen) {
    const size = 150;
    const gap = 40;
    const across = Math.min(6, chosen.length);
    const down = Math.ceil(chosen.length / across);
    chosen.forEach(({ icon, isFilled }, index) => {
      tools().put('drawn', {
        way: isFilled ? icon.filled : icon.way,
        open: !isFilled,
        fill: isFilled ? '#B24A00' : null,
        stroke: '#B24A00',
        strokeWidth: isFilled ? 0 : 6,
        x: Math.round((1280 - across * size - (across - 1) * gap) / 2 + (index % across) * (size + gap)),
        y: Math.round((720 - down * size - (down - 1) * gap) / 2 + Math.floor(index / across) * (size + gap)),
        width: size,
        height: size,
        label: `Icon: ${icon.name.replaceAll('-', ' ')}`
      });
    });
    say(chosen.length === 1 ? 'Icon added. Change its colour on the Shape Format tab' : `${chosen.length} icons added`);
  }

  function addInsertTools(text, images) {
    const { large, stack, tool } = frame();
    large(images, 'icons', 'Icons', () => void iconDialog(), {
      hint: 'More than 5,000 free icons that work offline'
    });
    const more = stack(text);
    tool(more, {
      icon: 'wordArt',
      caption: 'WordArt',
      size: 'small',
      action: () => wordArtDialog(null)
    });
    tool(more, {
      icon: 'equation',
      caption: 'Equation',
      size: 'small',
      hint: 'Write maths the way you say it (Alt+=)',
      action: () => equationDialog(null)
    });
  }
  function edit(item) {
    if (item.type === 'wordart') wordArtDialog(item);
    else equationDialog(item);
  }

  const STYLES = `
html.bd-slides .bd-dialog.deck-words-dialog { width: min(680px, 94vw); max-width: none; }
html.bd-slides .deck-words-dialog label:not(.deck-tick) { display: grid; gap: 6px; margin-top: 10px; }
html.bd-slides .deck-art-styles { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 10px; }
html.bd-slides .bd-dialog .deck-art-styles button { height: auto; min-height: 0; margin: 0; padding: 4px; background: #ececf1; border: 2px solid transparent; border-radius: 6px; }
html.bd-slides .bd-dialog .deck-art-styles button[aria-pressed='true'], html.bd-slides .bd-dialog .deck-icons button[aria-pressed='true'] { border-color: var(--bd-accent2); }
html.bd-slides .deck-art-styles svg { display: block; width: 100%; }
html.bd-slides .deck-equation-preview { display: grid; place-items: center; min-height: 90px; padding: 10px; overflow: auto; background: var(--bd-desk); border-radius: 6px; font-size: 26px; }
html.bd-slides .deck-equation-preview.is-problem { color: var(--bd-quiet); font-size: 14px; }
html.bd-slides .deck-equation-parts { display: flex; flex-wrap: wrap; gap: 4px; margin: 8px 0; }
html.bd-slides .bd-dialog .deck-equation-parts button { min-width: 34px; min-height: 32px; margin: 0; padding: 0 7px; }
html.bd-slides .deck-icon-search { display: grid; grid-template-columns: 1fr auto auto; gap: 10px; align-items: center; }
html.bd-slides .deck-icons { display: grid; grid-template-columns: repeat(auto-fill, minmax(50px, 1fr)); gap: 4px; height: min(46vh, 400px); margin: 10px 0; padding: 2px; align-content: start; overflow: auto; }
html.bd-slides .bd-dialog .deck-icons button { display: grid; place-items: center; height: auto; min-height: 0; aspect-ratio: 1; margin: 0; padding: 7px; background: none; border: 2px solid transparent; border-radius: 6px; }
html.bd-slides .bd-dialog .deck-icons button:hover { background: var(--bd-hover); }
html.bd-slides .deck-icons svg { width: 30px; height: 30px; fill: none; stroke: var(--bd-ink2); stroke-width: 7; stroke-linecap: round; stroke-linejoin: round; }
html.bd-slides .deck-icons .is-filled { fill: var(--bd-ink2); stroke: none; }`;
  if (typeof CSSStyleSheet === 'function') {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }

  window.BrightdeskDeckWords = Object.freeze({
    moreColours,
    wordArtDialog,
    wordArtTab,
    equationDialog,
    equationTab,
    iconDialog,
    addInsertTools,
    edit
  });
})();

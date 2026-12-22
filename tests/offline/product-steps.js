"use strict";

// Brightdesk Decks' own steps for the shared offline acceptance recorder (./network-recorder.js).
// Each step is page code run inside the Decks window.

module.exports = {
  // Where Decks keeps presentations on this device.
  storageKey: "brightdesk-docs-v3",
  // The save status line appears with the presentation; the slide itself is drawn just after it.
  editorId: "save-status",
  startNewWork: "",
  // Adds the words to the current slide's text, as a person typing there would.
  typeWords: (words) => `
    const slideBy = Date.now() + 20000;
    while (!document.querySelector('.deck-canvas .slide-body') && Date.now() < slideBy) await wait(250);
    const body = document.querySelector('.deck-canvas .slide-body');
    if (!body) throw new Error('No slide text box to type into.');
    body.focus();
    body.value = (body.value ? body.value + '\\n' : '') + ${JSON.stringify(words)};
    body.dispatchEvent(new Event('input', { bubbles: true }));`,
  // Uses Find on the Home tab and returns 1 when Decks reports the slide it found, otherwise 0.
  search: (word) => `
    // The ribbon is drawn after the slide, and a hidden button has no visible text, so match its
    // shortcut too. If it still is not there, press Ctrl+F as a person would.
    const findButton = () => [...document.querySelectorAll('button')].find(b => b.getAttribute('aria-keyshortcuts') === 'Control+F' || (b.getAttribute('aria-label') || b.textContent || '').trim().toLowerCase() === 'find');
    const ribbonBy = Date.now() + 20000;
    while (!findButton() && Date.now() < ribbonBy) await wait(250);
    const button = findButton();
    if (button) button.click();
    else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', code: 'KeyF', ctrlKey: true, bubbles: true }));
    const dialogBy = Date.now() + 5000;
    while (!document.querySelector('dialog[open]') && Date.now() < dialogBy) await wait(100);
    const box = [...document.querySelectorAll('dialog[open]')].pop();
    if (!box) throw new Error('Find did not open (Find button ' + (button ? 'found' : 'missing') + ', buttons drawn: ' + document.querySelectorAll('button').length + ').');
    box.querySelector('input').value = ${JSON.stringify(word)};
    box.querySelector('button[type=submit]').click();
    await wait(800);
    return /Found on slide \\d+/.exec(document.getElementById('save-status')?.textContent || '') ? 1 : 0;`,
};

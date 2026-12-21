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
    while (!document.querySelector('textarea.slide-body') && Date.now() < slideBy) await wait(250);
    const body = document.querySelector('textarea.slide-body');
    if (!body) throw new Error('No slide text box to type into.');
    body.focus();
    body.value = (body.value ? body.value + '\\n' : '') + ${JSON.stringify(words)};
    body.dispatchEvent(new Event('input', { bubbles: true }));`,
  // Uses Find on the Home tab and returns 1 when Decks reports the slide it found, otherwise 0.
  search: (word) => `
    const button = [...document.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') || b.innerText || '').trim().toLowerCase() === 'find');
    if (!button) throw new Error('The Find button is missing.');
    button.click();
    await wait(500);
    const box = [...document.querySelectorAll('dialog[open]')].pop();
    box.querySelector('input').value = ${JSON.stringify(word)};
    box.querySelector('button[type=submit]').click();
    await wait(800);
    return /Found on slide \\d+/.exec(document.getElementById('save-status')?.textContent || '') ? 1 : 0;`,
};

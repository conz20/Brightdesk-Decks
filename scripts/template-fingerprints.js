// A short mark for what every template holds now. A test compares it with the mark kept with the pictures, so no picture goes out of date unseen.
'use strict';

const crypto = require('node:crypto');
const { items, build } = require('../src/decks-templates');

const mark = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);
// Both versions count, so a change to the light or the dark one shows the pictures are out of date.
const fingerprints = () => Object.fromEntries(items.map(({ id }) => [id, mark([build(id), build(id, { dark: true })])]));

module.exports = { fingerprints };

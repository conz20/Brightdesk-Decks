# DeckCraft source integration in Brightdesk Decks

## Purpose

Brightdesk Decks is the customer application and owns its user interface, document model, local file storage, accessibility, branding and release process. Microsoft PowerPoint remains the primary design, workflow and file-compatibility reference. DeckCraft is an additional source of reusable open-source implementation.

The three-way integration is selective: compatible DeckCraft code is brought into Brightdesk's own runtime boundary, then adapted and tested against Brightdesk's product requirements. It is not a second application embedded beside Decks, and it does not replace the PowerPoint-inspired Brightdesk experience.

## First adopted source module

| Field | Value |
| --- | --- |
| Upstream repository | `storytold/deckcraft` |
| Upstream version | `0.20.0` |
| Exact source commit | `720c81d951b5e74f4c3d547334a27fc89d952405` |
| Source file | `crates/anim/src/easing.rs` |
| Upstream Git blob | `b31066abb1228079a2c481b08eb0b3d853006884` |
| Brightdesk adaptation | `src/vendor/deckcraft/easing.js` |
| Licence choice | MIT, from DeckCraft's `MIT OR Apache-2.0` dual licence |
| Required notice | `src/vendor/deckcraft/LICENSE-MIT.txt` |

The JavaScript adaptation contains the upstream `ease` and `bounce_hops` behaviour, exposed as `BrightdeskDeckCraftEasing.easePowerPointProgress`. The Rust `bounce_out` and `smooth` helpers are not included in this first slice. The local `UPSTREAM.json` records the exact source commit, source blob, licence choice and adaptation boundary.

## Runtime connection

`src/index.html` loads the local helper before `app.js`. It makes a frozen, namespaced helper available to the Brightdesk renderer without a CDN, package download, external request or native runtime dependency. The JavaScript module can also be required by the Node test runner.

## Current limits

This first source adoption is an animation mathematics foundation only. It does not add slide transition controls, an animation pane, object keyframes, playback scheduling, presenter controls or animated PPTX export. The helper must not be presented as a finished customer-facing animation feature until the slide model, UI, playback, save/reopen, reduced-motion behaviour and PPTX mapping are implemented and verified.

No DeckCraft application shell, egui UI, ArtCraft marks, screenshots, fonts, updater, launcher, CLI, MCP interface, remote service or PDF conversion is imported. No Rust workspace or third-party dependency closure is pulled into the Electron product by this module.

## Next integration areas

1. Reconcile Brightdesk's existing slide editor and presentation-workspace branches before changing the document model.
2. Continue with the DeckCraft presentation model, geometry, colour and PPTX code only after reviewing the exact pinned source, complete transitive dependency closure, licence notices and Brightdesk Engine adapter contract.
3. Preserve Brightdesk project files and current PPTX behaviour; add migration and representative round-trip tests before enabling richer presentation features.
4. Keep unsupported content and format conversions explicit. Do not add PDF conversion.
5. Keep Microsoft PowerPoint's familiar ribbon and editing workflow as the primary experience target while preserving Brightdesk's own design system and original assets.

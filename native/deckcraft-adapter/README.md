# Brightdesk Decks native presentation adapter

This is a Brightdesk-owned Node-API boundary around DeckCraft 0.20.0's selected PresentationML reader/writer.

## Pinned sources

- DeckCraft: `storytold/deckcraft` commit `720c81d951b5e74f4c3d547334a27fc89d952405`.
- Shared Craft libraries: six local source crates copied from `storytold/craft-libs` commit `82ae5969349f2f70175011e01983eea32e4ae905`.
- DeckCraft's historical shared-library pin `c7f3ca30aba60683533097983a3a18eace6348` does not resolve in GitHub. The adapter therefore uses a hash-verified Brightdesk-local copy of only the six required Craft packages. Their original manifests and notices are retained; Brightdesk-owned minimal manifests remove workspace-only and test-only dependencies.

## API

- `importPptx(Buffer)` returns the serialised DeckCraft presentation model and any missing-slide or truncation warnings.
- `exportPptx(presentationJson)` returns PPTX bytes.
- `engineInfo()` reports source pins and local/offline capability.

Both input and output are bounded to 50 MiB. No network access, PDF crate, upstream GUI, updater, CLI or MCP server is part of this adapter.

## Current boundary

The adapter is connected to Brightdesk Decks' local PPTX open/save flow. `src/file-service.js` invokes native import and maps slide text and speaker notes into Brightdesk's editable slide model while retaining Brightdesk's existing parser for shapes and unsupported content. `src/app.js` saves the native model and an edit-detection snapshot with the project. Only warning-free native imports with matching slide counts are eligible for DeckCraft re-export. Partial imports retain DeckCraft's slide summaries for editing but use Brightdesk's compatibility exporter, with a warning surfaced to the user. If the native binary is unavailable or slides have been edited, Brightdesk also uses its existing PPTX compatibility exporter. `scripts/build-app.js slides <platform>` builds the Node-API library before standalone packaging. The native CI qualifies Rust tests and builds on Linux, Windows and macOS; the final installer workflow still needs to pass before the integration can be called complete.

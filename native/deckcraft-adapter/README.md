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

The adapter round-trips the DeckCraft presentation model. Brightdesk's JavaScript product layer still needs to map between that model and its own saved project model before customer-facing open/save controls can call the bridge. The native library is built by the dedicated Rust workflow; packaging wiring is a separate gate.

# Brightdesk Decks native presentation adapter

This is a Brightdesk-owned Node-API boundary around DeckCraft 0.20.0's selected PresentationML reader/writer.

## Pinned sources

- DeckCraft: `storytold/deckcraft` commit `720c81d951b5e74f4c3d547334a27fc89d952405`.
- Shared Craft libraries: `storytold/craft-libs` commit `b8016a3ca7023cec1648e523267e96531e5eae01`.
- The DeckCraft source's historical shared-library pin `c7f3ca30aba60683533097983a3a18eace6348` does not resolve in GitHub. The Cargo patch explicitly replaces only the six required Craft packages with the verified current main commit. It does not alter the vendored upstream snapshot.

## API

- `importPptx(Buffer)` returns the serialised DeckCraft presentation model and any missing-slide or truncation warnings.
- `exportPptx(presentationJson)` returns PPTX bytes.
- `engineInfo()` reports source pins and local/offline capability.

Both input and output are bounded to 50 MiB. No network access, PDF crate, upstream GUI, updater, CLI or MCP server is part of this adapter.

## Current boundary

The adapter round-trips the DeckCraft presentation model. Brightdesk's JavaScript product layer still needs to map between that model and its own saved project model before customer-facing open/save controls can call the bridge. The native library is built by the dedicated Rust workflow; packaging wiring is a separate gate.

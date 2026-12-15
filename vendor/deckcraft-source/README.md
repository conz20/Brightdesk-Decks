# DeckCraft native source snapshot

This folder contains an exact, licence-attributed snapshot of selected reusable DeckCraft engine crates for Brightdesk Decks.

- Upstream: https://github.com/storytold/deckcraft
- Exact commit: `720c81d951b5e74f4c3d547334a27fc89d952405`
- Version: `0.20.0`
- Licence: MIT; the original licence text is retained as [LICENSE-MIT](LICENSE-MIT).
- Imported crates: `anim`, `color`, `geom`, `model`, and `pptx`.

The Rust source paths and original crate manifests are preserved beneath `crates/`. The source is copied without DeckCraft application branding, logos, artwork, UI, updater, CLI, MCP server or PDF conversion code.

**Important:** this is a source import, not a claim that the crates compile or are connected to the Brightdesk Decks runtime. The upstream manifests inherit workspace dependencies. The required shared `craft-libs` revision is recorded in [UPSTREAM.json](UPSTREAM.json) and must be resolved before a native workspace can be built. See [INTEGRATION_STATUS.md](INTEGRATION_STATUS.md).

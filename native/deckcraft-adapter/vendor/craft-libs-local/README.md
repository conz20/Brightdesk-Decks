# Pinned Craft library source for Brightdesk Decks

These six Rust crates are copied from `storytold/craft-libs` commit `82ae5969349f2f70175011e01983eea32e4ae905`, the compatible predecessor used to qualify the DeckCraft 0.20.0 source API:

- `craft-cfb`
- `craft-drawingml`
- `craft-opc`
- `craft-pptx`
- `craft-xml`
- `craft-zip`

All Rust source files and original Cargo manifests are retained. The source files are checked against their upstream Git blob IDs by `tests/craft-libs-source-integrity.test.js`. Brightdesk-owned Cargo manifests in each crate are minimal, with explicit versions and local path links. Test-only dependencies are not included; optional ZIP inspector modes are not enabled.

No Craft PDF, app UI, update service, MCP, audio/video or media packages are linked into this native adapter. The original MIT licence, NOTICE and attribution list are kept in this folder.

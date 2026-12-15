# DeckCraft source import — implementation status

## Completed in this change

- Imported 43 files from DeckCraft 0.20.0 at `720c81d951b5e74f4c3d547334a27fc89d952405`.
- Included source and original manifests for animation, colour, geometry, presentation model and PPTX crates.
- Preserved the original MIT licence.
- Verified the Git blob SHA of every imported upstream file against the exact upstream tree before upload.
- Added an automated source-integrity test and dedicated GitHub Actions verification workflow.
- Pinned the source area to Brightdesk's approved Rust 1.100.1 toolchain.
- Excluded product branding, logos, artwork, upstream app shell, updater, CLI, MCP server and PDF crate.

## Still required before runtime use

1. Resolve the exact `craft-libs` revision pinned by upstream. GitHub returned 404 when the recorded revision was queried; do not silently switch to the current default branch.
2. Build a separate Brightdesk-owned Rust workspace containing only the five selected crates and the verified dependency closure.
3. Generate and commit a lockfile; audit transitive dependencies to ensure PDF, UI, media, updater, remote-service and telemetry code is not pulled into the product.
4. Add a Brightdesk native Node-API adapter and explicit mapping to the existing Decks presentation model.
5. Run native tests and Windows/macOS/Linux builds. Add PowerPoint-generated PPTX fixtures and round-trip, malformed-file and resource-limit tests.
6. Connect only verified capabilities to the Electron app and update installer packaging.

The source verification workflow checks provenance and the approved Rust toolchain. It does not claim that the five source crates have been compiled or linked into the Electron application.

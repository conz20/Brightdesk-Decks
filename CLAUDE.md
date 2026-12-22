# Claude instructions — Brightdesk Decks

@AGENTS.md
@docs/OFFLINE_FIRST_OPTIONAL_ONLINE_REQUIREMENTS.md

For work on this product, the offline-first and optional-online contract is mandatory. Keep the work focused on that contract when it is the task. Inspect the actual implementation, make the required behaviour work end to end, and add automated tests for the offline path, connection loss, reconnection and network/privacy boundaries. Do not mark a requirement complete based on documentation or a prototype. Report any platform that has not been tested as outstanding.

## Application-local implementation and evidence

This is a standalone product repository. Work only in Brightdesk Decks. Brightdesk Suite is a separate task and must not be modified, used as a runtime dependency, or treated as the status authority for this app.

Read `docs/OFFLINE_FIRST_OPTIONAL_ONLINE_REQUIREMENTS.md` and `docs/OFFLINE_FIRST_IMPLEMENTATION_STATUS.md` before changing code.

- Implement actual offline-first presentation workflows end to end; no docs-only completion, stubs or prototypes.
- Keep slide creation/editing, media already installed locally, saving, opening, presenting and printing usable offline.
- Only official Brightdesk update checks and user-directed official Brightdesk language-resource acquisition may use the network.
- Preserve local work during connection loss and restore optional features without restarting.
- Audit the existing DeckCraft native adapter before introducing Rust. Keep its adapter contract unchanged unless a tested requirement proves a change is necessary.
- Use Rust only for a measured, CPU-heavy local workload; keep a JavaScript fallback and ensure Rust never accesses the network.
- Run focused tests, the repository suite, native/Rust checks as applicable, and packaged runtime checks on Windows, macOS and Linux.
- Record exact commit, OS/version/architecture, commands, results, benchmark and reports in the local status file.
- Do not modify Brightdesk Suite or another application repository. Do not change unrelated features or toolchain pins.

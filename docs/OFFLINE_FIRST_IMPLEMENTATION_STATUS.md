# Brightdesk Decks — Offline-First and Rust Implementation Status

**Repository:** Brightdesk-Decks  
**Scope:** This standalone application only. Brightdesk Suite is separate.  
**Current overall state:** **Not yet evidenced**.

## Rust native support inventory

A Rust/Node-API adapter already exists at native/deckcraft-adapter. The repository documentation states that it is integrated into the local PPTX open/save flow and that native CI builds and loads the bridge on Windows, Linux and universal macOS. This is real existing Rust support; do not create a duplicate Rust engine.

**Candidate workload:** The current Rust adapter already handles the local presentation file-format path. Audit whether existing work can also be used for measured slide geometry/layout preparation or local media processing; only add narrowly scoped native functions where benchmarks show an actual benefit.

Required outcome:
- Preserve the current DeckCraft adapter, pinned source and contract.
- Verify native build/load and actual PPTX open/save in packaged applications on Windows, macOS and Linux.
- Ensure the existing JavaScript import/export fallback remains available and preserves compatibility/error reporting.
- Benchmark any additional Rust workload against the existing JavaScript implementation before adding it.
- Keep native processing local, deterministic, bounded and network-free.
- Do not weaken format-preservation/security checks or alter toolchain pins.

## Offline-first acceptance record

| Requirement | Status | Evidence / commit |
| --- | --- | --- |
| Clean offline installation and first launch | Not yet evidenced | Outstanding |
| Create, edit, save, close and reopen presentations | Not yet evidenced | Outstanding |
| Slides, layouts, objects, local media, presenter and print paths offline | Not yet evidenced | Outstanding |
| Local search, import/export and processing | Not yet evidenced | Outstanding |
| Interrupted-save and recovery behaviour | Not yet evidenced | Outstanding |
| Local workflow continues during loss of connectivity | Not yet evidenced | Outstanding |
| Optional update/language-resource failure affects only that feature | Not yet evidenced | Outstanding |
| Approved optional functionality returns without app restart | Not yet evidenced | Outstanding |
| Outbound destinations limited to approved official update/resource hosts | Not yet evidenced | Outstanding |
| No slide content, notes, media, filenames or paths leave the device | Not yet evidenced | Outstanding |
| Installed fonts/dictionaries/language resources work offline | Not yet evidenced | Outstanding |
| Local data migration and presentation preservation while offline | Not yet evidenced | Outstanding |
| DeckCraft Rust native bridge loads and handles real PPTX open/save | Not yet evidenced | Outstanding |
| JavaScript compatibility fallback and warning behaviour | Not yet evidenced | Outstanding |
| Rust format, Clippy, Cargo tests and Node/native integration tests | Not yet evidenced | Outstanding |
| Rust benchmark against equivalent JavaScript workload | Not yet evidenced | Outstanding |
| Windows packaged runtime verification | Not yet evidenced | Outstanding |
| macOS packaged runtime verification | Not yet evidenced | Outstanding |
| Linux packaged runtime verification | Not yet evidenced | Outstanding |

## Evidence format

For every test, record repository, full commit SHA, build/version, OS/version/architecture, network isolation method, test procedure, result, representative fixture identifier, benchmark comparison and CI/report link. Do not store private presentations, notes or media in test logs.

A repository Rust source tree, native CI build or generic CI result alone does not prove the installed Decks product uses the adapter successfully in its real workflow.

## Packaged Rust evidence, 20 December 2026

Commit `db4ef55b5cd5655100100aaa2b09a102ef83a7f1`, Node.js 26.14.0, Rust 1.100.1, Electron 45.8.0, GitHub-hosted runners.

| Build | Result | Rust inside the packaged program |
| --- | --- | --- |
| [Build win desktop installer](https://github.com/conz20/Brightdesk-Decks/actions/runs/50561921783/job/156015133513) | success | Opened and saved a presentation |
| [Build mac desktop installer](https://github.com/conz20/Brightdesk-Decks/actions/runs/50561921783/job/156015133501) | success | Opened and saved a presentation |
| [Build linux desktop installer](https://github.com/conz20/Brightdesk-Decks/actions/runs/50561921783/job/156015133460) | success | Opened and saved a presentation |

**Not shown by these builds:** running the installer itself, upgrading, removing, and the offline and reconnection tests in section 8 of the contract.

# Brightdesk Decks — Offline-First and Rust Implementation Status

**Repository:** `Brightdesk-Decks`  
**Scope:** This standalone application only. Brightdesk Suite is separate.  
**Current overall state:** **Not yet evidenced**.

## Rust native support inventory

The app has `native/deckcraft-adapter` and a DeckCraft native service, but no Rust Cargo workspace is present on main. The existing adapter is not proof of Rust support.

**Candidate workload to profile:** Profile slide geometry, object bounds/alignment, layout calculations and local media metadata processing. Add Rust only for a workload with measurable CPU benefit; do not replace the existing DeckCraft adapter or change its contracts.

Required outcome:
- Preserve the existing DeckCraft adapter boundary and test it independently.
- Add a small Rust N-API component only after profiling proves a specific local Decks workload benefits.
- Keep an equivalent JavaScript implementation/fallback and verify the packaged native module loads on each supported OS.
- Rust must be deterministic, bounded, validated and strictly local; no network access or customer-content transfer.
- Record baseline and Rust performance using the same representative deck/media fixtures.

## Offline-first acceptance record

| Requirement | Status | Evidence / commit |
| --- | --- | --- |
| Clean offline installation and first launch | Not yet evidenced | Outstanding |
| Create, edit, save, close and reopen presentations | Not yet evidenced | Outstanding |
| Product workflow: slides, layouts, objects, local media, presenter and print paths offline | Not yet evidenced | Outstanding |
| Local search, import/export and processing | Not yet evidenced | Outstanding |
| Interrupted-save and recovery behaviour | Not yet evidenced | Outstanding |
| Local workflow continues during loss of connectivity | Not yet evidenced | Outstanding |
| Optional update/language-resource failure affects only that feature | Not yet evidenced | Outstanding |
| Approved optional functionality returns without app restart | Not yet evidenced | Outstanding |
| Outbound destinations limited to approved official update/resource hosts | Not yet evidenced | Outstanding |
| No slide content, notes, media, filenames or paths leave the device | Not yet evidenced | Outstanding |
| Installed fonts/dictionaries/language resources work offline | Not yet evidenced | Outstanding |
| Local data migration and presentation preservation while offline | Not yet evidenced | Outstanding |
| DeckCraft adapter compatibility and Rust native operation/fallback | Not yet evidenced | Outstanding |
| Rust format, Clippy, Cargo tests and Node/native integration tests | Not yet evidenced | Outstanding |
| Windows packaged runtime verification | Not yet evidenced | Outstanding |
| macOS packaged runtime verification | Not yet evidenced | Outstanding |
| Linux packaged runtime verification | Not yet evidenced | Outstanding |

## Evidence format

For every test, record repository, full commit SHA, build/version, OS/version/architecture, network isolation method, test procedure, result, representative fixture identifier, benchmark comparison and CI/report link. Do not store private presentations, notes or media in test logs.

A documentation update, successful compile or generic CI result is not proof of a working offline presentation workflow.

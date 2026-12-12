# DeckCraft source reuse and Brightdesk Decks integration plan

## Purpose

Preserve reproducible access to DeckCraft's open-source presentation-engine code and identify the smallest reusable pieces for Brightdesk Decks. The pinned source itself is held centrally by the Brightdesk Engine upstream-source intake; this plan defines how Decks may adopt it without duplicating an entire upstream application.

This is a planning handoff. No DeckCraft crate is added to the Brightdesk Decks runtime by this document, and no DeckCraft/PowerPoint parity claim is made.

## Exact upstream source pin

- Upstream: https://github.com/storytold/deckcraft
- Exact commit: \`720c81d951b5e74f4c3d547334a27fc89d952405\`
- Version: \`0.20.0\`
- Workspace edition: Rust 2024
- Declared upstream minimum Rust version: \`1.95\`
- Licence: \`MIT OR Apache-2.0\` at the recipient's option.
- Brightdesk Engine source pin: [Engine PR #24](https://github.com/conz20/Brightdesk-Engine/pull/24), submodule path \`vendor/upstream/deckcraft\`.
- Source intake record: [UPSTREAM_ENGINE_SOURCE_INTAKE.md](https://github.com/conz20/Brightdesk-Engine/blob/research/pinned-document-engine-sources-2026-12-12/docs/UPSTREAM_ENGINE_SOURCE_INTAKE.md).

The exact source tree and upstream licence/NOTICE records are retained centrally. Brightdesk Decks should consume only selected crates after a separate dependency and licence review.

## First candidate crate set

| Crate | Role | Initial decision |
| --- | --- | --- |
| \`deckcraft-model\` | Presentation, master, layout, slide, shape, text, theme and animation data structures | Candidate for isolated model compatibility proof |
| \`deckcraft-geom\` | EMU/point units, transforms, shape geometry and hit testing | Candidate; depends on DrawingML helpers |
| \`deckcraft-color\` | RGB/HSL, theme colours and DrawingML transforms | Candidate; depends on DrawingML helpers |
| \`deckcraft-pptx\` | PresentationML/DrawingML PPTX import and export | Candidate for a separately tested OOXML adapter |
| \`deckcraft-render\` | Raster page/slide rendering using Vello CPU | Separate later phase; significant fonts, text, image and rendering dependencies |
| \`deckcraft-text\` / \`deckcraft-fonts\` | Text shaping and font metrics | Separate later phase; font assets and Craft font-catalog dependencies need independent approval |
| \`deckcraft-ppt\` | Legacy binary .ppt/.pot/.pps import | Optional later import-only phase |
| \`deckcraft-engine\` | Upstream session/command/undo engine | Excluded from initial adoption; it directly depends on \`deckcraft-pdf\` |
| \`deckcraft-pdf\` | PDF export | **Excluded** by Brightdesk product requirements |
| \`deckcraft-ui-egui\`, apps, CLI, MCP, media and updater | Upstream desktop/web/automation/media experience | **Excluded** from the Brightdesk Decks runtime |

The four first candidates are a proposed investigation set, not a completed or approved dependency closure.

## Dependency boundary found

The root workspace pins the supporting \`storytold/craft-libs\` repository to commit \`c7f3ca30aba60683533097983e3a3a18eace6348\`. The first model/geometry/colour/PPTX candidates use these Git packages:

- \`craft-drawingml\` — used by model, geometry and colour.
- \`craft-pptx\` — PresentationML PPTX reader/writer.
- \`craft-opc\` — Open Packaging Conventions.
- \`craft-xml\` — bounded XML reader/writer primitives.
- \`craft-cfb\` — compound-file reads used for encrypted/legacy package detection.

The dependency graph may pull additional transitive Craft crates and features. The full upstream workspace also contains Git dependencies for UI/framework, update/nightly, MIME/media, PDF and automation functionality. Those must not be brought into the product by simply importing the root Cargo workspace.

The current Brightdesk Engine workspace is a separate edition/toolchain/lint environment. Do not change the existing workspace-wide Rust version or safety lints to accommodate upstream source. Create a separately scoped, Brightdesk-owned sub-workspace or adapter with its own reviewed dependency graph and lockfile; maintain the approved Brightdesk stable Rust toolchain.

## Intended Brightdesk integration architecture

1. Keep the Decks Electron/Node product shell, local project storage, file dialogs, menus, toolbars and original Brightdesk design system.
2. Use a separate native presentation-engine adapter in Brightdesk Engine, versioned independently from the language/spelling interface.
3. Map Brightdesk's own presentation/document model to a copied, versioned engine request. Keep Brightdesk as the owner of saved project state and customer file I/O.
4. Start with model/geometry/colour compatibility. Then add PPTX open/save only behind an explicit adapter and round-trip tests.
5. Keep upstream engine session/command registry and UI out of the first integration. Brightdesk should retain its own undo/history and user interaction model until parity is demonstrated.
6. Keep media playback and raster rendering as separate feature gates. Do not pull all media codecs, font assets or rendering dependencies into the first native build.
7. Do not add upstream update services, nightly launcher, MCP/agent automation, remote services or brand assets.

## OOXML/PPTX validation gates

- Verify content types, package relationships, presentation/slide parts, masters, layouts, themes, notes, media and embedded resources.
- Round-trip text runs, paragraph properties, lists, tables, images, shapes, groups, charts and theme colour/font references.
- Preserve unmodified parts where possible; do not silently drop unsupported source content.
- Test encrypted, malformed, oversized and adversarial ZIP/XML packages with explicit resource limits.
- Keep import/export local and offline.
- Maintain existing Brightdesk projects and format compatibility. No silent schema migration.
- Test compatibility with real PowerPoint-generated fixtures and Brightdesk-created fixtures across Windows/macOS/Linux.
- Do not use upstream screenshots, icons, fonts, logos, layouts or distinctive UI compositions as Brightdesk customer assets.

## Verification sequence

### Gate 1 — source and licence
- Initialise the pinned DeckCraft and craft-libs source revisions for inspection.
- Record crate-level source hashes, selected features and the transitive Cargo dependency graph.
- Preserve MIT/Apache-2.0 and every included third-party notice.
- Exclude PDF and check that no dependency feature activates PDF conversion.

### Gate 2 — isolated build
- Build only the selected four candidate crates and their minimal Craft dependencies in a Brightdesk-owned adapter workspace.
- Use the approved Brightdesk stable toolchain and a committed lockfile.
- Run upstream and Brightdesk-owned tests; record warnings, unsafe code, native dependencies and platform differences.
- Do not change the main Engine workspace or language API to accommodate this experiment.

### Gate 3 — product mapping and parity
- Build a serialisable request/response mapping from Brightdesk's model.
- Add PPTX open/save fixtures and round-trip comparisons.
- Test resource limits, malformed input, local persistence, error recovery, undo/redo and unchanged-content preservation.

### Gate 4 — offline packaging
- Build native adapters for Windows, macOS and Linux on GitHub-hosted runners.
- Verify the packaged Decks product has all native assets locally and works without network access.
- No CDN, account, cloud API, telemetry, remote document processing or update service.

### Gate 5 — controlled rollout
- Keep the current Decks path available until compatibility and fidelity tests pass.
- Enable only features that have passed the documented checks.
- Update product README and release scope only after the packaged app is verified.

## Current status

**Source pin exists centrally; Decks runtime integration has not started.** Engine PR #24 pins the upstream source at the exact commit above. This Decks plan identifies the candidate crates and external Craft dependency boundary. No upstream application UI, PDF export, MCP, agent-control, updater or remote runtime is adopted. No DeckCraft code has been added to the Decks production dependency graph, and no build/test or PowerPoint parity claim is made.

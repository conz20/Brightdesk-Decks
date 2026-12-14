# Brightdesk Decks — DeckCraft reference audit and implementation plan

**Status:** Evidence-backed gap audit and implementation specification. This document does not claim that planned features are implemented.

**Target repository:** `conz20/Brightdesk-Decks`  
**Reference product:** DeckCraft, using the seven owner-supplied Craft Wiki pages listed below.  
**Implementation rule:** Prefer selective reuse of DeckCraft source code where the exact source, licence, provenance, dependency closure and security implications have been checked. Adapt only the smallest compatible modules into Brightdesk-owned interfaces and tests. Use clean-room implementation where source is unavailable or unsuitable. Never copy DeckCraft/ArtCraft branding, marks, screenshots, fonts, distinctive UI assets or proprietary material; Brightdesk owns the finished product and experience.

## Reference material

- [Overview](https://craft.wiki/apps/deckcraft/overview/)
- [Getting started](https://craft.wiki/apps/deckcraft/getting-started/)
- [Install and update](https://craft.wiki/apps/deckcraft/install-update/)
- [Workflows](https://craft.wiki/apps/deckcraft/workflows/)
- [Slide shows](https://craft.wiki/apps/deckcraft/slide-shows/)
- [AI agents](https://craft.wiki/apps/deckcraft/ai-agents/)
- [Troubleshooting](https://craft.wiki/apps/deckcraft/troubleshooting/)

Visual references are also available from the ArtCraft DeckCraft product page and press kit. The useful reference compositions include the ribbon-based slide editor with a left thumbnail rail, a central 16:9 slide canvas and notes area; Slide Sorter with transition labels; a selected shape with contextual Shape Format controls; a Format Shape pane with gradient stops; and a dark-mode chart slide. These are visual targets for hierarchy and workflow, not assets to copy.

## Existing Brightdesk baseline inspected on `main`

The current `main` README, `src/app.js`, `src/index.html`, package manifest and repository tree were inspected on 2 December 2026. The shipped baseline has local JSON document storage, a Brightdesk Decks workspace, a five-tab ribbon (Home, Insert, Design, Slide Show, View), basic add/duplicate/delete slide actions, editable title/body fields, basic slide themes, a simple current-slide presentation overlay, and basic PPTX import/export through the existing file service.

The current slide document is still a simple title/body structure with a current-slide index. The inspected `main` renderer has no persistent slide-thumbnail navigator, speaker-notes editor, slide-layout system, named sections, hidden-slide model, slide master, transition/animation model, editable shape object model, chart/media editing model or dedicated presenter view. PPTX round-trip is intentionally limited: the current data model cannot preserve most rich PowerPoint objects.

**Toolchain baseline recorded in this audit:** Node.js 26.14.0 LTS, Electron 45.6.0 and electron-builder 26.18.1 were the verified main-branch versions when this assessment was written. This Electron 45.6.1 update is proposed separately and is not yet part of `main`. Installer builds remain a separate manual opt-in action.

Existing product identity and constraints remain binding:
- Product name: Brightdesk Decks; product ID: `slides`.
- Approved accent: `#C47A2D`, strong `#9A5E20`, soft `#FCF3E9`.
- Keep the canonical Brightdesk shared shell, original Brightdesk marks/icons and local assets.
- Keep the product desktop-only and preserve Windows, macOS and Linux targets already configured in this repository.
- Keep Node.js 26.14.0, Electron 45.6.1 and electron-builder 26.18.1 pins aligned across package, lockfile, setup and CI.
- Preserve local-first documents, existing storage keys and compatibility with current documents.
- Do not introduce accounts, profiles, subscriptions, paid tiers, telemetry, advertising, cloud sync, collaboration, remote AI, or document uploads.
- No Adobe applications, services, SDKs, integrations, dependencies or assets.
- Brightdesk-AI is engineering tooling, not an eleventh customer product or a required Decks runtime dependency.

## Capability gap matrix

| Area | DeckCraft reference behaviour | Brightdesk baseline | Required Brightdesk direction |
| --- | --- | --- | --- |
| Start and recent files | Home/start surface for blank decks, themes/templates and recent files; sample deck | Existing product workspace and local documents, but no complete presentation start centre evidenced | Add a focused Decks Home/Backstage surface with New, Open, Recent, Templates, Info, Save, Save As, Export, Print and Options; retain local-only recent-file metadata |
| Editing workspace | Ribbon tabs, quick actions, slide thumbnails, canvas and notes | Five tabs and one editable slide canvas; no thumbnail rail or notes area | Rebuild the editor around a professional ribbon, left thumbnail rail, central slide canvas and collapsible notes pane; preserve Brightdesk shell and amber Decks accent |
| Ribbon | Home, Insert, Draw, Design, Transitions, Animations, Slide Show, Record, Review and View; contextual tabs | Home, Insert, Design, Slide Show and View | Add tabs only as their commands become functional; expose contextual Shape/Picture/Table/Chart formatting when relevant; do not ship dead buttons |
| Slide structure | Layouts, placeholders, sections, reorder by dragging, hide slides, reset layout | Add, duplicate, delete and current index only | Add slide thumbnails, drag reorder, layouts, placeholders, sections, hidden-slide state and reset-to-layout |
| Themes and masters | Theme, colour/font/effect schemes, background fill, slide size, masters and inherited layouts | Three saved whole-slide themes; per-slide solid hex backgrounds with automatic text contrast; Widescreen (16:9) and Standard (4:3) sizes | Gradient/image/pattern fills, custom theme palettes, masters and inherited layouts; custom slide sizes |
| Text and shapes | Rich text, bullets, numbering, columns, WordArt, links, 150+ vector shapes, connectors, freeform and merge operations | Title/body textareas only | Add a structured slide object model, text boxes and basic vector shapes first; then grouping, alignment, connectors, fills, outlines and shape formatting. Keep keyboard and accessibility support |
| Pictures and media | Picture insertion/cropping/corrections, audio and video | No slide media object model evidenced | Add local-file picture placement, crop/fit and alt text first; audio/video only with explicit local-file handling, clear playback permissions and export compatibility |
| Tables and charts | Editable tables, charts, SmartArt and icons | No slide table/chart editing model evidenced | Add native editable tables and charts using locally stored data; define supported chart types and honest import/export limits |
| Transitions and animations | Slide transitions including Morph; entrance/emphasis/exit/motion paths and by-paragraph builds | No transition or animation model | Add a small, deterministic transition set first, with per-slide duration and preview; later add object animation timelines and reduced-motion handling |
| Presentation | Full-screen show, presenter view, current/next slide, notes, timer, black/white, zoom, slide picker, pen/laser, rehearsal timings, custom shows and hidden slides | Basic overlay; arrow/click navigation; no notes, timer or presenter display | Build reliable full-screen playback and keyboard map; then presenter view with notes/current/next/timer and dual-display support; add rehearsal timings, custom shows and annotation tools in stages |
| Export and print | PPTX, PDF, notes pages, handouts, PNG/JPEG, animated GIF, outline text/RTF; print layouts | Basic PPTX import/export and existing general print/export infrastructure | Expand export by verified format: PDF slides, notes and handouts; PNG/JPEG; PPTX; outline; GIF only after deterministic frame rendering; print full-page, notes and 1/2/3/4/6/9-slide handouts |
| Review and accessibility | Comments, spelling, thesaurus, accessibility checker, compare versions | Shared local spelling foundation; no slide comments/accessibility checker/version compare evidenced | Add slide comments and a local accessibility review for reading order, alt text, contrast and missing titles; compare two local versions later |
| Search and command discovery | Ctrl+Shift+P command search | No Decks command palette evidenced | Add command search that lists only implemented commands and respects keyboard navigation |
| AI and automation | CLI, MCP command surface and over 200 scriptable commands; folder-scoped read/write roots | No Decks-specific automation server/CLI evidenced | Design a local-only, opt-in automation interface. Start with safe inspect/create/update/reorder/export commands, explicit read/write roots, bounded file access and auditable actions. No remote model, API key, cloud service or automatic upload |
| Install and update | Many package formats, portable builds, launcher and checksum verification | Brightdesk's existing Windows NSIS, macOS universal DMG/PKG/ZIP and Linux x64 AppImage/DEB targets | Keep Brightdesk's approved package matrix and official update path. Add checksum verification and clear update status where not already covered. Do not copy ArtCraft Launcher or add unapproved package formats |
| Recovery and troubleshooting | Background recovery, logs, graphics/runtime guidance, format/font/dictionary troubleshooting | Local storage and basic error/status handling; complete Decks recovery/logging parity not evidenced | Add versioned local autosave/recovery snapshots, recover/discard choices, bounded diagnostic logs and plain-language recovery guidance. Do not copy DeckCraft-specific WGPU/Vulkan/Flatpak paths into Electron instructions |

## Visual direction

Match the reference product's information architecture and visual density rather than its branding:
1. A clear ribbon across the top with labelled tabs and grouped commands.
2. A left slide-thumbnail rail with slide numbers, selection outline, add-slide control and optional section folding.
3. A large central 16:9 canvas on a neutral work surface, with a restrained border and shadow.
4. A speaker-notes area directly below the canvas, resizable or collapsible.
5. A compact status bar with slide count, view controls and zoom.
6. Contextual format panes on the right only when a compatible object is selected.
7. A coherent light theme first, then a dark theme using the same layout and accessible contrast.
8. Keep Brightdesk's deep-navy shared navigation and Decks amber accent; do not replace the Brightdesk shell with a copy of DeckCraft's theme.
9. Use original Brightdesk icons and illustrations. Never use reference screenshots as shipped product assets.
10. The README must use genuine screenshots from a running Brightdesk build. SVG mock-ups and concept artwork must be labelled as design artwork, never as screenshots.

## Implementation sequence

### P0 — Editing foundation

These are required first because the current main branch has only a basic title/body slide model.

- Define a versioned presentation and slide model with stable slide IDs, migration for existing documents, safe size limits and bounded persistence.
- Add a persistent slide-thumbnail navigator with selection, add/duplicate/delete, reorder, keyboard navigation and one-slide minimum protection.
- Add editable speaker notes with local save/reopen tests.
- Add a small set of useful built-in layouts and placeholders. Keep title/body content accessible and editable.
- Add named sections and hidden-slide state only after stable slide identity and history are in place.
- Add bounded undo/redo for text and slide structure, with safe local history restoration.
- Add model, UI and .bdesk/PPTX regression tests before implementation. Do not describe a feature as complete until current-head tests pass.

### P1 — Visual authoring

- Add a structured slide object model for text boxes and a useful first set of vector shapes.
- Add local picture placement for supported raster formats, with file-size/dimension checks, alt text and portable exports.
- Add slide themes, size/orientation and solid backgrounds with readable text contrast.
- Add a real Slide Sorter and an editable Outline View after the thumbnail model is stable.
- Add shape selection, move/resize, alignment, z-order and contextual formatting through tested commands.
- Create original Brightdesk sample presentations that open in the actual application and are covered by fixtures.

### P2 — Present and share

- Build reliable full-screen playback with tested keyboard controls, hidden-slide rules and visible-slide navigation.
- Add Presenter View only after the basic show path is stable: current/next slide, speaker notes, timer and secondary-display output.
- Add PDF slide export and print preview first; then add notes/handouts, supported image export and additional PPTX fidelity.
- Test .bdesk and PPTX import/export round trips with real fixtures and clear warnings for unsupported content.

### P3 — Rich content and automation
- Add native tables/charts, transitions and a bounded animation model.
- Add comments and accessibility review.
- Add a local Decks automation command surface and optional local MCP server with scoped roots.
- Add custom shows, media controls and animated GIF export only after their underlying playback/render paths are verified.

## Install, update, recovery and support rules

- Preserve the existing Brightdesk Windows NSIS EXE, macOS universal DMG/PKG/ZIP and Linux x64 AppImage/DEB build targets.
- Do not add Windows ARM/x86, Linux Flatpak/RPM/Arch, FreeBSD or browser editions as part of this reference exercise.
- Updates must preserve presentations, preferences and recovery data. Uninstall must not silently delete user-created presentations.
- Verify downloaded update integrity with SHA-256 before installation when the official Brightdesk update pipeline supports it.
- Keep normal editing fully offline. Internet access remains limited to official Brightdesk update and Brightdesk-controlled language-resource functions.
- Recovery must never silently overwrite a newer saved presentation. Present clear recover, compare and discard choices.
- Diagnostic logs must avoid document contents, personal data and secrets by default.
- Explain PPTX compatibility limits honestly. Never claim perfect round-trip fidelity without representative fixtures and tests.
- Troubleshooting guidance must be Electron/Brightdesk-specific. Do not copy DeckCraft's WGPU, Vulkan, Flatpak or FreeBSD commands into Brightdesk help.
- Use the shared Brightdesk spelling engine and bundled dictionaries; do not download third-party dictionary files at runtime.

## Acceptance gates

A feature is not complete because a button or mock-up exists. Each milestone needs:
- Model/service tests for persistence, validation, migration and edge cases.
- Renderer integration tests for keyboard, focus, selection, navigation and state updates.
- File-format fixtures covering import/export and unsupported-content warnings.
- Genuine screenshots from the running desktop build at desktop sizes, in light and dark themes where supported.
- Accessibility checks for keyboard-only use, focus visibility, names/roles, contrast and reduced motion.
- Exact Node.js 26.14.0 test execution and all required repository CI checks.
- Native Windows, macOS and Linux installer checks before claiming platform acceptance.
- README updates in the same change, with planned, implemented and verified features clearly separated.

## Evidence and limits

This audit is based on the seven supplied public documentation pages, the publicly described DeckCraft screenshots/product material, and the Brightdesk-Decks `main` source files inspected for the current workspace, slide renderer, package configuration and file service. It is a source-level comparison, not a runtime REA trace of DeckCraft. No DeckCraft binary, process, network capture or proprietary source was inspected. Features described as absent are absent from the inspected Brightdesk baseline, not a claim that no experimental branch or unmerged PR contains related work.

The existing open Brightdesk-Decks pull requests include separate design, slide-service, printing and help work. Reconcile the plan with those branches before starting another implementation. Prefer porting useful pieces into a current-main-based branch rather than merging a stale branch wholesale.


## Existing unmerged implementation work — reviewed 2 December 2026

The [Brightdesk-Decks PR #34](https://github.com/conz20/Brightdesk-Decks/pull/34) contains a substantial draft implementation branch for several of these capabilities. It is **not part of `main`**. Its head is based on a main branch 14 commits behind the current upgraded main and has not passed its repository test run. Do not count its changes as delivered or merge it until it has been rebased/ported, its current-head tests pass and the running Electron build is visually reviewed.

### Implemented on the PR #34 review branch

- A slide-thumbnail navigator, accessible Slide Sorter and editable Outline View.
- Named slide sections, collapsible groups, slide reassignment, and hide/unhide controls. Hidden slides remain editable and are skipped during playback.
- Four built-in layouts: Title slide, Title and content, Two content and Section header. Two-content slides have two editable columns.
- Widescreen (16:9) and Standard (4:3) slide sizes, saved in Brightdesk projects and preserved by supported PowerPoint import/export.
- Stable slide and built-in layout IDs, including safe migration of older slides.
- Three saved presentation themes: Lavender, Midnight and Paper.
- Per-slide solid background colours with readable text contrast, theme reset and supported PowerPoint persistence.
- Speaker notes, including import from each slide's own internal PowerPoint notes relationship. Notes are not sent to the separate audience display.
- Bounded, device-local undo/redo for supported slide edits and structure, with a 100-entry history.
- Full-screen playback controls, hidden-slide-aware navigation, visible-slide selection and black/white blanking.
- Presenter View with current/next slide, speaker notes, elapsed timer, navigation controls and a separate audience window on a connected secondary display.
- Editable text boxes, rectangles, ellipses and lines, plus selection, move, resize, formatting, deletion and stacking order.
- A contextual Format Shape pane with supported Fill & Line, Size & Properties and text controls.
- Local picture insertion for PNG, JPEG and WebP, with size/dimension checks, private local storage, and embedded data in portable Brightdesk and PowerPoint exports. Supported un-cropped pictures can also be imported as editable objects.
- Per-slide None, Fade, Push and Wipe transitions, saved in projects and supported PowerPoint import/export.

### Still outstanding

- A successful exact-head repository test run. The PR's source-level and in-memory checks do not replace execution of the full repository test suite.
- Real Brightdesk project and PowerPoint archive round-trip tests on the current branch.
- A genuine running Electron visual review of editing, Slide Sorter, Presenter View and the separate audience window.
- Native Windows, macOS and Linux installer/build acceptance.
- Slide masters, custom layouts and editable placeholders.
- Tables, charts, richer PowerPoint object compatibility and cropped-picture editing.
- Object animation timelines, notes-page editing and Reading View.
- Gradient, image and pattern slide backgrounds; custom theme palettes and arbitrary PowerPoint theme imports.
- PowerPoint section import/export, custom slide dimensions, and user selection when more than one external display is connected.

### Verification and branch status

- PR #34 is a draft and remains unmerged. Its reviewed head is `9c2f6c5b7495bbab3e3e8132b4a358dfb482b0de`.
- PR #34 is 14 commits behind the current upgraded `main` (`624242be444d704d538d5ace8e9efa86206d49b2`) and predates the Node.js 26.14.0 runtime update.
- The surfaced exact-head test and README check results for that branch were **cancelled**, not passed. No successful repository test run is established.
- No release, native installer acceptance or genuine running-build visual verification is claimed.
- The existing Brightdesk-Decks `main` branch remains the customer baseline. The work listed above is review-branch implementation only.

This is a capability comparison with selective, licence-reviewed source adoption. The first small source adaptation is the DeckCraft animation easing helper recorded in [the DeckCraft source integration record](DECKCRAFT_SOURCE_INTEGRATION.md). Do not copy DeckCraft/ArtCraft branding, screenshots, artwork, fonts or distinctive upstream UI. Keep Brightdesk's product identity, approved ten-product scope, offline/local-first requirements and established technology.

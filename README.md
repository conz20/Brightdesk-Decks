# Brightdesk Decks

<p align="center"><img src="src/branding/mark.svg" alt="Brightdesk brand mark" width="82" height="82"><br><strong>brightdesk</strong></p>
<p align="center"><img src="src/branding/icons/decks.svg" alt="Brightdesk Decks application icon" width="112" height="112"></p>

<p align="center"><strong>Build, design and present slide decks.</strong></p>

<p align="center"><a href="https://raw.githubusercontent.com/conz20/Brightdesk-Decks/main/src/branding/previews/slides.svg"><img src="src/branding/previews/slides.svg" alt="Brightdesk Decks interface design" width="100%"></a></p>

<p align="center"><sub>Select the interface image to open the full-size design.</sub></p>

> **Interface design artwork — not a screenshot.** This image shows the intended Brightdesk interface. It is not a capture from the running desktop build. A genuine product screenshot will be added after the current desktop build has been launched and its primary workflow verified.

Brightdesk Decks is a dedicated desktop application within the independent Brightdesk Office Suite. It uses the shared Brightdesk design language and opens directly into Decks.

## Shared Brightdesk design standard

This product follows the [Brightdesk visual and interaction standard](https://github.com/conz20/Brightdesk-suite/blob/main/docs/BRIGHTDESK_VISUAL_STANDARD.md) for branding, icon usage, layout, responsive behaviour and accessibility.



### Live interaction motion

The shared motion stylesheet now animates the entry of the document and product workspaces, the Get apps and Languages views, and native disclosure-panel content. Product buttons use the shared timing and easing scale while preserving the existing horizontal navigation hover treatment. Update checks and downloads show a decorative loading spinner beside the live status text; presentation mode uses the shared open/close overlay and closes immediately when reduced motion is requested.

## Shared motion foundation

This product bundles the canonical Brightdesk motion stylesheet locally at `src/motion.css`, loaded after `src/design-system.css`. Existing product controls use the shared fast timing and standard easing tokens (120 ms); the shared scale also defines 180 ms and 260 ms transitions. Reusable surface, interactive-control, overlay, progress and loading-indicator primitives are available for product-owned components.

The stylesheet is packaged with the desktop product and does not load from GitHub or another network service at runtime. The `prefers-reduced-motion: reduce` setting disables the shared transitions and spinner animation. Motion does not replace keyboard focus, accessibility semantics or component-specific state handling.

## Cross-platform consistency

The Windows, macOS and Linux editions use the same approved Brightdesk interface and supported product scope. Shared layout, typography, spacing, component states and navigation follow the [Brightdesk visual and interaction standard](https://github.com/conz20/Brightdesk-suite/blob/main/docs/BRIGHTDESK_VISUAL_STANDARD.md). This product's original icon and approved accent remain the same on every operating system. Only operating-system integrations such as window controls, native file dialogs, keyboard conventions and package formats may adapt to platform conventions.

| Operating system | Configured package targets |
| --- | --- |
| Windows | x64 NSIS installer (.exe) |
| macOS | Universal disk image (.dmg), package installer (.pkg) and archive (.zip) |
| Linux | x64 AppImage (.AppImage) and Debian package (.deb) |

These are configured build targets, not confirmation that a package has passed its native build, installation, upgrade and removal checks. Each operating system must pass its own release verification before its download is described as available.

**Terms and first launch:** A valid acceptance of the current Brightdesk Terms and Conditions is required before the product opens. When no current acceptance record exists, a blocking agreement window is shown. Accept continues; declining or closing the window exits the product. This first-use gate is present in the product source for Windows, macOS and Linux. Follow any additional agreement shown by the native installer.

**Updates and removal:** The approved product version and feature scope must remain aligned across all operating systems. Update packages must come from the same tested release. Native installation and removal controls can differ by operating system, but the expected outcome is consistent: remove the product without silently deleting local project data. Do not claim update, upgrade or uninstall verification for an operating system until its native workflow has passed.

## Current first-use workflows

- Create a presentation and edit slide titles and content. Add slides from Home or press Ctrl/Cmd+Shift+N; change the selected slide's layout from Home. Create named sections from Home, rename them, move slides between sections, and collapse or expand groups in the slide list and Slide Sorter.
- Choose from four slide layouts: Title slide, Title and content, Two content and Section header. Each built-in layout has a stable saved identifier so the same layout is retained through edits and project-file round trips.
- New layout slides start with empty editable fields and layout-specific placeholder prompts instead of sample wording saved as slide text. Reset Layout on Home restores the selected layout's field structure and prompts without deleting slide text, speaker notes, background colour, hidden state or section membership.
- Set the presentation size to Widescreen (16:9) or Standard (4:3); the selected size is saved with the presentation and included in PowerPoint export.
- Navigate slides from the left thumbnail rail; reorder them by dragging or with the accessible move-earlier and move-later controls.
- Use Slide Sorter from the View ribbon to see and rearrange the full presentation.
- Use Outline View from the View ribbon to edit slide titles and content in a compact list, including both columns on comparison slides; hidden slides are marked, and Edit slide opens the selected slide in Normal View.
- Undo and redo slide edits with toolbar controls or Ctrl/Cmd+Z, Ctrl/Cmd+Y and Ctrl/Cmd+Shift+Z. Consecutive typing in the same field is grouped into a single undo step. The bounded history is saved separately on this device and restored when Decks is reopened; importing a different presentation clears the previous deck's history.
- Add, duplicate and delete slides. Hide or unhide slides from the Slide Show ribbon; hidden slides stay editable but are skipped during presentation playback and remain hidden in PowerPoint export.
- Add speaker notes to each slide. Notes are saved with the local Brightdesk project, included when exporting to PowerPoint, and imported as plain text from each slide's linked PowerPoint notes page.
- Each slide has a stable, unique local identity. Older presentations receive IDs when opened; IDs stay with their slides through reordering, and duplicated slides receive a fresh ID. IDs are saved in Brightdesk project files.
- Use the Draw ribbon to insert editable text boxes, rectangles, ellipses, lines and pictures. Picture files are selected from this device; PNG, JPEG and WebP are supported, with a 5 MB per-picture limit and a 15 MB combined picture limit per slide. Working picture bytes are stored in Decks’ private device data folder; browser local storage keeps only local picture references, including in undo/redo history. Brightdesk project files and PowerPoint exports embed the actual pictures, so they travel with the exported presentation. Pictures are shown in full-screen and Presenter View. Open or reuse an existing PowerPoint presentation to import supported, un-cropped PNG, JPEG and WebP pictures as editable Decks picture objects; external image links and cropped picture shapes are not imported. Select an object to edit its fill, outline, line weight or text styling; drag its move handle to reposition it and its resize handle to change its size. The contextual Format Shape pane provides a Selection list for choosing overlapping objects, plus Fill & Line, Size & Properties and Arrange controls. Bring the selected object to the front, move it forward or backward, or send it to the back; actions that cannot move it further are disabled. Objects have stable IDs and are saved in Brightdesk project files. Text boxes and basic vector shapes export as native editable PowerPoint elements. Decks-generated PowerPoint files restore these same four Brightdesk text/vector object types and their geometry/formatting on import.
- Choose Lavender, Midnight or Paper from the Design ribbon. The selected theme is saved with the presentation, restored when it reopens, included in undo/redo history, applied to PowerPoint export and recognised again when a Decks-exported PowerPoint file is imported.
- Set a custom solid background colour on each slide from the Design ribbon, or reset it to the selected theme's default. Decks calculates a readable text colour, saves the fill in the project, carries it into the audience display and exports/imports the fill through PowerPoint.
- Choose a per-slide transition from the Transitions ribbon: No transition, Fade, Push or Wipe. The selected effect is labelled beneath its thumbnail, plays when the slide appears in full-screen and Presenter View, reaches the separate audience display, and is saved in Brightdesk projects and PowerPoint files. Older slides default to No transition; unsupported PowerPoint transition types are opened as No transition.
- Start presentation mode from the first visible slide with F5 or from the selected slide with Shift+F5; use the arrow keys, Space, Page Up/Down, N/P, Home or End to navigate, and Escape to exit.
- During a show, type a visible slide's number and press Enter to jump, press G to open the visible-slide picker, B or . for a black screen, and W or , for a white screen. Hidden slides stay out of the picker and cannot be targeted by number.
- Full-screen playback respects Title, Title and content, Two content and Section header layouts. Comparison slides display both content columns, and the selected slide theme is retained in the show.
- Open Presenter View from the Slide Show ribbon. The presenter console keeps speaker notes, the next visible slide, elapsed time and controls in the main Decks window; the current slide is sent to a separate full-screen audience window on the first connected non-primary display. With only one display, the console remains local and reports that a second display is needed for separate audience output.
- Import and export supported PowerPoint files; unsupported advanced objects and formatting may not be preserved.
- Choose **Reuse Slides** on the Home ribbon to open a PowerPoint presentation and insert all its slides after the currently selected slide. New slide IDs are generated, and reused slides join the selected slide's section when it has one. The current presentation theme and slide size remain in place; imported speaker notes, hidden-slide state and explicit solid backgrounds are retained where available.

**Known boundaries:** Custom slide dimensions and nonstandard aspect ratios are not yet supported; PowerPoint files outside the two supported ratios currently import as Widescreen. Named sections are saved in Brightdesk project files but are not yet imported from or exported to PowerPoint files. The three built-in themes are fixed choices; custom theme authoring, slide masters and mapping arbitrary PowerPoint theme schemes are not yet supported. Per-slide backgrounds currently support solid six-digit hexadecimal colours only; gradients, pictures, patterns and custom colour palettes are not yet supported. The four built-in layout IDs and their placeholder prompts are fixed; custom layouts, custom placeholder editing and master-layout inheritance are not yet supported. PowerPoint speaker-note text is imported from each slide's linked notes page; note-page styling, ink annotations and other rich notes-page objects are not preserved. Reuse Slides currently imports all slides, not a chosen subset, and applies the destination presentation's theme and slide size. Incoming PowerPoint text is reduced to simple slide title/body text; source layouts, rich text formatting, arbitrary third-party shapes, pictures, charts, tables, embedded media, object animations and source theme formatting are not preserved by the current import model. Supported Fade, Push and Wipe slide transitions are preserved on import and export; other PowerPoint transition types fall back to No transition. Brightdesk text boxes and basic vector shapes export as native editable PowerPoint elements and are restored when a Decks-generated PowerPoint file is reopened. Arbitrary third-party PowerPoint shapes are not yet imported as editable Brightdesk objects. Supported un-cropped PNG, JPEG and WebP PowerPoint picture objects import as editable Decks pictures and remain embedded on export. Cropped PowerPoint pictures and external image relationships are skipped; picture crop controls and effects are not yet supported. Treat Reuse Slides as a text-and-supported-metadata reuse workflow, not a format-faithful PowerPoint slide copy. Slide masters, custom layout editing and full PowerPoint round-trip fidelity are not promised. The new workspace still requires genuine running-build visual review and native Windows, macOS and Linux verification before it can be described as release-ready.
## Desktop installers

| Platform | Installer |
| --- | --- |
| Windows | Windows x64 installer (.exe) |
| macOS | Universal installer (.dmg), package (.pkg) and archive (.zip) |
| Linux | x64 AppImage and Debian package (.deb) |

Installers are built and verified by this repository's release workflow. Publishing a GitHub Release is a separate manual choice and is disabled by default.

The complete ten-product desktop suite remains available from [Brightdesk-suite](https://github.com/conz20/Brightdesk-suite).

## Quality and security

Pull requests and pushes run the product and shared-engine test suite, verify the dependency lock and third-party licences, check release preflight and block high-severity dependency vulnerabilities. The same checks repeat daily. Dependabot checks npm packages and GitHub Actions weekly.

## Run from source

Use Node.js **24.22.3**.

The desktop shell uses Electron **45.2.1**. Run `npm ci` to install the exact dependency versions recorded in the lockfile.

    npm ci
    npm start

To build and verify an installer on its native operating system:

    npm run dist:product:mac
    npm run verify:product:mac

Use win on Windows or linux on Linux instead of mac.

## Project structure

- src/ — Brightdesk desktop renderer and product modules.
- `src/branding/icons/decks.svg` — original Brightdesk Decks application icon.
- `src/branding/previews/slides.svg` — workspace interface design.
- scripts/ — build and release verification tools.
- tests/ — automated product and shared-engine tests.

## Related project

[Brightdesk Office Suite](https://github.com/conz20/Brightdesk-suite) brings all ten approved Brightdesk products together in one desktop installer.

## Licence and project identity

Brightdesk Decks source code is licensed under the standard MIT License in [LICENSE](LICENSE). MIT permits use, modification and redistribution of covered code, including commercial use and sale, provided the required notices are retained. Official Brightdesk downloads remain free of charge; that distribution policy does not narrow the MIT rights already granted.

MIT does not grant a general right to present a modified build as an official Brightdesk release or to use Brightdesk branding misleadingly. Third-party dependencies, fonts and other bundled resources retain their own terms; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). The portfolio-wide [licensing and brand standard](https://github.com/conz20/Brightdesk-suite/blob/main/docs/LICENSING_AND_BRAND_STANDARD.md) and [official release identity policy](https://github.com/conz20/Brightdesk-suite/blob/main/BRAND-AND-RELEASE-IDENTITY.md) explain those boundaries.

## CI and installer build cadence

Pull requests and pushes to `main` run the product validation job. Markdown-only changes are excluded from this test workflow because they do not change executable product code; the README freshness check remains responsible for documentation changes.

The scheduled maintenance validation runs product checks on a GitHub-hosted Ubuntu runner, including release preflight and dependency audit; it does not create desktop installers.

The Windows, macOS and Linux installer matrix remains available through a manual workflow dispatch with `build_installers: true`. Publishing remains a separate opt-in action with `publish_release: true`. This keeps routine checks lighter without removing any operating-system build target or reducing cross-platform release coverage.

## Documentation freshness

The root README is maintained alongside the product, not as an end-of-project task. Every pull request that changes application code, tests, UI, design assets, screenshots, icons, configuration, dependencies, packaging, or build/release workflows must also update this README in the same pull request. Keep feature status, screenshots and visual references, application icons, setup/build instructions, platform compatibility, and repository links aligned with the latest verified implementation. Describe planned or untested functionality as planned, never as completed. The **README freshness** GitHub Actions check requires a root `README.md` update whenever a pull request or direct push to `main` changes a non-Markdown file; a passing check confirms inclusion, while reviewers remain responsible for checking factual accuracy and current visuals.


## Customer network policy

Once installed, this product uses the internet only to check for, download and install official Brightdesk updates. The product does not provide separate in-product installer downloads, customer accounts, passwords, profiles, subscriptions, cloud storage or online services. Normal product work remains local and available offline. Initial installer distribution takes place outside the running product. Spelling checks run locally. Already-installed, integrity-verified dictionaries remain available offline. Entries that are not included in this build are catalogue information only and cannot be downloaded in-product. Future dictionary pack discovery, download and updates must use verified official Brightdesk resources; automatic hybrid fallback and the complete pack catalogue are still pending for this product.

## Shared local JSON storage

The renderer uses the Brightdesk Common-Libs JSON storage helper from a checked-in local copy at `src/vendor/brightdesk-common-libs/json-storage.js`. The helper is loaded before `app.js`, is included in the normal packaged source tree, and makes no network request. Its exact upstream commit and Git blob SHA are recorded in `src/vendor/brightdesk-common-libs/UPSTREAM.json`.

The migration keeps the existing `brightdesk-docs-v3`, legacy `brightdesk-docs-v2` and `brightdesk-app-setup-v1` storage keys. Existing local data is not moved or deleted. The consumer contract tests verify the vendor pin, provenance, script order, compatibility with legacy documents and preservation of malformed stored data for recovery.

## GitHub-hosted CI

Pull-request product tests and README checks run on GitHub-hosted Ubuntu. The manual Windows, macOS and Linux installer matrix uses matching GitHub-hosted platform runners, and release publishing uses GitHub-hosted Ubuntu. None of these workflows requires the owner's MacBook, another personal computer or a self-hosted runner. Paid runner overages are not permitted; report capacity blockers instead of using a local or paid runner.

## Application identity

The Electron main process validates the configured product ID against the shared ten-product catalogue exported by `src/standalone-downloads.js`. The startup import is covered by `tests/main-product-catalog.test.js`, which guards the approved product list so unsupported IDs cannot enter the product launch path.

## Test discovery

`npm test` uses Node.js 24's built-in automatic test discovery (`node --test`). It runs discovered test files under `tests/`, including newly added regression tests, without maintaining a manually curated file list. Platform-specific installer acceptance must still be run on the relevant native operating system; a macOS test run does not verify Windows or Linux installer behaviour.


## Repository automation

The repository bootstrap templates use pinned GitHub Actions checkout v7.0.1 and setup-node v7.1.0 actions. README freshness checks run on GitHub-hosted Ubuntu.

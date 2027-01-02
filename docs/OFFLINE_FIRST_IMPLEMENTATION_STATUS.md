# Brightdesk Decks — Offline-First and Rust Implementation Status

**Repository:** Brightdesk-Decks  
**Scope:** This standalone application only. Brightdesk Suite is separate.  
**Current overall state:** **Not yet evidenced**.

## The Options tab in the order of Word, 3 January 2027

Branch `feat/options-window`.

- **What it does:** File, Options is one tab with the pages of Word in its order, with Customise the ribbon and Quick Access Toolbar, Macros and more switches. People can make tabs and groups of their own. The choices are kept on this computer. Import and Export use a file that somebody chooses. Nothing here makes a request.
- **Commands and results (Linux x86_64 container, Node.js 26.15.1, Electron from package-lock):**
  - `npm test`: 1002 passed, 0 failed.
  - `BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a node --test tests/settings-pages.e2e.test.js`: 1 of 1 passed. In a real window with the network off, every page and every switch is clicked, in light and dark. No request was attempted.
- **Windows and macOS:** outstanding until the checks have run there.

## Ribbon and toolbar with ticks only, 2 January 2027

Branch `fix/ribbon-stays-still`.

- **What it does:** both lists of the page are about ticks. A tick shows a tab, or puts a button in the title bar. Nothing is added, removed or moved by hand, and nothing leaves its group. The ribbon also fits the window as soon as it is drawn, so the page under it does not move. Nothing here makes a request.
- **Commands and results (Linux x86_64 container, Node.js 26.15.1, Electron from package-lock):**
  - `npm test`: 958 passed, 0 failed.
  - `BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a node --test tests/settings-pages.e2e.test.js`: 1 of 1 passed, with the network off. No request was attempted.
  - `tests/macros.e2e.test.js`, run the same way: 1 of 1 passed.
- **Windows and macOS:** outstanding until the checks have run there.

## Ribbon and toolbar, 2 January 2027

Branch `feat/settings`.

- **What it does:** File, Options, Ribbon and toolbar lists everything on the ribbon behind arrows, with the pictures of the ribbon, and changes the small buttons in the title bar. The choices are kept on this computer. Nothing here makes a request.
- **Commands and results (Linux x86_64 container, Node.js 26.15.1, Electron from package-lock):**
  - `npm test`: 951 passed, 0 failed.
  - `BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a node --test tests/settings-pages.e2e.test.js`: 1 of 1 passed. In a real window with the network off, the list is compared with the ribbon itself, and a button is added to the title bar, moved, pressed, removed and still there after the window loads again. No request was attempted.
  - `tests/macros.e2e.test.js`, run the same way: 1 of 1 passed.
- **Windows and macOS:** outstanding until the checks have run there.

## Settings in one place, 2 January 2027

Branch `feat/settings`, made from `fa00053453bee0bfcc3bb812061e5d59e6624cf2`.

- **What it does:** File, Options shows every setting as groups of pages, with a search. Each switch is kept on this computer. Nothing here makes a request.
- **Commands and results (Linux x86_64 container, Node.js 26.15.1, Electron from package-lock):**
  - `npm test`: 953 tests: 940 passed, 0 failed, 13 skipped.
  - `BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a node --test tests/settings-pages.e2e.test.js`: 1 of 1 passed. In a real window with the network off, every page opens, every switch is turned over and back, and search finds a setting. No request was attempted.
- **Windows and macOS:** outstanding until the checks have run there.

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

Commit `db4ef55b5cd5655100100aaa2b09a102ef83a7f1`, Node.js 26.14.0, Rust 1.101.0, Electron 45.8.0, GitHub-hosted runners.

| Build | Result | Rust inside the packaged program |
| --- | --- | --- |
| [Build win desktop installer](https://github.com/conz20/Brightdesk-Decks/actions/runs/50561921783/job/156015133513) | success | Opened and saved a presentation |
| [Build mac desktop installer](https://github.com/conz20/Brightdesk-Decks/actions/runs/50561921783/job/156015133501) | success | Opened and saved a presentation |
| [Build linux desktop installer](https://github.com/conz20/Brightdesk-Decks/actions/runs/50561921783/job/156015133460) | success | Opened and saved a presentation |

## Developer tab and Pause recording, 2 January 2027

Branch `feat/developer-tab`, made from main at `25ab2ff5d78851736a7b5940a611ae7aaabd736e`.

- **What it does:** the macro buttons are on a Developer tab that is hidden until somebody turns it on under File, Options. The choice is kept on this computer. Pause recording leaves out what is done until Resume recording. Nothing here makes a request.
- **Commands and results (Linux x86_64 container, Node.js 26.15.1, Electron from package-lock):**
  - `npm test`: 948 tests: 936 passed, 0 failed, 12 skipped.
  - `BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a node --test tests/macros.e2e.test.js`: 1 of 1 passed. In a real window with the network off, the tab is hidden at first, stays after the window loads again once it is on, and goes when it is turned off. Alt+F8 opens the list while it is hidden. No request was attempted.
  - `BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a node --test tests/key-letters.e2e.test.js`: 1 of 1 passed.
- **Windows and macOS:** outstanding until the checks have run there.

## Macros, 1 January 2027

Branch `feat/macros`, made from main at `036196db1c2533beb6cfb048cfc940762a90a8f7`.

- **What it does:** records what somebody does in Brightdesk Decks and does it again. The list is kept in this product's own storage on this computer. No request is made to record, keep or run a macro, and none is read from a file.
- **Commands and results (Linux x86_64 container, Node.js 26.15.1, Electron from package-lock):**
  - `node --test tests/macros.test.js`: all 9 passed.
  - `BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a node --test tests/macros.e2e.test.js`: 1 of 1 passed. A real window with the network off records a macro with real typing and clicks and runs it again. No request was attempted.
  - `npm test`: 877 tests: 867 passed, 0 failed, 10 skipped.
- **Windows and macOS:** outstanding until the checks have run there.

## Installed product evidence, 20 December 2026

`node scripts/verify-installer.js <win|mac|linux> <installer folder>` installs the finished installer, makes work through the product's own window with the internet cut off, ends the program without warning, opens it again, loses and regains the connection, installs again over the top, checks the work is still there, and uninstalls. Node.js 26.14.0, Electron 45.8.0.

| System | Result |
| --- | --- |
| Windows Server 2025 x64, installer, commit `75335a2`, [GitHub job 156180483609](https://github.com/conz20/Brightdesk-Decks/actions/jobs/156180483609) | Passed |
| macOS arm64, disk image and package, commit `75335a2`, [GitHub job 156180483605](https://github.com/conz20/Brightdesk-Decks/actions/jobs/156180483605) | Passed |
| Linux x64, deb and AppImage, commit `75335a2`, [GitHub job 156180483606](https://github.com/conz20/Brightdesk-Decks/actions/jobs/156180483606) | Passed |
| Later merges of `main`, on Linux x64 from the source | Full test suite, required Rust and offline use passed; the installers are built and tested again in the pull request |
| macOS on Intel processors | Outstanding: GitHub's free Macs are Apple silicon; the universal build is not yet run on an Intel Mac |

The internet is replaced by a local stand-in that records every request made by the windows and by the program behind them. Nothing was requested until new fonts were asked for, and then only `raw.githubusercontent.com` was contacted. Automatic updates stay switched off until a release exists.

The local Linux builds did not contain the Rust part, which can only be built on GitHub here. They show the offline behaviour, not Rust.

A Rust module that was cut short ended the whole program on Linux. Its length is now checked before loading, and the JavaScript version takes over. The check has unit tests here; opening the packaged program with a damaged module was done in Planner and Lists.

**Still outstanding:** upgrading from an older version (no earlier release exists, so the same version was installed again), Intel Macs, and importing and exporting files through the installed window while offline. With every network connection removed from the test computer, the full test suite passes, including a font download that drops halfway.

## Computer language detection, 27 December 2026

Branch `feat/computer-language-2026-12-27`, made from main at `5cb2c434ba7145c16bf2d6d937c8a1abd6bf8e35`.

- **What it does:** the first start reads only the computer's own settings (Electron `app.getPreferredSystemLanguages()`, `app.getSystemLocale()`, `app.getLocale()` and `app.getLocaleCountryCode()`) and sets the menu, spelling, dictation and typing-font languages. No network request is made; the end-to-end check records every request the window makes that is not inside Brightdesk and expects none.
- **Offline:** the language packs, dictionaries, speech files and fonts it chooses from are all already on the computer. A font that would need a download is only named, never loaded.
- **Commands and results (Linux, Ubuntu 24.04.5 container, x86_64, Node.js 26.14.0, Electron from package-lock):**
  - `node --test tests/language-detection.test.js` — 17 of 17 passed. Without this change the file fails, because `src/language-detection.js` does not exist.
  - `npm test` — 740 tests: 733 passed, 0 failed, 7 skipped (the 4 end-to-end language checks, which need a display, and 3 that were skipped before).
  - `BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a npm run test:offline` — 5 of 5 passed, including the 4 language checks: German, Thai, Welsh and Arabic computers, with no requests outside the computer.
- **Windows and macOS:** outstanding until the Offline acceptance workflow on this pull request has run there. A test on Linux is not evidence for them.
- **Not yet done:** menus for the 59 catalogue languages that have no translation yet (marked "none yet" in the catalogue); the 33 translated menu packs are machine-made and marked as not yet checked by a native speaker; spelling for a language without a Brightdesk dictionary on Windows and Linux; dictation in languages without an offline speech model.

## Rust failure while in use, 30 December 2026

Branch `fix/rust-failure-fallback-2026-12-30`, made from main at `0fcb4a31b3cf1b25bd535f5d807d192d886b9228`.

- **What it does:** If the Rust engine fails while opening or saving a presentation, the JavaScript importer or exporter handles that same presentation instead. The customer sees no technical warning; the reason is written only to the local program log.
- **Commands and results (Linux x86_64 container, Node.js 26.14.0):**
  - `node --test tests/deckcraft-failure.test.js` — 3 of 3 passed. Without the change, every one of them fails.
  - `npm test` — 805 tests: 796 passed, 0 failed, 9 skipped. The Rust engine was not built on this computer; its failure is simulated in the new tests.
- **Windows and macOS:** outstanding until the installer checks on the pull request have run there.

## PowerPoint sections and titles with the Rust helper, 1 January 2027

Branch `fix/powerpoint-sections-2027-01-01`, made from main.

- **What was wrong:** with the Rust helper, which the installers carry, opening a PowerPoint file took every slide out of its section, and a slide with grouped shapes lost its title. The source tests run without the helper, so they did not show it.
- **What changed:** the slides go back into their sections, and the helper's words are used only for a slide where Brightdesk Decks read none itself. The helper's own interface is unchanged. No network is used.
- **Checked on Linux x86_64, Node.js 26.15.1:** `npm test` with the real helper in place, none failed. `tests/deckcraft-keeps-content.test.js` fails without the change.
- **Windows, macOS and an installed copy:** outstanding.

## Files opened from the computer, 1 January 2027

Branch `feat/open-from-computer-2027-01-01`, made from main at `036196db1c2533beb6cfb048cfc940762a90a8f7`. Tested at `5d3b563e54cffb5c2ea472c196a3ed85356ce14b`.

- **What it does:** a presentation can be opened by double-clicking it or with "Open with", also while Decks is open. The work that was open is put aside first and stays in Recent. A damaged file gives the plain reason from pull request 237. Nothing is requested online for this.
- **Commands and results (Linux, Ubuntu 24.04.5 container, x86_64, Node.js 26.15.1, Electron 45.8.3):**
  - `npm test` with a virtual screen — 881 tests: 872 passed, 0 failed, 9 skipped.
  - `node scripts/verify-open-file.js <installed program>` — passed with the installed `.deb` and with the AppImage: one file, a second one while Decks runs, and a damaged one. Sheets and Decks were installed side by side.
  - `appstreamcli validate --no-net` — the details for Linux software centres are valid.
  - After `apt-get remove`, no menu entry, file type or program folder was left.
- **Limits of this test:** these installers were made without the voice engine, to try only the installer and the opening of files.
- **Windows and macOS:** outstanding until the installer checks on the pull request have run there. The look of the macOS install window also needs a real Mac.

## Update checks send no identifier, 1 January 2027

- **What was wrong:** the update library adds a lasting random number for each computer to every update check, and Brightdesk Decks did not stop it. That breaks section 4 of the contract.
- **What changed:** every computer now sends the same word. `tests/update-privacy.test.js` runs the real library and reads the headers it would send.
- **Also:** the steps for getting past a macOS security warning are gone from the install window, the installer's last screen and the README (owner's decision, 1 January 2027).
- **Checked on Linux x86_64, Node.js 26.15.1.** An installed copy, Windows and macOS: outstanding.

# Brightdesk Type Preview vendor snapshot

This is an offline, source-only snapshot of the Brightdesk-owned
[Brightdesk-Type-Preview](https://github.com/conz20/Brightdesk-Type-Preview)
repository.

## JavaScript contract source

The system-font metadata contract, trusted helper adapters and font-catalogue combiner are based on upstream commit
[`911557657bdfc10f034877851a0f90c1bab1c6e2`](https://github.com/conz20/Brightdesk-Type-Preview/commit/911557657bdfc10f034877851a0f90c1bab1c6e2).

| Vendored file | Source Git blob SHA-1 |
|---|---|
| `src/system-fonts.mjs` | `a6f8e7decbfa473fd4ec87f29a9061822a9efcf8` |
| `src/native-system-fonts.mjs` (documented Windows timeout adjustment) | `b6dcfb57ac5da022164cdd4eb1619320f678f30f` |
| `src/font-catalogue.mjs` | `f0c6d7ac42e07df7ae20bc291cd1d82ddb1dcf88` |

The local `src/index.mjs` is a deliberately narrow application entry point. It exports only the system-font and catalogue APIs required by the consuming Brightdesk apps; it does not include Type Preview rendering APIs.

### Documented local adapter adjustment

The unmodified upstream `src/native-system-fonts.mjs` at commit `911557657bdfc10f034877851a0f90c1bab1c6e2` has blob SHA-1 `205f190045956e16c328813ee96565a89ca7f153`. The Decks copy is a documented, hash-pinned local adjustment (blob SHA-1 shown in the source table) that uses a platform-specific bounded execution timeout: **45 seconds on Windows** and **15 seconds on macOS/Linux**. This matches the already-tested Windows DirectWrite adjustment in [Brightdesk Pages PR #308](https://github.com/conz20/Brightdesk-Pages/pull/308), where hosted-runner DirectWrite enumeration exceeded the original 15-second window. The command remains shell-free, has no arguments, uses a minimal environment, and keeps the existing 16 MiB output cap and trusted-resource path checks. The resulting vendored file's Git blob SHA-1 is recorded above; do not silently revert or widen these limits.

## Native collector source

The original native collector build and acceptance sources are pinned to Type Preview review-branch commit
[`82cdccb37a01a6be6eb066b74aafd912aa346432`](https://github.com/conz20/Brightdesk-Type-Preview/commit/82cdccb37a01a6be6eb066b74aafd912aa346432).

| Platform | Vendored file | Upstream Git blob SHA-1 |
|---|---|---|
| Linux Fontconfig | `native/linux-font-discovery/Makefile` (local acceptance path adjustment) | `42aa1eb5689a0043340640cfe78ed506784788ea` |
| Linux Fontconfig | `native/linux-font-discovery/README.md` | `2e93e9ed234ec47f047af7da5daa77fe5e17dfa3` |
| Linux Fontconfig | `native/linux-font-discovery/src/main.c` | `92751bb36c406d2baa407c4f087a9e57a19c4ea8` |
| Linux Fontconfig | `native/linux-font-discovery/acceptance/collector.acceptance.mjs` | `dea9b95300c9aed412b4cb83dccaa09db70eb082` |
| macOS Core Text | `native/macos-font-discovery/Package.swift` | `b62c72b7ce42c5519d2a5fd4f53252ad1cd9535f` |
| macOS Core Text | `native/macos-font-discovery/README.md` | `20640200930243afa945cd976810577a39bc8b01` |
| macOS Core Text | `native/macos-font-discovery/Sources/BrightdeskFontDiscovery/main.swift` | `fa5837cb43fe5bed669c0a7263d35b880893d46a` |
| macOS Core Text | `native/macos-font-discovery/Sources/BrightdeskFontDiscoveryCore/FontDiscovery.swift` | `a868ebe4d0caf8f6afb36711940c8d4273080c7b` |
| macOS Core Text | `native/macos-font-discovery/acceptance/collector.acceptance.mjs` | `99c21665d30ad4d8799f815337ec2f7134701462` |
| Windows DirectWrite | `native/windows-font-discovery/CMakeLists.txt` | `4d2485e6d7f011c7621f11f789416eda68cf892e` |
| Windows DirectWrite | `native/windows-font-discovery/README.md` | `9dda6d793be5a2f028448b0ed7e2fd875705f85e` |
| Windows DirectWrite | `native/windows-font-discovery/src/main.cpp` | `056fc735b548edd046416b59eb74b8338d324e40` |
| Windows DirectWrite | `native/windows-font-discovery/acceptance/collector.acceptance.mjs` | `1e6d1304e6da1a3705a94164688032b85ae7ed2b` |



### Native acceptance isolation

The three Node.js collector acceptance files are stored under each platform's `acceptance/collector.acceptance.mjs` path rather than `test/` with a `.test.mjs` suffix. This keeps them out of Decks' repository-wide `node --test` automatic discovery, which runs on every OS and cannot launch the other two platforms' native helper binaries. The native GitHub Actions matrix compiles the matching platform helper first and invokes each acceptance file explicitly. Linux `Makefile`'s optional `make test` target points to the relocated acceptance file; ordinary repository tests no longer attempt to execute unbuilt foreign-OS helpers. After each platform's native acceptance passes, the same matrix installs the locked Decks dependencies, builds that platform's Decks desktop installer set with publishing disabled, checks the helper under the actual packaged Decks resources (including both universal macOS slices), and validates installer artifacts with `verify-standalone-apps.js`. The job runs on pull requests and does not create a release. For the legacy Linux/Wine Windows release path, `scripts/build-in-docker.sh win` downloads the Windows helper artifact from the successful native workflow run for the exact same main-branch commit (using a read-only GitHub Actions token) and stages that executable before entering the container. The build scripts never compile a Linux helper and place it in a Windows installer; if the exact-commit artifact is not available, the cross-build stops before packaging.

The public Suite PR adds a GitHub-hosted three-platform matrix using Node.js 26.14.0. Exact-head run [#49206747607](https://github.com/conz20/Brightdesk-suite/actions/runs/49206747607) passed Linux Fontconfig, Windows DirectWrite and universal macOS Core Text: each helper was built, staged, launched through the real trusted host adapter, and passed its live collector acceptance tests. The universal Mac helper was built for both `arm64` and `x86_64` and verified with `lipo`.

## Scope and safety

- This is a local source snapshot; Decks packages the pinned JavaScript contract locally and does not fetch Type Preview from the network at runtime.
- The copied modules validate OS-reported font-family/face metadata and provide trusted native-helper adapters.
- Native source is present, but compiled executables are generated by platform CI/release builds and are not committed here.
- `scripts/build-system-font-discovery.js` builds and stages the selected helper under `native/system-font-discovery`. Electron Builder copies it as an external resource, and includes the pinned Type Preview JavaScript contract in the ASAR archive.
- The universal Mac Suite installer [#49206747633](https://github.com/conz20/Brightdesk-suite/actions/runs/49206747633) passed the packaged-resource check: the helper was found beneath `Contents/Resources/native/system-font-discovery`, was executable, and contained `arm64` and `x86_64` slices. The DMG, PKG and ZIP artifacts passed SHA-256 verification.
- The release matrix includes `scripts/verify-system-font-helper-packaging.js <platform> release 11` to require the helper in the Suite plus all ten product resource directories before installer artifact checks. That full 11-product Windows/Linux release matrix has not yet been executed in this review.
- No Aptos, Microsoft or other font binaries are included.
- System font records must contain OS-reported names and face metadata only; they cannot add font paths, URLs, checksums or Brightdesk asset paths.
- A source checkout that has not run the native helper build still returns `native-helper-not-packaged`; the release build stages the platform helper before Electron Builder packages the product.
- Do not alter this snapshot silently. Refresh from a specific reviewed Type Preview commit, record each source blob SHA and re-run the consuming Decks tests.

This package is intentionally not added as an npm registry dependency. It has no third-party runtime dependencies and is kept outside the root `packages/*` workspace glob so the existing lockfile remains unchanged.


## Latest cross-platform build and artifact verification (14 December 2026)

The vendored collector source was rebuilt from the corresponding Brightdesk Suite review branch in public native workflow run [#49212752982](https://github.com/conz20/Brightdesk-suite/actions/runs/49212752982), triggered by Suite commit `ba729830431b6130874aad03c47f88252406aaf0`. All three jobs passed: Linux Fontconfig, Windows DirectWrite and universal macOS Core Text. Each compiled its helper, exercised the trusted Type Preview adapter, passed its platform acceptance tests and uploaded a seven-day, platform-specific artifact.

The Linux artifact was downloaded and launched in an isolated Linux environment. It dynamically linked to Fontconfig, returned 424 installed font families with valid face metadata, and returned no paths, URLs or checksums. This test host reported no Aptos family, so Aptos remains unavailable there and must use the normal Inter/system fallback. The Windows artifact was independently identified as a 64-bit x86-64 PE executable. The macOS artifact was independently identified as a universal Mach-O binary containing both x86_64 and arm64 slices; the macOS workflow's live launch and collector acceptance tests also passed.

| Platform | Successful artifact | SHA-256 of downloaded helper | Local inspection |
|---|---|---|---|
| Linux Fontconfig | `brightdesk-system-font-helper-linux` | `e5929523d71c17887e37b6cb2c43df48a374fe65e7e20e3ac8e399f71a0d7cc5` | ELF x86-64; launched; 424 installed families returned |
| Windows DirectWrite | `brightdesk-system-font-helper-windows` | `60e557d3c1d6b9e02de89dbe7f357444cfc23036d0edf4fb38a07c0919ab3c73` | PE32+ x86-64 executable; Windows live adapter and acceptance tests passed |
| macOS Core Text | `brightdesk-system-font-helper-macos` | `84c9481bb0ce8202692469237cbf7ccd834388e7889c569452aef5f91b1d0653` | Universal Mach-O x86_64 + arm64; macOS live adapter and acceptance tests passed |

These artifacts are temporary validation outputs, retained for seven days by the public Suite workflow. They are not embedded as runtime downloads or committed as binary source assets. Decks compiles and stages its own platform helper during a native build. The successful public Suite run establishes that the same shared collector source builds and passes live acceptance on all three operating systems; it does not replace Decks-specific Electron packaging, product launch or installer acceptance.

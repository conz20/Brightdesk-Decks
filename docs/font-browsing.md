# Brightdesk Decks font browsing

Decks uses a locally vendored revision of the shared Brightdesk Design System font browser. It keeps the same catalogue available when the computer is online or offline and combines the bundled Brightdesk font families with the fonts reported by the local operating system.

## Available fonts

The current Decks distribution includes eight locally bundled font families: Inter, Roboto, Open Sans, IBM Plex Sans, Playfair Display, Archivo, Geist Mono and Carter One. Their inspected face metadata, font assets and full OFL licence notices are shipped locally, so search, metadata, face selection and local previews work offline.

## Installed system fonts

Windows DirectWrite, macOS Core Text and Linux Fontconfig provide the local family and face inventory. Only OS-confirmed installed faces can be selected. System font discovery does not copy, install, upload, fetch or modify font files.

Aptos, Aptos Display, Aptos Mono, Aptos Narrow and Aptos Serif are included as searchable Microsoft publisher-source entries. If the operating system reports an exact installed family, its real local faces replace the placeholder and become selectable. If the family is absent, the entry has no local face or preview.

## Official Microsoft source

The renderer passes only the opaque `microsoft-aptos` source ID. The trusted Electron main process verifies the ID and curated Microsoft registry record, then opens the fixed Microsoft Download Center page after the user selects **Open official source**. The renderer cannot provide a URL. Brightdesk does not fetch, cache, proxy, package, install, embed or redistribute Aptos; the user follows Microsoft's installation instructions outside Brightdesk.

## Online and offline behaviour

- **Offline:** local search, filtering, family details, installed-face selection and real local previews remain available. The Microsoft source handoff is disabled.
- **Online:** local browsing remains available. A missing Aptos family can be opened at Microsoft's official page after an explicit user action.
- **Not connected yet:** Decks has no signed font-package download/install handler or dedicated signed catalogue refresh handler. The product's general updater is not treated as a font service, and no unavailable download or refresh control is shown.

The browser uses the local online/offline connection signal only to control publisher handoff availability. It does not claim that Microsoft or another update service is reachable.

## Reproducible browser bundle

Regenerate the local classic-script picker bundle from the pinned Design System source:

```sh
npm run build:font-picker-browser
```

Check that the committed bundle is current:

```sh
npm run check:font-picker-browser
```

The upstream source commits and file blob identities are recorded in `src/vendor/brightdesk-font-picker/UPSTREAM.json`. The eight Brightdesk font binaries and OFL licences remain local. No Microsoft font binaries are included.

## Presentation file boundaries

Slide title and body typography remain separate. `.bdesk` project files retain the supported family, face, size, weight, style and variable-axis metadata. PPTX exports standard family, point size, bold and italic only; it does not embed Aptos or other font binaries.
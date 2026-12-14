# Brightdesk Decks Presenter View

## Overview

Presenter View separates the presenter workspace from the audience slide display. It runs as two local Electron windows under the Brightdesk Decks desktop application:

- **Presenter View** displays the current slide, the next slide, the current slide's speaker notes, slide position and previous/next/end controls.
- **Audience display** displays only the current slide and a discreet slide counter. It does not contain speaker-note elements or presenter controls.

The slide model and session state are owned by Brightdesk Decks. The audience and Presenter View windows receive a validated snapshot from the main Electron process and never read local files or application storage directly.

## Display layout

- With an external display connected, the audience slide show opens full-screen on the first non-primary display. Presenter View opens on the primary display.
- With one display, the two windows are placed side by side. Both remain windowed and can be resized or moved.
- The Decks editor is hidden during the show and is restored when the presenter ends the show or either presentation window closes.

## Controls

| Action | Presenter View | Audience display |
|---|---|---|
| Next slide | Right Arrow or Page Down; Next button | Right Arrow, Page Down, Space or click |
| Previous slide | Left Arrow or Page Up; Previous button | Left Arrow or Page Up |
| End show | Escape or End show button | Escape |

At the first and last slide, previous/next movement remains within the presentation. Both windows receive the same selected-slide index from the main process.

## Local security boundary

- Presentation startup is accepted only from the main Decks window.
- Navigation and end-show commands are accepted only from the active Presenter View or audience window.
- Each window has its own small preload bridge with context isolation, Node integration disabled and sandboxing enabled.
- Slide titles, bodies and speaker notes are rendered as text, never as HTML.
- Only internal local files are loaded; both windows deny new windows and navigation, and their Content Security Policy blocks network connections.
- Speaker notes are sent only to Presenter View. They are not included in the audience window's payload renderer.
- Presentation snapshots are bounded to 2,000 slides and 1 MiB of combined speaker notes.

## Compatibility boundaries

Presenter View uses Brightdesk's title/body slide model and plain-text notes. It does not yet implement rich notes-page formatting, ink annotations, rehearsal/recording tools, remote presenting, or advanced PowerPoint slide-show effects. The slide show presents the supported Brightdesk slide content; it does not claim full PowerPoint visual parity.

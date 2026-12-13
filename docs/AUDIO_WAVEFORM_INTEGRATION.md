# Local audio waveform integration groundwork

Brightdesk Common Libraries now provides an offline, renderer-independent waveform geometry helper in `audio-waveform`. It accepts already-decoded, normalized local peak values and returns bounded bar rectangles with played/unplayed state.

## What the shared helper provides

- Reduce a peak envelope by preserving the maximum value in each output bucket.
- Expand a shorter envelope deterministically without inventing additional audio detail.
- Generate centered waveform bar rectangles within a bounded drawing area.
- Mark bars as played or unplayed from a caller-supplied playback fraction.
- Format elapsed audio time as minutes and zero-padded seconds.

See the [Common-Libs API guide](https://github.com/conz20/Brightdesk-Common-Libs/blob/main/docs/AUDIO_WAVEFORM_API.md) and the [implementation](https://github.com/conz20/Brightdesk-Common-Libs/blob/main/src/audio-waveform.mjs).

## What Decks does not implement from this addition

This is not a completed audio clip or playback feature. The shared helper does not:
- decode, import, download, store or play audio files;
- open or control an audio output device;
- provide play/pause, seek, volume, or playback-clock controls;
- add an audio track, timeline or speaker-note attachment model;
- implement audio-in-presentation export or PowerPoint round-trip.

The Decks product remains responsible for local file selection, supported-format validation, bounded media decoding, its own audio clip model, playback lifecycle, timeline UI, keyboard/accessibility behavior and serialization/export. Those components must be implemented and tested before Decks claims audio preview or playback as supported.

## Privacy and compatibility

The helper only receives a local peak array already produced by a trusted local media pipeline. It adds no network request, remote audio URL, cloud media service, account, codec or provider integration. Decks keeps its original branding, icons, design tokens and Electron runtime.

## Source review and attribution

The geometry adaptation is based on the generic peak-envelope and bar-layout ideas found in the MIT-licensed ArtCraft v0.41.1 source files recorded in Common-Libs `THIRD_PARTY_NOTICES.md`. The upstream egui audio player, remote file download, rodio playback device and theme/UI code are not included.

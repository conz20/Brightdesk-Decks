# Local presentation media workflow

> **Status:** Product implementation brief. No new media capability is claimed as implemented by this document.

## Scope

Brightdesk Decks owns slide content, layouts, transitions, speaker notes and presentation exports. Shared local processing can support media inspection, thumbnail generation and bounded preview caching.

## Required behaviour

- Add images, audio and video only through explicit local selection or files already inside the product workspace.
- Inspect actual file signatures and validate byte size, decoded dimensions, duration and supported formats before rendering.
- Decode and resize previews off the renderer's main thread.
- Use a memory- and entry-bounded cache for thumbnails; dispose decoded resources when items are evicted.
- Keep original media bytes separate from derived thumbnails and preview frames.
- Never follow external image, video or audio URLs automatically.
- Report export progress, allow safe cancellation and write to a temporary output before final replacement.
- Preserve slide order, notes, accessibility descriptions and supported media placement in exports.

## Ownership

Decks owns slide/media records, timeline and playback UI, export rules and accessibility. Common Libraries owns generic metadata contracts. Engine may own low-level local image inspection and resizing.

## Acceptance checks

Test all supported media types, corrupt files, excessive dimensions, animations and video preview limits, repeated asset use, cache eviction, unsupported codecs, export interruption and successful reopen of exported presentations.

## Shared aspect-ratio helper

Brightdesk Common-Libs now exports `dimensionToAspectRatio({ width, height })`, a pure helper that reduces positive integer pixel dimensions to a simplified ratio string (for example, 1920 × 1080 becomes `16:9`). It does not resize, crop or decode media. Decks may use it for aspect-ratio labels and media metadata; slide presets, crop/fit behavior and presentation dimensions remain owned by Decks.

See the [Common-Libs aspect-ratio API](https://github.com/conz20/Brightdesk-Common-Libs/blob/main/docs/ASPECT_RATIO_API.md).

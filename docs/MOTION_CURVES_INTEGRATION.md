# Slide animation curve foundation

Brightdesk Common Libraries now provides a product-neutral scalar interpolation utility at `motion-curves`. It was adapted from the generic cubic-Bezier math in an upstream creative editor and is available to Brightdesk products without its editor UI, video timeline or provider services.

## What is available

- Step interpolation for discrete-like scalar changes.
- Linear interpolation for numeric slide properties.
- Cubic-Bezier interpolation with one-third default tangent handles.
- Custom tangent offsets and bounded time-to-progress solving.
- Exact cubic-Bezier subdivision at a curve parameter using de Casteljau's algorithm, so a curve can be split into two segments without changing its path.
- Finite-input checks, bounded solver iterations and endpoint clamping.

The shared API is documented in [Brightdesk Common-Libs](https://github.com/conz20/Brightdesk-Common-Libs/blob/main/docs/MOTION_CURVES_API.md); implementation and tests are in its `main` branch.

## What is not implemented in Decks by this addition

This is a mathematical building block, not a completed presentation animation feature. Decks does not yet claim:
- a slide-object keyframe data model or timeline;
- animation insertion/editing controls;
- presentation-clock scheduling or playback;
- slide transition catalogue or animated object types;
- undo/redo integration for animation edits;
- animated export or PowerPoint animation round-trip compatibility.

A future Decks implementation must define these product-owned contracts and test pause/resume, seeking, slide navigation, reduced-motion preferences, accessibility, save/reopen, and export behaviour. Do not present this shared helper as customer-visible animation support until those features are implemented and verified.

## Brightdesk identity and runtime boundary

The interpolation code is renderer-independent JavaScript. Decks retains its own UI, motion tokens, slide schema, product branding and Electron runtime. No upstream product theme, logo, video-editor component, remote service, account, credential, or provider integration is part of this work.

## Exact curve splitting groundwork

Common-Libs also exports `splitCubicBezierAtProgress`, a pure de Casteljau subdivision helper. It returns left and right control-point arrays that reproduce the original curve on their remapped intervals. A caller that splits at a time coordinate must first obtain the corresponding curve parameter from `solveBezierProgressForTime`.

This does not add keyframe records, split an animation track, preserve slide IDs, update a timeline or modify a presentation. Decks must implement those product-owned operations and tests before offering curve editing to users.


## Normalized curve-handle data conversion

Common-Libs also exports `getNormalizedBezierForScalarSegment` and `getScalarSegmentHandlesFromNormalizedBezier`. These convert between a product's absolute tangent offsets (`dt`/`dv`) and normalized curve controls `[x1, y1, x2, y2]`, which can serve as the data boundary for a future Decks easing-curve editor.

This still does not provide a curve-picker UI, editable handles, slide keyframe schema, timeline persistence, history integration or presentation playback. Decks must own those features and their accessibility and save/reopen tests.

# Brightdesk Decks editable shape integration

Brightdesk Decks uses the pure shape geometry helpers from Brightdesk Common-Libs as its local SVG geometry layer. The helper creates bounded paths and points for rectangles, ellipses, regular polygons and stars. It does not provide a user interface or presentation state.

## Implemented in Decks

- The Insert ribbon adds rectangles, ellipses, triangles and stars.
- Each slide stores shapes in a validated local `objects` collection.
- The Shape formatting panel allows accessible selection, position and size changes, fill and outline colour changes, stacking order and deletion.
- The editor and slide thumbnails render local SVG shapes from generated path data.
- Presenter View and the audience display render the same shape geometry.
- PowerPoint export writes common shapes as native editable PowerPoint preset shapes. Custom polygon/star variants use SVG pictures.

## Limits

PPTX import reconstructs supported preset shapes and straight connectors as Brightdesk objects, including supported rotation, fill/line colour and line width. Pictures, grouped shape trees, custom freeforms and unsupported presets are skipped with import warnings. Text inside shapes remains in extracted slide text rather than being rebuilt inside editable shape objects. PowerPoint group membership, images, text-in-shapes, complex effects and complete shape round-trip remain separate work. This geometry helper is not a complete drawing engine.

## Source and licence

The bundled helper is based on Brightdesk Common-Libs at immutable commit `43066ec37559b2a40044e0914a403a73f30c41ed`, path `src/shape-geometry.mjs`, blob `ae8540db73151c237e4658d4b3c8bf8e8ee5fa75`. Common-Libs records its adaptation from MIT-licensed ArtCraft geometry source. Decks retains the matching upstream MIT notice at `src/vendor/brightdesk-common-libs/shape-geometry.LICENSE-MIT.txt` and local provenance in `src/vendor/brightdesk-common-libs/shape-geometry.UPSTREAM.json`.

Decks uses only the generic geometry helpers. It does not copy ArtCraft product UI, icons, colour palette, React components, application state, editor registry or media services. Shape controls, document schema, styling, selection, persistence and presentation behaviour remain Brightdesk-owned.


## Grouping and connector objects

Brightdesk Decks uses slide-local `groupId` metadata to group selected shapes/connectors. A grouped object's drag operation translates all members together, with all candidate positions validated before any member is changed. Ungrouping clears the shared group ID and retains every object.

Straight connectors are standalone objects with two bounded endpoints, line colour, line width and an optional end arrow. The editor renders and selects them separately from filled shapes. The whole line can be moved; its start/end handles can be edited independently. Keyboard endpoint editing is also supported.

PowerPoint export writes connector objects as native line shapes and keeps ordinary preset shapes as native editable shapes. Brightdesk group membership is not yet exported as a native PowerPoint group. PPTX import now reconstructs supported preset shapes and straight connectors as Brightdesk objects. Pictures, grouped shape trees, custom freeforms, unsupported presets and text-bearing shapes are currently skipped with a warning; text content remains in the extracted slide title/body. This is not complete shape/group/image round-trip.

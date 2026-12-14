# Brightdesk Decks slide model v5

## Purpose

The slide model gives each slide a stable identity independent of its position in the presentation. It also stores a Brightdesk-owned layout choice so the editor, presentation windows and PowerPoint export use the same supported text placement.

## Presentation shape

A Brightdesk Decks document stores:

- `modelVersion`: the slide model version (currently `5`).
- `slides`: an ordered array of slide objects.
- `current`: the zero-based index of the selected slide.

Each slide has a unique `id`, a `layout`, and its existing `title`, `body` and other supported slide properties. IDs are local identifiers, not names, titles or user-visible numbering. Supported layouts are `title-slide`, `title-and-content` and `section-header`.

## Migration

Older presentations without `modelVersion` or slide IDs are migrated in memory when opened or validated for project-file persistence.

- Missing and malformed IDs are generated.
- Legacy model v2 slides migrate to model v3 with an empty `objects` array while preserving slide IDs, title, body, notes and layout.
- Legacy model v3 shapes migrate to model v4 with a zero-degree `rotation` value; existing geometry, colours, labels, layout, notes and slide identities remain unchanged.
- Legacy model v4 presentations migrate to v5 without changing slide content; existing objects remain intact and are validated against the expanded shape/connector schema.
- Legacy slides without a layout are migrated to `title-and-content`; existing title, body, notes, fonts and slide identities remain unchanged.
- Unsupported layout identifiers are rejected rather than silently interpreted.
- Duplicate IDs are repaired while preserving slide order and content.
- A presentation with no slides receives one blank slide.
- A missing selected-slide index defaults to the first slide.
- Legacy local state with an out-of-range active index is safely reset to the first slide so the editor can still open.
- A saved `.bdesk` project with an invalid selected-slide index or malformed slide content is rejected at the file boundary rather than silently rewritten.
- A project declaring a newer unsupported model version is rejected rather than downgraded.

The model is bounded to 2,000 slides and remains subject to the existing 50 MB Brightdesk project-file limit.

## Identity-preserving operations

- Selecting a thumbnail updates only the active slide index.
- Moving a slide changes its array position but keeps its ID attached to its content.
- Duplicating a slide copies its supported content and assigns a new ID.
- Deleting a slide preserves the remaining IDs and is blocked when only one slide remains.

The navigator's move-up and move-down controls are keyboard accessible. The selected thumbnail exposes `aria-current`, and slide previews and labels are built with text nodes rather than HTML insertion.

## Compatibility and limits

This migration preserves the existing title/body slide content and current slide index for valid legacy files. It does not yet add slide sections, hidden slides, theme masters, transitions, animations or full PowerPoint layout/master round-trip support. PPTX import continues to extract text and assigns the default `title-and-content` layout; export writes the selected layout's supported text placement.

The model is owned by Brightdesk. DeckCraft is a source of selected reusable technical capabilities; Microsoft PowerPoint remains the main workflow and compatibility reference. The finished UI, storage and product behaviour remain Brightdesk's own.


## Speaker notes

Each slide may contain a `notes` string. The notes are separate from the on-slide title and body, persist with the slide when it is reordered or duplicated, and are edited in the Speaker notes area below the slide canvas.

- New slides start with empty notes.
- Duplicating a slide copies its notes while assigning the duplicate a new slide ID.
- Notes are plain text; rich formatting is not claimed.
- Notes remain in the local Brightdesk project file.
- PowerPoint import resolves the notes-slide part through the slide's own internal OOXML relationship. External relationships are ignored.
- PowerPoint export uses the declared PptxGenJS `slide.addNotes(string)` API to create speaker notes for slides with non-empty notes.
- Each slide's notes and the presentation's combined notes are bounded to 1 MB so the local-first editor can safely retain notes with its other on-device state.
- Notes are not inserted into the audience slide canvas or the normal slide title/body fields.

Presenter View is implemented as a separate, isolated local window with current-slide and next-slide previews, private speaker notes, accessible controls and synchronised navigation to the audience display. Full fidelity for rich PowerPoint notes formatting and presenter annotations remain future work.


## Slide layouts v2

The Home ribbon contains an accessible Slide layout selector. The current supported choices are:

- **Title Slide** — a centred, prominent title with a centred subtitle/body.
- **Title and Content** — a left-aligned title with a content area below it.
- **Section Header** — a large, left-aligned section title with supporting text.

The selected value is stored on the slide, stays with it during reorder/duplicate operations, appears in the thumbnail and is carried to Presenter View and the audience display. PPTX export uses the corresponding text-box geometry. This is an initial, text-only layout foundation: it does not claim native PowerPoint placeholder inheritance, slide masters, multiple content columns, or perfect layout recognition on PPTX import.


## Editable slide objects v5

Each slide stores an `objects` array for Brightdesk-owned shapes and connectors. Shapes may carry an optional `groupId` shared with other objects on the same slide. Group IDs are local metadata and do not replace stable object IDs.

The initial shape tools support rectangles, ellipses, regular polygons and stars. Each slide is limited to 100 objects on a 1280 × 720 coordinate plane. Shape properties include stable local IDs, bounded position and size, rotation from -180 to 180 degrees, fill and outline colours, outline width, and an accessible label. Polygon and star variants use bounded geometry.

Use the Insert ribbon to add a rectangle, ellipse, triangle, star or straight connector line. Select a shape using the pointer or keyboard. Drag the shape to move it, use its eight side/corner handles to resize it, and drag the round handle above it to rotate it. Keyboard users can move shapes with the arrow keys and resize through focused handles; the Shape formatting panel also provides exact position, size and rotation values plus fill and outline controls. Shapes can be moved forward/backward in stacking order and deleted. Generated SVG paths are rendered using DOM-created SVG elements; slide text is never interpreted as markup.

Select multiple objects using the checkboxes in the object list and choose **Group selected**. A group stores a shared slide-local `groupId`; selecting a grouped object selects the whole group, and dragging any member moves every group member together. Use **Ungroup selected** to remove the relationship while retaining every object. Deleting objects also dissolves a group if fewer than two members remain.

Straight connectors are separate objects with bounded start/end coordinates, line colour, line width and an optional end arrow. Drag the line to move it, or use the two endpoint handles to change its connection points. Both endpoint handles support keyboard editing, and the Shape formatting panel exposes exact endpoint coordinates and line styling. Connectors are stored in the same local slide `objects` collection and can be grouped with shapes or other connectors.

Rotation is stored with the shape, carried into Presenter View and the audience display, and preserved in PowerPoint export. Shape and connector visuals are carried into both presentation windows. Audience snapshots omit speaker notes, slide IDs, object IDs, group IDs and editor-only labels.

PPTX export writes standard rectangles, ellipses, triangles, common polygons and the default five-point star as native editable PowerPoint shapes. Straight connectors export as native PowerPoint line shapes. Rounded/custom polygon and star variants are embedded as SVG pictures to preserve appearance. Grouped objects export as their individual editable shapes and lines; Brightdesk group membership is not yet serialized as a native PowerPoint group. PPTX import reconstructs supported preset shapes (rectangles, rounded rectangles, ellipses, regular polygons, common stars) and straight line connectors as Brightdesk-editable objects. It reads the source presentation's slide size, normalises object coordinates to the 1280 × 720 canvas, and preserves supported rotation, fill/line colours, line width and connector arrow presence. Slide text and speaker notes continue to be extracted as before.

Objects that are not yet reconstructed are reported in the import result's `warnings` array. This first pass skips pictures, grouped shape trees, custom freeform geometry, unsupported presets, flipped preset shapes and text-bearing shapes (their text remains in the extracted slide text, without editable shape formatting). PowerPoint native group membership, images, text inside shapes and arbitrary effects/transforms still require separate import work. This is not full PowerPoint round-trip support.

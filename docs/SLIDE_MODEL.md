# Brightdesk Decks slide model v1

## Purpose

The slide model gives each slide a stable identity independent of its position in the presentation. The left-hand thumbnail navigator uses that identity-backed slide collection to select, add, duplicate, delete and reorder slides.

## Presentation shape

A Brightdesk Decks document stores:

- `modelVersion`: the slide model version (currently `1`).
- `slides`: an ordered array of slide objects.
- `current`: the zero-based index of the selected slide.

Each slide has a unique `id`, plus its existing `title`, `body` and other supported slide properties. IDs are local identifiers, not names, titles or user-visible numbering.

## Migration

Older presentations without `modelVersion` or slide IDs are migrated in memory when opened or validated for project-file persistence.

- Missing and malformed IDs are generated.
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

This migration preserves the existing title/body slide content and current slide index for valid legacy files. It does not add slide layouts, sections, speaker notes, hidden slides, objects, animations, transitions or expanded PowerPoint OOXML support. Those remain separate, tested additions.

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

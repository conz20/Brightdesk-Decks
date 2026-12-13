# Shape geometry foundation

Brightdesk Common-Libs provides pure SVG path geometry for rectangles, ellipses, regular polygons and stars. It is a geometry layer only; it does not create a shape toolbar, insert or edit a slide object, render a canvas, apply fill/stroke styles or persist a presentation.

See the [Common-Libs shape geometry API](https://github.com/conz20/Brightdesk-Common-Libs/blob/main/docs/SHAPE_GEOMETRY_API.md).

## What Decks may use

- Generate bounded path data for built-in shape types.
- Produce regular polygon and star point arrays for a product-owned SVG renderer.
- Use consistent geometry for thumbnails and slide editing handles.
- Supply the resulting geometry to a Brightdesk-controlled renderer with its own fill, stroke, line weight and accessibility description.

## Product ownership

Decks must own the shape-insertion controls, selection model, object transforms, fill/stroke controls, theme integration, undo/redo commands, accessibility and serialization/export. The shared path helper does not make shapes an implemented customer feature by itself.

The module does not copy ArtCraft's UI, icons, colour palette, editor registry, React components or media services. It is Brightdesk-owned geometry with source provenance and MIT attribution recorded in Common-Libs.

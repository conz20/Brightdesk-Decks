# CSS gradient parsing groundwork

Brightdesk Common-Libs now provides a pinned, vendored CSS gradient parser at `css-gradient-parser`. It parses linear, radial and conic gradient functions into structured data and can serialize that data back to CSS.

See the [Common-Libs API guide](https://github.com/conz20/Brightdesk-Common-Libs/blob/main/docs/CSS_GRADIENT_PARSER_API.md) and the [pinned vendor source](https://github.com/conz20/Brightdesk-Common-Libs/blob/main/src/vendor/gradient-parser-1.2.0.mjs).

## What this provides

- Parse supported CSS gradient syntax into AST data.
- Preserve orientation and colour-stop positions in the parsed result.
- Support multiple gradient layers and repeating gradient forms.
- Serialize a parsed gradient AST back to CSS.
- Work offline, with no runtime package download.

## What Decks still owns

The parser does not render a gradient or implement a presentation feature. Decks remains responsible for:
- gradient fill and stroke UI;
- accessible controls for angle, centre, stops and colour selection;
- choosing and applying document-compatible colour values;
- shape/object fill persistence and serialization;
- theme integration and reduced-motion/accessibility considerations;
- validation of any parsed or generated gradient before it is applied to a slide.

This document does not claim those product features are complete or that the parser is already integrated into slide editing.

## Privacy and asset boundary

The parser operates only on the CSS text provided by the local caller. It makes no network requests and imports no third-party palette, image, icon, colour-scheme or brand asset. The vendored parser's own MIT copyright and licence are retained in Common-Libs; no ArtCraft logo, theme or interface code is used.

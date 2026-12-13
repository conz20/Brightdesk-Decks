# Formatting colour palette integration

Brightdesk Design System provides an optional, local formatting palette in `css/formatting-palette.css`. It supplies 242 swatches in 22 hue families for slide content, not workspace or product branding.

Canonical source: [Brightdesk Design System formatting palette](https://github.com/conz20/Brightdesk-Design-System/blob/main/css/formatting-palette.css).
Reference: [palette API and usage guide](https://github.com/conz20/Brightdesk-Design-System/blob/main/docs/FORMATTING_COLOR_PALETTE.md).

## Decks use cases

- Text and shape fill colours.
- Shape borders and outline colours.
- Chart series and data-point colours.
- Table and diagram styling.

## Product rules

- Keep the palette optional; do not replace Decks theme/accent tokens.
- Preserve the user's selected colours as slide content, not application theme state.
- Keep semantic states and selection/focus indicators on the existing product tokens.
- Provide accessible labels and contrast checks for foreground/background choices.
- Do not silently rewrite existing slide colours if the optional palette is enabled.

This is an integration reference only. It does not claim the slide colour picker or shape-formatting UI has been implemented by this documentation update.
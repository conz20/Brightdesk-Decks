// Dark mode for slides (Connor, 2026-12-23): a slide with a light background shows dark while you edit in dark mode,
// and a slide that is already dark stays exactly as designed. This marks each slide and slide preview with
// data-tone="light" or "dark"; decks-window.css turns only the light ones dark. Presenting, printing and saved files
// are never changed.
((root, factory) => {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.BrightdeskSlideTone = api;
})(typeof window === "undefined" ? globalThis : window, () => {
  "use strict";

  // Relative brightness of an sRGB colour, 0 (black) to 1 (white).
  const brightness = (r, g, b) => {
    const lin = (value) => {
      const c = value / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  };

  // Every rgb()/rgba() colour in a CSS value, skipping fully clear ones.
  const colours = (text) =>
    [
      ...String(text || "").matchAll(
        /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)/g,
      ),
    ]
      .map(([, r, g, b, a]) => ({
        r: Number(r),
        g: Number(g),
        b: Number(b),
        a:
          a === undefined
            ? 1
            : a.endsWith("%")
              ? Number.parseFloat(a) / 100
              : Number(a),
      }))
      .filter((colour) => colour.a > 0);

  // "light", "dark", or "" when the background is a picture we cannot judge (it is then left as designed).
  // A slide with no colour of its own is on white paper, so it counts as light.
  function toneOf(backgroundColor, backgroundImage) {
    const image = String(backgroundImage || "none");
    if (/url\(/.test(image)) return "";
    const stops = image === "none" ? [] : colours(image);
    const list = stops.length ? stops : colours(backgroundColor);
    if (!list.length) return "light";
    const average =
      list.reduce((sum, c) => sum + brightness(c.r, c.g, c.b), 0) / list.length;
    return average >= 0.4 ? "light" : "dark";
  }

  const SELECTOR = ".slide-stage, .slide-thumbnail-preview";

  function mark(element) {
    const style = getComputedStyle(element);
    const tone = toneOf(style.backgroundColor, style.backgroundImage);
    if (tone) element.dataset.tone = tone;
    else delete element.dataset.tone;
  }

  // Marks every slide now and again whenever slides are drawn or their background changes.
  function watch(doc = document) {
    const markAll = () => doc.querySelectorAll(SELECTOR).forEach(mark);
    let queued = false;
    const later = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        markAll();
      });
    };
    new MutationObserver(later).observe(doc.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["style", "class"],
    });
    markAll();
  }

  if (
    typeof document !== "undefined" &&
    typeof MutationObserver !== "undefined"
  ) {
    if (document.body) watch();
    else
      document.addEventListener("DOMContentLoaded", () => watch(), {
        once: true,
      });
  }

  return { toneOf, brightness };
});

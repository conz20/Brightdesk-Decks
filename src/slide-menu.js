// Right-click a slide in the slide list (Connor, 2027-01-03), as in a desktop presentation program: the slide is
// chosen, and a menu offers New slide, Duplicate, Delete, Move up and Move down. It runs only the commands Decks
// already has, and leaves out a choice that cannot be used for that slide.
((root, factory) => {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.BrightdeskSlideMenu = api;
})(typeof window === "undefined" ? globalThis : window, () => {
  "use strict";

  // The choices for the slide at index in a presentation of count slides, which can hold at most max slides.
  // act holds the commands: add, duplicate and remove work on the chosen slide, move(from, to) moves a slide.
  function choices({ index, count, max }, act) {
    const list = [];
    if (count < max) {
      list.push({ caption: "New slide", pick: act.add });
      list.push({ caption: "Duplicate", pick: act.duplicate });
    }
    if (count > 1) list.push({ caption: "Delete", pick: act.remove });
    if (index > 0)
      list.push({ caption: "Move up", pick: () => act.move(index, index - 1) });
    if (index < count - 1)
      list.push({
        caption: "Move down",
        pick: () => act.move(index, index + 1),
      });
    return list;
  }

  // The frame's menu opens under what it is given; this puts it at the mouse.
  function at(event) {
    const x = event.clientX;
    const y = event.clientY;
    return {
      getBoundingClientRect: () => ({
        left: x,
        right: x,
        top: y,
        bottom: y,
        width: 0,
        height: 0,
      }),
    };
  }

  return Object.freeze({ choices, at });
});

// The accessibility checker: finds what some people could not see, read or use, and says how to put it right.
((root, factory) => {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(
    isNode ? require('./slide-text-style.js') : root.BrightdeskSlideTextStyle,
    isNode ? require('./slide-master.js') : root.BrightdeskSlideMaster
  );
  if (isNode) module.exports = api;
  else root.BrightdeskDeckChecker = api;
})(typeof window === 'undefined' ? globalThis : window, (textStyle, masters) => {
  'use strict';

  const light = colour => {
    const [r, g, b] = [1, 3, 5].map(at => {
      const share = parseInt(colour.slice(at, at + 2), 16) / 255;
      return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (one, two) => {
    const [high, low] = [light(one), light(two)].sort((a, b) => b - a);
    return (high + 0.05) / (low + 0.05);
  };
  // Large words may have a little less contrast than small ones.
  const needed = (size, bold) => (size >= 18 || (bold && size >= 14) ? 3 : 4.5);
  const isDark = colour => [1, 3, 5].reduce((sum, at, index) => sum + parseInt(colour.slice(at, at + 2), 16) * [0.299, 0.587, 0.114][index], 0) < 140;

  const SEEN = {
    picture: 'picture',
    video: 'video',
    chart: 'chart',
    diagram: 'diagram'
  };
  const USUAL = /^(?:picture|image|photo|video|chart|diagram|screenshot|img|dsc|pxl)?[\s_-]*[\d()_\-\s]*(?:\.[a-z0-9]{2,5})?$/i;
  const isDescribed = label =>
    typeof label === 'string' && label.trim().length > 2 && !USUAL.test(label.trim()) && !/\.(?:png|jpe?g|gif|webp|mp4|webm)$/i.test(label.trim());
  const SMALLEST = 12;

  function backgroundsOf(slide, look) {
    const { backdrop } = slide;
    if (backdrop?.colour) return [backdrop.colour];
    return backdrop?.gradient ? backdrop.gradient.stops.map(([, colour]) => colour) : [look.background];
  }
  function lookAtThing(item, look, backgrounds, report) {
    const name = SEEN[item.type];
    if (name && !isDescribed(item.label))
      report('describe', `This ${name} has no description`, 'Say in a few words what it shows, so people who cannot see it know what is there.', {
        fix: 'describe'
      });
    if (item.type === 'table' && !item.header)
      report('header', 'This table has no header row', 'A header row tells people what each column holds.', { fix: 'header' });
    if (item.type === 'sound' && item.auto && !item.hide)
      report('sound', 'This sound starts by itself', 'Sound that starts by itself can drown out a screen reader. Let it start with a click.', { fix: 'sound' });
    const hasWords = item.text?.trim() || item.cells?.flat().some(cell => cell.trim());
    if (hasWords && typeof item.size === 'number' && item.size < SMALLEST && item.type !== 'diagram')
      report('small', `The words here are small (${item.size} points)`, `Words of ${SMALLEST} points or more are easier to read.`, {
        fix: 'size',
        size: SMALLEST
      });
    if (!item.text?.trim() || !['text', 'form', 'drawn'].includes(item.type)) return;
    const behind = item.fill ? (item.gradient ? item.gradient.stops.map(([, colour]) => colour) : [item.fill]) : backgrounds;
    const colour = item.colour || (item.type !== 'text' && item.fill ? (isDark(item.fill) ? '#FFFFFF' : '#1F1F24') : look.ink);
    if (Math.min(...behind.map(back => contrast(colour, back))) < needed(item.size, item.bold))
      report('contrast', 'These words are hard to see on what is behind them', 'Choose a darker or lighter colour for the words.', { fix: 'contrast', behind });
  }

  function check(presentation, theme) {
    const found = [];
    const look = masters.lookOf(presentation.master, theme);
    const titles = new Map();
    presentation.slides.forEach((slide, index) => {
      const report = (kind, problem, why, more = {}) => found.push({ kind, slide: index, problem, why, ...more });
      const title = slide.title?.trim() || '';
      if (slide.layout === 'blank' || !title || title === 'Untitled slide')
        report(
          'title',
          'This slide has no title',
          'People who listen to the slides use the titles to find their way. Choose a layout with a title, and write one.'
        );
      else if (titles.has(title.toLowerCase()))
        report('sameTitle', `Slide ${titles.get(title.toLowerCase()) + 1} has the same title`, 'Give every slide a title of its own, such as “Plan (2 of 3)”.');
      else titles.set(title.toLowerCase(), index);
      const backgrounds = backgroundsOf(slide, look);
      for (const part of ['title', 'body']) {
        if (!slide[part]?.trim() || slide.layout === 'blank' || (part === 'body' && slide.layout === 'title-only')) continue;
        const style = slide.textStyle?.[part] || {};
        const size = style.size || (part === 'title' ? 30 : 20);
        const colour = style.colour || (part === 'title' ? look.titleInk : look.ink);
        // With a background of several colours, only one that is nowhere easy to read counts.
        const best = backgrounds.length > 1 ? Math.max : Math.min;
        if (best(...backgrounds.map(back => contrast(colour, back))) < needed(size, style.bold ?? part === 'title'))
          report(
            'contrast',
            `The ${part === 'title' ? 'title' : 'text'} is hard to see on the background`,
            'Choose a darker or lighter colour for the words.',
            { part, fix: 'contrast', behind: backgrounds }
          );
        if (size < SMALLEST)
          report('small', `The ${part === 'title' ? 'title' : 'text'} is small (${size} points)`, `Words of ${SMALLEST} points or more are easier to read.`, {
            part,
            fix: 'size',
            size: SMALLEST
          });
      }
      for (const item of slide.objects || [])
        if (!item.hidden) lookAtThing(item, look, backgrounds, (kind, problem, why, more = {}) => report(kind, problem, why, { item: item.id, ...more }));
    });
    return found;
  }
  // Black or white, whichever can be read best on these colours.
  const bestInk = behind => {
    const worst = ink => Math.min(...behind.map(back => contrast(ink, back)));
    return worst('#1F1F24') >= worst('#FFFFFF') ? '#1F1F24' : '#FFFFFF';
  };

  return Object.freeze({
    check,
    contrast,
    bestInk,
    isDescribed,
    styles: textStyle.SIZES
  });
});

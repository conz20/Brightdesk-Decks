// How long each slide stays, and when its effects come. Rehearsing writes this down, and the show and videos follow it.
((root, factory) => {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? require('./slide-motion.js') : root.BrightdeskSlideMotion);
  if (isNode) module.exports = api;
  else root.BrightdeskShowTiming = api;
})(typeof window === 'undefined' ? globalThis : window, motion => {
  'use strict';

  const SHORTEST = 0.5;
  const LONGEST = 3600;
  const VOICE_ID = /^pic-[0-9a-f]{32}$/;
  const isSeconds = value => typeof value === 'number' && value >= SHORTEST && value <= LONGEST;
  const round = seconds => Math.round(seconds * 100) / 100;

  // `seconds` is the whole time on the slide. `clicks` are the moments its effects come.
  function check(slide) {
    const { timing, voice } = slide;
    if (timing !== undefined) {
      const isGood =
        timing !== null &&
        typeof timing === 'object' &&
        Object.keys(timing).every(name => ['seconds', 'clicks'].includes(name)) &&
        isSeconds(timing.seconds) &&
        (timing.clicks === undefined ||
          (Array.isArray(timing.clicks) &&
            timing.clicks.length <= 1000 &&
            timing.clicks.every((at, index, all) => typeof at === 'number' && at >= (all[index - 1] || 0) && at <= timing.seconds)));
      if (!isGood) throw new Error('The Brightdesk slide contains an invalid timing.');
    }
    if (voice !== undefined && (typeof voice !== 'string' || !VOICE_ID.test(voice))) throw new Error('The Brightdesk slide contains an invalid recording.');
  }

  // When each effect of a slide comes. Without recorded moments they are spread over the time.
  function clicksOf(slide, seconds = slide.timing?.seconds) {
    const steps = motion.stepsOf(slide);
    const known = slide.timing?.clicks;
    if (known?.length === steps && known.every(at => at <= seconds)) return [...known];
    return Array.from({ length: steps }, (_, index) => round((seconds * (index + 1)) / (steps + 1)));
  }

  // How many seconds until the show goes on by itself, or null when it waits for a click.
  function waitFor(slide, step, shownFor) {
    if (!slide.timing) return null;
    const next = clicksOf(slide)[step] ?? slide.timing.seconds;
    return Math.max(0, next - shownFor);
  }

  // Writes down how long every slide was shown. Going back to a slide starts its time again.
  function createClock(now = () => Date.now()) {
    const times = new Map();
    let shown = null;
    const close = () => {
      if (!shown) return;
      const seconds = Math.min(LONGEST, Math.max(SHORTEST, round((now() - shown.since) / 1000)));
      times.set(shown.index, {
        seconds,
        ...(shown.clicks.length ? { clicks: shown.clicks.map(at => Math.min(at, seconds)) } : {})
      });
      shown = null;
    };
    return Object.freeze({
      show(index, step = 0) {
        if (shown?.index !== index) {
          close();
          shown = { index, since: now(), clicks: [] };
        }
        if (step < shown.clicks.length) shown.clicks.length = step;
        while (shown.clicks.length < step) shown.clicks.push(round((now() - shown.since) / 1000));
      },
      secondsHere: () => (shown ? (now() - shown.since) / 1000 : 0),
      finish() {
        close();
        return [...times].sort(([one], [two]) => one - two).map(([index, timing]) => ({ index, timing }));
      }
    });
  }

  // Runs the timings of a show. `goOn` is called when it is time for the next effect or slide.
  function createPace({ slides, useTimings, loop = false, goOn, now, wait = setTimeout, stopWaiting = clearTimeout }) {
    const clock = createClock(now);
    let waiting = null;
    return Object.freeze({
      at({ current, step = 0 }) {
        stopWaiting(waiting);
        waiting = null;
        clock.show(current, step);
        const slide = slides[current];
        const isEnd = !loop && current === slides.length - 1 && step >= motion.stepsOf(slide);
        const left = useTimings && !isEnd ? waitFor(slide, step, clock.secondsHere()) : null;
        if (left !== null) waiting = wait(goOn, left * 1000);
      },
      finish() {
        stopWaiting(waiting);
        return clock.finish();
      }
    });
  }

  // The whole show on one line of time, for a video. `lengthOf` knows how long a recording is.
  function plan(slides, { usual = 5, useTimings = true, lengthOf = () => 0 } = {}) {
    let start = 0;
    return slides.map((slide, index) => {
      const coming = slide.transition?.seconds || 0;
      const steps = motion.stepsOf(slide);
      const own = useTimings ? slide.timing?.seconds : undefined;
      // Every effect is given at least a second and a half, so it can be seen.
      const seconds = Math.max(own ?? Math.max(usual, coming + (steps + 1) * 1.5), useTimings ? lengthOf(slide) : 0);
      const spread = () => Array.from({ length: steps }, (_, at) => round(coming + ((seconds - coming) * (at + 1)) / (steps + 1)));
      const made = {
        index,
        start: round(start),
        seconds: round(seconds),
        clicks: own ? clicksOf(slide, seconds) : spread()
      };
      start += seconds;
      return made;
    });
  }

  const inWords = seconds => {
    const whole = Math.round(seconds);
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
  };

  return Object.freeze({
    SHORTEST,
    LONGEST,
    check,
    clicksOf,
    waitFor,
    createClock,
    createPace,
    plan,
    inWords
  });
});

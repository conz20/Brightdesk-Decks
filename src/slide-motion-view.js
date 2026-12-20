// Plays transitions, Morph and effects. The slide show and the previews in the editor use this.
(() => {
  'use strict';

  const EASE = 'cubic-bezier(.4, 0, .2, 1)';
  const isStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const groupsOf = stage => [...stage.querySelectorAll('.slide-shapes-layer > g')];

  // New slide, old slide, and which one lies on top.
  const MOVES = {
    fade: { top: [{ opacity: 0 }, { opacity: 1 }] },
    push: {
      top: [{ translate: '100% 0' }, { translate: '0 0' }],
      under: [{ translate: '0 0' }, { translate: '-100% 0' }]
    },
    wipe: {
      top: [{ clipPath: 'inset(0 0 0 100%)' }, { clipPath: 'inset(0)' }]
    },
    split: { top: [{ clipPath: 'inset(0 50%)' }, { clipPath: 'inset(0 0)' }] },
    cover: { top: [{ translate: '100% 0' }, { translate: '0 0' }] },
    uncover: {
      under: [{ translate: '0 0' }, { translate: '-100% 0' }],
      oldOnTop: true
    },
    zoom: {
      top: [
        { scale: 0.6, opacity: 0 },
        { scale: 1, opacity: 1 }
      ]
    }
  };

  const copyOf = stage => {
    const copy = stage.cloneNode(true);
    copy.removeAttribute('id');
    // The gradients of shapes are found by their name.
    copy.querySelectorAll('[id]:not(defs *)').forEach(item => item.removeAttribute('id'));
    copy.setAttribute('aria-hidden', 'true');
    copy.inert = true;
    return copy;
  };

  // Things that are on both slides move from their old place to their new one.
  function morph(stage, copy, before, after, seconds) {
    const running = [];
    const old = new Map(groupsOf(copy).map((group, index) => [before[index]?.key, { group, item: before[index] }]));
    const play = (element, frames) =>
      running.push(
        element.animate(frames, {
          duration: seconds * 1000,
          easing: EASE,
          fill: 'backwards'
        })
      );
    groupsOf(stage).forEach((group, index) => {
      const item = after[index];
      const match = item?.key === undefined ? null : old.get(item.key);
      if (!match || match.item.type !== item.type || item.type === 'connector') {
        play(group, [{ opacity: 0 }, { opacity: 1 }]);
        return;
      }
      match.group.remove();
      const placed = ({ x, y, width, height, rotation = 0 }) =>
        `translate(${x}px, ${y}px) translate(${width / 2}px, ${height / 2}px) rotate(${rotation}deg) scale(${width / item.width}, ${height / item.height}) translate(${-item.width / 2}px, ${-item.height / 2}px)`;
      group.style.transformOrigin = '0 0';
      play(group, [{ transform: placed(match.item) }, { transform: placed(item) }]);
      if (item.fill && match.item.fill && item.fill !== match.item.fill && !item.gradient && !match.item.gradient && !['text'].includes(item.type))
        play(group.querySelector('path'), [{ fill: match.item.fill }, { fill: item.fill }]);
    });
    for (const name of ['.slide-show-text', '.slide-title', '.slide-body']) {
      const was = [...copy.querySelectorAll(name)];
      stage.querySelectorAll(name).forEach((part, index) => {
        if (was[index]?.textContent === part.textContent && was[index]?.style.cssText === part.style.cssText) was[index].style.visibility = 'hidden';
        else play(part, [{ opacity: 0 }, { opacity: 1 }]);
      });
    }
    copy.style.background = 'none';
    copy.querySelector('.slide-master-layer')?.remove();
    play(copy, [{ opacity: 1 }, { opacity: 0 }]);
    return running;
  }

  // `draw` puts the new slide on the stage. Answers when everything has come to rest.
  async function change(stage, transition, draw, { before = [], after = [] } = {}) {
    stage.parentElement.querySelector(':scope > .slide-going')?.remove();
    if (!transition || isStill()) {
      draw();
      return;
    }
    // Into a small picture of a slide, or back out of it.
    const { place: spot, out } = transition;
    if (spot) {
      const [left, top, wide, high] = [spot.x / 12.8, spot.y / 7.2, spot.width / 1280, spot.height / 720];
      const small = `translate(${left}%, ${top}%) scale(${wide}, ${high})`;
      const large = `scale(${1 / wide}, ${1 / high}) translate(${-left}%, ${-top}%)`;
      const coming = out ? large : small;
      const going = out ? small : large;
      MOVES.spot = {
        top: [
          { transform: coming, transformOrigin: '0 0' },
          { transform: 'none', transformOrigin: '0 0' }
        ],
        under: [
          { transform: 'none', transformOrigin: '0 0' },
          { transform: going, transformOrigin: '0 0' }
        ],
        oldOnTop: out
      };
    }
    const copy = copyOf(stage);
    copy.classList.add('slide-going');
    const place = getComputedStyle(stage);
    Object.assign(copy.style, {
      position: 'absolute',
      left: `${stage.offsetLeft}px`,
      top: `${stage.offsetTop}px`,
      width: place.width,
      height: place.height,
      margin: 0
    });
    draw();
    const duration = transition.seconds * 1000;
    const running = [];
    if (transition.kind === 'morph') {
      stage.after(copy);
      running.push(...morph(stage, copy, before, after, transition.seconds));
    } else {
      const { top, under, oldOnTop } = MOVES[transition.kind];
      if (oldOnTop) stage.after(copy);
      else stage.before(copy);
      if (top) running.push(stage.animate(top, { duration, easing: EASE, fill: 'backwards' }));
      if (under) running.push(copy.animate(under, { duration, easing: EASE, fill: 'both' }));
    }
    await Promise.allSettled(running.map(item => item.finished));
    copy.remove();
  }

  const EFFECTS = {
    fade: [{ opacity: 0 }, { opacity: 1 }],
    wipe: [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0)' }],
    zoom: [
      { scale: 0, opacity: 0 },
      { scale: 1, opacity: 1 }
    ]
  };
  // The thing itself keeps its place, so effects work on everything inside it.
  function insideOf(group, item) {
    const found = group.querySelector(':scope > .slide-motion-inside');
    if (found) return found;
    const inside = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    inside.setAttribute('class', 'slide-motion-inside');
    inside.append(...group.childNodes);
    group.append(inside);
    const [x, y] = item.type === 'connector' ? [(item.startX + item.endX) / 2, (item.startY + item.endY) / 2] : [item.width / 2, item.height / 2];
    inside.style.transformOrigin = `${x}px ${y}px`;
    return inside;
  }
  const below = item => `0 ${760 - (item.y ?? Math.min(item.startY, item.endY))}px`;
  const finished = animation => animation.finished.catch(() => {});

  function enter(group, item) {
    if (isStill() || item.animate.kind === 'appear') return Promise.resolve();
    const inside = insideOf(group, item);
    inside.style.transformBox = item.animate.kind === 'wipe' ? 'fill-box' : '';
    const frames = item.animate.kind === 'fly' ? [{ translate: below(item) }, { translate: '0 0' }] : EFFECTS[item.animate.kind];
    return finished(inside.animate(frames, { duration: 500, easing: EASE, fill: 'backwards' }));
  }

  // Each of these starts and ends with the look the thing has at rest.
  const POINTS_OUT = {
    pulse: [[{ scale: 1.15, offset: 0.5 }], 500],
    spin: [[{ rotate: '0deg' }, { rotate: '360deg' }], 1000],
    grow: [[{ scale: 1, offset: 0 }], 700],
    teeter: [[0, 4, -4, 4, -4, 0].map(turn => ({ rotate: `${turn}deg` })), 800],
    dim: [[{ opacity: 1, offset: 0 }], 400]
  };
  const GOES = {
    fade: [{ opacity: 0, offset: 1 }],
    wipe: [{ clipPath: 'inset(0)' }, { clipPath: 'inset(0 0 0 100%)' }],
    zoom: [{ scale: 0, opacity: 0, offset: 1 }]
  };
  async function leave(group, item, { kind }) {
    const hide = () => (group.style.visibility = 'hidden');
    if (isStill() || kind === 'disappear') {
      hide();
      return;
    }
    group.style.visibility = '';
    const inside = insideOf(group, item);
    inside.style.transformBox = kind === 'wipe' ? 'fill-box' : '';
    const frames = kind === 'fly' ? [{ translate: below(item), offset: 1 }] : GOES[kind];
    const going = inside.animate(frames, { duration: 500, easing: EASE, fill: 'forwards' });
    try {
      await going.finished;
    } catch {
      return; // The show went on before it was gone.
    }
    hide();
    going.cancel();
  }
  function travel(group, act) {
    const points = window.BrightdeskSlideMotion.pathPoints(act).map(([x, y]) => ({ translate: `${x}px ${y}px` }));
    return finished(group.animate(points, { duration: 1500, easing: EASE }));
  }
  // Plays one effect of one thing. `what` is in, emphasis, path or exit.
  function play(group, item, what) {
    if (what === 'in') return enter(group, item);
    const act = item.acts[what];
    if (what === 'exit') return leave(group, item, act);
    if (isStill()) return Promise.resolve();
    if (what === 'path') return travel(group, act);
    const inside = insideOf(group, item);
    inside.style.transformBox = '';
    const [frames, duration] = POINTS_OUT[act.kind];
    return finished(inside.animate(frames, { duration, easing: EASE }));
  }
  // How a thing looks once the effects up to now are over.
  function rest(group, item, events) {
    const has = (what, kind) => events.find(event => event.what === what && (!kind || event.effect.kind === kind))?.effect;
    const inside = insideOf(group, item);
    for (const part of [group, inside]) part.getAnimations().forEach(animation => animation.cancel());
    const moved = has('path');
    group.style.translate = moved && moved.kind !== 'loop' ? `${moved.dx}px ${moved.dy}px` : '';
    inside.style.scale = has('emphasis', 'grow') ? '1.5' : '';
    inside.style.opacity = has('emphasis', 'dim') ? '0.5' : '';
  }
  // Shows the things of one step, with their effects when the show moves forward.
  function showStep(stage, slide, step, { play: isPlaying = false } = {}) {
    const motion = window.BrightdeskSlideMotion;
    const running = [];
    const events = motion.eventsOf(slide);
    groupsOf(stage).forEach((group, index) => {
      const item = slide.objects[index];
      const own = events.filter(event => event.item === item);
      if (!item) return;
      if (item.acts)
        rest(
          group,
          item,
          own.filter(event => event.step <= step)
        );
      group.style.visibility = motion.isShown(slide, item, step) ? '' : 'hidden';
      if (isPlaying) for (const event of own) if (event.step === step) running.push(play(group, item, event.what));
    });
    return Promise.allSettled(running);
  }

  window.BrightdeskSlideMotionView = Object.freeze({
    change,
    showStep,
    play,
    groupsOf
  });
})();

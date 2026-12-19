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
    copy.querySelectorAll('[id]').forEach(item => item.removeAttribute('id'));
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
      if (item.fill && match.item.fill && item.fill !== match.item.fill && !['text'].includes(item.type))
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
  // The thing itself keeps its place, so the effect moves everything inside it.
  function enter(group, item) {
    if (isStill() || item.animate.kind === 'appear') return Promise.resolve();
    const inside = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    inside.append(...group.childNodes);
    group.append(inside);
    const [x, y] = item.type === 'connector' ? [(item.startX + item.endX) / 2, (item.startY + item.endY) / 2] : [item.width / 2, item.height / 2];
    inside.style.transformOrigin = `${x}px ${y}px`;
    if (item.animate.kind === 'wipe') inside.style.transformBox = 'fill-box';
    const frames =
      item.animate.kind === 'fly'
        ? [
            {
              translate: `0 ${760 - (item.y ?? Math.min(item.startY, item.endY))}px`
            },
            { translate: '0 0' }
          ]
        : EFFECTS[item.animate.kind];
    return inside.animate(frames, { duration: 500, easing: EASE, fill: 'backwards' }).finished.catch(() => {});
  }
  // Shows the things of one step, with their effects when the show moves forward.
  function showStep(stage, slide, step, { play = false } = {}) {
    const motion = window.BrightdeskSlideMotion;
    const entering = [];
    groupsOf(stage).forEach((group, index) => {
      const item = slide.objects[index];
      if (!item) return;
      const isShown = motion.isShown(slide, item, step);
      const wasHidden = group.style.visibility === 'hidden';
      group.style.visibility = isShown ? '' : 'hidden';
      if (play && isShown && wasHidden) entering.push(enter(group, item));
    });
    return Promise.allSettled(entering);
  }

  window.BrightdeskSlideMotionView = Object.freeze({
    change,
    showStep,
    enter,
    groupsOf
  });
})();

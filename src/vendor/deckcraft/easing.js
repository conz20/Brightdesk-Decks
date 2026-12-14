'use strict';

/*
 * Adapted from DeckCraft's PowerPoint-style animation easing implementation.
 * Upstream: https://github.com/storytold/deckcraft
 * Source: crates/anim/src/easing.rs
 * Commit: 720c81d951b5e74f4c3d547334a27fc89d952405
 * Original copyright: Copyright (c) 2026 ArtCraft Team and the DeckCraft contributors
 * Licence: MIT; see LICENSE-MIT.txt in this directory.
 *
 * This module is a mathematical foundation only. It does not implement slide
 * transitions, an animation timeline, playback, or PowerPoint animation export.
 */

(function exposeDeckCraftEasing(root, factory) {
  const api = factory();

  if (typeof module === 'object' && module && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.BrightdeskDeckCraftEasing = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function createDeckCraftEasing() {
  function clamp(value, lower, upper, fallback) {
    if (typeof value !== 'number' || Number.isNaN(value)) return fallback;
    return Math.min(upper, Math.max(lower, value));
  }

  function bounceHops(progress) {
    const position = clamp(progress, 0, 1, 1);
    const hops = 3;
    const hop = Math.min(Math.floor(position * hops), hops - 1);
    const localProgress = position * hops - hop;
    const amplitude = Math.pow(0.5, hop);
    return amplitude * Math.sin(localProgress * Math.PI);
  }

  /**
   * Maps linear progress through acceleration, deceleration and optional bounce.
   *
   * Values follow the upstream DeckCraft function's numeric behaviour:
   * progress, acceleration, deceleration and bounce are clamped to their
   * documented ranges, and acceleration/deceleration are proportionally
   * normalised when their sum exceeds one.
   *
   * @param {number} progress Linear progress, normally from 0 to 1.
   * @param {number} acceleration Fraction of duration spent accelerating.
   * @param {number} deceleration Fraction of duration spent decelerating.
   * @param {number} bounce Fraction of duration reserved for the ending bounce.
   * @returns {number} Eased progress, bounded to -1 through 2.
   */
  function easePowerPointProgress(progress, acceleration = 0, deceleration = 0, bounce = 0) {
    const p = clamp(progress, 0, 1, 0);
    let a = clamp(acceleration, 0, 1, 0);
    let d = clamp(deceleration, 0, 1, 0);

    if (a + d > 1) {
      const total = a + d;
      a /= total;
      d /= total;
    }

    const velocity = 2 / (2 - a - d);
    let eased = a > 0 && p < a
      ? velocity * p * p / (2 * a)
      : d > 0 && p > 1 - d
        ? 1 - velocity * (1 - p) * (1 - p) / (2 * d)
        : velocity * a / 2 + velocity * (p - a);

    const b = clamp(bounce, 0, 1, 0);
    if (b > 0) {
      const hit = 1 - b;
      if (p < hit) {
        const normalized = hit > 0 ? p / hit : 1;
        eased = normalized * normalized;
      } else {
        eased = 1 - bounceHops((p - hit) / b) * 0.25;
      }
    }

    return clamp(eased, -1, 2, 0);
  }

  return Object.freeze({ easePowerPointProgress });
});

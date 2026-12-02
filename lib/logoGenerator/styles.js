// @ts-check
// Un style = une composition (silhouette, emblème, lettres). Chaque fonction reçoit ses choix déjà tirés.
import { badgeBase, defs, emblem, finish, letters, pattern } from "./svg.js";

/** @typedef {import("./svg.js").Ctx} Ctx */
/** @typedef {{ badge: string, emblem: string, pattern: string, letters: string }} Choices */
/** @typedef {(ctx: Ctx, c: Choices) => string} StyleRenderer */

/** Taille de police selon le nombre de lettres, pour une largeur utile donnée. */
const fontFor = (/** @type {string} */ text, /** @type {number[]} */ sizes) => sizes[Math.min(text.length, sizes.length) - 1] ?? sizes[0];

/** @type {Readonly<Record<string, StyleRenderer>>} */
export const STYLES = Object.freeze({
  // Écusson + emblème en haut + bandeau avec le sigle, façon club.
  crest: (ctx, c) => {
    const p = ctx.palette;
    const banner = "M4 74 L116 74 L109 85 L116 96 L4 96 L11 85 Z";
    const label = c.letters
      ? `<path d="${banner}" fill="none" stroke="${p.glow}" stroke-width="4" opacity=".6" filter="${ctx.url("blur")}"/>` +
        `<path d="${banner}" fill="${ctx.url("rim")}" stroke="${p.ink}" stroke-width="1.6" stroke-linejoin="round"/>` +
        `<path d="M14 78 L106 78 L102 85 L106 92 L14 92 L18 85 Z" fill="${p.bodyDark}"/>` +
        letters(ctx, c.letters, 60, 85.5, fontFor(c.letters, [15, 15, 14]))
      : "";
    return defs(ctx, c.badge) + badgeBase(ctx, c.badge) + pattern(ctx, c.pattern) + finish(ctx, c.badge) +
      emblem(ctx, c.emblem, 60, c.letters ? 44 : 58, c.letters ? 50 : 64) + label;
  },
  // Grosses lettres en relief sur la silhouette.
  monogram: (ctx, c) =>
    defs(ctx, c.badge) + badgeBase(ctx, c.badge) + pattern(ctx, c.pattern) + finish(ctx, c.badge) +
    letters(ctx, c.letters, 60, 62, fontFor(c.letters, [62, 46, 33])),
  // Tête de mascotte qui remplit le logo.
  mascot: (ctx, c) =>
    defs(ctx, c.badge) + badgeBase(ctx, c.badge) + pattern(ctx, c.pattern) + finish(ctx, c.badge) + emblem(ctx, c.emblem, 60, 61, 70),
  // Symbole seul (éclair, couronne, ailes…) sur un fond à motif.
  emblem: (ctx, c) =>
    defs(ctx, c.badge) + badgeBase(ctx, c.badge) + pattern(ctx, c.pattern) + finish(ctx, c.badge) + emblem(ctx, c.emblem, 60, 60, 66),
});

export const STYLE_NAMES = Object.freeze(Object.keys(STYLES));

/** Parts de chaque style quand il n'est pas imposé. */
export const DEFAULT_STYLE_WEIGHTS = Object.freeze({ crest: 30, mascot: 25, monogram: 25, emblem: 20 });

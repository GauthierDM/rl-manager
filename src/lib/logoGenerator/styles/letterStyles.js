// @ts-check
// Styles à base d'une ou deux lettres (sigle du club).
import { randInt } from "../random.js";
import { cutMask, stroke, textLayout } from "../svg.js";
import { drawText, frame, keepMask, monogramLetters, n, pairLayout, textCut } from "./shared.js";

/** @typedef {import("./shared.js").StyleRenderer} StyleRenderer */

/** Deux lettres garanties (« K » → « KA » à partir du mot). */
const two = (/** @type {import("./shared.js").Choices} */ c) => (c.letters.length >= 2 ? c.letters : `${c.word}${c.word}`.replace(/(?<=.)I/g, "").slice(0, 2));

/** @type {Readonly<Record<string, StyleRenderer>>} */
export const LETTER_STYLES = Object.freeze({
  // Une grosse lettre taillée, ou deux lettres dont la seconde en accent.
  monogram: (ctx, c) => monogramLetters(ctx, c.letters, 92),

  // Le sigle dans un cadre ouvert (blason, losange, hexagone…).
  framed: (ctx, c) => frame(ctx, c.badge, ctx.palette.accent) + monogramLetters(ctx, c.letters, 56),

  // Lettres évidées : seul le contour reste, la seconde lettre en accent.
  outline: (ctx, c) => {
    const p = ctx.palette;
    const t = textLayout(c.letters, { cx: 60, cy: 60, maxWidth: 96, maxHeight: 92, weight: 2.8, gap: 1.4 });
    const mask = cutMask(ctx, "outline-cut", `<g transform="${t.transform}"><path d="${t.d}" fill="none" stroke="#000" stroke-width="${n(t.strokeWidth * 0.42)}" stroke-linejoin="miter" stroke-linecap="square"/></g>`);
    // Un trait plein d'accent glissé dans le creux une fois sur deux
    const core = c.rng() < 0.5 && p.accent !== p.main ? drawText({ ...t, strokeWidth: t.strokeWidth * 0.18 }, p.accent) : "";
    return `<g${mask}>${drawText(t, p.main)}</g>${core}`;
  },

  // Lettres tranchées en diagonale : moitié haute en couleur principale, moitié basse en accent.
  split: (ctx, c) => {
    const p = ctx.palette;
    const t = textLayout(c.letters, { cx: 60, cy: 60, maxWidth: 96, maxHeight: 96, weight: 2.3 });
    const a = randInt(c.rng, 46, 70);
    const b = 120 - a;
    const top = keepMask(ctx, "split-top", `<path d="M0 0 H120 V${b - 4} L0 ${a - 4} Z" fill="#fff"/>`);
    const bottom = keepMask(ctx, "split-bottom", `<path d="M0 ${a + 3} L120 ${b + 3} V120 H0 Z" fill="#fff"/>`);
    return drawText(t, p.main, top) + drawText(t, p.accent, bottom);
  },

  // Lettre doublée d'une ombre décalée en accent, détachée par un liseré vide.
  shadow: (ctx, c) => {
    const p = ctx.palette;
    const t = textLayout(c.letters, { cx: 56, cy: 56, maxWidth: 88, maxHeight: 88, weight: 2.2 });
    const dx = t.unit * 1.1;
    const back = { ...t, transform: `translate(${n(dx)} ${n(dx)}) ${t.transform}` };
    const mask = cutMask(ctx, "shadow-cut", textCut(t, t.unit * 1.2));
    return `<g${mask}>${drawText(back, p.accent === p.main ? p.main : p.accent)}</g>${drawText(t, p.main)}`;
  },

  // Lettres lancées : traits de vitesse en accent qui partent vers la gauche.
  speed: (ctx, c) => {
    const p = ctx.palette;
    const t = textLayout(c.letters, { cx: 72, cy: 60, maxWidth: 70, maxHeight: 76, weight: 2.2 });
    const left = 72 - t.width / 2 - t.strokeWidth;
    const h = t.strokeWidth * 0.8;
    const lines = [0.18, 0.5, 0.82].map((k, i) => {
      const y = 60 - t.height / 2 + t.height * k - h / 2;
      const len = [34, 50, 26][i] ?? 30;
      return `<path d="M${n(left - len)} ${n(y)} H${n(left - 3)} V${n(y + h)} H${n(left - len + 6)} Z"/>`;
    });
    return `<g fill="${p.accent}" transform="${t.transform}">${lines.join("")}</g>${drawText(t, p.main)}`;
  },

  // Deux lettres séparées par une barre oblique d'accent (« K/C »).
  slash: (ctx, c) => {
    const p = ctx.palette;
    const { t, left, right, splitX } = pairLayout(two(c), { cx: 60, cy: 60, maxWidth: 104, maxHeight: 70 }, 3.6);
    const w = t.unit * 1.3;
    const top = 60 - t.height / 2 - t.unit * 1.5;
    const bottom = 60 + t.height / 2 + t.unit * 1.5;
    const barD = `M${n(splitX - w / 2)} ${n(bottom)} L${n(splitX + w / 2)} ${n(bottom)} L${n(splitX + w / 2 + t.unit * 2)} ${n(top)} L${n(splitX - w / 2 + t.unit * 2)} ${n(top)} Z`;
    // Les lettres s'effacent autour de la barre : elle reste lisible même en monochrome
    const mask = cutMask(ctx, "slash-cut", `<g transform="${t.transform}"><path d="${barD}" fill="#000" stroke="#000" stroke-width="${n(t.unit * 1.6)}"/></g>`);
    return `<g${mask}><g transform="${t.transform}">${stroke(left, p.main, t.strokeWidth)}${stroke(right, p.main, t.strokeWidth)}</g></g><g transform="${t.transform}"><path d="${barD}" fill="${p.accent}"/></g>`;
  },

  // Sigle qui déborde d'un anneau d'accent ouvert ; l'anneau s'efface autour des lettres.
  ring: (ctx, c) => {
    const p = ctx.palette;
    const t = textLayout(c.letters, { cx: 60, cy: 60, maxWidth: 96, maxHeight: 74, weight: 2.3 });
    const mask = cutMask(ctx, "ring-cut", textCut(t, t.unit * 2.2) + `<path d="M8 96 L30 74 M112 24 L90 46" stroke="#000" stroke-width="10"/>`);
    return `<g${mask}><circle cx="60" cy="60" r="46" fill="none" stroke="${p.accent}" stroke-width="6"/></g>${drawText(t, p.main)}`;
  },

  // Sigle entre deux crochets d'angle, façon viseur.
  bracket: (ctx, c) => {
    const p = ctx.palette;
    const t = textLayout(c.letters, { cx: 60, cy: 60, maxWidth: 62, maxHeight: 62, weight: 2.2 });
    const s = 6, k = 18, m = 12;
    const corners = `M${m} ${m + k} V${m} H${m + k} M${120 - m - k} ${120 - m} H${120 - m} V${120 - m - k}`;
    const extra = c.rng() < 0.5 ? ` M${120 - m - k} ${m} H${120 - m} V${m + k} M${m} ${120 - m - k} V${120 - m} H${m + k}` : "";
    return stroke(corners + extra, p.accent, s) + drawText(t, p.main);
  },
});

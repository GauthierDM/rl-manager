// @ts-check
// Styles à base du nom court (logotypes).
import { GLYPH_HEIGHT, glyphWidth, textStrokes } from "../shapes/glyphs.js";
import { cutMask, stroke, textLayout } from "../svg.js";
import { drawText, flatEmblem, markShape, n } from "./shared.js";

/** @typedef {import("./shared.js").StyleRenderer} StyleRenderer */

/** Trait d'accent en parallélogramme sous un texte. */
function underline(/** @type {ReturnType<typeof textLayout> & { cxLeft: number }} */ t, /** @type {number} */ cy, /** @type {string} */ color, share = 0.45) {
  const y = cy + t.height / 2 + t.strokeWidth + 3;
  return `<path d="M${n(t.cxLeft)} ${n(y)} h${n(t.width * share)} l-3 ${n(t.unit * 1.2)} h${n(-t.width * share)} Z" fill="${color}" transform="${t.transform}"/>`;
}

/** Ajoute le bord gauche du texte à la mise en page. */
const withLeft = (/** @type {ReturnType<typeof textLayout>} */ t, /** @type {number} */ cx) => ({ ...t, cxLeft: cx - t.width / 2 });

/** @type {Readonly<Record<string, StyleRenderer>>} */
export const WORD_STYLES = Object.freeze({
  // Le nom court en capitales taillées, parfois tranché d'une diagonale, souligné d'un trait d'accent.
  wordmark: (ctx, c) => {
    const p = ctx.palette;
    const t = withLeft(textLayout(c.word, { cx: 60, cy: 56, maxWidth: 108, maxHeight: 50, gap: 1.9, weight: 1.6 }), 60);
    const mask = c.rng() < 0.5 ? cutMask(ctx, "word-cut", `<path d="M${n(60 - t.height * 0.9)} ${n(56 + t.height)} L${n(60 + t.height * 0.9)} ${n(56 - t.height)}" stroke="#000" stroke-width="${n(t.unit * 0.55)}"/>`) : "";
    return drawText(t, p.main, mask) + underline(t, 56, p.accent);
  },

  // Nom court en gros, petit mot (ESPORTS, GAMING…) espacé dessous, encadré de deux barres d'accent.
  stacked: (ctx, c) => {
    const p = ctx.palette;
    const t = textLayout(c.word, { cx: 60, cy: 50, maxWidth: 106, maxHeight: 44, gap: 1.8, weight: 1.7 });
    const tagY = 50 + t.height / 2 + 13;
    const tag = textLayout(c.tag, { cx: 60, cy: tagY, maxWidth: Math.min(70, t.width * 0.7), maxHeight: 9, gap: 3, weight: 1.5 });
    const barW = (t.width - tag.width) / 2 - 6;
    const bars = barW > 4
      ? `<path d="M${n(60 - t.width / 2)} ${n(tagY - 1.5)} h${n(barW)} v3 h${n(-barW)} Z M${n(60 + t.width / 2 - barW)} ${n(tagY - 1.5)} h${n(barW)} v3 h${n(-barW)} Z" fill="${p.accent}" transform="${tag.transform}"/>`
      : "";
    return drawText(t, p.main) + drawText(tag, p.accent === p.main ? p.main : p.accent) + bars;
  },

  // Première lettre évidée dans un bloc d'accent, suite du nom à côté.
  boxed: (ctx, c) => {
    const p = ctx.palette;
    const word = c.word.length >= 2 ? c.word : `${c.word}${c.tag}`.slice(0, 4);
    const first = word[0] ?? "";
    const rest = word.slice(1);
    const gap = 1.8, weight = 1.8, boxU = 12, spaceU = 2;
    const restU = textStrokes(rest, 0, 0, 1, gap).width;
    const totalU = boxU + spaceU + restU + weight;
    const u = Math.min(108 / totalU, 44 / boxU);
    const x0 = 60 - (totalU * u) / 2;
    const boxH = boxU * u;
    const tr = `translate(60 60) skewX(-12) translate(-60 -60)`;
    const fx = x0 + ((boxU - glyphWidth(first)) * u) / 2;
    const fy = 60 - (GLYPH_HEIGHT * u) / 2;
    const cutD = textStrokes(first, fx, fy, u, gap).d;
    const mask = cutMask(ctx, "boxed-cut", `<g transform="${tr}"><path d="${cutD}" fill="none" stroke="#000" stroke-width="${n(u * weight)}" stroke-linejoin="miter" stroke-linecap="square"/></g>`);
    const box = `<g${mask}><rect x="${n(x0)}" y="${n(60 - boxH / 2)}" width="${n(boxH)}" height="${n(boxH)}" fill="${p.accent === p.main ? p.main : p.accent}" transform="${tr}"/></g>`;
    const restD = textStrokes(rest, x0 + (boxU + spaceU + weight / 2) * u, fy, u, gap).d;
    return box + `<g transform="${tr}">${stroke(restD, p.main, u * weight)}</g>`;
  },

  // Nom évidé dans une bannière penchée pleine, avec une encoche d'accent.
  banner: (ctx, c) => {
    const p = ctx.palette;
    const t = textLayout(c.word, { cx: 60, cy: 60, maxWidth: 88, maxHeight: 26, gap: 1.8, weight: 1.7 });
    const h = t.height + t.unit * 7;
    const w = Math.max(t.width + t.unit * 10, 70);
    const mask = cutMask(ctx, "banner-cut", `<g transform="${t.transform}"><path d="${t.d}" fill="none" stroke="#000" stroke-width="${n(t.strokeWidth)}" stroke-linejoin="miter" stroke-linecap="square"/></g>`);
    const x = 60 - w / 2, y = 60 - h / 2;
    const plate = `<g${mask}><path d="M${n(x + 8)} ${n(y)} H${n(x + w)} L${n(x + w - 8)} ${n(y + h)} H${n(x)} Z" fill="${p.main}"/></g>`;
    const accent = p.accent === p.main ? "" : `<path d="M${n(x + w + 3)} ${n(y)} h8 l-${n(8)} ${n(h)} h-8 Z" fill="${p.accent}"/>`;
    return plate + accent;
  },

  // Marque à gauche, nom à droite (logo horizontal).
  lockup: (ctx, c) => {
    const p = ctx.palette;
    const t = withLeft(textLayout(c.word, { cx: 80, cy: 60, maxWidth: 66, maxHeight: 30, gap: 1.8, weight: 1.7 }), 80);
    return markShape(ctx, c, 46, 26, 60) + drawText(t, p.main) + underline(t, 60, p.accent, 0.6);
  },

  // Marque au-dessus, nom dessous.
  crowned: (ctx, c) => {
    const p = ctx.palette;
    const t = textLayout(c.word, { cx: 60, cy: 96, maxWidth: 100, maxHeight: 20, gap: 1.8, weight: 1.7 });
    return markShape(ctx, c, 66, 60, 42) + drawText(t, p.main);
  },

  // Emblème au-dessus, nom dessous (« Storm Riders » : éclair + STORM).
  emblemword: (ctx, c) => {
    const p = ctx.palette;
    const t = textLayout(c.word, { cx: 60, cy: 98, maxWidth: 100, maxHeight: 18, gap: 1.8, weight: 1.7 });
    return flatEmblem(ctx, c.emblem, 70, 44) + drawText(t, p.accent === p.main ? p.main : p.accent);
  },
});

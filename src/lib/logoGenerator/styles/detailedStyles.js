// @ts-check
// Styles détaillés : lettrages à étages, mascotte ombrée à double contour, écusson rond, mascotte + nom.
import { mixHex } from "../color.js";
import { arcText, graffiti, metal, plainText } from "../shapes/lettering.js";
import { MASCOTS } from "../shapes/mascots.js";
import { flatEmblem, n } from "./shared.js";

/** @typedef {import("./shared.js").StyleRenderer} StyleRenderer */
/** @typedef {import("./shared.js").Choices} Choices */
/** @typedef {import("../color.js").Palette} Palette */

const WHITE = "#ffffff";
const GREY = "#66738c";

/** Couleur d'ombre du lettrage : l'accent sous des lettres blanches, sinon la couleur principale assombrie. */
const shadeOf = (/** @type {Palette} */ p) => (p.main === WHITE ? (p.accent === WHITE ? GREY : p.accent) : mixHex(p.main, p.ink, 0.5));
/** Halo du lettrage métal, toujours distinct des lettres. */
const haloOf = (/** @type {Palette} */ p) => (p.main === WHITE ? shadeOf(p) : p.accent !== p.main ? p.accent : WHITE);

const poly = (/** @type {string} */ pts) => `M${pts.replace(/(\S+ \S+) /g, "$1L")}Z`;

/** Tête de mascotte centrée en (60, cy), haute de `size`. */
export function mascotHead(/** @type {Palette} */ p, /** @type {string} */ name, /** @type {number} */ cy, /** @type {number} */ size) {
  const m = MASCOTS[name];
  /** @type {Record<import("../shapes/mascots.js").Tone, string>} */
  const tones = {
    m: p.main, s: mixHex(p.main, p.ink, 0.42), l: mixHex(p.main, WHITE, 0.72), a: p.accent, k: p.ink, w: WHITE,
    b: "#f1ead8", d: "#c3b798", h: "#c9d2de", g: "#8794a6", p: "#e8b48a",
  };
  const pairs = m.outline.match(/\S+ \S+/g) ?? [];
  const outline = `M${pairs.join("L")}L${pairs.map((xy) => `-${xy}`).reverse().join("L")}Z`;
  const half = m.layers.map(([tone, pts]) => `<path d="${poly(pts)}" fill="${tones[tone]}" stroke="${tones[tone]}" stroke-width=".3"/>`).join("");
  const cross = "M-46 62L46 98M46 62L-46 98";
  const bones = m.bones ? `<g fill="none" stroke-linecap="round"><path d="${cross}" stroke="${WHITE}" stroke-width="17"/><path d="${cross}" stroke="${p.ink}" stroke-width="13"/><path d="${cross}" stroke="${tones.b}" stroke-width="8"/></g>` : "";
  return `<g transform="translate(60 ${n(cy - size / 2)}) scale(${(size / 100).toFixed(4)})" stroke-linejoin="round">${bones}<path d="${outline}" fill="${WHITE}" stroke="${WHITE}" stroke-width="9"/><path d="${outline}" fill="${tones[m.base ?? "m"]}" stroke="${p.ink}" stroke-width="5"/>${half}<g transform="scale(-1 1)">${half}</g></g>`;
}

/** Ruban plié avec le nom complet. */
function ribbon(/** @type {Palette} */ p, /** @type {string} */ text, /** @type {number} */ y) {
  const color = p.accent === WHITE ? mixHex(p.main, p.ink, 0.25) : mixHex(p.accent, p.ink, 0.12);
  const fold = mixHex(color, p.ink, 0.45);
  return (
    `<path d="M4 ${y + 4}L22 ${y + 4}L22 ${y + 20}L4 ${y + 20}L10 ${y + 12}ZM116 ${y + 4}L98 ${y + 4}L98 ${y + 20}L116 ${y + 20}L110 ${y + 12}Z" fill="${fold}" stroke="${WHITE}" stroke-width="1.6"/>` +
    `<path d="M14 ${y}H106V${y + 17}H14Z" fill="${color}" stroke="${WHITE}" stroke-width="2"/>` +
    plainText(text, { cx: 60, cy: y + 8.5, w: 84, h: 11 }, readableOn(color))
  );
}

/** Blanc ou encre, selon la clarté du fond. */
function readableOn(/** @type {string} */ hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 165 ? "#0b0e14" : WHITE;
}

const star = (/** @type {number} */ x, /** @type {string} */ color) =>
  `<path d="M${Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 1.7 : 4;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    return `${n(x + r * Math.cos(a))} ${n(68 + r * Math.sin(a))}`;
  }).join("L")}Z" fill="${color}"/>`;

/** Pièce centrale : la mascotte, ou le symbole évoqué par le nom. */
const centre = (/** @type {import("./shared.js").Ctx} */ ctx, /** @type {Choices} */ c, /** @type {number} */ size) =>
  c.symbolCentre ? flatEmblem(ctx, c.emblem, size) : mascotHead(ctx.palette, c.mascot, 60, size);

/** @type {Readonly<Record<string, StyleRenderer>>} */
export const DETAILED_STYLES = Object.freeze({
  // Lettres rondes à étages.
  graffiti: (ctx, c) => graffiti(c.tagLetters, c.seed, { cx: 59, cy: 59, w: 118, h: 96 }, ctx.palette.main, shadeOf(ctx.palette)),
  // Lames et épines.
  metal: (ctx, c) => metal(c.tagLetters, c.seed, { cx: 60, cy: 60, w: 119, h: 100 }, ctx.palette.main, haloOf(ctx.palette)),
  // Mascotte détaillée seule.
  beast: (ctx, c) => mascotHead(ctx.palette, c.mascot, 60, MASCOTS[c.mascot].bones ? 104 : 108),
  // Écusson rond : le nom fait le tour.
  patch: (ctx, c) => {
    const p = ctx.palette;
    const ring = mixHex(p.main === WHITE && p.accent !== WHITE ? p.accent : p.main === WHITE ? GREY : p.main, p.ink, 0.28);
    const field = c.symbolCentre ? mixHex(ring, p.ink, 0.6) : p.accent === p.main || p.accent === WHITE ? "#dfe6f2" : mixHex(p.accent, WHITE, 0.25);
    const text = readableOn(ring);
    const rays = Array.from({ length: 12 }, (_, i) => `M60 60L${n(60 + 34 * Math.cos((i * Math.PI) / 6))} ${n(60 + 34 * Math.sin((i * Math.PI) / 6))}`).join("");
    return (
      `<circle cx="60" cy="60" r="58" fill="${WHITE}"/><circle cx="60" cy="60" r="56" fill="${p.ink}"/><circle cx="60" cy="60" r="53" fill="${ring}"/>` +
      `<circle cx="60" cy="60" r="36.5" fill="${p.ink}"/><circle cx="60" cy="60" r="34.5" fill="${field}"/><path d="${rays}" stroke="${mixHex(field, p.ink, 0.22)}" stroke-width="4"/>` +
      arcText(c.arcTop, { radius: 45, unit: 1.12, spread: 2.5 }, text) + arcText(c.arcBottom, { radius: 45, unit: 0.8, spread: 1.2, bottom: true }, text) +
      star(16.5, text) + star(103.5, text) + centre(ctx, c, c.symbolCentre ? 48 : 62)
    );
  },
  // Mascotte au-dessus du nom, en graffiti, en métal ou sur un ruban.
  combo: (ctx, c) => {
    const p = ctx.palette;
    if (c.lettering === "ribbon") return mascotHead(p, c.mascot, 44, 80) + ribbon(p, c.fullName, 90);
    const box = { cx: 60, cy: 94, w: 118, h: 48 };
    const name = c.lettering === "metal" ? metal(c.comboWord, c.seed, box, WHITE, mixHex(p.main === WHITE ? p.accent : p.main, p.ink, 0.15)) : graffiti(c.comboWord, c.seed, box, p.accent === p.main ? WHITE : p.accent, mixHex(p.main, p.ink, 0.5));
    return mascotHead(p, c.mascot, 43, 74) + name;
  },
});

export const LETTERINGS = Object.freeze(["graffiti", "metal", "ribbon"]);

/** Styles qui montrent une mascotte détaillée. */
export const MASCOT_STYLES = Object.freeze(["beast", "patch", "combo"]);

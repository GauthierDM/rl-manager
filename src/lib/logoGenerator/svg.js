// @ts-check
// Briques SVG des logos plats : aplats, traits épais, découpes par masque (transparentes, sans filtre ni dégradé).
import { textStrokes, GLYPH_HEIGHT } from "./shapes/glyphs.js";

/** @typedef {import("./color.js").Palette} Palette */

/**
 * @typedef {object} Ctx
 * @property {Palette} palette
 * @property {(name: string) => string} id   id unique dans le SVG
 * @property {string[]} defs                 éléments à poser dans <defs>
 */

/** @returns {Ctx} */
export function createCtx(/** @type {string} */ prefix, /** @type {Palette} */ palette) {
  return { palette, id: (name) => `${prefix}-${name}`, defs: [] };
}

/**
 * Masque de découpe : tout est visible sauf `cuts` (formes et traits dessinés en noir).
 * @returns {string} attribut mask="url(#…)"
 */
export function cutMask(/** @type {Ctx} */ ctx, /** @type {string} */ name, /** @type {string} */ cuts) {
  const id = ctx.id(name);
  ctx.defs.push(`<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="120" height="120"><rect width="120" height="120" fill="#fff"/>${cuts}</mask>`);
  return ` mask="url(#${id})"`;
}

/** Bloc <defs> (vide si aucun masque). */
export const defsBlock = (/** @type {Ctx} */ ctx) => (ctx.defs.length ? `<defs>${ctx.defs.join("")}</defs>` : "");

/** Aplat d'un chemin. */
export const fill = (/** @type {string} */ d, /** @type {string} */ color, mask = "", extra = "") =>
  `<path d="${d}" fill="${color}" fill-rule="evenodd"${mask}${extra}/>`;

/** Trait épais à angles vifs. */
export const stroke = (/** @type {string} */ d, /** @type {string} */ color, /** @type {number} */ width, mask = "") =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width.toFixed(2)}" stroke-linejoin="miter" stroke-miterlimit="4" stroke-linecap="square"${mask}/>`;

/** Groupe transformé : boîte 100 × 100 posée dans un carré de `size` centré en (cx, cy). */
export const placed = (/** @type {string} */ inner, /** @type {number} */ cx, /** @type {number} */ cy, /** @type {number} */ size, mask = "") =>
  `<g${mask}><g transform="translate(${(cx - size / 2).toFixed(2)} ${(cy - size / 2).toFixed(2)}) scale(${(size / 100).toFixed(4)})">${inner}</g></g>`;

/**
 * Texte anguleux centré en (cx, cy), penché comme un logo de sport.
 * @param {string} text
 * @param {{ cx: number, cy: number, maxWidth: number, maxHeight: number, gap?: number, slant?: number, weight?: number }} box
 * @returns {{ d: string, unit: number, strokeWidth: number, transform: string, width: number, height: number }}
 */
export function textLayout(text, box) {
  const gap = box.gap ?? 1.6;
  const probe = textStrokes(text, 0, 0, 1, gap);
  // Le trait déborde d'une demi-épaisseur de chaque côté : on le compte dans la place disponible
  const weight = box.weight ?? 2.1;
  const unit = Math.min(box.maxWidth / (probe.width + weight), box.maxHeight / (GLYPH_HEIGHT + weight));
  const width = probe.width * unit;
  const height = GLYPH_HEIGHT * unit;
  const { d } = textStrokes(text, box.cx - width / 2, box.cy - height / 2, unit, gap);
  const slant = box.slant ?? -12;
  return { d, unit, strokeWidth: unit * weight, transform: `translate(${box.cx} ${box.cy}) skewX(${slant}) translate(${-box.cx} ${-box.cy})`, width, height };
}

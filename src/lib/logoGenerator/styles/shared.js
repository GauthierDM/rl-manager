// @ts-check
// Briques communes aux styles : choix passés au rendu, lettres posées, cadres, emblèmes en aplat.
import { BADGES } from "../shapes/badges.js";
import { EMBLEMS } from "../shapes/emblems.js";
import { glyphWidth, textStrokes } from "../shapes/glyphs.js";
import { MARKS } from "../shapes/marks.js";
import { seededRng } from "../random.js";
import { cutMask, fill, placed, stroke, textLayout } from "../svg.js";

/** @typedef {import("../svg.js").Ctx} Ctx */
/** @typedef {import("../random.js").Rng} Rng */
/**
 * @typedef {object} Choices
 * @property {string} badge    silhouette du cadre
 * @property {string} emblem   emblème (symbole ou mascotte)
 * @property {string} mark     marque abstraite
 * @property {string} letters  lettres du monogramme (1 ou 2)
 * @property {string} word     mot court du logotype (2 à 8 caractères)
 * @property {string} tag      petit mot sous le logotype (ESPORTS, GAMING, CLUB…)
 * @property {string} mascot      mascotte détaillée
 * @property {string} tagLetters  2 à 5 lettres des lettrages
 * @property {string} comboWord   mot sous la mascotte (2 à 6 caractères)
 * @property {string} fullName    nom complet du ruban
 * @property {string} arcTop      haut de l'écusson
 * @property {string} arcBottom   bas de l'écusson
 * @property {string} lettering   lettrage du style combo (graffiti, metal, ribbon)
 * @property {boolean} symbolCentre écusson : un symbole au centre plutôt que la mascotte
 * @property {string} seed     graine des paramètres des marques
 * @property {Rng} rng         tirages propres au style (proportions, variantes)
 */
/** @typedef {(ctx: Ctx, c: Choices) => string} StyleRenderer */

export const n = (/** @type {number} */ v) => v.toFixed(2);

/** Texte en traits dans un groupe penché. */
export const drawText = (/** @type {ReturnType<typeof textLayout>} */ t, /** @type {string} */ color, mask = "") =>
  `<g transform="${t.transform}"${mask}>${stroke(t.d, color, t.strokeWidth)}</g>`;

/** Découpe épaisse autour d'un texte (pour le détacher de ce qu'il chevauche). */
export const textCut = (/** @type {ReturnType<typeof textLayout>} */ t, /** @type {number} */ extra) =>
  `<g transform="${t.transform}"><path d="${t.d}" fill="none" stroke="#000" stroke-width="${n(t.strokeWidth + extra)}" stroke-linejoin="miter" stroke-linecap="square"/></g>`;

/** Silhouette de cadre réduite autour du centre. */
export const scaled = (/** @type {string} */ d, /** @type {number} */ k) => `<path d="${d}" transform="translate(60 60) scale(${k}) translate(-60 -60)"`;

/** Cadre ouvert (contour épais coupé de deux entailles). */
export function frame(/** @type {Ctx} */ ctx, /** @type {string} */ badge, /** @type {string} */ color) {
  const mask = cutMask(ctx, "frame-cut", `<path d="M-4 78 L30 112 M90 8 L124 42" stroke="#000" stroke-width="9"/>`);
  return `<g${mask}>${scaled(BADGES[badge], 0.96)} fill="none" stroke="${color}" stroke-width="6" stroke-linejoin="miter"/></g>`;
}

/** Deux lettres côte à côte : positions et chemins de chacune. */
export function pairLayout(/** @type {string} */ letters, /** @type {{ cx: number, cy: number, maxWidth: number, maxHeight: number }} */ box, gap = 1.1, drop = 0) {
  const [a = "", b = ""] = [...letters];
  const t = textLayout(`${a}${b}`, { ...box, gap });
  const x0 = box.cx - t.width / 2;
  const y0 = box.cy - t.height / 2 - (drop * t.unit) / 2;
  const left = textStrokes(a, x0, y0, t.unit, gap).d;
  const right = textStrokes(b, x0 + (glyphWidth(a) + gap) * t.unit, y0 + drop * t.unit, t.unit, gap).d;
  return { t, left, right, x0, y0, splitX: x0 + (glyphWidth(a) + gap / 2) * t.unit };
}

/** Une lettre en grand, ou deux lettres dont la seconde en accent décalée vers le bas. */
export function monogramLetters(/** @type {Ctx} */ ctx, /** @type {string} */ letters, /** @type {number} */ size, cy = 60) {
  const p = ctx.palette;
  const box = { cx: 60, cy, maxWidth: size, maxHeight: size * 1.05 };
  if (letters.length < 2) return drawText(textLayout(letters, box), p.main);
  const { t, left, right } = pairLayout(letters, { ...box, maxHeight: box.maxHeight * 0.86 }, 1.1, 1.2);
  return `<g transform="${t.transform}">${stroke(left, p.main, t.strokeWidth)}${stroke(right, p.accent, t.strokeWidth)}</g>`;
}

/** Emblème en aplat : détails sombres évidés, détails clairs en accent. */
export function flatEmblem(/** @type {Ctx} */ ctx, /** @type {string} */ name, size = 108, cy = 60) {
  const p = ctx.palette;
  const e = EMBLEMS[name];
  const light = (e.details ?? []).filter((x) => x.tone !== "dark").map((x) => x.d).join(" ");
  const dark = (e.details ?? []).filter((x) => x.tone === "dark").map((x) => x.d).join(" ");
  const k = size / 100;
  // Les détails sombres sont dans la boîte de l'emblème : la découpe reprend son placement
  const cut = dark ? `<g transform="translate(${n(60 - size / 2)} ${n(cy - size / 2)}) scale(${k.toFixed(4)})"><path d="${dark}" fill="#000"/></g>` : "";
  const mask = cut ? cutMask(ctx, "emblem-cut", cut) : "";
  return placed(fill(e.d, p.main) + (light && p.accent !== p.main ? fill(light, p.accent) : ""), 60, cy, size, mask);
}

/** Marque abstraite posée dans un carré de `size` centré en (cx, cy). */
export function markShape(/** @type {Ctx} */ ctx, /** @type {Choices} */ c, /** @type {number} */ size, cx = 60, cy = 60) {
  const p = ctx.palette;
  const shape = MARKS[c.mark](seededRng(`${c.seed}:mark`));
  const at = `translate(${n(cx - size / 2)} ${n(cy - size / 2)}) scale(${(size / 100).toFixed(4)})`;
  const mask = shape.cut ? cutMask(ctx, "mark-cut", `<g transform="${at}"><path d="${shape.cut}" stroke="#000" stroke-width="6" fill="none"/></g>`) : "";
  return placed(fill(shape.main, p.main) + (shape.accent ? fill(shape.accent, p.accent) : ""), cx, cy, size, mask);
}

/** Masque inverse : seules les formes blanches restent visibles. */
export function keepMask(/** @type {Ctx} */ ctx, /** @type {string} */ name, /** @type {string} */ shapes) {
  const id = ctx.id(name);
  ctx.defs.push(`<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="120" height="120">${shapes}</mask>`);
  return ` mask="url(#${id})"`;
}

// @ts-check
// Couleurs en HSL et palette d'un logo plat : une couleur principale, un accent, une encre pour les découpes.
import { pick, chance } from "./random.js";

/** @typedef {{ h: number, s: number, l: number }} Hsl h en degrés, s et l dans [0, 1]. */


const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => Math.min(hi, Math.max(lo, v));

/** @returns {Hsl} */
export function hexToHsl(/** @type {string} */ hex) {
  const n = parseInt(hex.replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s, l };
}

export function hslToHex(/** @type {Hsl} */ { h, s, l }) {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 1), lig = clamp(l, 0, 1);
  const a = sat * Math.min(lig, 1 - lig);
  const f = (/** @type {number} */ k) => {
    const x = (k + hue / 30) % 12;
    const c = lig - a * Math.max(-1, Math.min(x - 3, 9 - x, 1));
    return Math.round(c * 255).toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/** Mélange deux couleurs hex : `share` de la seconde. */
export const mixHex = (/** @type {string} */ a, /** @type {string} */ b, /** @type {number} */ share) =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - share) + parseInt(b.slice(i, i + 2), 16) * share).toString(16).padStart(2, "0")).join("")}`;

/**
 * @typedef {object} Palette
 * @property {string} main   couleur de la forme principale
 * @property {string} accent pièce secondaire (égale à main pour un logo monochrome)
 * @property {string} ink    encre sombre (fond des aperçus, jamais dans le logo : les découpes sont transparentes)
 */

/** Couleurs franches des vraies orgs : blanc, jaune, citron, rouge, orange, cyan, bleu, vert, rose, or, violet. */
export const LOGO_COLORS = Object.freeze({
  white: "#ffffff",
  yellow: "#ffe600",
  lime: "#c8ff00",
  red: "#ec1c2e",
  orange: "#ff6a13",
  cyan: "#00c8ff",
  blue: "#2f6bff",
  green: "#00c47a",
  pink: "#ff3d7f",
  gold: "#d4a84b",
  purple: "#9b5cff",
});

const COLORED = Object.freeze(Object.values(LOGO_COLORS).filter((c) => c !== LOGO_COLORS.white));
const INK = "#0b0e14";

/** En dessous, la couleur est traitée comme du gris, du blanc ou du noir. */
const NEUTRAL_SATURATION = 0.2;

/**
 * Couleur lisible sur fond sombre : franche et lumineuse. Un gris ou un noir devient blanc cassé,
 * car le logo se pose sur l'interface sombre du jeu.
 */
export function vivid(/** @type {string} */ hex) {
  const c = hexToHsl(hex);
  if (c.s < NEUTRAL_SATURATION) return c.l < 0.5 ? "#e8ebf0" : hslToHex({ h: c.h, s: c.s, l: clamp(c.l, 0.85, 1) });
  return hslToHex({ h: c.h, s: clamp(c.s, 0.7, 1), l: clamp(c.l, 0.45, 0.62) });
}

const hueGap = (/** @type {string} */ a, /** @type {string} */ b) => {
  const d = Math.abs(hexToHsl(a).h - hexToHsl(b).h) % 360;
  return Math.min(d, 360 - d);
};

/** Couleurs d'équipe pour une mascotte : une couleur franche et un accent bien distinct. */
export function teamCoat(/** @type {import("./random.js").Rng} */ rng) {
  const main = pick(rng, COLORED);
  return [main, pick(rng, COLORED.filter((c) => hueGap(c, main) >= 70))];
}

/**
 * Palette d'un logo. Sans couleur imposée : souvent blanc + un accent, sinon une couleur franche.
 * @param {import("./random.js").Rng} rng
 * @param {{ primary?: string | null, secondary?: string | null }} [colors]
 * @returns {Palette}
 */
export function buildPalette(rng, colors = {}) {
  const rolledWhite = chance(rng, 0.4);
  const rolledMain = pick(rng, COLORED);
  const rolledAccent = pick(rng, COLORED);
  const rolledMono = chance(rng, 0.35);
  const main = colors.primary ? vivid(colors.primary) : rolledWhite ? LOGO_COLORS.white : rolledMain;
  let accent = colors.secondary ? vivid(colors.secondary) : rolledMono ? main : main === LOGO_COLORS.white ? rolledAccent : LOGO_COLORS.white;
  // Deux couleurs trop proches se confondent : on garde un logo monochrome
  if (accent !== main && accent !== LOGO_COLORS.white && main !== LOGO_COLORS.white && hueGap(accent, main) < 40) accent = main;
  return { main, accent, ink: INK };
}

// @ts-check
// Couleurs en HSL et palette d'un logo : corps, emblème, lueur, bordure métallique.
import { pick, chance } from "./random.js";

/** @typedef {{ h: number, s: number, l: number }} Hsl h en degrés, s et l dans [0, 1]. */

/**
 * @typedef {object} Palette
 * @property {string} bodyLight  haut du corps (dégradé de volume)
 * @property {string} body       couleur principale de l'équipe
 * @property {string} bodyDark   bas du corps
 * @property {string} pattern    motif de fond (bande, rayons…)
 * @property {string} emblemLight
 * @property {string} emblem
 * @property {string} emblemDark
 * @property {string} glow       lueur et contour lumineux
 * @property {[string, string, string]} rim bordure métallique : reflet, milieu, ombre
 * @property {string} ink        contours sombres (lisibilité en petit)
 */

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

const shade = (/** @type {Hsl} */ c, /** @type {number} */ dl, ds = 0) => hslToHex({ h: c.h, s: c.s + ds, l: c.l + dl });

/** En dessous, la couleur est traitée comme du gris ou du noir. */
const NEUTRAL_SATURATION = 0.2;

/** Couleur « crédible » pour un corps de logo : ni grise ni fluo, assez sombre pour porter un emblème clair. */
function normalizeBody(/** @type {Hsl} */ c) {
  if (c.s < NEUTRAL_SATURATION) return { h: c.h, s: c.s, l: clamp(c.l, 0.18, 0.5) };
  return { h: c.h, s: clamp(c.s, 0.5, 0.92), l: clamp(c.l, 0.28, 0.5) };
}

const METALS = /** @type {const} */ ({
  silver: ["#f7f9fc", "#9aa4b8", "#2a3142"],
  gold: ["#fff3c4", "#e0a823", "#5c3b00"],
  chrome: ["#ffffff", "#c9d3e6", "#3b4458"],
});

/**
 * Palette déterministe. `primary` / `secondary` (hex) forcent les couleurs, sinon le rng les choisit.
 * @param {import("./random.js").Rng} rng
 * @param {{ primary?: string | null, secondary?: string | null }} [colors]
 * @returns {Palette}
 */
export function buildPalette(rng, colors = {}) {
  const body = normalizeBody(colors.primary ? hexToHsl(colors.primary) : { h: rng() * 360, s: 0.6 + rng() * 0.3, l: 0.32 + rng() * 0.14 });
  // Corps gris ou noir (ex. équipes « black & white ») : la lueur prend une teinte vive tirée au sort.
  const neutral = body.s < NEUTRAL_SATURATION;
  const scheme = pick(rng, ["complement", "triad", "gold", "ice", "analog"]);
  /** @type {Hsl} */
  let emblem;
  if (colors.secondary) emblem = hexToHsl(colors.secondary);
  else if (scheme === "gold") emblem = { h: 44, s: 0.9, l: 0.58 };
  else if (scheme === "ice") emblem = { h: body.h, s: 0.25, l: 0.92 };
  else if (scheme === "analog") emblem = { h: body.h + (chance(rng, 0.5) ? 40 : -40), s: 0.85, l: 0.66 };
  else emblem = { h: body.h + (scheme === "complement" ? 180 : chance(rng, 0.5) ? 120 : -120), s: 0.85, l: 0.6 };
  // L'emblème doit ressortir sur le corps : on l'éclaircit s'il est trop proche.
  if (Math.abs(emblem.l - body.l) < 0.25) emblem = { ...emblem, l: clamp(body.l + 0.35, 0.6, 0.92) };

  const glowHue = neutral ? rng() * 360 : scheme === "ice" || scheme === "gold" ? body.h : emblem.h;
  const glow = hslToHex({ h: glowHue, s: 1, l: 0.62 });
  const metal = scheme === "gold" ? METALS.gold : pick(rng, [METALS.silver, METALS.chrome, METALS.gold]);
  return {
    bodyLight: shade(body, 0.16, 0.05),
    body: hslToHex(body),
    bodyDark: shade(body, -0.2),
    pattern: shade(body, -0.1, 0.05),
    emblemLight: shade(emblem, 0.14),
    emblem: hslToHex(emblem),
    emblemDark: shade(emblem, -0.22),
    glow,
    rim: [metal[0], metal[1], metal[2]],
    ink: hslToHex({ h: body.h, s: 0.5, l: 0.08 }),
  };
}

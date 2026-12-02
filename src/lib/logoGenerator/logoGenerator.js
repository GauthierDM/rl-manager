// @ts-check
// Générateur de logos d'équipe e-sport en SVG. Même graine = même logo, sans état global.
import { buildPalette } from "./color.js";
import { hashText, pick, pickWeighted, seededRng } from "./random.js";
import { BADGES, BADGE_NAMES, CREST_BADGES } from "./shapes/badges.js";
import { EMBLEMS, MASCOT_NAMES, SYMBOL_NAMES } from "./shapes/emblems.js";
import { createCtx } from "./svg.js";
import { DEFAULT_STYLE_WEIGHTS, STYLES } from "./styles.js";
import { escapeXml, monogram, nameHints } from "./text.js";

/** @typedef {keyof typeof DEFAULT_STYLE_WEIGHTS} StyleName */

/**
 * @typedef {object} LogoOptions
 * @property {string | number} [seed]   graine (par défaut : le nom) ; une équipe garde son logo si sa graine ne change pas
 * @property {string} [name]            nom de l'équipe, pour les lettres et le titre du SVG
 * @property {{ primary?: string | null, secondary?: string | null }} [colors] couleurs imposées (hex)
 * @property {StyleName} [style]
 * @property {string} [badge]           silhouette imposée (voir BADGES)
 * @property {string} [emblem]          emblème imposé (voir EMBLEMS)
 * @property {Partial<Record<StyleName, number>>} [weights] parts des styles
 * @property {string} [idPrefix]        préfixe des id SVG (unique si plusieurs SVG sont insérés tels quels dans une page)
 * @property {number} [size]            largeur et hauteur en px (par défaut 120)
 */

/**
 * @typedef {object} Logo
 * @property {string} svg
 * @property {StyleName} style
 * @property {string} badge
 * @property {string} emblem
 * @property {string} letters
 * @property {import("./color.js").Palette} palette
 */

const PATTERNS = ["split", "stripes", "rays", "chevron", "none"];

/** @returns {Logo} */
export function generateLogo(/** @type {LogoOptions} */ options = {}) {
  const name = options.name ?? "";
  const seed = String(options.seed ?? name);
  const rng = seededRng(seed);
  // « Iron Wolves » → loup, « Red Comets » → rouge ; les options explicites passent avant.
  const hints = nameHints(name);

  // Ordre des tirages fixe : changer une option imposée ne décale pas les autres choix.
  const palette = buildPalette(rng, { ...options.colors, primary: options.colors?.primary ?? hints.color });
  const rolledStyle = pickWeighted(rng, { ...DEFAULT_STYLE_WEIGHTS, ...options.weights });
  const rolledCrestBadge = pick(rng, CREST_BADGES);
  const rolledBadge = pick(rng, BADGE_NAMES);
  const rolledMascot = pick(rng, MASCOT_NAMES);
  const rolledSymbol = pick(rng, SYMBOL_NAMES);
  const rolledEmblemKind = rng();
  const rolledPattern = pick(rng, PATTERNS);
  const fallbackLetter = String.fromCharCode(65 + Math.floor(rng() * 26));

  // Un nom évocateur montre son emblème : le monogramme tiré devient un écusson.
  const style = options.style ?? (hints.emblem && rolledStyle === "monogram" ? "crest" : rolledStyle);
  if (!STYLES[style]) throw new Error(`Style inconnu : ${style}`);
  const badge = options.badge ?? (style === "crest" ? rolledCrestBadge : rolledBadge);
  if (!BADGES[badge]) throw new Error(`Silhouette inconnue : ${badge}`);
  const emblem = options.emblem ?? hints.emblem ?? (style === "mascot" ? rolledMascot : style === "emblem" ? rolledSymbol : rolledEmblemKind < 0.5 ? rolledMascot : rolledSymbol);
  if (!EMBLEMS[emblem]) throw new Error(`Emblème inconnu : ${emblem}`);
  const letters = monogram(name, style === "monogram" ? 2 : 3) || (style === "monogram" ? fallbackLetter : "");

  const prefix = options.idPrefix ?? `lg${hashText(seed).toString(36)}`;
  const ctx = createCtx(prefix, palette);
  const body = STYLES[style](ctx, { badge, emblem, pattern: rolledPattern, letters });
  const size = options.size ?? 120;
  const title = name ? `<title>${escapeXml(name)}</title>` : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="${size}" height="${size}" role="img">${title}${body}</svg>`;
  return { svg, style: /** @type {StyleName} */ (style), badge, emblem, letters, palette };
}

/** SVG prêt pour `<img src>` ou `background-image` : chaque image garde ses id pour elle. */
export const toDataUri = (/** @type {string} */ svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

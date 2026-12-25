// @ts-check
// Générateur de logos d'équipe e-sport en SVG plat. Même graine = même logo, sans état global.
import { buildPalette } from "./color.js";
import { chance, hashText, pick, pickWeighted, seededRng } from "./random.js";
import { BADGES, BADGE_NAMES } from "./shapes/badges.js";
import { EMBLEMS, MASCOT_NAMES, SYMBOL_NAMES } from "./shapes/emblems.js";
import { MARKS, MARK_NAMES } from "./shapes/marks.js";
import { createCtx, defsBlock } from "./svg.js";
import { WORD_STYLES } from "./styles/wordStyles.js";
import { DEFAULT_STYLE_WEIGHTS, EMBLEM_STYLES, STYLES } from "./styles.js";
import { escapeXml, monogram, nameHints, shortWord, tagWord } from "./text.js";

/** @typedef {keyof typeof DEFAULT_STYLE_WEIGHTS} StyleName */



/**
 * @typedef {object} LogoOptions
 * @property {string | number} [seed]   graine (par défaut : le nom) ; une équipe garde son logo si sa graine ne change pas
 * @property {string} [name]            nom de l'équipe, pour les lettres et le titre du SVG
 * @property {{ primary?: string | null, secondary?: string | null }} [colors] couleurs imposées (hex)
 * @property {StyleName} [style]
 * @property {string} [badge]           silhouette imposée du cadre ou de la pastille (voir BADGES)
 * @property {string} [emblem]          emblème imposé (voir EMBLEMS)
 * @property {string} [mark]            marque abstraite imposée (voir MARKS)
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
 * @property {string} mark
 * @property {string} letters
 * @property {import("./color.js").Palette} palette
 */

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
  const rolledBadge = pick(rng, BADGE_NAMES);
  const rolledMascot = pick(rng, MASCOT_NAMES);
  const rolledSymbol = pick(rng, SYMBOL_NAMES);
  const rolledEmblemKind = rng();
  const rolledMark = pick(rng, MARK_NAMES);
  const rolledShowHint = chance(rng, 0.45);
  const rolledHintStyle = pick(rng, EMBLEM_STYLES);
  const fallbackLetter = String.fromCharCode(65 + Math.floor(rng() * 26));

  // Un nom évocateur montre souvent son emblème ; sinon le style tiré est gardé.
  const style = options.style ?? (hints.emblem && rolledShowHint && !EMBLEM_STYLES.includes(rolledStyle) ? rolledHintStyle : rolledStyle);
  if (!STYLES[style]) throw new Error(`Style inconnu : ${style}`);
  const badge = options.badge ?? rolledBadge;
  if (!BADGES[badge]) throw new Error(`Silhouette inconnue : ${badge}`);
  const emblem = options.emblem ?? hints.emblem ?? (style === "mascot" ? rolledMascot : style === "emblem" ? rolledSymbol : rolledEmblemKind < 0.5 ? rolledMascot : rolledSymbol);
  if (!EMBLEMS[emblem]) throw new Error(`Emblème inconnu : ${emblem}`);
  // Mascotte et symbole partagent le rendu : le style suit la nature de l'emblème retenu
  const kind = EMBLEMS[emblem].kind;
  const finalStyle = style === "mascot" && kind !== "mascot" ? "emblem" : style === "emblem" && kind === "mascot" && !options.style ? "mascot" : style;
  const mark = options.mark ?? rolledMark;
  if (!MARKS[mark]) throw new Error(`Marque inconnue : ${mark}`);
  const letters = monogram(name, 2) || fallbackLetter;
  const word = shortWord(name) || letters;
  const tag = tagWord(name);

  const prefix = options.idPrefix ?? `lg${hashText(seed).toString(36)}`;
  const ctx = createCtx(prefix, palette);
  // Les variantes internes du style ont leur propre suite de tirages
  const body = STYLES[finalStyle](ctx, { badge, emblem, mark, letters, word, tag, seed, rng: seededRng(`${seed}:${finalStyle}`) });
  const size = options.size ?? 120;
  const title = name ? `<title>${escapeXml(name)}</title>` : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="${size}" height="${size}" role="img">${title}${defsBlock(ctx)}${body}</svg>`;
  return { svg, style: /** @type {StyleName} */ (finalStyle), badge, emblem, mark, letters: Object.hasOwn(WORD_STYLES, finalStyle) ? word : letters, palette };
}

/** SVG prêt pour `<img src>` ou `background-image` : chaque image garde ses id pour elle. */
export const toDataUri = (/** @type {string} */ svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

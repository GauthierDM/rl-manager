// @ts-check
// Générateur de logos d'équipe e-sport en SVG. Même graine = même logo, sans état global.
import { buildPalette, teamCoat, vivid } from "./color.js";
import { chance, hashText, pick, pickWeighted, seededRng } from "./random.js";
import { BADGES, BADGE_NAMES } from "./shapes/badges.js";
import { EMBLEMS, MASCOT_NAMES, SYMBOL_NAMES } from "./shapes/emblems.js";
import { DETAILED_MASCOT_NAMES, MASCOTS } from "./shapes/mascots.js";
import { MARKS, MARK_NAMES } from "./shapes/marks.js";
import { createCtx, defsBlock } from "./svg.js";
import { COMPACT } from "./styles/compactStyle.js";
import { LETTERINGS, MASCOT_STYLES } from "./styles/detailedStyles.js";
import { WORD_STYLES } from "./styles/wordStyles.js";
import { DEFAULT_STYLE_WEIGHTS, EMBLEM_STYLES, STYLES } from "./styles.js";
import { comboWord, escapeXml, letteringLetters, monogram, nameHints, patchTexts, ribbonName, shortWord, tagWord } from "./text.js";

/** @typedef {keyof typeof DEFAULT_STYLE_WEIGHTS} StyleName */


/** Styles d'un nom qui évoque une mascotte : la tête seule ou avec le nom, parfois en écusson. */
const MASCOT_NAME_WEIGHTS = Object.freeze({ beast: 4, combo: 4, patch: 2 });

/** Largeur d'affichage (px) jusqu'à laquelle la version simplifiée est montrée. */
const COMPACT_MAX_PX = 40;

/**
 * Les deux versions dans le même SVG ; une règle de largeur, évaluée sur la taille de l'image, choisit laquelle se voit.
 * @param {import("./svg.js").Ctx} ctx
 * @param {string} prefix
 * @param {string} full
 * @param {(ctx: import("./svg.js").Ctx) => string} drawSmall
 */
function responsiveBody(ctx, prefix, full, drawSmall) {
  const small = createCtx(`${prefix}s`, ctx.palette);
  const smallBody = drawSmall(small);
  ctx.defs.push(...small.defs);
  return `<style>.s{display:none}@media (max-width:${COMPACT_MAX_PX}.5px){.s{display:inline}.f{display:none}}</style><g class="f">${full}</g><g class="s">${smallBody}</g>`;
}

/**
 * @typedef {object} LogoOptions
 * @property {string | number} [seed]   graine (par défaut : le nom) ; une équipe garde son logo si sa graine ne change pas
 * @property {string} [name]            nom de l'équipe, pour les lettres et le titre du SVG
 * @property {{ primary?: string | null, secondary?: string | null }} [colors] couleurs imposées (hex)
 * @property {StyleName} [style]
 * @property {string} [badge]           silhouette imposée du cadre ou de la pastille (voir BADGES)
 * @property {string} [emblem]          emblème imposé (voir EMBLEMS)
 * @property {string} [mark]            marque abstraite imposée (voir MARKS)
 * @property {string} [mascot]          mascotte détaillée imposée (voir MASCOTS)
 * @property {number} [coat]            couleurs naturelles imposées de la mascotte (rang dans MASCOTS[…].coats)
 * @property {"graffiti" | "metal" | "ribbon"} [lettering] lettrage imposé du style combo
 * @property {boolean} [responsive]     à 40 px et moins, montre la version simplifiée. Seulement pour une image (<img>, fond) :
 *                                      dans un SVG inséré tel quel, la règle suivrait la largeur de la page.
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
 * @property {string} mascot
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
  const rolledPalette = buildPalette(rng, { ...options.colors, primary: options.colors?.primary ?? hints.color });
  const rolledStyle = pickWeighted(rng, { ...DEFAULT_STYLE_WEIGHTS, ...options.weights });
  const rolledBadge = pick(rng, BADGE_NAMES);
  const rolledMascot = pick(rng, MASCOT_NAMES);
  const rolledSymbol = pick(rng, SYMBOL_NAMES);
  const rolledEmblemKind = rng();
  const rolledMark = pick(rng, MARK_NAMES);
  const rolledShowHint = chance(rng, 0.45);
  const rolledHintStyle = pick(rng, EMBLEM_STYLES);
  const fallbackLetter = String.fromCharCode(65 + Math.floor(rng() * 26));
  const rolledDetailed = pick(rng, DETAILED_MASCOT_NAMES);
  const rolledCoat = rng();
  const rolledLettering = pick(rng, LETTERINGS);
  const rolledSymbolCentre = chance(rng, 0.2);
  const rolledTeamCoat = teamCoat(rng);
  const rolledNatural = chance(rng, 0.5);
  const rolledMascotStyle = pickWeighted(rng, MASCOT_NAME_WEIGHTS);

  // Un nom de bête ou de guerrier montre toujours sa mascotte ; un autre nom évocateur, souvent son emblème.
  const style = options.style ?? (hints.mascot ? rolledMascotStyle : hints.emblem && rolledShowHint && !EMBLEM_STYLES.includes(rolledStyle) ? rolledHintStyle : rolledStyle);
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

  const mascot = options.mascot ?? hints.mascot ?? rolledDetailed;
  if (!MASCOTS[mascot]) throw new Error(`Mascotte inconnue : ${mascot}`);
  const hasMascotHint = Boolean(options.mascot ?? hints.mascot);
  const symbolCentre = finalStyle === "patch" && !hasMascotHint && kind === "symbol" && (Boolean(hints.emblem) || rolledSymbolCentre);
  // Une mascotte porte une fois sur deux ses couleurs naturelles, sinon des couleurs d'équipe ; une couleur imposée ou lue dans le nom remplace la principale.
  const showsMascot = MASCOT_STYLES.includes(finalStyle) && !symbolCentre;
  const coats = MASCOTS[mascot].coats;
  const [coatMain, coatAccent] = options.coat !== undefined ? coats[options.coat] : rolledNatural ? coats[Math.floor(rolledCoat * coats.length)] : rolledTeamCoat;
  const forced = options.colors?.primary ?? hints.color;
  const palette = showsMascot
    ? { main: forced ? vivid(forced) : coatMain, accent: options.colors?.secondary ? vivid(options.colors.secondary) : coatAccent, ink: rolledPalette.ink }
    : rolledPalette;
  const arc = patchTexts(name);

  const prefix = options.idPrefix ?? `lg${hashText(seed).toString(36)}`;
  const ctx = createCtx(prefix, palette);
  // Les variantes internes du style ont leur propre suite de tirages
  const choices = {
    badge, emblem, mark, letters, word, tag, seed, mascot, symbolCentre,
    tagLetters: letteringLetters(name) || letters, comboWord: comboWord(name) || letters, fullName: ribbonName(name) || letters,
    arcTop: arc.top || letters, arcBottom: arc.bottom, lettering: options.lettering ?? rolledLettering,
  };
  const full = STYLES[finalStyle](ctx, { ...choices, rng: seededRng(`${seed}:${finalStyle}`) });
  const body = options.responsive && COMPACT[finalStyle] ? responsiveBody(ctx, prefix, full, (small) => COMPACT[finalStyle](small, { ...choices, rng: seededRng(`${seed}:compact`) })) : full;
  const size = options.size ?? 120;
  const title = name ? `<title>${escapeXml(name)}</title>` : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="${size}" height="${size}" role="img">${title}${defsBlock(ctx)}${body}</svg>`;
  return { svg, style: /** @type {StyleName} */ (finalStyle), badge, emblem, mark, mascot, letters: Object.hasOwn(WORD_STYLES, finalStyle) ? word : letters, palette };
}

/** SVG prêt pour `<img src>` ou `background-image` : chaque image garde ses id pour elle. */
export const toDataUri = (/** @type {string} */ svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

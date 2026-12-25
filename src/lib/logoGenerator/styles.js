// @ts-check
// Catalogue des styles, inspirés des vraies orgs e-sport : aplats, une ou deux couleurs, découpes nettes.
import { DETAILED_STYLES } from "./styles/detailedStyles.js";
import { LETTER_STYLES } from "./styles/letterStyles.js";
import { SYMBOL_STYLES } from "./styles/symbolStyles.js";
import { WORD_STYLES } from "./styles/wordStyles.js";

/** @typedef {import("./styles/shared.js").StyleRenderer} StyleRenderer */
/** @typedef {import("./styles/shared.js").Choices} Choices */

/** @type {Readonly<Record<string, StyleRenderer>>} */
export const STYLES = Object.freeze({ ...LETTER_STYLES, ...WORD_STYLES, ...SYMBOL_STYLES, ...DETAILED_STYLES });

export const STYLE_NAMES = Object.freeze(Object.keys(STYLES));

/** Styles qui montrent l'emblème (choisis plus souvent quand le nom en évoque un). */
export const EMBLEM_STYLES = Object.freeze(["emblemword", "mascot", "emblem"]);

/** Parts de chaque style quand il n'est pas imposé : sept logos détaillés sur dix, le reste en aplats. */
export const DEFAULT_STYLE_WEIGHTS = Object.freeze({
  graffiti: 45, metal: 36, beast: 54, patch: 40, combo: 50,
  monogram: 9, framed: 6, outline: 5, split: 5, shadow: 5, speed: 5, slash: 5, ring: 5, bracket: 3,
  wordmark: 9, stacked: 6, boxed: 5, banner: 4, lockup: 5, crowned: 4, emblemword: 4,
  mark: 6, mascot: 3, emblem: 3,
});

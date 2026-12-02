// @ts-check
// Générateur de pseudos de joueurs e-sport (3 à 10 caractères). Point d'entrée du module : aucune dépendance
// extérieure, le rng et les pseudos déjà pris sont injectés par l'appelant.
import { pickWeighted } from "./random.js";
import { capitalize } from "./text.js";
import { STYLES } from "./styles/styles.js";
import { FIRST_NAMES, NATIONALITY_GROUP } from "./data/firstNames.js";
import { BANNED_FRAGMENTS } from "./data/bannedFragments.js";

/** @typedef {import("./random.js").Rng} Rng */
/** @typedef {keyof typeof STYLES} StyleName */
/**
 * @typedef {object} PseudoOptions
 * @property {string} [nationality] Code ISO (fr, gb-eng, br…) : oriente le choix des prénoms.
 * @property {StyleName} [style] Force un style (sinon tiré selon les poids).
 * @property {Rng} [rng] rng de cet appel (sinon celui du générateur) : utile quand la simulation passe le sien.
 */
/**
 * @typedef {object} GeneratorConfig
 * @property {Rng} [rng] Math.random par défaut.
 * @property {Iterable<string>} [taken] Pseudos déjà utilisés (comparés sans casse ni ponctuation).
 * @property {Partial<Record<StyleName, number>>} [weights] Remplace tout ou partie des poids par défaut.
 * @property {number} [minLength] 3 par défaut.
 * @property {number} [maxLength] 10 par défaut.
 */

/** Part de chaque style (somme libre). */
export const DEFAULT_STYLE_WEIGHTS = /** @type {const} */ ({
  cutFirstName: 20,
  plainFirstName: 6,
  noVowels: 11,
  acronym: 6,
  animeCharacter: 14,
  compoundWords: 12,
  gamerWord: 13,
  favoriteTeam: 7,
  inventedName: 11,
});

const MAX_ATTEMPTS = 60;

/** Suffixe en lettres d'un compteur : 0 → "", 1 → "a", 26 → "z", 27 → "aa"… */
function letterSuffix(/** @type {number} */ n) {
  let out = "";
  for (let k = n; k > 0; k = Math.floor((k - 1) / 26)) out = String.fromCharCode(97 + ((k - 1) % 26)) + out;
  return out;
}
const ALL_FIRST_NAMES = Object.values(FIRST_NAMES).flat();

/** Clé de comparaison des doublons : « M0nkey M00n », « monkeymoon » et « MonkeyMoon. » se ressemblent trop. */
export const pseudoKey = (/** @type {string} */ name) =>
  name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/0/g, "o").replace(/[^a-z0-9]/g, "");

/** Prénoms à utiliser pour une nationalité (groupe de langues), ou tous si elle est inconnue. */
export function firstNamesFor(/** @type {string | undefined} */ nationality) {
  const group = nationality ? NATIONALITY_GROUP[nationality.toLowerCase()] : undefined;
  return group ? FIRST_NAMES[group] : ALL_FIRST_NAMES;
}

/**
 * Crée un générateur qui garde en mémoire les pseudos pris, pour ne jamais rendre deux fois le même.
 * @param {GeneratorConfig} [config]
 */
export function createPseudoGenerator(config = {}) {
  const rng = config.rng ?? Math.random;
  const minLength = config.minLength ?? 3;
  const maxLength = config.maxLength ?? 10;
  const weights = { ...DEFAULT_STYLE_WEIGHTS, ...config.weights };
  /** @type {Set<string>} */
  const takenKeys = new Set();

  /** Marque des pseudos comme pris (joueurs réels, sauvegarde rechargée…). */
  const reserve = (/** @type {Iterable<string>} */ names) => {
    for (const n of names) if (n) takenKeys.add(pseudoKey(n));
  };
  reserve(config.taken ?? []);

  const isValid = (/** @type {string} */ name) => {
    const key = pseudoKey(name);
    return (
      name.length >= minLength &&
      name.length <= maxLength &&
      /^[A-Za-z0-9]+$/.test(name) &&
      !takenKeys.has(key) &&
      !BANNED_FRAGMENTS.some((f) => key.includes(f))
    );
  };

  /**
   * Nouveau pseudo libre, aussitôt réservé.
   * @param {PseudoOptions} [options]
   * @returns {string}
   */
  function next(options = {}) {
    const callRng = options.rng ?? rng;
    const ctx = { rng: callRng, firstNames: firstNamesFor(options.nationality) };
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      const style = options.style ?? pickWeighted(callRng, weights);
      const name = STYLES[style](ctx);
      if (isValid(name)) {
        takenKeys.add(pseudoKey(name));
        return name;
      }
    }
    // Filet de sécurité (espace saturé ou rng constant des tests) : nom inventé + suffixe a, b… z, aa, ab…
    // qui change à chaque tour, sans dépendre du rng, donc la boucle se termine toujours.
    const base = STYLES.inventedName(ctx);
    for (let n = 0; ; n++) {
      const suffix = letterSuffix(n);
      const candidate = capitalize(base.slice(0, Math.max(minLength, maxLength - suffix.length) - suffix.length) + suffix);
      if (isValid(candidate)) {
        takenKeys.add(pseudoKey(candidate));
        return candidate;
      }
    }
  }

  return {
    next,
    reserve,
    /** Vrai si ce pseudo (ou un quasi-identique) est déjà pris. */
    isTaken: (/** @type {string} */ name) => takenKeys.has(pseudoKey(name)),
    /** Nombre de pseudos réservés. */
    get size() {
      return takenKeys.size;
    },
  };
}

/**
 * Pseudo ponctuel, sans mémoire des doublons (pour un aperçu ou un test rapide).
 * @param {Rng} [rng]
 * @param {PseudoOptions} [options]
 */
export const generatePseudo = (rng = Math.random, options = {}) => createPseudoGenerator({ rng }).next(options);

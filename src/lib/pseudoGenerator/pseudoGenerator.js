// @ts-check
// Générateur de pseudos de joueurs e-sport (3 à 10 caractères). Point d'entrée du module : aucune dépendance
// extérieure, le rng et les pseudos déjà pris sont injectés par l'appelant.
import { pickWeighted } from "./random.js";
import { capitalize, clean } from "./text.js";
import { STYLES } from "./styles/styles.js";
import { PROFILES } from "./styles/profiles.js";
import { ANIME_NAMES } from "./data/animeNames.js";
import { ANIME_ROOTS } from "./data/animeRoots.js";
import { REAL_PLAYERS, ANIME_CHARACTERS } from "./data/protectedNames.js";
import { REGIONS, ALL_REGIONS } from "./data/regions.js";
import { FIRST_NAMES, NATIONALITY_GROUP } from "./data/firstNames.js";
import { LAST_NAMES, LAST_NAMES_BY_GROUP } from "./data/lastNames.js";
import { BANNED_FRAGMENTS, BANNED_NAMES } from "./data/bannedFragments.js";

/** @typedef {import("./random.js").Rng} Rng */
/** @typedef {keyof typeof STYLES} StyleName */
/**
 * @typedef {object} PseudoOptions
 * @property {string} [nationality] Code ISO (fr, gb-eng, br…) : oriente le choix des prénoms.
 * @property {StyleName} [style] Force un style (sinon tiré selon les poids).
 * @property {keyof typeof PROFILES} [profile] pro, console, mobile, anime ou meme : remplace le style.
 * @property {keyof typeof REGIONS} [region] EU, NA, LATAM, AFR, ASIA ou OCE (toutes par défaut).
 * @property {string} [firstName] Prénom à transformer (Nico → NXCO).
 * @property {Rng} [rng] rng de cet appel (sinon celui du générateur) : utile quand la simulation passe le sien.
 */
/**
 * @typedef {object} GeneratorConfig
 * @property {Rng} [rng] Math.random par défaut.
 * @property {Iterable<string>} [taken] Pseudos déjà utilisés (comparés sans casse ni ponctuation).
 * @property {Partial<Record<StyleName, number>>} [weights] Remplace tout ou partie des poids par défaut.
 * @property {boolean} [publicSafe] Écarte les équipes réelles et les nombres 69 et 420.
 * @property {boolean} [animeCharacters] false écarte les personnages d'animé (gardés par défaut).
 * @property {number} [minLength] 3 par défaut.
 * @property {number} [maxLength] 10 par défaut.
 */

/** Part de chaque style (somme libre). */
export const DEFAULT_STYLE_WEIGHTS = /** @type {const} */ ({
  cutFirstName: 24,
  plainFirstName: 10,
  noVowels: 5,
  acronym: 3,
  animeCharacter: 14,
  compoundWords: 13,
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

const squash = (/** @type {string} */ key) => key.replace(/(.)\1+/g, "$1");

const plain = (/** @type {string} */ name) =>
  pseudoKey(name).replace(/[1345]/g, (d) => ({ 1: "i", 3: "e", 4: "a", 5: "s" })[d] ?? d);

const COMMON_NAMES = new Set(ALL_FIRST_NAMES.map(plain));
const PLAYER_KEYS = REAL_PLAYERS.map(plain);
const CHARACTER_KEYS = ANIME_CHARACTERS.map(plain);
const oneLetterApart = (/** @type {string} */ a, /** @type {string} */ b) => {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return [[1, 1], [0, 1], [1, 0]].some(([x, y]) => a.slice(i + x) === b.slice(i + y));
};
const isPlayer = (/** @type {string} */ key) =>
  PLAYER_KEYS.some((p) => key === p || (p.length >= 4 && oneLetterApart(key, p)) || (p.length >= 5 && key.includes(p)));
const isCharacter = (/** @type {string} */ key, /** @type {string} */ ownKey) =>
  CHARACTER_KEYS.some((c) => c !== ownKey && (key === c || (c.length >= 6 && !COMMON_NAMES.has(c) && key.includes(c))));

/** Sigle ou raccourci sans voyelle contenant « SS » : refusé (SSS, WSS), alors que Nasser ou Jesse passent. */
const isSsAcronym = (/** @type {string} */ key) => key.includes("ss") && !/[aeiouy]/.test(key);

/** Prénoms à utiliser pour une nationalité (groupe de langues), ou tous si elle est inconnue. */
export function firstNamesFor(/** @type {string | undefined} */ nationality) {
  const group = nationality ? NATIONALITY_GROUP[nationality.toLowerCase()] : undefined;
  return group ? FIRST_NAMES[group] : ALL_FIRST_NAMES;
}

/** Noms de famille d'une nationalité, sinon des groupes de la région, sinon tous. */
function lastNamesFor(/** @type {string | undefined} */ nationality, /** @type {readonly string[]} */ regionGroups = []) {
  const group = nationality ? NATIONALITY_GROUP[nationality.toLowerCase()] : undefined;
  if (group) return LAST_NAMES_BY_GROUP[group];
  if (nationality || !regionGroups.length) return LAST_NAMES;
  return regionGroups.flatMap((g) => LAST_NAMES_BY_GROUP[/** @type {keyof typeof LAST_NAMES_BY_GROUP} */ (g)]);
}

/**
 * Crée un générateur qui garde en mémoire les pseudos pris, pour ne jamais rendre deux fois le même.
 * @param {GeneratorConfig} [config]
 */
export function createPseudoGenerator(config = {}) {
  const rng = config.rng ?? Math.random;
  const minLength = config.minLength ?? 3;
  const maxLength = config.maxLength ?? 10;
  const safe = config.publicSafe ?? false;
  const withCharacters = config.animeCharacters ?? true;
  const animeNames = withCharacters ? [...Array(8).fill(ANIME_ROOTS).flat(), ...ANIME_CHARACTERS] : ANIME_ROOTS;
  const weights = { ...DEFAULT_STYLE_WEIGHTS, ...config.weights };
  /** @type {Set<string>} */
  const takenKeys = new Set();
  /** @type {Set<string>} */
  const usedNames = new Set();
  /** @type {Set<string>} */
  const squashedKeys = new Set();

  /** Marque des pseudos comme pris (joueurs réels, sauvegarde rechargée…). */
  const reserve = (/** @type {Iterable<string>} */ names) => {
    for (const n of names) {
      if (!n) continue;
      takenKeys.add(pseudoKey(n));
      squashedKeys.add(squash(pseudoKey(n)));
    }
  };
  reserve(config.taken ?? []);

  const isFree = (/** @type {string} */ name, /** @type {string} */ ownKey) => {
    const key = pseudoKey(name);
    const readable = plain(name);
    return (
      !takenKeys.has(key) &&
      !BANNED_FRAGMENTS.some((f) => key.includes(f) || readable.includes(f)) &&
      !BANNED_NAMES.some((n) => n === readable || n === squash(readable)) &&
      !isSsAcronym(key) &&
      !isPlayer(readable) &&
      (withCharacters || !isCharacter(readable, ownKey))
    );
  };

  /**
   * Nouveau pseudo libre, aussitôt réservé.
   * @param {PseudoOptions} [options]
   * @returns {string}
   */
  function next(options = {}) {
    const callRng = options.rng ?? rng;
    const profile = options.profile && PROFILES[options.profile];
    const region = options.region && REGIONS[options.region];
    const ownName = clean(options.firstName ?? "");
    const regionNames = region && region.groups.flatMap((g) => FIRST_NAMES[/** @type {keyof typeof FIRST_NAMES} */ (g)]);
    const pool = ownName ? [ownName] : options.nationality || !regionNames ? firstNamesFor(options.nationality) : regionNames;
    const unused = profile ? pool.filter((n) => !usedNames.has(n)) : pool;
    const firstNames = unused.length ? unused : pool;
    /** @type {any} */
    const ctx = { rng: callRng, firstNames, lastNames: lastNamesFor(options.nationality, region ? region.groups : []), region: region || ALL_REGIONS, ownName, safe, animeNames };
    /** @type {{ min: number, max: number, pattern?: RegExp }} */
    const { min, max, pattern } = profile || { min: minLength, max: maxLength, pattern: /^[A-Za-z0-9]+$/ };
    const isValid = (/** @type {string} */ name, least = min) =>
      [...name].length >= least && [...name].length <= max && (!pattern || pattern.test(name)) && isFree(name, plain(ownName));

    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      ctx.usedName = undefined;
      const drawn = options.style ?? pickWeighted(callRng, weights);
      const style = safe && drawn === "favoriteTeam" ? "compoundWords" : drawn;
      const name = profile ? profile.make(ctx) : STYLES[style](withCharacters ? { ...ctx, animeNames: ANIME_NAMES } : ctx);
      const twin = options.profile === "pro" && !ownName && squashedKeys.has(squash(pseudoKey(name)));
      if (!twin && isValid(name)) {
        if (ctx.usedName) usedNames.add(ctx.usedName);
        reserve([name]);
        return name;
      }
    }
    // Filet de sécurité (espace saturé ou rng constant des tests) : nom inventé + suffixe a, b… z, aa, ab…
    // qui change à chaque tour, sans dépendre du rng, donc la boucle se termine toujours.
    const least = profile ? 3 : minLength;
    const base = STYLES.inventedName(ctx);
    for (let n = 0; ; n++) {
      const suffix = letterSuffix(n);
      const candidate = capitalize(base.slice(0, Math.max(least, max - suffix.length) - suffix.length) + suffix);
      if (isValid(candidate, least)) {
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

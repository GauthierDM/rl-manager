// @ts-check
// Styles de pseudos. Chaque style est une fonction pure (rng, contexte) → pseudo brut, que le générateur
// valide ensuite (longueur, fragments interdits, doublons). Ajouter un style : l'écrire ici et lui donner un poids
// dans DEFAULT_STYLE_WEIGHTS (src/pseudoGenerator.js).
import { pick, chance, randInt } from "../random.js";
import { clean, capitalize, devowel, cutWord, swapLetters, doubleLast, applyCase } from "../text.js";
import { ANIME_NAMES } from "../data/animeNames.js";
import { LAST_NAMES } from "../data/lastNames.js";
import { SOLO_WORDS, COMPOUND_HEADS, COMPOUND_TAILS, STYLE_SUFFIXES, STYLE_PREFIXES } from "../data/gamerWords.js";
import { ESPORT_TEAMS } from "../data/esportTeams.js";

/** @typedef {import("../random.js").Rng} Rng */
/**
 * @typedef {object} StyleContext
 * @property {Rng} rng
 * @property {readonly string[]} firstNames Prénoms du groupe de langues du joueur (tous les groupes si inconnu).
 */
/** @typedef {(ctx: StyleContext) => string} PseudoStyle */

const CONSONANTS = "bcdfghjklmnprstvwxz";
const SYLLABLE_ONSETS = ["k", "z", "v", "r", "t", "n", "m", "l", "s", "j", "d", "x", "b", "p", "k", "z", "v", "r", "ky", "dr", "tr", "sh", "br", "gr"];
const SYLLABLE_VOWELS = ["a", "a", "e", "i", "i", "o", "o", "u", "y", "ai", "ou"];
const SYLLABLE_CODAS = ["", "", "", "n", "x", "z", "r", "s", "k", "l", "th"];

/** Stylisation légère d'une base : suffixe, lettre doublée, lettres « gamer » ou préfixe. */
function stylize(/** @type {Rng} */ rng, /** @type {string} */ base) {
  const r = rng();
  if (r < 0.3) return base;
  if (r < 0.55) return base + pick(rng, STYLE_SUFFIXES);
  if (r < 0.72) return doubleLast(base);
  if (r < 0.9) return swapLetters(rng, base);
  return pick(rng, STYLE_PREFIXES) + capitalize(base);
}

/** Prénom coupé et stylisé : Maxime → Maxou, Thomas → Tomz, Alexandre → Alexx. */
export const cutFirstName = (/** @type {StyleContext} */ { rng, firstNames }) =>
  applyCase(rng, stylize(rng, cutWord(rng, pick(rng, firstNames))));

/** Prénom presque entier, parfois à peine retouché (Daniel, Kevin, Caleb : très courant sur la scène). */
export const plainFirstName = (/** @type {StyleContext} */ { rng, firstNames }) => {
  const name = clean(pick(rng, firstNames));
  return applyCase(rng, chance(rng, 0.4) ? swapLetters(rng, name) : name, { lower: 0.3, upper: 0.02 });
};

/** Raccourci sans voyelles d'un nom, d'un prénom ou d'un mot : Matzer → MTZR, Shadow → shdw. */
export const noVowels = (/** @type {StyleContext} */ { rng, firstNames }) => {
  const source = pick(rng, [LAST_NAMES, firstNames, SOLO_WORDS]);
  // Quelques essais pour éviter les sources trop courtes (Ali → « al »).
  let short = "";
  for (let i = 0; i < 5 && short.length < 3; i++) short = devowel(pick(rng, source));
  return applyCase(rng, short, { upper: 0.45, lower: 0.45 });
};

/** Sigle de 3-4 lettres : initiales (prénom, nom, mot), parfois lettre doublée comme CRR ou KNS. */
export const acronym = (/** @type {StyleContext} */ { rng, firstNames }) => {
  const letters = [pick(rng, firstNames), pick(rng, LAST_NAMES), pick(rng, SOLO_WORDS)].map((w) => clean(w)[0]);
  if (chance(rng, 0.4)) letters[2] = letters[1]; // CRR, MTT
  else if (chance(rng, 0.3)) letters.push(CONSONANTS[randInt(rng, 0, CONSONANTS.length - 1)]);
  return applyCase(rng, letters.join(""), { upper: 0.6, lower: 0.4 });
};

/** Personnage d'animé, tel quel ou retouché : Yoriichi, Kyotaro, Gojoo, Sukunaa, Itachii. */
export const animeCharacter = (/** @type {StyleContext} */ { rng }) => {
  const name = clean(pick(rng, ANIME_NAMES));
  const r = rng();
  const styled = r < 0.55 ? name : r < 0.75 ? doubleLast(name) : r < 0.9 ? cutWord(rng, name) + pick(rng, ["", "o", "x", "z", "i"]) : swapLetters(rng, name);
  return applyCase(rng, styled, { lower: 0.3, upper: 0.03 });
};

/** Nom composé de deux mots : MonkeyMoon, FairyPeak, CrispyFox, LazyPanda. */
export const compoundWords = (/** @type {StyleContext} */ { rng }) => {
  const head = pick(rng, COMPOUND_HEADS);
  // Allitération une fois sur deux quand c'est possible (Monkey Moon, Fairy Fox).
  const sameLetter = COMPOUND_TAILS.filter((t) => t[0] === head[0] && t !== head);
  const tail = sameLetter.length && chance(rng, 0.5) ? pick(rng, sameLetter) : pick(rng, COMPOUND_TAILS.filter((t) => t !== head));
  return chance(rng, 0.25) ? (head + tail).toLowerCase() : head + tail;
};

/** Mot « gamer » seul, stylisé : Blaze, Nitroo, Kairox, xVenom. */
export const gamerWord = (/** @type {StyleContext} */ { rng }) => applyCase(rng, stylize(rng, pick(rng, SOLO_WORDS)));

/** Équipe e-sport préférée à 11 ans + prénom ou mot : KcNoah, NaviTom, FazeLeo, VitaZen. */
export const favoriteTeam = (/** @type {StyleContext} */ { rng, firstNames }) => {
  const { tag } = pick(rng, ESPORT_TEAMS);
  const word = clean(pick(rng, chance(rng, 0.7) ? firstNames : SOLO_WORDS));
  // Base courte (3-4 lettres) pour que le nom de l'équipe reste lisible : KcNoah, NaviTom, FazeLeo.
  const core = capitalize((word.length <= 4 ? word : cutWord(rng, word).slice(0, 4)).toLowerCase());
  return chance(rng, 0.85) ? tag + core : core + tag;
};

/** Nom inventé de 2-3 syllabes, sonorité pro (Vatira, Atow, Kairo, Zyrex). */
export const inventedName = (/** @type {StyleContext} */ { rng }) => {
  const count = chance(rng, 0.75) ? 2 : 3;
  let name = "";
  for (let i = 0; i < count; i++) {
    const onset = i === 0 && chance(rng, 0.15) ? "" : pick(rng, SYLLABLE_ONSETS);
    name += onset + pick(rng, SYLLABLE_VOWELS) + (i === count - 1 ? pick(rng, SYLLABLE_CODAS) : "");
  }
  return applyCase(rng, name, { lower: 0.4, upper: 0.02 });
};

/** Tous les styles, par nom. */
export const STYLES = /** @type {const} */ ({
  cutFirstName, plainFirstName, noVowels, acronym, animeCharacter, compoundWords, gamerWord, favoriteTeam, inventedName,
});

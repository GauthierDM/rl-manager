// @ts-check
// Transformations de texte communes aux styles de pseudos. Fonctions pures.
import { pick, chance } from "./random.js";

/** @typedef {import("./random.js").Rng} Rng */

const VOWELS = /[aeiouy]/i;

/** Retire les accents et tout ce qui n'est pas lettre ou chiffre. */
export const clean = (/** @type {string} */ s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]/g, "");

/** Première lettre en majuscule, le reste inchangé. */
export const capitalize = (/** @type {string} */ s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export const isVowel = (/** @type {string} */ c) => VOWELS.test(c);

/**
 * Raccourci sans voyelles : garde la première lettre, retire les autres voyelles et les lettres doublées
 * (Matzer → Mtzr, Shadow → Shdw, Kaizen → Kzn).
 */
export function devowel(/** @type {string} */ word) {
  const w = clean(word).toLowerCase();
  let out = w[0] ?? "";
  for (const c of w.slice(1)) if (!isVowel(c) && c !== out[out.length - 1]) out += c;
  return out;
}

/**
 * Coupe un prénom ou un mot après sa première syllabe forte : Maxime → Max, Thomas → Tom, Alexandre → Alex,
 * Yoriichi → Yori. Garde au moins 3 lettres.
 */
export function cutWord(/** @type {Rng} */ rng, /** @type {string} */ word) {
  const w = clean(word);
  if (w.length <= 4) return w;
  // Fin de coupe : juste après la première consonne qui suit une voyelle (Max|ime, Tom|as), parfois une lettre plus loin.
  let end = 0;
  for (let i = 1; i < w.length; i++) {
    if (isVowel(w[i - 1]) && !isVowel(w[i])) {
      end = i + 1;
      break;
    }
  }
  if (end < 3) end = 3;
  if (chance(rng, 0.35) && end + 1 < w.length) end += 1;
  return w.slice(0, Math.min(end, w.length));
}

/** Remplacements de lettres « gamer » : c → k, s → z, i → y en fin de mot, ph → f… */
export function swapLetters(/** @type {Rng} */ rng, /** @type {string} */ word) {
  const rules = [
    [/c(?=[aou]|$)/i, "k"],
    [/s$/i, "z"],
    [/i$/i, "y"],
    [/ph/i, "f"],
    [/ck/i, "k"],
    [/qu/i, "k"],
    [/x$/i, "xx"],
  ];
  const [from, to] = /** @type {[RegExp, string]} */ (pick(rng, rules));
  return word.replace(from, (m) => (m[0] === m[0].toUpperCase() ? to.toUpperCase() : to));
}

/** Double la dernière lettre (Tom → Tomm, Leo → Leoo) : très courant dans les pseudos (swiftt, Lostt, Snowyy). */
export const doubleLast = (/** @type {string} */ w) => w + w[w.length - 1];

/** Casse finale d'un pseudo : minuscules (zen, crr), Capitalisé (Vatira) ou MAJUSCULES pour les sigles courts. */
export function applyCase(/** @type {Rng} */ rng, /** @type {string} */ name, /** @type {{ upper?: number, lower?: number }} */ odds = {}) {
  // Majuscules réservées aux pseudos courts (CRR, MTZR) : « KYAITRESIO » ne ressemble à rien.
  const upper = name.length <= 5 ? (odds.upper ?? (name.length <= 4 ? 0.15 : 0.03)) : 0;
  const lower = odds.lower ?? 0.35;
  const r = rng();
  if (r < upper) return name.toUpperCase();
  if (r < upper + lower) return name.toLowerCase();
  return capitalize(name);
}

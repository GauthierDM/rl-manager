// @ts-check
// Lettres du logo et indices tirés du nom de l'équipe.
import { COLOR_BY_WORD, EMBLEM_BY_WORD } from "./data/keywords.js";

// Mots génériques ignorés pour les initiales (« Team Nova Esports » → « N »), sauf s'il ne reste qu'eux.
const GENERIC_WORDS = new Set(["team", "esports", "esport", "e-sports", "gaming", "club", "fc", "clan", "the", "academy", "gg"]);

/** Échappe un texte pour SVG / XML. */
export const escapeXml = (/** @type {string} */ text) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c] ?? c);

/** Retire les accents : « Équipe » → « Equipe ». */
const stripAccents = (/** @type {string} */ text) => text.normalize("NFD").replace(/[̀-ͯ]/g, "");

/**
 * Lettres du logo : sigle court gardé tel quel (« G2 », « BIG »), sinon initiales des mots utiles.
 * @param {string} name
 * @param {number} max nombre maximum de lettres (1 à 3)
 */
export function monogram(name, max = 3) {
  const words = stripAccents(name)
    .replace(/[^A-Za-z0-9 ]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "";
  const useful = words.filter((w) => !GENERIC_WORDS.has(w.toLowerCase()));
  const kept = useful.length > 0 ? useful : words;
  if (kept.length === 1) {
    const word = kept[0];
    return (word.length <= max ? word : word[0]).toUpperCase();
  }
  return kept.map((w) => w[0]).join("").slice(0, max).toUpperCase();
}

/**
 * Emblème et couleur suggérés par les mots du nom (premier mot reconnu).
 * @returns {{ emblem?: string, color?: string }}
 */
export function nameHints(/** @type {string} */ name) {
  const words = stripAccents(name).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return {
    emblem: words.map((w) => EMBLEM_BY_WORD.get(w)).find(Boolean),
    color: words.map((w) => COLOR_BY_WORD.get(w)).find(Boolean),
  };
}

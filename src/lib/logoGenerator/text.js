// @ts-check
// Lettres du logo et indices tirés du nom de l'équipe.
import { COLOR_BY_WORD, EMBLEM_BY_WORD, MASCOT_BY_WORD } from "./data/keywords.js";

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
 * Mot court du logotype (2 à 8 caractères) : un sigle ou un mot bref du nom (« Rift », « NRG »),
 * sinon les initiales des mots utiles, sinon les 4 premières lettres.
 */
export function shortWord(/** @type {string} */ name) {
  const words = stripAccents(name).replace(/[^A-Za-z0-9 ]+/g, " ").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  const useful = words.filter((w) => !GENERIC_WORDS.has(w.toLowerCase()));
  const kept = useful.length > 0 ? useful : words;
  const brief = kept.find((w) => w.length >= 2 && w.length <= 8);
  if (brief) return brief.toUpperCase();
  if (kept.length >= 2) return kept.map((w) => w[0]).join("").slice(0, 4).toUpperCase();
  return (kept[0] ?? "").slice(0, 4).toUpperCase();
}

/** Mots du nom en capitales, sans accents ni ponctuation (« we don't know » → WE DONT KNOW). */
const upperWords = (/** @type {string} */ name) => stripAccents(name).replace(/['’]/g, "").replace(/[^A-Za-z0-9]+/g, " ").trim().toUpperCase().split(/\s+/).filter(Boolean);
const usefulWords = (/** @type {string} */ name) => {
  const words = upperWords(name);
  const useful = words.filter((w) => !GENERIC_WORDS.has(w.toLowerCase()));
  return useful.length > 0 ? useful : words;
};

/** Mot raccourci : gardé jusqu'à `max` lettres, sinon première lettre et consonnes (« Heartless » → HRT). */
function squeeze(/** @type {string} */ word, /** @type {number} */ max, /** @type {number} */ size) {
  if (word.length <= max) return word;
  const bare = word[0] + word.slice(1).replace(/[AEIOUY]/g, "").replace(/(.)\1+/g, "$1");
  return (bare.length >= size ? bare : word).slice(0, size);
}

/** Lettres d'un lettrage (2 à 5) : initiales d'un nom de trois ou quatre mots, sinon le premier mot, raccourci s'il est long. */
export function letteringLetters(/** @type {string} */ name) {
  const words = usefulWords(name);
  if (words.length === 3 || words.length === 4) return words.map((w) => w[0]).join("");
  return squeeze(words.find((w) => w.length >= 2) ?? words[0] ?? "", 5, 3);
}

/** Mot sous une mascotte (6 caractères au plus) : le premier mot, coupé après une consonne ou une voyelle s'il est long. */
export function comboWord(/** @type {string} */ name) {
  const word = usefulWords(name).find((w) => w.length >= 2) ?? usefulWords(name)[0] ?? "";
  return word.length <= 6 ? word : word.slice(0, 5);
}

/** Nom complet s'il tient sur un ruban (14 caractères), sinon son mot court. */
export function ribbonName(/** @type {string} */ name) {
  const full = usefulWords(name).join(" ");
  return full.length <= 14 ? full : shortWord(name);
}

/** Textes d'un écusson : le nom en haut, le mot générique ou le second mot en bas. */
export function patchTexts(/** @type {string} */ name) {
  const words = usefulWords(name);
  const generic = upperWords(name).some((w) => GENERIC_WORDS.has(w.toLowerCase()) && w !== "THE");
  const full = words.join(" ");
  if (words.length === 2 && full.length > 12 && !generic) return { top: words[0], bottom: words[1] };
  return { top: full.length <= 14 ? full : shortWord(name), bottom: tagWord(name) };
}

/** Petit mot du logotype empilé : le mot générique du nom (« Nova Esports » → ESPORTS), sinon ESPORTS. */
export function tagWord(/** @type {string} */ name) {
  const words = stripAccents(name).toLowerCase().split(/[^a-z0-9-]+/);
  const found = words.find((w) => ["esports", "gaming", "club", "team", "academy", "fc", "clan"].includes(w));
  return (found ?? "esports").toUpperCase();
}

/**
 * Mascotte, emblème et couleur suggérés par les mots du nom (premier mot reconnu).
 * La mascotte se cherche aussi à l'intérieur d'un mot collé (« Sigmawolfgang » → loup).
 * @returns {{ mascot?: string, emblem?: string, color?: string }}
 */
export function nameHints(/** @type {string} */ name) {
  const words = stripAccents(name).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const inside = () => [...MASCOT_BY_WORD].find(([key]) => key.length >= 4 && words.some((w) => w.includes(key)))?.[1];
  return {
    mascot: words.map((w) => MASCOT_BY_WORD.get(w)).find(Boolean) ?? inside(),
    emblem: words.map((w) => EMBLEM_BY_WORD.get(w)).find(Boolean),
    color: words.map((w) => COLOR_BY_WORD.get(w)).find(Boolean),
  };
}

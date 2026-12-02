// Traduction de l'interface (anglais par défaut, français au choix).
// Les clés sont les textes anglais eux-mêmes : t("Play season") rend la phrase anglaise telle quelle,
// ou sa traduction si la langue active en a une. Un texte sans traduction reste en anglais.
// Paramètres : t("Season {n}", { n: 3 }).
import { FR } from "./locales/fr.js";

/** @typedef {"en" | "fr"} Lang */

/** Langues proposées dans le sélecteur, dans l'ordre d'affichage. */
export const LANGUAGES = /** @type {const} */ ({ en: "English", fr: "Français" });
const DEFAULT_LANG = /** @type {Lang} */ ("en");
const STORAGE_KEY = "rlManager.lang";
/** @type {Record<Lang, Record<string, string>>} */
const DICTIONARIES = { en: {}, fr: FR };

/** @returns {Lang} */
function readStoredLang() {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v && v in LANGUAGES ? /** @type {Lang} */ (v) : DEFAULT_LANG;
  } catch {
    return DEFAULT_LANG; // stockage bloqué (navigation privée) : langue par défaut
  }
}

let currentLang = readStoredLang();

/** @returns {Lang} */
export const getLang = () => currentLang;

/**
 * Change de langue, la mémorise et recharge la page : chaque écran est redessiné dans la nouvelle langue
 * sans que les vues aient à gérer un changement à chaud.
 * @param {string} lang
 */
export function setLang(lang) {
  if (!(lang in LANGUAGES) || lang === currentLang) return;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* rien à faire : le choix ne survivra pas au rechargement */
  }
  location.reload();
}

/** Remplace {nom} par params.nom ; un paramètre absent laisse le repère tel quel. */
const fill = (template, params) =>
  params ? template.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m)) : template;

/**
 * Traduit une clé (texte anglais) dans la langue active.
 * @param {string} key
 * @param {Record<string, string | number>} [params]
 */
export function t(key, params) {
  return fill(DICTIONARIES[currentLang][key] ?? key, params);
}

// ---------- Textes déjà assemblés en anglais (messages de sim/, libellés de tournament/) ----------

/** @type {Array<{ re: RegExp, names: string[], key: string }> | null} */
let patterns = null;

// Chaque clé à paramètres devient une expression régulière : "Upper QF {n}" -> /^Upper QF (.+?)$/.
// Les plus longues d'abord, pour que la clé la plus précise gagne.
function buildPatterns() {
  const escapeRe = (s) => s.replace(/[.*+?^$()|[\]\\]/g, "\\$&");
  return Object.keys(DICTIONARIES[currentLang])
    .filter((k) => /\{\w+\}/.test(k))
    .sort((a, b) => b.length - a.length)
    .map((key) => {
      const names = [];
      const body = escapeRe(key).replace(/\\?\{(\w+)\\?\}/g, (_, n) => (names.push(n), "(.+?)"));
      return { re: new RegExp(`^${body}$`), names, key };
    });
}

/**
 * Traduit un texte produit en anglais par la logique du jeu (ex. "The club wants 450K.", "Lower R1 · 2").
 * Cherche d'abord la clé exacte, puis une clé à paramètres qui correspond ; sinon rend le texte tel quel.
 * @param {string} text
 */
export function tr(text) {
  if (currentLang === DEFAULT_LANG || !text) return text ?? "";
  const dict = DICTIONARIES[currentLang];
  if (dict[text]) return dict[text];
  patterns ??= buildPatterns();
  for (const { re, names, key } of patterns) {
    const m = re.exec(text);
    // Les valeurs capturées (noms, nombres, lettres de groupe) sont reprises telles quelles.
    if (m) return t(key, Object.fromEntries(names.map((n, i) => [n, m[i + 1]])));
  }
  return text;
}

// ---------- Page statique (index.html) ----------

/**
 * Traduit les éléments marqués dans la page :
 * - data-i18n : le contenu HTML de l'élément (sa version anglaise, espaces normalisés, sert de clé) ;
 * - data-i18n-attr="placeholder,aria-label" : les attributs listés.
 * @param {ParentNode} [root]
 */
export function translatePage(root = document) {
  document.documentElement.lang = currentLang;
  if (currentLang === DEFAULT_LANG) return;
  root.querySelectorAll("[data-i18n]").forEach((el) => {
    el.innerHTML = t(el.innerHTML.trim().replace(/\s+/g, " "));
  });
  root.querySelectorAll("[data-i18n-attr]").forEach((el) => {
    for (const attr of el.getAttribute("data-i18n-attr").split(",")) {
      const value = el.getAttribute(attr.trim());
      if (value) el.setAttribute(attr.trim(), t(value));
    }
  });
}

/**
 * Branche un <select> sur la langue active.
 * @param {HTMLSelectElement} select
 */
export function mountLanguageSelect(select) {
  select.innerHTML = Object.entries(LANGUAGES)
    .map(([code, name]) => `<option value="${code}"${code === currentLang ? " selected" : ""}>${name}</option>`)
    .join("");
  select.onchange = () => setLang(select.value);
}

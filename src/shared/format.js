import { t, getLang } from "./i18n/i18n.js";

// Échappe le HTML pour éviter qu'un nom d'équipe casse la page.
export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Ordinal : 1st, 2nd, 3rd, 4th... (en français : 1er, 2e, 3e...).
export const ordinal = (n) => {
  if (getLang() === "fr") return n === 1 ? "1er" : `${n}e`;
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

/** Place d'un tournoi : « 1er », « 2e », puis la tranche partagée « 3-4 ». range : placeRange (domain/competition/placeRange.js). */
export const rangeText = ([from, to]) => (from === to ? ordinal(from) : `${from}-${to}`);
/** La même en toutes lettres : « Top 3-4 ». */
export const topText = ([from, to]) => (from === 1 ? t("Winner") : from === to ? ordinal(from) : `Top ${from}-${to}`);

// Tri par points (objet id -> points), puis par rating.
export const sortByPoints = (list, points) =>
  [...list].sort((a, b) => (points[b.id] ?? 0) - (points[a.id] ?? 0) || b.rating - a.rating);

/**
 * Montant en milliers de dollars, lisible : 900 -> "$900K", 1000 -> "$1M", 1540 -> "$1.5M", -300 -> "-$300K".
 * @param {number} thousands
 */
export function formatMoney(thousands) {
  const k = Math.round(thousands);
  const sign = k < 0 ? "-" : "";
  const abs = Math.abs(k);
  if (abs < 1000) return `${sign}$${abs}K`;
  const millions = Math.round(abs / 100) / 10;
  return `${sign}$${Number.isInteger(millions) ? millions : millions.toFixed(1)}M`;
}

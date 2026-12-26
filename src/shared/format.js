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

// Plus petite puissance de 2 >= n.
export const nextPow2 = (n) => {
  let p = 1;
  while (p < n) p *= 2;
  return p;
};

// "Top N" selon la place : 1 -> Top 1 (winner), 5 -> Top 8, etc.
export const topText = (place) => (place === 1 ? t("Top 1 (winner)") : `Top ${nextPow2(place)}`);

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

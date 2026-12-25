// @ts-check
// Stats d'un joueur en barres : point fort (85 et plus) en vert, point faible (moins de 60) en rouge.
import { t } from "../../shared/i18n/i18n.js";

/** @type {Record<string, string>} */
export const STAT_LABEL = { attack: "Attack", defense: "Defense", goalkeeping: "Goalkeeping", mechanics: "Mechanics", gameSpeed: "Game speed", reactivity: "Reactivity", mental: "Mental", pressure: "Pressure" };
const STRONG = 85;
const WEAK = 60;

/** @param {any} p */
export const statBarsHTML = (p) => `<div class="bars">${Object.keys(STAT_LABEL).filter((k) => p.stats?.[k] != null).map((k) => {
  const v = Math.round(p.stats[k]);
  return `<div><span>${t(STAT_LABEL[k])}</span><i class="${v >= STRONG ? "is-strong" : v < WEAK ? "is-weak" : ""}"><b style="width:${v}%"></b></i><strong>${v}</strong></div>`;
}).join("")}</div>`;

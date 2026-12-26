// Qualifs ouvertes d'un Open (Gauthier 04/12/2026) : tableau à double élimination jusqu'à 32, une colonne par tour.
// Utilisé par la fenêtre du bracket (matchs déjà joués) et par la page de l'Open (saison terminée).
// Une ligne = { id, label, a, b, scoreA, scoreB, winnerId }, comme view.log (app/liveSeason.js).
import { teamById } from "../../app/state.js";
import { t } from "../../shared/i18n/i18n.js";
import { logoHTML } from "../components/logo.js";
import { teamLinkHTML } from "../components/teamLink.js";

/** Tours du tableau, dans l'ordre joué ; les vainqueurs de l'Upper tour 2 et du dernier tour de Lower passent en phase suisse. */
const ROUNDS = [
  { prefix: "u1-", title: "Upper round 1" },
  { prefix: "u2-", title: "Upper round 2", advance: true },
  { prefix: "l1-", title: "Lower round 1" },
  { prefix: "l2-", title: "Lower round 2", advance: true },
  { prefix: "l3-", title: "Lower round 3", advance: true }, // Opens 2, 3, 5 et 6
];

/** Vrai pour un match du tableau à double élimination des qualifs (ids u1-1 à l3-8, voir tournament/formats/qualifier.js). */
export const isQualifierLine = (/** @type {{ id?: string | null }} */ line) => /^(u[12]|l[123])-\d+$/.test(line.id ?? "");

/** Match compact : deux équipes, score, gagnant en clair (classes .mm de liveMatch.css). */
export function miniMatchHTML(l, uid, played = true) {
  const side = (id, score) => {
    const team = teamById(id);
    const cls = [played && l.winnerId === id ? "won" : "", id === uid ? "mine" : ""].join(" ").trim();
    return `<div class="mm-row ${cls}">${logoHTML(team)}<span>${teamLinkHTML(team)}</span><b>${played ? score : ""}</b></div>`;
  };
  return `<div class="mm">${side(l.a, l.scoreA)}${side(l.b, l.scoreB)}</div>`;
}

/**
 * Tableau à double élimination des qualifs : une colonne par tour. mineOnly : seulement les matchs de l'utilisateur
 * dans chaque colonne (le tableau complet fait 80 matchs).
 */
export function qualifierBracketHTML(lines, uid, { mineOnly = false } = {}) {
  const long = lines.some((l) => l.id?.startsWith("l3-"));
  const columns = ROUNDS.map((r) => {
    const all = lines.filter((l) => l.id?.startsWith(r.prefix));
    const shown = mineOnly ? all.filter((l) => l.a === uid || l.b === uid) : all;
    if (!all.length) return "";
    const note = r.advance && !(long && r.prefix === "l2-") ? `<p class="hint">${t("Winners go to the Swiss stage.")}</p>` : "";
    const body = shown.length ? shown.map((l) => miniMatchHTML(l, uid)).join("") : `<p class="hint">${t("{n} matches", { n: all.length })}</p>`;
    return `<div class="sw-col"><div class="bk-title">${t(r.title)}</div>${note}${body}</div>`;
  }).join("");
  return `<div class="sw-grid">${columns}</div>`;
}

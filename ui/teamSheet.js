// @ts-check
// Fiche équipe commune : un nom d'équipe cliquable (teamLinkHTML) ouvre cette fiche dans une modale,
// où qu'il soit affiché (classements, brackets, historiques, mercato, onglet Rosters...).
// Un seul écouteur sur le document : les vues n'ont qu'à produire le lien.
import { state, teamById } from "../core/state.js";
import { esc, formatMoney } from "../core/format.js";
import { t } from "../core/i18n.js";
import { logoHTML } from "./logo.js";
import { lineupIds, teamRating, squadOf } from "../sim/lineup.js";
import { overall } from "../data/loader.js";
import { coachingOf } from "../sim/coach.js";
import { noteOf } from "../sim/stats.js";
import { assignedPosition } from "../sim/positions.js";
import { POSITIONS } from "../data/playerRules.js";
import { lastSeason, titlesOf } from "../sim/career.js";
import { liveRun } from "../season/liveSeason.js";
import { championOrgs, majorsOf, realMajorTitles, regionalsOf, worldsOf } from "../data/honours.js";
import { injuryEventsLeft, isIll } from "../sim/injuries.js";
import { playerNameHTML, teamFlag, orgFlagByName } from "./flag.js";
import { academyInfoButtonHTML, openAcademyRecap } from "./academyRecapModal.js";

// Paliers de note, mêmes seuils que ui/homeView.js (90 vert, 85 or, 81 bleu, sous 75 atténué).
const tierClass = (/** @type {number} */ v) => (v >= 90 ? "ovr--elite" : v >= 85 ? "ovr--gold" : v >= 81 ? "ovr--blue" : v < 75 ? "ovr--low" : "");

/** Note dans une pastille colorée selon son palier. */
export function ratingPill(/** @type {number | null | undefined} */ value) {
  if (value == null || Number.isNaN(+value)) return `<span class="dim">-</span>`;
  const v = Math.round(value);
  const cls = tierClass(v);
  return `<span class="ovr${cls ? ` ${cls}` : ""}">${v}</span>`;
}

/** Équipe retrouvée par son nom (titres réels, palmarès) : null si elle n'existe plus dans le jeu. */
export function teamByName(/** @type {string} */ name) {
  const key = String(name ?? "").trim().toLowerCase();
  return key ? state.teams.find((x) => x.name.toLowerCase() === key) ?? null : null;
}

/**
 * Nom d'équipe cliquable qui ouvre sa fiche. Accepte l'équipe, son id ou son nom.
 * Sans équipe connue (org disparue, TBD), renvoie le texte seul.
 * @param {any} teamOrId
 * @param {{ fallback?: string, cls?: string }} [opts]
 */
export function teamLinkHTML(teamOrId, { fallback = "", cls = "" } = {}) {
  const team = typeof teamOrId === "string" ? teamById(teamOrId) ?? teamByName(teamOrId) : teamOrId;
  if (!team) {
    const text = fallback || (typeof teamOrId === "string" ? teamOrId : "");
    return `${orgFlagByName(text)}${esc(text)}`; // org du palmarès disparue du jeu : drapeau seul
  }
  const label = t("Open the {team} team sheet", { team: team.name });
  return `${teamFlag(team)}<span class="team-link${cls ? ` ${cls}` : ""}" role="button" tabindex="0" data-team-id="${esc(team.id)}" title="${esc(label)}">${esc(team.name)}</span>`;
}

/** Stats affichées : saison en cours dès qu'elle a commencé, sinon la dernière jouée (comme app.js). */
const shownStats = () => liveRun()?.seasonStats ?? lastSeason()?.players ?? {};

const posShort = (/** @type {any} */ p) => t(POSITIONS.short[assignedPosition(p)]);

/**
 * Membres d'une équipe classés : titulaires, remplaçants, coach.
 * @param {any} team
 */
export function rosterGroups(team) {
  // Titulaires dans l'ordre des postes : 1st, 2nd, 3rd man.
  const posIndex = (/** @type {string} */ id) => POSITIONS.list.indexOf(assignedPosition(state.players[id]));
  const starters = lineupIds(team, state.players).sort((a, b) => posIndex(a) - posIndex(b));
  const startSet = new Set(starters);
  const byOvr = (/** @type {string} */ a, /** @type {string} */ b) => overall(state.players[b]) - overall(state.players[a]);
  // Réserve : joueurs sous contrat au-delà de 3 + 1 (sim/lineup.js) ; banc : le remplaçant et les titulaires blessés.
  const squad = squadOf(team, state.players);
  const reserve = squad.reserve.filter((id) => !startSet.has(id)).sort(byOvr);
  const bench = team.playerIds.filter((/** @type {string} */ id) => !startSet.has(id) && !reserve.includes(id)).sort(byOvr);
  const coach = team.coachId ? state.players[team.coachId] : null;
  return { starters, bench, reserve, coach, coachPlays: !!coach && startSet.has(coach.id) };
}

/** Titres de l'org, réels + carrière (data/honours.js) : Worlds, Majors et Régionales (saison en cours comprise). */
function titlesOfTeam(/** @type {any} */ team) {
  const nameOf = (/** @type {string} */ id) => teamById(id)?.name ?? id;
  const row = championOrgs(state.career?.history, nameOf, (/** @type {number} */ n) => String(n), state.career?.currentRun?.run).find((o) => o.org.toLowerCase() === team.name.toLowerCase());
  return row ? { worlds: worldsOf(row), majors: majorsOf(row), regionals: regionalsOf(row) } : { worlds: 0, majors: 0, regionals: 0 };
}

/** Rôle affiché dans l'effectif. */
export const ROLE_LABEL = { starter: "Starter", bench: "Bench", reserve: "Reserve" };

/** Mention d'un joueur prêté : « prêté par X » chez son hôte. */
export function loanTag(/** @type {any} */ p) {
  if (!p?.loan) return "";
  const from = state.teams.find((x) => x.id === p.loan.fromTeamId)?.name ?? p.loan.fromTeamId;
  return ` <span class="tag" title="${esc(t("He plays here until the end of the season: no titles or cash prizes with this club."))}">${esc(t("On loan from {team}", { team: from }))}</span>`;
}

function injuryTag(/** @type {any} */ p) {
  const left = injuryEventsLeft(p);
  return left ? ` <span class="injury">${isIll(p) ? t("Long illness") : t("Injured")} · ${left}</span>` : "";
}

function memberRow(/** @type {any} */ p, /** @type {string} */ role, /** @type {any} */ sp, coach = false) {
  return `<tr><td><b>${playerNameHTML(p)}</b>${injuryTag(p)}</td><td><span class="role${role === "starter" ? " role--starter" : ""}">${
    coach ? t("Coach · {value} coaching", { value: Math.round(coachingOf(p)) }) : `${t(ROLE_LABEL[role] ?? "Bench")} · ${posShort(p)}${loanTag(p)}`
  }</span></td><td class="num">${p.age ?? "-"}</td><td class="num">${coach ? `<span class="dim">–</span>` : ratingPill(overall(p))}</td><td class="num">${ratingPill(coach ? p.coachPotential : p.potential)}</td><td class="num">${p.contract?.seasonsLeft ?? "-"}</td><td class="num">${realMajorTitles(p.name) + titlesOf(p.id).majors || `<span class="dim">0</span>`}</td><td class="num">${noteOf(sp[p.id])}</td></tr>`;
}

/** Contenu de la fiche d'une équipe. */
export function teamSheetHTML(/** @type {any} */ team) {
  const sp = shownStats();
  const { starters, bench, reserve, coach, coachPlays } = rosterGroups(team);
  const last = lastSeason();
  const live = liveRun();
  const points = live?.run?.totals?.[team.id] ?? last?.totals?.[team.id];
  const budget = state.career?.budgets?.[team.id];
  const mine = team.id === state.career?.userTeamId;
  const titles = titlesOfTeam(team);
  const rows = [
    ...starters.map((id) => memberRow(state.players[id], "starter", sp, id === team.coachId)),
    ...bench.map((/** @type {string} */ id) => memberRow(state.players[id], "bench", sp)),
    ...reserve.map((/** @type {string} */ id) => memberRow(state.players[id], "reserve", sp)),
    ...(coach && !coachPlays ? [memberRow(coach, "coach", sp, true)] : []),
  ].join("");
  const fig = (/** @type {string} */ label, /** @type {string} */ value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  return `<header class="ts-head">
      ${logoHTML(team)}
      <div class="ts-id">
        <h2>${teamFlag(team)}${esc(team.name)}${mine ? ` <span class="tag">${t("Your club")}</span>` : ""}</h2>
        <p class="dim">${esc(team.region)}${team.org === false ? ` · ${t("(no org)")}` : ""}</p>
      </div>
      ${academyInfoButtonHTML(team)}
      <button type="button" class="btn btn--quiet ts-close" data-close aria-label="${t("Close")}">✕</button>
    </header>
    <dl class="summary-figures ts-figures">
      ${fig(t("Team rating"), ratingPill(teamRating(team, state.players)))}
      ${fig(t("Coaching"), coach ? String(Math.round(coachingOf(coach))) : `<span class="dim">-</span>`)}
      ${fig(t("Worlds won"), String(titles.worlds))}
      ${fig(t("Majors won"), String(titles.majors))}
      ${fig(t("Regionals won"), String(titles.regionals))}
      ${points != null ? fig(t("Season points"), String(points)) : ""}
      ${budget != null ? fig(t("Budget"), formatMoney(budget)) : ""}
    </dl>
    <div class="scroll"><table class="sheet">
      <thead><tr><th>${t("Player")}</th><th>${t("Role")}</th><th class="num">${t("Age")}</th><th class="num">OVR</th><th class="num">${t("Pot.")}</th><th class="num">${t("Contract")}</th><th class="num" title="${t("Majors won, real and career")}">Majors</th><th class="num">${t("Note")}</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
    ${coach ? "" : `<p class="hint">${t("No coach.")}</p>`}`;
}

/** @type {HTMLDialogElement | null} */
let dialog = null;

function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.className = "team-dialog";
  dialog.addEventListener("click", (e) => {
    const el = /** @type {HTMLElement} */ (e.target);
    if (el === dialog || el.closest?.("[data-close]")) return dialog?.close();
    // Case « Academy info » : le récap de l'académie s'ouvre par-dessus la fiche (ui/academyRecapModal.js).
    const recap = /** @type {HTMLElement | null} */ (el.closest?.("[data-academy-recap]"));
    if (recap) openAcademyRecap(/** @type {string} */ (recap.dataset.academyRecap));
  });
  document.body.append(dialog);
  return dialog;
}

/** Ouvre la fiche d'une équipe (par id). */
export function openTeamSheet(/** @type {string} */ id) {
  const team = teamById(id);
  if (!team) return;
  const d = ensureDialog();
  d.innerHTML = teamSheetHTML(team);
  if (!d.open) d.showModal();
  d.scrollTop = 0;
}

let wired = false;
/** Branche l'ouverture de la fiche sur tous les noms d'équipe du document (clic, Entrée, Espace). */
export function initTeamLinks() {
  if (wired) return;
  wired = true;
  document.addEventListener("click", (e) => {
    const link = /** @type {HTMLElement} */ (e.target).closest?.("[data-team-id]");
    if (!link) return;
    e.preventDefault();
    openTeamSheet(/** @type {string} */ (link.getAttribute("data-team-id")));
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const link = /** @type {HTMLElement} */ (e.target).closest?.(".team-link[data-team-id]");
    if (!link) return;
    e.preventDefault();
    openTeamSheet(/** @type {string} */ (link.getAttribute("data-team-id")));
  });
}

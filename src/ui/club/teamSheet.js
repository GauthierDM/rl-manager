// @ts-check
// Fiche équipe commune : un nom d'équipe cliquable (teamLinkHTML) ouvre cette fiche dans une modale,
// où qu'il soit affiché (classements, brackets, historiques, mercato, onglet Rosters...).
// Un seul écouteur sur le document : les vues n'ont qu'à produire le lien.
import { state, teamById } from "../../app/state.js";
import { ewcTrophySvg } from "../components/ewcTrophy.js";
import { isPartner } from "../season/leagueView.js";
import { CUP_NAME } from "../../domain/rules/cupName.js";
import { esc, formatMoney } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { logoHTML } from "../components/logo.js";
import { potPill } from "../components/potential.js";
import { lineupIds, teamRating, squadOf } from "../../domain/clubs/lineup.js";
import { overall } from "../../infra/persistence/loader.js";
import { coachingOf } from "../../domain/clubs/coachInfluence.js";
import { noteOf } from "../../domain/competition/match/stats.js";
import { assignedPosition } from "../../domain/players/positions.js";
import { POSITIONS } from "../../domain/rules/playerRules.js";
import { lastSeason, titlesOf } from "../../app/career.js";
import { liveRun } from "../../app/liveSeason.js";
import { championOrgs, majorsOf, realMajorTitles, regionalsOf, worldsOf } from "../../domain/history/honours.js";
import { injuryEventsLeft, absenceLabel } from "../../domain/players/injuries.js";
import { ratingPill } from "../components/teamLink.js";
import { playerNameHTML, teamFlag, orgFlagByName } from "../components/flag.js";
import { academyInfoButtonHTML, openAcademyRecap } from "../academy/academyRecapModal.js";
import { withFace } from "../components/face.js";
import { canFund, openFundModal } from "../academy/fundModal.js";
import { hasAcademyRecap } from "../../domain/academy/academyRecap.js";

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
  return row ? { worlds: worldsOf(row), majors: majorsOf(row), regionals: regionalsOf(row), ewc: row.ewc, challengers: row.challengers } : { worlds: 0, majors: 0, regionals: 0, ewc: 0, challengers: 0 };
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
  return left ? ` <span class="injury">${t(absenceLabel(p))} · ${left}</span>` : "";
}

function memberRow(/** @type {any} */ p, /** @type {string} */ role, /** @type {any} */ sp, coach = false) {
  return `<tr><td>${withFace(p, `<b>${playerNameHTML(p)}</b>${injuryTag(p)}`)}</td><td><span class="role${role === "starter" ? " role--starter" : ""}">${
    coach ? t("Coach · {value} coaching", { value: Math.round(coachingOf(p)) }) : `${t(/** @type {Record<string, string>} */ (ROLE_LABEL)[role] ?? "Bench")} · ${posShort(p)}${loanTag(p)}`
  }</span></td><td class="num">${p.age ?? "-"}</td><td class="num">${coach ? `<span class="dim">–</span>` : ratingPill(overall(p))}</td><td class="num">${coach ? ratingPill(p.coachPotential) : potPill(p)}</td><td class="num">${p.contract?.seasonsLeft ?? "-"}</td><td class="num">${realMajorTitles(p.name) + titlesOf(p.id).majors || `<span class="dim">0</span>`}</td><td class="num">${noteOf(sp[p.id])}</td></tr>`;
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
        <p class="dim">${esc(team.region)}${team.org === false ? ` · ${t("(no org)")}` : isPartner(team.id) ? ` · ${t("League partner")}` : ""}</p>
      </div>
      ${canFund(team.id) ? `<button type="button" class="btn btn--secondary" data-fund-team="${esc(team.id)}">${t("Pay for its academy")}</button>` : ""}${!canFund(team.id) || hasAcademyRecap(team.id) ? academyInfoButtonHTML(team) : ""}
      <button type="button" class="btn btn--quiet ts-close" data-close aria-label="${t("Close")}">✕</button>
    </header>
    <dl class="summary-figures ts-figures">
      ${fig(t("Team rating"), ratingPill(teamRating(team, state.players)))}
      ${fig(t("Coaching"), coach ? String(Math.round(coachingOf(coach))) : `<span class="dim">-</span>`)}
      ${fig(t("Worlds won"), String(titles.worlds))}
      ${fig(t("Majors won"), String(titles.majors))}
      ${fig(t("Regionals won"), String(titles.regionals))}
      ${titles.ewc ? fig(t("Esports World Cups won"), `<span class="is-ewc">${ewcTrophySvg(1.9)}${titles.ewc}</span>`) : ""}
      ${titles.challengers ? fig(t(CUP_NAME.won), `<span class="is-cup">${titles.challengers}</span>`) : ""}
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
    // Académie à payer : la fenêtre de choix s'ouvre par-dessus, et la fiche est redessinée une fois payée.
    const fund = /** @type {HTMLElement | null} */ (el.closest?.("[data-fund-team]"));
    if (fund) openFundModal(fund.dataset.fundTeam, () => openTeamSheet(/** @type {string} */ (fund.dataset.fundTeam)));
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

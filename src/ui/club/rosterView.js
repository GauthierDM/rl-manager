// Onglet Roster du club : effectif, rôle et poste de chaque joueur, listes des transferts et des prêts,
// offres reçues (transferts et demandes de prêt) à accepter ou refuser sur place.
// Affichage seulement : les règles sont dans sim/transfers.js, les actions dans sim/career.js (branchées par app.js).
import { state, teamById } from "../../app/state.js";
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { overall } from "../../infra/persistence/loader.js";
import { POSITIONS } from "../../domain/rules/playerRules.js";
import { LOANS } from "../../domain/rules/economy.js";
import { lineupIds, squadOf } from "../../domain/clubs/lineup.js";
import { loanedOut } from "../../domain/market/loans.js";
import { noteOf } from "../../domain/competition/match/stats.js";
import { coachingOf } from "../../domain/clubs/coachInfluence.js";
import { windowIsOpen } from "../../app/career.js";
import { assignedPosition, positionOf, positionMalus } from "../../domain/players/positions.js";
import { isListed, inContractTalks } from "../../domain/players/morale.js";
import { pendingOffers, pendingLoanOffers, isLoanListed, mustAcceptOffers } from "../../domain/market/transfers.js";
import { ROLE_LABEL } from "./teamSheet.js";
import { teamLinkHTML } from "../components/teamLink.js";
import { playerNameHTML } from "../components/flag.js";
import { ratingHTML, injuryBadge, worldTitlesOf, majorTitlesOf } from "./homeView.js";
import { withFace } from "../components/face.js";

/** Bouton d'action du Roster ; app.js lit data-roster et data-id. */
const actionButton = (action, id, label, cls = "btn--quiet") =>
  `<button type="button" class="btn ${cls}" data-roster="${action}" data-id="${esc(id)}">${label}</button>`;

/** Fenêtre ouverte : offres et demandes de prêt à afficher (sinon aucune). */
const openMarket = () => (windowIsOpen() ? state.career?.market ?? null : null);

// Bouton « Libérer » d'une ligne : actif seulement pendant une fenêtre de transferts (app.js ouvre la modale).
function releaseButton(id, coach) {
  const attrs = windowIsOpen() ? "" : ` disabled title="${t("Only during a transfer window.")}"`;
  return `<button type="button" class="btn btn--danger" data-release="${esc(id)}"${coach ? " data-coach" : ""}${attrs}>${t("Release")}</button>`;
}

// Rôle choisi dans l'effectif (sim/transfers.js setSquadRole) : automatique, titulaire, remplaçant ou réserve.
function squadRoleSelect(p) {
  const current = p.contract.role ?? "";
  const options = [["", "Auto"], ["starter", "Starter"], ["bench", "Bench"], ["reserve", "Reserve"]]
    .map(([v, l]) => `<option value="${v}"${v === current ? " selected" : ""}>${t(l)}</option>`).join("");
  const clause = p.contract.benchClause ? ` <span class="dim" title="${t("Signed with the bench clause: lower salary, plays when a starter is injured.")}">${t("bench clause")}</span>` : "";
  return `<select data-squad-role="${esc(p.id)}" aria-label="${t("Squad role of {name}", { name: esc(p.name) })}">${options}</select>${clause}`;
}

// Poste tenu (sim/transfers.js setLinePosition) : OVR de match à chaque poste, poste préféré marqué d'une étoile.
function positionSelect(p) {
  const current = assignedPosition(p);
  const options = POSITIONS.list
    .map((pos) => {
      const ovr = Math.round(overall(p) - positionMalus(p, pos));
      const star = pos === positionOf(p) ? " ★" : "";
      return `<option value="${pos}"${pos === current ? " selected" : ""}>${t(POSITIONS.label[pos])} · ${ovr}${star}</option>`;
    })
    .join("");
  return `<select data-line-position="${esc(p.id)}" aria-label="${t("Position of {name}", { name: esc(p.name) })}">${options}</select>`;
}

// Mentions d'un joueur : listé (transferts, prêts), offre en attente.
function statusTags(p, market) {
  const tags = [];
  if (isListed(p)) tags.push(t("Transfer-listed"));
  if (isLoanListed(p)) tags.push(t("Loan-listed"));
  if (market && pendingOffers(market).some((o) => o.playerId === p.id)) tags.push(t("Offer received"));
  if (market && pendingLoanOffers(market, state).some((o) => o.playerId === p.id)) tags.push(t("Loan request"));
  return tags.map((x) => `<span class="tag">${esc(x)}</span>`).join("");
}

// Actions d'un joueur : listes des transferts et des prêts (à tout moment), libération (pendant une fenêtre).
function actionsCell(p, coach) {
  if (coach) return `<td><span class="actions roster-actions">${releaseButton(p.id, true)}</span></td>`;
  // Pas de liste des transferts pendant la négociation de son contrat (Gauthier 03/12/2026).
  const talks = !isListed(p) && windowIsOpen() && inContractTalks(state.career?.market, p.id);
  const list = talks
    ? `<button type="button" class="btn btn--quiet" disabled title="${esc(t("You are negotiating his contract"))}">${t("Transfer-list")}</button>`
    : actionButton("list", p.id, t(isListed(p) ? "Unlist (transfer)" : "Transfer-list"));
  const loan = actionButton("loanList", p.id, t(isLoanListed(p) ? "Unlist (loan)" : "Loan-list"));
  return `<td><span class="actions roster-actions">${list}${loan}${releaseButton(p.id, false)}</span></td>`;
}

// Joueurs de l'utilisateur prêtés ailleurs : où ils jouent, part du salaire payée par son club.
function loanedOutRows(team) {
  return loanedOut(state.players, team.id)
    .map((p) => `<tr class="dim"><td>${withFace(p, `<b>${playerNameHTML(p)}</b>`)}</td><td><span class="role">${t("On loan at {team}", { team: esc(teamById(p.loan.toTeamId)?.name ?? p.loan.toTeamId) })}</span></td><td class="num">${p.age}</td><td class="num">${ratingHTML(overall(p))}</td><td class="num">${ratingHTML(p.potential)}</td><td class="num">${Math.round(p.stats.pressure)}</td><td class="num">${Math.round(p.stats.reactivity ?? 0)}</td><td class="num" title="${t("Your club pays {pct} % of his salary during the loan.", { pct: Math.round(100 * LOANS.ownerShare) })}">${Math.round(p.contract.salary * LOANS.ownerShare)}</td><td class="num">${p.contract.seasonsLeft}</td><td class="num">${worldTitlesOf(p)}</td><td class="num">${majorTitlesOf(p)}</td><td colspan="5" class="dim">${t("Back at the end of the season")}</td></tr>`)
    .join("");
}

/** Tableau de l'effectif (thead + tbody de #roster). */
export function rosterHTML(team, sp) {
  const market = openMarket();
  const starters = new Set(lineupIds(team, state.players));
  // Rôle prévu dans l'effectif (3 titulaires, 1 remplaçant, le reste en réserve) ; un blessé reste titulaire « prévu ».
  const squad = squadOf(team, state.players);
  const planned = (id) => (squad.starters.includes(id) ? "starter" : squad.bench.includes(id) ? "bench" : "reserve");
  const head = `<thead><tr><th>${t("Player")}</th><th>${t("Role and position")}</th><th class="num">${t("Age")}</th><th class="num">OVR</th><th class="num">${t("Pot.")}</th><th class="num">${t("Pressure")}</th><th class="num" title="${t("Reactivity: very high when young, drops from 23 and weighs 25% of OVR")}">${t("React.")}</th><th class="num">${t("Salary ($K)")}</th><th class="num">${t("Contract")}</th><th class="num" title="${t("Worlds won")}">Worlds</th><th class="num" title="${t("Majors won")}">Majors</th><th class="num">${t("Goals")}</th><th class="num">${t("Saves")}</th><th class="num">${t("Points")}</th><th class="num">${t("Note")}</th><th></th></tr></thead>`;
  const ids = [...team.playerIds, ...(team.coachId ? [team.coachId] : [])];
  // Le coach affiche sa note de coaching (impact sur la force de l'équipe, voir sim/coach.js).
  const coachLabel = (id) => (starters.has(id) ? t("Coach (plays)") : t("Coach · {value} coaching", { value: Math.round(coachingOf(state.players[id])) }));
  const rows = ids
    .map((id) => {
      const p = state.players[id];
      const s = sp[id];
      const coach = id === team.coachId;
      const roleCls = starters.has(id) ? " role--starter" : "";
      const role = coach
        ? `<span class="role${roleCls}">${coachLabel(id)}</span>`
        : `<span class="role${roleCls}">${t(ROLE_LABEL[planned(id)])}</span><span class="roster-pickers">${squadRoleSelect(p)}${positionSelect(p)}</span>`;
      return `<tr><td>${withFace(p, `<b>${playerNameHTML(p)}</b>${injuryBadge(p)}${coach ? "" : statusTags(p, market)}`)}</td><td>${role}</td><td class="num">${p.age}</td><td class="num">${coach ? `<span class="dim">–</span>` : ratingHTML(overall(p))}</td><td class="num">${ratingHTML(coach ? p.coachPotential : p.potential)}</td><td class="num">${Math.round(p.stats.pressure)}</td><td class="num">${Math.round(p.stats.reactivity ?? 0)}</td><td class="num">${p.contract.salary}</td><td class="num">${p.contract.seasonsLeft}</td><td class="num">${worldTitlesOf(p)}</td><td class="num">${majorTitlesOf(p)}</td><td class="num">${s?.goals ?? 0}</td><td class="num">${s?.saves ?? 0}</td><td class="num">${s?.points ?? 0}</td><td class="num">${noteOf(s)}</td>${actionsCell(p, coach)}</tr>`;
    })
    .join("");
  return `${head}<tbody>${rows}${loanedOutRows(team)}</tbody>`;
}

/**
 * Offres reçues pendant la fenêtre (transferts et demandes de prêt), avec Accepter / Refuser,
 * et rappel des règles des listes. Rien hors fenêtre, sauf le rappel.
 */
export function rosterOffersHTML() {
  const market = openMarket();
  const help = `<p class="hint">${t("Transfer list: the AI teams pay {pct} % less and make more offers. Loan list: clubs he would make stronger ask to take him until the end of the season (your club pays {owner} % of his salary, the host {host} %). Offers arrive at the next transfer window, or right away if it is open.", { pct: 20, owner: Math.round(100 * LOANS.ownerShare), host: Math.round(100 * LOANS.hostShare) })}</p>`;
  if (!market) return help;
  const nameOf = (id) => playerNameHTML(state.players[id] ?? { id, name: id });
  const transfers = pendingOffers(market).map((o) => `<tr><td><b>${nameOf(o.playerId)}</b></td><td>${t("Transfer")}</td><td>${teamLinkHTML(o.toTeamId, { region: true })}</td>
    <td class="num">${o.fee}</td><td class="num"><b>${o.total}</b></td>
    <td><span class="actions">${actionButton("accept", o.id, t("Accept"), "btn--primary")}${mustAcceptOffers(market) ? "" : actionButton("refuse", o.id, t("Refuse"))}</span></td></tr>`);
  const loans = pendingLoanOffers(market, state).map((o) => {
    const p = state.players[o.playerId];
    const share = Math.round(p.contract.salary * LOANS.hostShare);
    return `<tr><td><b>${nameOf(o.playerId)}</b></td><td>${t("Loan until the end of the season")}<br><span class="role">${t("The host pays {amount}K of his salary per season", { amount: share })}</span></td><td>${teamLinkHTML(o.hostId)}</td>
    <td class="num dim">–</td><td class="num dim">–</td>
    <td><span class="actions">${actionButton("acceptLoan", o.id, t("Accept"), "btn--primary")}${actionButton("refuseLoan", o.id, t("Refuse"))}</span></td></tr>`;
  });
  if (!transfers.length && !loans.length) return help;
  return `<h3>${t("Offers for your players")}</h3>
    <div class="scroll"><table class="sheet"><thead><tr><th>${t("Player")}</th><th>${t("Offer")}</th><th>${t("Club")}</th><th class="num">${t("Fee ($K)")}</th><th class="num">${t("You receive ($K)")}</th><th></th></tr></thead>
    <tbody>${transfers.join("")}${loans.join("")}</tbody></table></div>${help}`;
}

/** Offres et demandes de prêt en attente : pastille de l'onglet Roster. */
export const rosterAlertCount = () => {
  const market = openMarket();
  return market ? pendingOffers(market).length + pendingLoanOffers(market, state).length : 0;
};

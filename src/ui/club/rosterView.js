// Onglet Roster du club : effectif, rôle et poste de chaque joueur, listes des transferts et des prêts,
// offres reçues (transferts et demandes de prêt) à accepter ou refuser sur place.
// Affichage seulement : les règles sont dans sim/transfers.js, les actions dans sim/career.js (branchées par app.js).
import { state, teamById } from "../../app/state.js";
import { esc, formatMoney } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { overall } from "../../infra/persistence/loader.js";
import { POSITIONS, RELEASE } from "../../domain/rules/playerRules.js";
import { LOANS } from "../../domain/rules/economy.js";
import { lineupIds, squadOf, teamRating } from "../../domain/clubs/lineup.js";
import { loanedOut } from "../../domain/market/loans.js";
import { noteOf } from "../../domain/competition/match/stats.js";
import { coachingOf } from "../../domain/clubs/coachInfluence.js";
import { windowIsOpen } from "../../app/career.js";
import { assignedPosition, positionOf, positionMalus } from "../../domain/players/positions.js";
import { isListed, inContractTalks } from "../../domain/players/morale.js";
import { pendingOffers, pendingLoanOffers, isLoanListed, loanHosts, mustAcceptOffers, releaseCost } from "../../domain/market/transfers.js";
import { ROLE_LABEL } from "./teamSheet.js";
import { teamLinkHTML, ratingPill, tierClass } from "../components/teamLink.js";
import { playerNameHTML } from "../components/flag.js";
import { injuryBadge, worldTitlesOf, majorTitlesOf } from "./homeView.js";
import { faceHTML } from "../components/face.js";
import { stackTable } from "../components/stackTable.js";
import { statBarsHTML } from "../components/statBars.js";
import { playerLifeHTML, teamStripHTML } from "./teamLifeView.js";
import { coachAllButton } from "./coachCharge.js";
import { foldButton } from "../components/fit.js";
import { proProgress } from "../../domain/clubs/myTeam.js";
import { optionHTML, positionOptions } from "../components/dropdown.js";

/** Bouton d'action du Roster ; app.js lit data-roster et data-id. */
const actionButton = (action, id, label, cls = "btn--quiet") =>
  `<button type="button" class="btn ${cls}" data-roster="${action}" data-id="${esc(id)}">${label}</button>`;

/** Fenêtre ouverte : offres et demandes de prêt à afficher (sinon aucune). */
const openMarket = () => (windowIsOpen() ? state.career?.market ?? null : null);

// Bouton « Libérer » d'une ligne : actif seulement pendant une fenêtre de transferts (app.js ouvre la modale).
// Le prix est écrit dessus dès que la fenêtre est ouverte (Gauthier, 26/12/2026) : il dépend de la fenêtre.
function releaseButton(id, coach) {
  const market = openMarket();
  const attrs = market ? "" : ` disabled title="${t("Only during a transfer window.")}"`;
  const total = market ? releaseCost(state.players[id], market.window).total : 0;
  const label = market ? t("Release ({cost})", { cost: total ? formatMoney(total) : t("free") }) : t("Release");
  return `<button type="button" class="btn btn--danger" data-release="${esc(id)}"${coach ? " data-coach" : ""}${attrs}>${label}</button>`;
}

/** Joueur de la réserve, fenêtre ouverte : le club où le prêter, parmi ceux qu'il renforcerait. */
function loanSelect(p, role) {
  const market = openMarket();
  if (!market || role !== "reserve" || !(p.contract.seasonsLeft > 0) || p.loan) return "";
  const hosts = loanHosts({ players: state.players, teams: state.teams, prospects: [], retired: {}, coachPool: [] }, market, p, state.career.budgets ?? {});
  const options = hosts.slice(0, 12).map((h) => optionHTML(h.id, h.name, { detail: h.region })).join("");
  return `<label><span>${t("Loan to")}</span><select data-loan-to="${esc(p.id)}" aria-label="${t("Loan {name} to", { name: esc(p.name) })}"${hosts.length ? "" : " disabled"}>${options || `<option>${t("Nobody")}</option>`}</select></label>`;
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
  const options = positionOptions(current, (pos) => ({ number: Math.round(overall(p) - positionMalus(p, pos)), star: pos === positionOf(p) }));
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
function actionsCell(p, coach, canLoan = false) {
  if (coach) return `<div class="card-actions">${releaseButton(p.id, true)}</div>`;
  // Pas de liste des transferts pendant la négociation de son contrat (Gauthier 03/12/2026).
  const talks = !isListed(p) && windowIsOpen() && inContractTalks(state.career?.market, p.id);
  const list = talks
    ? `<button type="button" class="btn btn--quiet" disabled title="${esc(t("You are negotiating his contract"))}">${t("Transfer-list")}</button>`
    : actionButton("list", p.id, t(isListed(p) ? "Unlist (transfer)" : "Transfer-list"));
  const loan = actionButton("loanList", p.id, t(isLoanListed(p) ? "Unlist (loan)" : "Loan-list"));
  const send = canLoan ? actionButton("loanTo", p.id, t("Loan"), "btn--secondary") : "";
  return `<div class="card-actions">${list}${loan}${send}${releaseButton(p.id, false)}</div>`;
}

const fact = (label, value, title = "") => `<div${title ? ` title="${esc(title)}"` : ""}><dt>${label}</dt><dd>${value}</dd></div>`;
const seasons = (n) => t(n > 1 ? "{n} seasons" : "{n} season", { n });

// Joueurs de l'utilisateur prêtés ailleurs : où ils jouent, part du salaire payée par son club.
function loanedOutHTML(team) {
  const away = loanedOut(state.players, team.id);
  if (!away.length) return "";
  const rows = away.map((p) => `<li>${faceHTML(p)}<b>${playerNameHTML(p)}</b><span>${t("On loan at {team}", { team: teamLinkHTML(p.loan.toTeamId) })}</span>
    <span>OVR ${ratingPill(overall(p))}</span><span>${t("Pot.")} ${ratingPill(p.potential)}</span>
    <span title="${t("Your club pays {pct} % of his salary during the loan.", { pct: Math.round(100 * LOANS.ownerShare) })}">${formatMoney(Math.round(p.contract.salary * LOANS.ownerShare))}</span><span>${t("Back at the end of the season")}</span></li>`).join("");
  return `<h3>${t("On loan")}</h3><ul class="loaned">${rows}</ul>`;
}

// Carte d'un joueur : portrait, note, stats, contrat, saison, puis tous ses réglages.
function playerCardHTML(p, { role, starter, stats, market }) {
  const life = playerLifeHTML(p);
  const loan = loanSelect(p, role);
  return `<article class="card${starter ? " is-starter" : ""}">
    <header class="card-top">${faceHTML(p, "xl")}<div><b class="card-ovr ${tierClass(overall(p))}">${Math.round(overall(p))}</b><h3>${playerNameHTML(p)}</h3></div></header>
    <div class="card-body">
      <p class="card-role">${t(ROLE_LABEL[role])}, ${t("{age} y.o.", { age: p.age })}${injuryBadge(p)}${statusTags(p, market)}</p>
      ${statBarsHTML(p)}
      <dl class="facts">${fact(t("Potential"), ratingPill(p.potential))}${fact(t("Note"), noteOf(stats))}${fact(t("Salary"), formatMoney(p.contract.salary))}${fact(t("Contract"), seasons(p.contract.seasonsLeft))}</dl>
      <dl class="facts facts--small">${fact(t("Goals"), stats?.goals ?? 0)}${fact(t("Saves"), stats?.saves ?? 0)}${fact(t("Points"), stats?.points ?? 0)}${fact("Worlds", worldTitlesOf(p), t("Worlds won"))}${fact("Majors", majorTitlesOf(p), t("Majors won"))}</dl>
      ${life.state}
      <div class="card-set">
        <label><span>${t("Role")}</span>${squadRoleSelect(p)}</label>
        <label><span>${t("Position")}</span>${positionSelect(p)}</label>
        ${life.controls}${loan}
      </div>
      ${actionsCell(p, false, loan.includes("value="))}
    </div></article>`;
}

// Le coach affiche sa note de coaching (impact sur la force de l'équipe, voir sim/coach.js).
function coachCardHTML(p, plays) {
  return `<article class="card-coach">${faceHTML(p, "xl")}<div><h3>${playerNameHTML(p)}</h3><p class="card-role">${t(plays ? "Coach (plays)" : "Coach")}, ${t("{age} y.o.", { age: p.age })}</p></div>
    <dl class="facts">${fact(t("Coaching"), Math.round(coachingOf(p)))}${fact(t("Potential"), p.coachPotential ?? "-")}${fact(t("Pressure"), Math.round(p.stats.pressure))}${fact(t("Salary"), formatMoney(p.contract.salary))}${fact(t("Contract"), seasons(p.contract.seasonsLeft))}</dl>${actionsCell(p, true)}</article>`;
}

/** Cartes affichées à la fois sur ordinateur : les autres joueurs sont sur la page suivante. */
const PER_PAGE = 3;
let page = 0;
export const setSquadPage = (/** @type {number} */ n) => void (page = n);

/** Bas de l'écran sur ordinateur : coach, capitaine, offres et vie de l'équipe dans des fenêtres. */
function stripHTML(team, coach, plays) {
  const players = team.playerIds.map((id) => state.players[id]).filter(Boolean);
  const offers = rosterAlertCount();
  const pages = Math.ceil(players.length / PER_PAGE);
  const pager = pages > 1 ? `<div class="pager" role="group" aria-label="${t("Players")}">${Array.from({ length: pages }, (_, i) => `<button type="button" data-squad-page="${i}" aria-pressed="${i === page}">${i + 1}</button>`).join("")}</div>` : "";
  return `<div class="squad-strip">${coach ? `<span class="fx">${faceHTML(coach, "xl")}</span><div><h3>${playerNameHTML(coach)}</h3><p>${t(plays ? "Coach (plays)" : "Coach")}, ${t("{n} coaching", { n: Math.round(coachingOf(coach)) })}, ${formatMoney(coach.contract.salary)}</p></div>${releaseButton(coach.id, true)}` : `<p>${t("No coach")}</p><button type="button" class="btn btn--secondary" data-goto-tab="market">${t("Recruit")}</button>`}
    ${teamStripHTML(team, players, Math.round(teamRating(team, state.players)))}<span class="grow"></span>${pager}
    ${foldButton("squad-offers", offers ? `${t("Offers")}<span class="count">${offers}</span>` : t("Offers and loans"), offers ? "btn--primary" : "btn--quiet")}${foldButton("squad-life", proProgress() ? t("Turn pro") : t("Team life"))}${coach ? coachAllButton() : ""}</div>`;
}

/** Contenu de #roster : une carte par joueur (titulaires d'abord, dans l'ordre des postes), le coach, les joueurs prêtés. */
export function rosterHTML(team, sp) {
  const market = openMarket();
  const starters = new Set(lineupIds(team, state.players));
  // Rôle prévu dans l'effectif (3 titulaires, 1 remplaçant, le reste en réserve) ; un blessé reste titulaire « prévu ».
  const squad = squadOf(team, state.players);
  const planned = (id) => (squad.starters.includes(id) ? "starter" : squad.bench.includes(id) ? "bench" : "reserve");
  const rank = { starter: 0, bench: 1, reserve: 2 };
  const order = (id) => 10 * rank[planned(id)] + POSITIONS.list.indexOf(assignedPosition(state.players[id]));
  page = Math.min(page, Math.max(0, Math.ceil(team.playerIds.length / PER_PAGE) - 1));
  const cards = [...team.playerIds].sort((a, b) => order(a) - order(b))
    .map((id, i) => `<div class="card-slot${Math.floor(i / PER_PAGE) === page ? "" : " is-other-page"}">${ playerCardHTML(state.players[id], { role: planned(id), starter: starters.has(id), stats: sp[id], market })}</div>`).join("");
  const coach = team.coachId ? state.players[team.coachId] : null;
  return `<header class="page-head"><h2>${t("Your trio is worth {n}", { n: Math.round(teamRating(team, state.players)) })}</h2></header>
    <div class="cards-grid">${cards}</div>${stripHTML(team, coach, starters.has(coach?.id))}${coach ? coachCardHTML(coach, starters.has(coach.id)) : ""}`;
}

/**
 * Offres reçues pendant la fenêtre (transferts et demandes de prêt), avec Accepter / Refuser,
 * et rappel des règles des listes. Rien hors fenêtre, sauf le rappel.
 */
export function rosterOffersHTML() {
  const market = openMarket();
  const help = `<p class="hint">${t("Transfer list: the AI teams pay {pct} % less and make more offers. Loan list: clubs he would make stronger ask to take him until the end of the season (your club pays {owner} % of his salary, the host {host} %). Offers arrive at the next transfer window, or right away if it is open.", { pct: 20, owner: Math.round(100 * LOANS.ownerShare), host: Math.round(100 * LOANS.hostShare) })}</p>
    <p class="hint">${t("Cover the 3 positions with your starters: each missing one costs {missing} team rating. A player out of his preferred position plays {min} to {max} OVR lower, depending on how well his stats fit the new position.", { missing: POSITIONS.missingMalus, ...POSITIONS.outOfPosition })}
    ${t("Releasing costs the salary left this season plus {share} % of the following seasons; a contract ending this season is released for its salary only at mid-season or during the Worlds.", { share: Math.round(100 * RELEASE.severanceShare) })}</p>`;
  const away = loanedOutHTML(teamById(state.career.userTeamId));
  if (!market) return help + away;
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
  if (!transfers.length && !loans.length) return help + away;
  return `<h3>${t("Offers for your players")}</h3>
    ${stackTable(`<th>${t("Player")}</th><th>${t("Offer")}</th><th>${t("Club")}</th><th class="num">${t("Fee ($K)")}</th><th class="num">${t("You receive ($K)")}</th><th></th>`, transfers.join("") + loans.join(""))}${help}${away}`;
}

/** Offres et demandes de prêt en attente : pastille de l'onglet Roster. */
export const rosterAlertCount = () => {
  const market = openMarket();
  return market ? pendingOffers(market).length + pendingLoanOffers(market, state).length : 0;
};

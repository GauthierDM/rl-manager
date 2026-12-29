// @ts-check
// Onglet Académie (demande de Gauthier, 30/11/2026) : jeunes de l'académie avec OVR, potentiel et parcours
// (arrivée, progression, circuit académique saison par saison), prospects du ranked, coach et anciens ;
// la saison du circuit est dans une vue à part (academySeasonView.js, 28/12/2026).
// Titulaires / banc du circuit académique au choix (01/12/2026), automatique par défaut.
// Affichage seulement : règles dans sim/academy.js, actions dans sim/career.js (branchées par app.js).
import { state, teamById } from "../../app/state.js";
import { esc, formatMoney, ordinal } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { overall } from "../../infra/persistence/loader.js";
import { seasonYear } from "../../domain/history/honours.js";
import { ACADEMY } from "../../domain/rules/economy.js";
import { POSITIONS, PRO_MIN_AGE, REGEN_NORMAL } from "../../domain/rules/playerRules.js";
import { positionOf } from "../../domain/players/positions.js";
import {
  academyOf, aiAcademies, academyScouting, canFoundAcademy, academyCost, academyRegion, prospectList, rivalFor,
  academyFoundingCost, academyUpkeep, cheapestFoundingCost, fundingState, sponsoredAcademies,
  academyCoachCandidates, ownGraduate, callUpNeeds, calledUpPlayers, academyCircuit, academyRoles, userAcademyLineup,
  academySize, academyTeamId, eachAcademy, everyLeaver, inAcademy, inOutpost, outpostRefusal, outpostRegions, pendingYouthOffer, academyRoom, loanedKids, academyMoveCost, moveRefusal, closingFates, closingRefusal, graduateBuyers, youngProTargets, counterTargets,
} from "../../domain/academy/academy.js";
import { isGraduate, keepSalaryOf, mustLeave, needsDecision } from "../../domain/academy/academyShared.js";
import { notebookRecord } from "../../domain/academy/academyNotebook.js";
import { REGIONS } from "../../domain/rules/constants.js";
import { ACADEMY_STARTERS } from "../../domain/academy/academyCircuit.js";
import { coachingOf } from "../../domain/clubs/coachInfluence.js";
import { coachPay } from "../../domain/clubs/coaches.js";
import { seasonsToDiploma } from "../../domain/academy/coachTraining.js";
import { academyRecordsOf } from "../../domain/academy/academyRecords.js";
import { coachTitles } from "../../domain/history/coachTitles.js";
import { viewAcademy, viewedAcademy, windowIsOpen } from "../../app/career.js";
import { onRetireesClick, retireesHTML } from "./retireesView.js";
import { openAcademyGuide } from "./academyGuide.js";
import { nationName, playerNameHTML } from "../components/flag.js";
import { potPill } from "../components/potential.js";
import { findPerson } from "../players/playerSheet.js";
import { homegrownDemand } from "../../domain/academy/homegrownPay.js";
import { askYoungFuture } from "./youngExitModal.js";
import { hasHonours, honoursHTML, onHonoursClick } from "./academyHonoursView.js";
import { academySeasonHTML, onSeasonClick } from "./academySeasonView.js";
import { notebookHTML, onNotebookClick, resetNotebook } from "./notebookView.js";
import { openAllAcademies } from "./allAcademiesModal.js";
import { openFundModal } from "./fundModal.js";
import { openAmbassadorModal } from "./ambassadorModal.js";
import { ambassadorNow } from "../../domain/regions/ambassador.js";
import { TRAIT_LABEL, TRAIT_HELP, focusMarketOn } from "../market/marketView.js";
import { faceHTML, withFace } from "../components/face.js";
import { isTabbed, foldButton } from "../components/fit.js";
import { miniTabsHTML } from "../components/miniTabs.js";
import { rosterGroups } from "../club/teamSheet.js";
import { optionHTML } from "../components/dropdown.js";
import { ratingPill, teamLinkHTML, tierClass } from "../components/teamLink.js";

/** @typedef {import("../../domain/players/players.js").Player} Player */
/** @typedef {import("../../domain/academy/academyNotebook.js").NotebookYear} NotebookYear */
/** @typedef {{ season: number, age: number, ovr: number, potential: number, salary: number }} AcademyJoin */
/**
 * @typedef {{
 *   id: string, name: string, nationality?: string, season: number, kind: "promoted" | "released" | "aged" | "sold" | "loaned" | "closed",
 *   age: number, ovr: number, potential: number, join: AcademyJoin | null, log: NotebookYear[]
 * }} Alumnus
 */

const ALUMNUS_LABEL = { promoted: "Promoted to the roster", released: "Released", aged: "Left at 19", closed: "Academy closed", sold: "Sold", loaned: "Loaned out" };

let notice = "";
/** @typedef {"kids" | "season" | "honours" | "recruit"} AcademyTabView */
/** Vue affichée : les jeunes, la saison, le palmarès, ou les listes de recrutement (seulement avec une académie). @type {AcademyTabView} */
let view = "kids";
/** Jeune ou ancien dont le carnet est ouvert, à la place de la vue. @type {string | null} */
let notebookOf = null;

const root = () => document.getElementById("academy");
/** Recrutement de l'académie : deuxième vue de l'onglet (Gauthier, 26/12/2026), avant dans un onglet à part. */
const transfersRoot = () => document.getElementById("academy-transfers");

const button = (/** @type {string} */ action, /** @type {string} */ id, /** @type {string} */ label, cls = "btn--secondary", disabled = false) =>
  `<button class="btn ${cls}" data-club="${action}" data-id="${esc(id)}"${disabled ? " disabled" : ""}>${label}</button>`;
const table = (/** @type {string} */ head, /** @type {string} */ rows) =>
  `<div class="scroll"><table class="sheet"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
const ovr = (/** @type {Player} */ p) => Math.round(overall(p));
const signed = (/** @type {number} */ n) => (n > 0 ? `+${n}` : String(n));
const baseCells = (/** @type {Player} */ p) =>
  `<td>${withFace(p, `<b>${playerNameHTML(p)}</b>`)}</td><td class="num">${p.age}</td><td>${t(POSITIONS.short[positionOf(p)])}</td><td class="num">${ovr(p)}</td><td class="num">${p.potential}</td>`;
const baseHead = `<th>${t("Player")}</th><th class="num">${t("Age")}</th><th>${t("Position")}</th><th class="num">OVR</th><th class="num">${t("Pot.")}</th>`;

/** Une saison du carnet : âge, niveau, places au circuit (une victoire en gras), prêt chez les pros. */
function yearHTML(/** @type {NotebookYear} */ y) {
  const place = (/** @type {number} */ n) => (n === 1 ? `<b>1</b>` : String(n));
  const parts = [
    y.opens.length ? `${t("Opens")} ${y.opens.map(place).join(", ")}` : "",
    y.majors.length ? `${t("Majors")} ${y.majors.map(place).join(", ")}` : "",
    y.worlds ? `${t("Worlds")} ${place(y.worlds)}` : "",
    y.boosts ? `<span class="guide-ok">${t("+{n} Pot.", { n: y.boosts })}</span>` : "",
    y.loan ? t("on loan at {team}: {games} games, {goals} goals, note {note}", { team: esc(teamById(y.loan.teamId)?.name ?? y.loan.teamId), games: y.loan.games, goals: y.loan.goals, note: y.loan.note?.toFixed(2) ?? "–" }) : "",
  ].filter(Boolean);
  const other = y.teamId && y.teamId !== state.career.userTeamId ? ` (${esc(teamById(y.teamId)?.name ?? y.teamId)})` : "";
  const level = `${t("{age} y.o.", { age: y.age })}${y.ovr ? `, ${y.ovr} OVR` : ""}`;
  return `<li><b>${seasonYear(y.season)}</b>${other} · ${level} · ${parts.join(" · ") || `<span class="dim">${t("On the bench")}</span>`}</li>`;
}

/** Parcours d'un jeune : arrivée à l'académie puis, son carnet saison par saison (academyNotebook.js). */
function journeyHTML(/** @type {AcademyJoin | null | undefined} */ join, /** @type {NotebookYear[]} */ log = []) {
  const arrival = join
    ? `<p>${t("Joined in {year} at {age}: OVR {ovr}, potential {pot}.", { year: seasonYear(join.season), age: join.age, ovr: join.ovr, pot: join.potential })}</p>`
    : "";
  const seasons = [...log].sort((a, b) => b.season - a.season).map(yearHTML).join("");
  return `${arrival}${seasons ? `<ul class="academy-journey">${seasons}</ul>` : `<p class="dim">${t("No academy circuit event played yet.")}</p>`}`;
}

/** Colonnes « parcours » : arrivée, progression depuis l'arrivée, bilan du circuit. */
function journeyCells(/** @type {Player & { academyJoin?: AcademyJoin, academyLog?: NotebookYear[] }} */ p) {
  const join = p.academyJoin;
  const rec = notebookRecord(p.academyLog);
  const since = join ? `${seasonYear(join.season)} <span class="dim">(${join.age} ${t("y.o.")})</span>` : "–";
  const progress = join ? `OVR ${signed(ovr(p) - join.ovr)} · Pot. ${signed(p.potential - join.potential)}` : "–";
  const circuit = rec.events ? `${t("{n} events", { n: rec.events })} · ${t("{n} wins", { n: rec.wins })} · ${t("best {place}", { place: rec.best ?? "–" })}` : "–";
  return `<td>${since}</td><td>${progress}</td><td>${circuit}</td>`;
}

// Rôle au circuit académique choisi par l'utilisateur (sim/academy.js setAcademyRole) : auto, titulaire ou banc.
const CIRCUIT_ROLES = [["", "Auto"], ["starter", "Starter"], ["bench", "On the bench"]];

/** Menu titulaire / banc d'un jeune ; « Titulaire » est grisé quand 3 titulaires sont déjà choisis. */
function circuitRoleSelect(/** @type {Player} */ p, /** @type {Record<string, string>} */ roles, /** @type {boolean} */ startersFull) {
  const current = roles[p.id] ?? "";
  const options = CIRCUIT_ROLES.map(([v, l]) => {
    const locked = v === "starter" && startersFull && current !== "starter";
    return `<option value="${v}"${v === current ? " selected" : ""}${locked ? " disabled" : ""}>${t(l)}</option>`;
  }).join("");
  return `<select data-academy-role="${esc(p.id)}" aria-label="${esc(t("Academy circuit role of {name}", { name: p.name }))}" style="width:auto">${options}</select>`;
}

/** Il manque des jeunes pour jouer le circuit. */
const entryText = (/** @type {number} */ missing) => t(missing > 1 ? "You need {n} more young players to enter the circuit." : "You need 1 more young player to enter the circuit.", { n: missing });

/** Alignement du circuit : titulaires, mode auto ou manuel. */
function lineupHTML(/** @type {any} */ academy) {
  const lineup = userAcademyLineup();
  const names = lineup.starterIds.map((id) => playerNameHTML(academy.players.find((/** @type {Player} */ p) => p.id === id)));
  const mode = lineup.auto
    ? `<span class="dim">${t("Auto: the {n} best young players play.", { n: ACADEMY_STARTERS })}</span>`
    : `<span class="dim">${t("Your choice, completed automatically if a starter is missing.")}</span> ${button("resetAcademyRoles", "academy", t("Back to Auto"), "btn--quiet")}`;
  return `<p class="academy-lineup"><b>${t("Academy circuit lineup:")}</b> ${names.join(", ") || `<span class="dim">–</span>`} · ${mode}</p>${lineup.missing > 0 ? `<p class="summary-why">${entryText(lineup.missing)}</p>` : ""}`;
}

/** Gros chèque d'un club riche qui attend une réponse pour ce jeune (youthOffers.js), ou null. */
function chequeFor(/** @type {Player} */ p) {
  const offer = windowIsOpen() ? pendingYouthOffer() : null;
  return offer?.p.id === p.id ? offer : null;
}

/** Ce qui attend un jeune fort ou trop âgé, pendant la fenêtre ou à la prochaine ; vide si rien ne presse. */
function decisionText(/** @type {Player} */ p) {
  const cheque = chequeFor(p);
  if (cheque) return t("{team} offers {fee}", { team: esc(cheque.teamName), fee: formatMoney(cheque.fee) });
  if (p.age > ACADEMY.maxAge) return t("Age limit reached");
  if (mustLeave(p)) return t("Outgrew the academy");
  if (needsDecision(p)) return t("{cost} per season to keep him", { cost: formatMoney(keepSalaryOf(p)) });
  return isGraduate(p) ? t("Kept at {cost} per season", { cost: formatMoney(p.contract.salary) }) : "";
}

/** Bouton qui ouvre la fenêtre des choix (youngExitModal.js). */
const futureButton = (/** @type {Player} */ p) => button("youngFuture", p.id, t("His future"), (needsDecision(p) && windowIsOpen()) || chequeFor(p) ? "btn--primary" : "btn--secondary");

/** Jeunes prêtés chez les pros : club, retour. */
function loanedKidsHTML() {
  const rows = loanedKids().map((p) => `<li>${t("{kid} is on loan at {team} until the end of the season.", { kid: playerNameHTML(p), team: teamLinkHTML(p.teamId ?? "") })}</li>`).join("");
  return rows ? `<ul class="hint">${rows}</ul>` : "";
}

/** Effet de la mentalité sur les prétentions d'un jeune formé au club (survol). */
const DEMAND_HELP = {
  money: "Money-driven: he wants at least the market price of his level, plus a premium, whatever your finances.",
  loyal: "Loyal to the club that trained him: he accepts to be paid less than what your finances allow.",
  balanced: "He asks for a salary in line with your club's finances.",
  trophies: "He asks for a salary in line with your club's finances.",
};

/** Prétentions salariales d'un jeune s'il est promu maintenant (homegrownPay.js) : salaire, mentalité, prix du marché. */
function demandCell(/** @type {Player} */ p, /** @type {any} */ team) {
  const { salary, trait, market } = homegrownDemand(p, team);
  const help = `${t(TRAIT_HELP[trait])} ${t(DEMAND_HELP[trait])} ${t("Market price of his level: {cost} per season.", { cost: formatMoney(market) })}`;
  return `<td class="num"><b>${t("{cost} per season", { cost: formatMoney(salary) })}</b><br><span class="dim" title="${esc(help)}">${esc(t(TRAIT_LABEL[trait]))}</span></td>`;
}

function squadHTML(/** @type {any} */ academy, /** @type {any} */ team, /** @type {boolean} */ open) {
  if (!academy.players.length) return `<p class="hint">${t("No young player yet.")}</p>`;
  const needs = open ? [] : callUpNeeds();
  const roles = academyRoles();
  const starters = new Set(userAcademyLineup().starterIds);
  const startersFull = academy.players.filter((/** @type {Player} */ p) => roles[p.id] === "starter").length >= ACADEMY_STARTERS;
  const rows = academy.players
    .map((/** @type {any} */ p) => {
      const tooYoung = p.age < PRO_MIN_AGE;
      const callUp = needs.length ? `${button("callUp", p.id, t("Replace the injured"), "btn--primary")} ` : "";
      const text = decisionText(p) || (p.age === ACADEMY.maxAge ? t("Last season in the academy") : tooYoung ? t("Waiting contract until {age}", { age: PRO_MIN_AGE }) : "");
      const tag = text ? `<br><span class="${needsDecision(p) || chequeFor(p) ? "academy-aged" : "dim"}">${text}</span>` : "";
      const actions = `${callUp}${futureButton(p)}${tag}`;
      const plays = starters.has(p.id);
      const role = `<span class="role${plays ? " role--starter" : ""}">${t(plays ? "Starter" : "On the bench")}</span><br>${circuitRoleSelect(p, roles, startersFull)}`;
      return `<tr>${baseCells(p)}<td>${role}</td>${journeyCells(p)}${demandCell(p, team)}<td>${actions}</td></tr>
        <tr class="academy-journey-row"><td colspan="11"><details><summary>${t("Journey of {name}", { name: esc(p.name) })}</summary>${journeyHTML(p.academyJoin, p.academyLog)}</details></td></tr>`;
    })
    .join("");
  const head = `${baseHead}<th>${t("Circuit role")}</th><th>${t("In the academy since")}</th><th>${t("Progress")}</th><th>${t("Academy circuit")}</th><th class="num" title="${esc(t("Salary he asks for if you promote him now: in line with your club's finances, higher if he is money-driven, lower if he is loyal."))}">${t("Salary demand")}</th><th></th>`;
  return `${lineupHTML(academy)}${table(head, rows)}`;
}

/** Où en est l'aspirant ; un coach d'avant cette règle n'a pas de diplôme à passer. */
function diplomaText(/** @type {any} */ c) {
  const left = seasonsToDiploma(c);
  return left == null ? t("Already qualified") : t(left > 1 ? "Diploma in {n} seasons" : "Diploma at the end of the season", { n: left });
}

/** Le diplômé que le club peut engager avant les autres. */
function graduateHTML() {
  const c = windowIsOpen() ? ownGraduate() : null;
  return c ? `<p>${faceHTML(c)} <b>${playerNameHTML(c)}</b> ${t("has his diploma: coaching {n}. You go first until the end of the window.", { n: Math.round(coachingOf(c)) })} ${button("hireGraduate", c.id, t("Negotiate"), "btn--primary")}</p>` : "";
}

function coachHTML(/** @type {any} */ academy, /** @type {boolean} */ open) {
  if (academy.coach) {
    const c = academy.coach;
    return `${graduateHTML()}<p>${faceHTML(c)} ${t("Academy coach:")} <b>${playerNameHTML(c)}</b> <span class="dim">· ${t("coaching {n}", { n: Math.round(coachingOf(c)) })} · ${t("{cost} per season", { cost: formatMoney(c.contract.salary) })}</span> ${button("releaseAcademyCoach", c.id, t("Release"))}</p><p class="hint">${diplomaText(c)}</p>`;
  }
  if (!open) return `<p class="hint">${t("No academy coach: your first-team coach trains the young players. Hire one during a transfer window.")}</p>`;
  const choices = academyCoachCandidates()
    .map((c) => `<tr><td>${withFace(c, `<b>${playerNameHTML(c)}</b>`)}</td><td class="num">${c.age}</td><td class="num">${Math.round(coachingOf(c))}</td><td class="num">${formatMoney(coachPay(c))}</td><td>${button("hireAcademyCoach", c.id, t("Hire"), "btn--primary")}</td></tr>`)
    .join("");
  return `${graduateHTML()}<p class="hint">${t("Your academy coach is a trainee: he makes your young players progress while he passes his diploma, in 3 seasons, or 2 with an academy Major or Worlds. Then he leaves, and you can hire him first for your first team.")}</p>
    ${choices ? table(`<th>${t("Coach")}</th><th class="num">${t("Age")}</th><th class="num">${t("Coaching")}</th><th class="num">${t("Salary")}</th><th></th>`, choices) : `<p class="hint">${t("No free coach right now.")}</p>`}`;
}

// Offres de contrat d'attente (enchère sous pli si une académie IA s'intéresse au jeune) : data-id = "id|montant".
const bidButtons = (/** @type {Player} */ p, /** @type {boolean} */ canBid) =>
  ACADEMY.bids.map((b, i) => button("bidYoung", `${p.id}|${b}`, formatMoney(b), i === 0 ? "btn--primary" : "btn--secondary", !canBid)).join(" ");
const rivalCell = (/** @type {Player} */ p) => {
  // Seuls les prospects non signés intéressent les académies IA (pas les joueurs du ranked repérés par l'académie).
  const rival = state.career.prospects?.some((/** @type {any} */ x) => x.id === p.id) ? rivalFor(p) : null;
  return rival ? `<span class="dim">${t("{team} academy is interested", { team: esc(rival.name) })}</span>` : `<span class="dim">${t("No rival")}</span>`;
};
/** Parcours d'un prospect : dans le ranked depuis ses 11 ans (les régens apparaissent à cet âge). */
const rankedSince = (/** @type {Player} */ p) =>
  t("Ranked since {year}", { year: seasonYear(Math.max(1, state.career.season - (p.age - REGEN_NORMAL.age))) });
// Tableaux de recrutement côte à côte (Gauthier 03/12/2026) : colonnes resserrées, détails sous le pseudo.
const recruitHead = `<th>${t("Player")}</th><th class="num">${t("Age")}</th><th>${t("Pos.")}</th><th class="num">OVR</th><th class="num">${t("Pot.")}</th>`;
const recruitCells = (/** @type {Player} */ p, /** @type {string} */ detail) =>
  `<td>${withFace(p, `<b>${playerNameHTML(p)}</b><br><small class="dim">${detail}</small>`)}</td><td class="num">${p.age}</td><td>${t(POSITIONS.short[positionOf(p)])}</td><td class="num">${ratingPill(ovr(p))}</td><td class="num">${potPill(p)}</td>`;
const scoutTable = (/** @type {Player[]} */ list, /** @type {boolean} */ canBid) =>
  table(
    `${recruitHead}<th>${t("Offer")}</th>`,
    list.map((p) => `<tr>${recruitCells(p, `${rankedSince(p)} · ${rivalCell(p)}`)}<td class="academy-bids">${bidButtons(p, canBid)}</td></tr>`).join(""),
  );

/** Une boîte de recrutement : titre, explication, tableau ou message vide. */
const recruitBox = (/** @type {string} */ title, /** @type {string} */ hint, /** @type {string} */ body) =>
  `<section class="academy-recruit-box"><h3>${title}</h3><p class="hint">${hint}</p>${body}</section>`;

/** Jeunes pros d'autres clubs (remplaçants ou réserve) : indemnité, salaire d'académie, chance qu'il accepte. */
function youngProsTable(/** @type {boolean} */ canBid) {
  const list = youngProTargets();
  if (!list.length) return `<p class="dim">${t("No young pro available right now.")}</p>`;
  const rows = list
    .map((x) => {
      const action = x.refused
        ? `<span class="dim">${t("Said no")}</span>`
        : button("youngPro", x.p.id, t("Try ({fee})", { fee: formatMoney(x.fee) }), "btn--secondary", !canBid);
      const detail = `${esc(x.teamName)} · ${esc(x.p.region)} · ${t("{cost} per season", { cost: formatMoney(x.salary) })}`;
      return `<tr>${recruitCells(x.p, detail)}<td class="num">${Math.round(100 * x.chance)} %</td><td>${action}</td></tr>`;
    })
    .join("");
  return table(`${recruitHead}<th class="num">${t("Chance")}</th><th></th>`, rows);
}

function prospectsHTML(/** @type {any} */ academy, /** @type {any} */ team, /** @type {boolean} */ open) {
  const room = academyRoom() > 0;
  const canBid = open && room;
  const why = !open ? t("Offers open with the next transfer window.") : !room ? t("Academy full ({n} young players).", { n: academySize() }) : "";
  const prospects = prospectList();
  const region = academyRegion() ?? team.region;
  // Les essais (joueurs repérés hors prospects) sont tirés à chaque fenêtre : on ne les montre que pendant le mercato.
  const scouting = canBid ? academyScouting() : [];
  const ranked = recruitBox(
    `${t("Prospects under {age} in ranked", { age: ACADEMY.prospects.underAge })} <span class="dim">· ${esc(region)}</span>`,
    t("Sign them on a small waiting contract. If an AI academy wants him too, the highest offer wins: you only see theirs if you lose, and you can then try one counter-offer."),
    prospects.length ? scoutTable(prospects, canBid) : `<p class="dim">${t("No prospect under {age} in this region right now.", { age: ACADEMY.prospects.underAge })}</p>`,
  );
  const talents = recruitBox(
    region === team.region ? t("Young talents of your region") : t("Young talents of {region}", { region: esc(region) }),
    t("Players from {min} years old spotted by your academy, renewed at each transfer window.", { min: PRO_MIN_AGE }),
    scouting.length ? scoutTable(scouting, canBid) : `<p class="dim">${open ? t("No young talent right now.") : t("Offers open with the next transfer window.")}</p>`,
  );
  const pros = recruitBox(
    t("Young pros"),
    t("Substitutes and reserve players aged {min} to {max} of other clubs. Harder to bring in: you pay his club a fee, he keeps part of his salary and he may say no (one try per window).", { min: PRO_MIN_AGE, max: ACADEMY.maxAge }),
    youngProsTable(canBid),
  );
  // Ordinateur : une liste à la fois, en pleine largeur.
  if (isTabbed()) {
    const lost = lostBidsHTML(open);
    return `${why ? `<p class="hint">${why}</p>` : ""}${miniTabsHTML("recruit", [
      { key: "lost", label: t("Lost bids"), html: lost },
      { key: "ranked", label: t("Under {age}", { age: ACADEMY.prospects.underAge }), html: ranked },
      { key: "talents", label: t("Young talents"), html: talents },
      { key: "pros", label: t("Young pros"), html: pros },
    ])}`;
  }
  return `<h2 class="academy-section">${t("Players to recruit")}</h2>${why ? `<p class="hint">${why}</p>` : ""}<div class="academy-recruit">${ranked}${talents}${pros}</div>`;
}

/** Où joue un ancien aujourd'hui : équipe pro, autre académie, retour en ranked, ou plus de trace (retraite). */
function whereNow(/** @type {string} */ id) {
  const pro = state.players[id];
  if (pro) {
    const team = pro.contract?.teamId ? teamById(pro.contract.teamId) : null;
    return `${team ? esc(team.name) : t("Free agent")} · ${pro.role === "coach" ? t("coaching {n}", { n: Math.round(coachingOf(pro)) }) : `OVR ${ovr(pro)}`}`;
  }
  const free = state.career.coachPool?.find((/** @type {any} */ c) => c.id === id);
  if (free) return t("Free coach, coaching {n}", { n: Math.round(coachingOf(free)) });
  const [rivalId, rival] = Object.entries(aiAcademies()).find(([, ac]) => ac.players.some((p) => p.id === id)) ?? [];
  const kid = rival?.players.find((p) => p.id === id);
  if (rivalId && kid) return `${t("{team} academy", { team: esc(teamById(rivalId)?.name ?? rivalId) })} · OVR ${ovr(kid)}`;
  const ranked = state.career.prospects?.find((/** @type {any} */ p) => p.id === id);
  if (ranked) return `${t("Back in ranked")} · OVR ${ovr(ranked)}`;
  return `<span class="dim">–</span>`;
}

/** Anciens de l'académie : promus, libérés ou partis à 19 ans, avec leur niveau actuel s'ils jouent encore. */
function alumniHTML(/** @type {any} */ academy) {
  /** @type {Alumnus[]} */
  const alumni = academy.alumni ?? [];
  if (!alumni.length) return "";
  const rows = alumni
    .map((a) => {
      const current = whereNow(a.id);
      const journey = isTabbed()
        ? `<td>${button("notebook", a.id, t("Journey"), "btn--quiet")}</td>`
        : "";
      return `<tr><td><b>${playerNameHTML(a, { link: Boolean(findPerson(a.id)) })}</b></td><td>${t(ALUMNUS_LABEL[a.kind])} <span class="dim">· ${seasonYear(a.season)} · ${a.age} ${t("y.o.")}</span></td><td class="num">${ratingPill(a.ovr)}</td><td class="num">${ratingPill(a.potential)}</td><td>${current}</td>${journey}</tr>${journey ? "" : `
        <tr class="academy-journey-row"><td colspan="5"><details><summary>${t("Journey of {name}", { name: esc(a.name) })}</summary>${journeyHTML(a.join, a.log)}</details></td></tr>`}`;
    })
    .join("");
  return `<h3>${t("Former academy players")}</h3>${table(`<th>${t("Player")}</th><th>${t("Departure")}</th><th class="num">OVR</th><th class="num">${t("Pot.")}</th><th>${t("Now")}</th>${isTabbed() ? "<th></th>" : ""}`, rows)}`;
}

function foundingHTML(/** @type {any} */ team) {
  const budget = state.career.budgets[team.id] ?? 0;
  const intro = t("An academy team trains young talents next to your main roster. Founding costs {cost}, then {upkeep} per season plus the young players' and the academy coach's salaries.", {
    cost: formatMoney(academyFoundingCost(team.region)), upkeep: formatMoney(academyUpkeep(team.region)),
  });
  // Le tuto (ui/academyGuide.js) explique chaque étape et permet de choisir la région avant de fonder.
  const guide = button("guide", "academy", t("How to build an academy"), canFoundAcademy() ? "btn--primary" : "btn--secondary");
  const status = canFoundAcademy()
    ? `${guide} <span class="dim">${t("Pick its region (yours or another) in the guide.")}</span>`
    : `${guide} <span class="dim">${t("Treasury: {budget} of {unlock} needed.", { budget: formatMoney(Math.round(budget)), unlock: formatMoney(cheapestFoundingCost()) })}</span>`;
  return `<p class="hint">${intro}</p><p>${status}</p>`;
}

/** Déménager l'académie (pendant une fenêtre) : région d'arrivée et prix, régions impossibles grisées. */
function moveHTML(/** @type {any} */ team, /** @type {boolean} */ open) {
  if (!open) return "";
  const current = academyRegion() ?? team.region;
  const options = REGIONS.filter((r) => r !== current).map((r) => {
    return optionHTML(r, r, { detail: r === team.region ? t("your region") : "", number: formatMoney(academyMoveCost(r)), disabled: Boolean(moveRefusal(r)) });
  }).join("");
  return `<p class="academy-move">${t("Move the academy to another region (once per season, the young players follow):")} <select data-academy-move aria-label="${esc(t("New region of the academy"))}" style="width:auto">${options}</select> ${button("moveAcademy", "academy", t("Move"))}</p>`;
}

/** Fermer l'académie pour faire des économies : ce qu'on gagne, ce que coûte une réouverture, et le sort de chaque jeune. */
function closeHTML(/** @type {any} */ academy, /** @type {any} */ team) {
  const refusal = closingRefusal();
  const label = {
    release: () => t("Leaves for free"),
    promote: (/** @type {Player} */ p) => t("Promoted, {salary} per season", { salary: formatMoney(homegrownDemand(p, team).salary) }),
    sell: (/** @type {Player} */ p) => {
      const [buyer] = graduateBuyers(p);
      return t("Sold to {team} for {fee}", { team: buyer.name, fee: formatMoney(buyer.fee) });
    },
  };
  const rows = academy.players.map((/** @type {Player} */ p) => `<tr><td>${withFace(p, `<b>${playerNameHTML(p)}</b>`)}</td><td class="num">${p.age}</td><td class="num">${ovr(p)}</td><td><select data-academy-fate="${esc(p.id)}" aria-label="${esc(t("Fate of {name}", { name: p.name }))}" style="width:auto">${closingFates(p).map((fate) => `<option value="${fate}">${esc(label[fate](p))}</option>`).join("")}</select></td></tr>`).join("");
  return `<p>${t("Closing saves {save} per season. Opening it again costs the full price: {cost} today. Its record and former players are kept, and its coach becomes a free coach.", { save: formatMoney(academyCost()), cost: formatMoney(academyFoundingCost(academyRegion() ?? team.region)) })}</p>
    ${rows ? `<h3>${t("What happens to each young player?")}</h3>${table(`<th>${t("Player")}</th><th class="num">${t("Age")}</th><th class="num">OVR</th><th></th>`, rows)}` : `<p class="hint">${t("No young player in the academy.")}</p>`}
    ${refusal ? `<p class="hint">${t(refusal)}</p>` : ""}<p class="actions">${button("closeAcademy", "academy", t("Confirm the closing"), "btn--secondary", Boolean(refusal))}</p>`;
}

/** L'antenne se propose depuis l'académie principale, tant qu'elle n'est pas ouverte. */
const canShowOutpost = () => !inOutpost() && !state.career.outpost;

/** Ouvrir une antenne : ce qu'elle coûte, ses limites, et la région à choisir. */
function outpostHTML(/** @type {boolean} */ open) {
  const O = ACADEMY.outpost, refusal = outpostRefusal(), regions = outpostRegions();
  const rules = [
    t("{cost} to open, then {upkeep} per season.", { cost: formatMoney(O.foundingCost), upkeep: formatMoney(O.upkeep) }),
    t("{n} young players, all from its region.", { n: O.maxPlayers }),
    t("It plays in its own zone, with its own points. If both academies share a zone, only the best one goes to the Major."),
    t("Its players sign for your club or go on loan in their region. They cannot be sold."),
  ];
  const choices = regions.map((r, i) => `<label><input type="radio" name="outpost-region" value="${esc(r)}"${i ? "" : " checked"}> ${esc(r)}</label>`).join("");
  const why = refusal ? tr(refusal) : open ? "" : t("The transfer window is closed.");
  return `<h2>${t("Open a second academy")}</h2><p>${t("Only one, in a region that needs help: one of the 3 weakest this season.")}</p><ul class="outpost-rules">${rules.map((x) => `<li>${x}</li>`).join("")}</ul>
    ${choices ? `<fieldset class="outpost-regions"><legend>${t("Its region")}</legend>${choices}</fieldset>` : ""}${why ? `<p class="summary-why">${esc(why)}</p>` : ""}
    <p class="actions">${button("openOutpost", "academy", t("Open it for {cost}", { cost: formatMoney(O.foundingCost) }), "btn--primary", Boolean(why))}</p>`;
}

/** Aider une autre équipe : quand c'est possible, le bouton, et les académies déjà payées (club champion du monde). */
function fundHTML() {
  const open = windowIsOpen();
  const { kind, until } = fundingState();
  const year = seasonYear(until ?? 0);
  const last = until === state.career.season;
  const text = {
    noOrg: t("A team without an org cannot pay for an academy."),
    noTitle: t("Win the Worlds to pay for another team's academy at half price, for {n} seasons.", { n: ACADEMY.funding.titleSeasons }),
    done: last ? t("You have already funded an academy this season.") : t("Done this season. Once per season until {year}.", { year }),
    noTeam: t("No team of your region needs help: they have an academy, or they are in the red."),
    ready: open ? t("Half price, once per season, until {year}.", { year }) : t("Possible at the next transfer window, until {year}.", { year }),
  }[kind];
  const paid = sponsoredAcademies();
  const sent = ambassadorNow(state.career);
  const ambassador = kind === "noOrg" ? "" : sent ? `<span class="hint">${t("Ambassador this season: {country}", { country: esc(nationName(sent.country)) })}</span>` : button("openAmbassador", "academy", t("Send an ambassador"), "btn--secondary");
  return `<p class="hint">${text}</p><div class="actions">${ambassador}${kind === "ready" && open ? button("openFund", "academy", t("Choose a team"), "btn--primary") : ""}${paid.length ? foldButton("academy-paid", `${t("Paid academies")} (${paid.length})`) : ""}</div>`;
}

/** Académies de petites équipes payées par le club : coût par saison, et bouton pour arrêter. */
function paidHTML() {
  const paid = sponsoredAcademies();
  if (!paid.length) return "";
  const rows = paid.map(({ teamId, cost }) => `<tr><td>${teamLinkHTML(teamId)}</td><td class="num">${formatMoney(cost)}</td><td>${button("stopSponsoring", teamId, t("Stop paying"), "btn--quiet")}</td></tr>`).join("");
  return foldHTML("academy-paid", `<h2>${t("Paid academies")}</h2>${table(`<th>${t("Team")}</th><th class="num">${t("Cost per season")}</th><th></th>`, rows)}
    <p class="hint">${t("You pay for the running costs and the coach, not for the young players' salaries. If you stop, a team without an org closes its academy at the end of the season.")}</p>`);
}

function academyHTML(/** @type {any} */ team) {
  const academy = academyOf();
  const open = windowIsOpen();
  const help = `<h3>${t("Help another team")}</h3>${fundHTML()}${paidHTML()}`;
  if (!academy) return foundingHTML(team) + help;
  // Effectif illimité : un jeune promu au-delà de 3 + 1 commence en réserve.
  const promoteTip = !open ? t("During a transfer window") : "";
  const needs = open ? [] : callUpNeeds();
  const called = calledUpPlayers()
    .map((p) => `<li>${t("{kid} replaces {injured} (injured) in your roster.", { kid: playerNameHTML(p), injured: esc(state.players[p.callUp?.forId ?? ""]?.name ?? "?") })} ${button("sendBack", p.id, t("Send back"))}</li>`)
    .join("");
  const rivals = Object.keys(aiAcademies()).length;
  return `<p class="academy-meta">${esc(academyRegion() ?? team.region)} · ${academy.players.length}/${academySize()} · ${t("{cost} per season", { cost: formatMoney(academyCost()) })} · ${t("{n} AI academies", { n: rivals })} ${button("guide", "academy", t("Guide"), "btn--quiet")}</p>
    <p class="hint">${t("Young players train every off-season (+{bonus} OVR on top of their normal growth) and play the academy circuit. Promote one to your roster during a transfer window from {min} years old, or loan him to a club that pays his salary. From {strong} OVR he costs much more to keep; he leaves at {leave} OVR or at {age}.", { bonus: ACADEMY.trainingBonus, min: PRO_MIN_AGE, strong: ACADEMY.graduateOvr, leave: ACADEMY.leaveOvr, age: ACADEMY.maxAge + 1 })}${promoteTip ? ` ${t("Promotion: {why}.", { why: promoteTip })}` : ""}</p>
    ${moveHTML(team, open)}
    ${needs.length ? `<p class="summary-why">${t("A starter is injured: a young player of the academy, whatever his age, can replace him until he is back.")}</p>` : ""}
    ${called ? `<ul class="hint">${called}</ul>` : ""}
    ${loanedKidsHTML()}
    <h3>${t("Your young players")}</h3>
    ${squadHTML(academy, team, open)}
    <p>${button("gotoTransfers", "academy", t("Recruit for the academy"), "btn--secondary")}</p>
    <h3>${t("Academy coach")}</h3>
    ${coachHTML(academy, open)}
    ${help}
    ${alumniHTML(academy)}
    ${closingRefusal() ? "" : `<details><summary>${t("Close the academy")}</summary>${closeHTML(academy, team)}</details>`}`;
}

// ---------- Ordinateur : les jeunes en barres, le reste à droite ----------
const foldHTML = (/** @type {string} */ id, /** @type {string} */ html) => `<dialog id="${id}" class="fold"><div class="fold-body"><button type="button" class="btn btn--quiet fold-close" data-fold-close>${t("Close")}</button>${html}</div></dialog>`;

/** Dernier événement joué par l'académie, ou undefined. @returns {import("../../domain/academy/academyCircuit.js").CircuitEvent | undefined} */
const lastEvent = () => academyCircuit().events.findLast((/** @type {any} */ e) => e.ranking.includes(academyTeamId()));

/** Titre de la page : le dernier résultat de l'académie, sinon la question de la saison. */
function kidsTitle() {
  const e = lastEvent();
  if (!e) return t("Who will be ready for the first team?");
  const place = e.ranking.indexOf(academyTeamId()) + 1;
  const event = e.kind === "worlds" ? t("Academy Worlds") : tr(e.title);
  return place === 1 ? t("Champions: {event}", { event }) : place === 2 ? t("Finalists: {event}", { event }) : t("{place} place: {event}", { place: ordinal(place), event });
}

/** Forme d'un jeune : progression depuis l'an dernier, puis ses séries et sa note au dernier événement. */
function formHTML(/** @type {any} */ p) {
  const before = p.academyLog?.findLast((/** @type {NotebookYear} */ y) => y.season < state.career.season && y.ovr)?.ovr ?? p.academyJoin?.ovr ?? ovr(p);
  const gain = ovr(p) - before;
  const e = lastEvent(), line = e?.lines?.[p.id];
  const mine = academyTeamId();
  const scores = line ? (e?.matches ?? []).filter((m) => m.a === mine || m.b === mine).slice(-5).map((m) => {
    const [own, other] = m.a === mine ? [m.scoreA, m.scoreB] : [m.scoreB, m.scoreA];
    return `<b class="${own > other ? "is-won" : ""}">${own}-${other}</b>`;
  }).join("") : "";
  const text = line ? t("note {note}, {goals} goals", { note: line[4].toFixed(2), goals: line[1] }) : e ? t("On the bench at the last event") : t("Has not played this season yet");
  return `<div class="kid-form"><p><strong>${signed(gain)}</strong> ${t("since last year")}</p>${scores ? `<p class="kid-scores">${scores}</p>` : ""}<p>${text}</p></div>`;
}

/** Une ligne par jeune : niveau et potentiel sur la même barre, rôle au circuit, avenir et carnet. */
function youngRow(/** @type {any} */ p, /** @type {any} */ team, /** @type {Record<string, string>} */ roles, /** @type {boolean} */ startersFull, /** @type {boolean} */ injured) {
  const tooYoung = p.age < PRO_MIN_AGE;
  const { salary } = homegrownDemand(p, team);
  const status = decisionText(p) || (p.age === ACADEMY.maxAge ? t("Last season in the academy") : tooYoung ? t("Promotion from {age}", { age: PRO_MIN_AGE }) : `${t("Asks for")} ${formatMoney(salary)}`);
  return `<li class="kid"><span class="fx">${faceHTML(p, "xl")}</span><div class="kid-who"><h3>${playerNameHTML(p)}</h3><p>${t("{age} y.o.", { age: p.age })}, ${t(POSITIONS.label[positionOf(p)]).split(" · ")[0]}</p><p class="${needsDecision(p) ? "is-warn" : ""}">${status}</p></div>
    <div class="kid-bar" role="img" aria-label="OVR ${ovr(p)}, ${t("Potential")} ${p.potential}"><i class="${tierClass(p.potential)}" style="width:${p.potential}%"><b>${p.potential}</b></i><i class="${tierClass(ovr(p))}" style="width:${ovr(p)}%"><b>${ovr(p)}</b></i></div>
    ${formHTML(p)}
    <div class="kid-acts">${injured ? button("callUp", p.id, t("Replace the injured"), "btn--primary") : ""}${circuitRoleSelect(p, roles, startersFull)}${futureButton(p)}${button("notebook", p.id, t("Journey"), "btn--quiet")}</div></li>`;
}

function academyPageHTML(/** @type {any} */ team) {
  const academy = academyOf();
  const open = windowIsOpen();
  const trio = rosterGroups(team).starters.map((id) => state.players[id]).filter(Boolean).map((p) => `<li>${faceHTML(p)}<b>${playerNameHTML(p)}</b><strong class="${tierClass(ovr(p))}">${ovr(p)}</strong></li>`).join("");
  const help = `<section><h3>${t("Help another team")}</h3>${fundHTML()}</section>`;
  const side = (/** @type {string} */ html) => `<aside class="race-side kids-side"><section><h3>${t("Level of your trio")}</h3><ul>${trio}</ul></section>${html}${help}</aside>${paidHTML()}`;
  if (!academy) return `<div class="race"><section class="race-main kids-none"><h2>${t("Train your own champions")}</h2>${foundingHTML(team)}</section>${side("")}</div>`;
  const roles = academyRoles();
  const startersFull = academy.players.filter((/** @type {Player} */ p) => roles[p.id] === "starter").length >= ACADEMY_STARTERS;
  const injured = !open && callUpNeeds().length > 0;
  const kids = academy.players.map((/** @type {any} */ p) => youngRow(p, team, roles, startersFull, injured)).join("");
  const free = academyRoom();
  const called = calledUpPlayers().map((p) => `<p>${t("{kid} replaces {injured} (injured) in your roster.", { kid: playerNameHTML(p), injured: esc(state.players[p.callUp?.forId ?? ""]?.name ?? "?") })} ${button("sendBack", p.id, t("Send back"), "btn--quiet")}</p>`).join("");
  const coach = academy.coach;
  const graduate = windowIsOpen() ? ownGraduate() : null;
  const coachRow = (/** @type {any} */ c, /** @type {string} */ note) => `<li>${faceHTML(c)}<b>${playerNameHTML(c)}<small>${note}</small></b><strong>${Math.round(coachingOf(c))}</strong></li>`;
  const staff = `${graduate ? coachRow(graduate, t("Qualified, you go first")) : ""}${coach ? coachRow(coach, diplomaText(coach)) : ""}`;
  const coachBox = `<section><h3>${t("Academy coach")}</h3>${staff ? `<ul>${staff}</ul>` : ""}${coach ? "" : `<p class="hint">${t("None. He makes them progress faster.")}</p>`}<div class="actions">${graduate ? button("hireGraduate", graduate.id, t("Negotiate"), "btn--primary") : ""}${foldButton("academy-staff", t(coach || !open ? "Details" : "Hire a coach"))}${foldButton("academy-retirees", t("Retired pros"))}</div></section>`;
  const more = `<section><h3>${esc(academyRegion() ?? team.region)}, ${t("{cost} per season", { cost: formatMoney(academyCost()) })}</h3><div class="actions">${open && !inOutpost() ? foldButton("academy-move", t("Move")) : ""}${button("guide", "academy", t("Guide"), "btn--quiet")}${button("allAcademies", "academy", t("See all academy players"), "btn--quiet")}${closingRefusal() ? "" : foldButton("academy-close", t("Close the academy"))}${canShowOutpost() ? foldButton("academy-outpost", t("Second academy")) : ""}</div></section>`;
  return `<div class="race"><section class="race-main"><header><h2>${esc(kidsTitle())}</h2>${button("gotoTransfers", "academy", t("Recruit a young player"), "btn--primary")}</header>${userAcademyLineup().missing > 0 ? `<p class="summary-why">${entryText(userAcademyLineup().missing)}</p>` : ""}${called}${loanedKidsHTML()}
      <ol class="kids">${kids}${free ? `<li class="kid kid--free">${t(free > 1 ? "{n} free places in the academy" : "1 free place in the academy", { n: free })}</li>` : ""}</ol></section>${side(`${coachBox}${more}`)}</div>
    ${foldHTML("academy-staff", `<h2>${t("Academy coach")}</h2>${coachHTML(academy, open)}`)}<dialog id="academy-retirees" class="fold retirees"><div class="fold-body"><button type="button" class="btn btn--quiet fold-close" data-fold-close>${t("Close")}</button><div class="ret-content">${retireesHTML()}</div></div></dialog>${open && !inOutpost() ? foldHTML("academy-move", moveHTML(team, open)) : ""}${canShowOutpost() ? foldHTML("academy-outpost", outpostHTML(open)) : ""}${closingRefusal() ? "" : foldHTML("academy-close", `<h2>${t("Close the academy")}</h2>${closeHTML(academy, team)}`)}`;
}

/** Anciens coachs de l'académie : ce qu'ils ont gagné ici, puis avec une équipe première. */
function formerCoachesHTML(/** @type {string} */ teamId) {
  const coaches = academyRecordsOf(state.career)[teamId]?.coaches ?? [];
  if (!coaches.length) return "";
  const since = new Map(coachTitles(state.career, { withReal: false }).map((x) => [x.id, x.wins]));
  const count = (/** @type {number} */ n) => (n ? t(n > 1 ? "{n} titles" : "1 title", { n }) : "–");
  const rows = coaches.map((c) => {
    const later = (since.get(c.id) ?? []).filter((w) => w.season > c.to).length;
    return `<tr><td><b>${playerNameHTML(c, { link: Boolean(findPerson(c.id)) })}</b></td><td>${seasonYear(c.from)}–${seasonYear(c.to)}</td><td>${t(c.kind === "diploma" ? "Got his diploma" : "Left the academy")}</td><td>${count(c.open + c.major + c.worlds)}</td><td>${count(later)}</td><td>${whereNow(c.id)}</td></tr>`;
  }).join("");
  return `<h3>${t("Former academy coaches")}</h3>${table(`<th>${t("Coach")}</th><th>${t("Years")}</th><th>${t("Departure")}</th><th>${t("With the academy")}</th><th>${t("Since, in RLCS")}</th><th>${t("Now")}</th>`, rows)}`;
}

/** Anciens de l'académie, gardés même quand elle a fermé. @returns {Alumnus[]} */
const pastAlumni = () => /** @type {any} */ (academyOf() ?? state.career.academyPast)?.alumni ?? [];

/** Personne dont on ouvre le carnet : un jeune de l'académie, prêté compris, sinon un ancien. */
function notebookPerson(/** @type {string} */ id) {
  const mine = academyOf()?.players.find((/** @type {Player} */ p) => p.id === id);
  if (mine) return { kid: mine, present: true, mine: true };
  const loaned = loanedKids().find((p) => p.id === id);
  if (loaned) return { kid: loaned, present: true, mine: false };
  const former = pastAlumni().find((a) => a.id === id);
  return former ? { kid: former, present: false, mine: false } : null;
}

/** Remplit l'onglet Académie, avec l'académie choisie (la principale ou l'antenne). */
export const renderAcademy = () => inAcademy(viewedAcademy(), drawAcademy);

function drawAcademy() {
  const el = root();
  if (!el) return;
  if (!state.career) return void (el.innerHTML = "");
  const team = teamById(state.career.userTeamId);
  const person = notebookOf ? notebookPerson(notebookOf) : null;
  if (person) return void (el.innerHTML = notebookHTML(person.kid, { present: person.present, action: person.mine ? futureButton(/** @type {Player} */ (person.kid)) : "" }));
  if (view === "season") return void (el.innerHTML = academySeasonHTML());
  if (view === "honours") {
    const past = { alumni: pastAlumni() };
    const former = `${alumniHTML(past)}${formerCoachesHTML(academyTeamId())}`;
    return void (el.innerHTML = honoursHTML(team, academyTeamId(), former ? `<div class="actions">${foldButton("academy-alumni", t("Former players and coaches"))}</div>${foldHTML("academy-alumni", former)}` : ""));
  }
  el.innerHTML = `${notice ? `<p class="summary-why" role="status">${esc(tr(notice))}</p>` : ""}${isTabbed() ? academyPageHTML(team) : academyHTML(team)}`;
}

/**
 * Jeunes perdus à l'enchère pendant la fenêtre (Gauthier 04/12/2026) : offre du rival et contre-proposition,
 * une fois par jeune ; la chance de réussite (très faible) n'est jamais affichée.
 */
function lostBidsHTML(/** @type {boolean} */ open) {
  const list = open ? counterTargets() : [];
  if (!list.length) return "";
  const rows = list
    .map((b) => {
      const p = /** @type {Player} */ (b.p);
      const offers = b.offers.map((a) => button("counterYoung", `${b.playerId}|${a}`, t("Offer {cost}", { cost: formatMoney(a) }))).join(" ");
      return `<tr>${recruitCells(p, `${esc(b.rivalName)} · ${t("their offer: {cost} per season", { cost: formatMoney(b.theirOffer) })}`)}<td class="academy-bids">${offers}</td></tr>`;
    })
    .join("");
  return recruitBox(
    t("Signed by a rival academy"),
    t("You lost the sealed bid. Counter-offer: he has just signed, changing his mind would be a surprise. One try only."),
    table(`${recruitHead}<th>${t("Counter-offer")}</th>`, rows),
  );
}

/**
 * Vue « Recruter » : les trois listes de recrutement, et le choix de la vue. Sans académie, seule la vue des jeunes existe.
 */
export const renderAcademyTransfers = () => inAcademy(viewedAcademy(), drawTransfers);

function drawTransfers() {
  const el = transfersRoot();
  if (!el) return;
  if (!state.career) return void (el.innerHTML = "");
  const team = teamById(state.career.userTeamId);
  const academy = academyOf();
  const intro = notice ? `<p class="summary-why" role="status">${esc(tr(notice))}</p>` : "";
  if (!academy && view === "recruit") view = "kids";
  const recruiting = view === "recruit";
  const pillsShown = Boolean(academy) || hasHonours() || Object.keys(aiAcademies()).length > 0;
  const pills = document.getElementById("academy-view");
  if (pills) {
    pills.hidden = !pillsShown;
    pills.innerHTML = [["kids", t("Your young players")], ["season", t("The season")], ["honours", t("Trophy wall")], ...(academy ? [["recruit", t("Recruit")]] : [])].map(([key, label]) => `<button type="button" data-academy-view="${key}" aria-pressed="${key === view}">${label}</button>`).join("") + kindPills(team);
  }
  el.hidden = !recruiting;
  const kids = root();
  if (kids) kids.hidden = recruiting;
  if (!academy) return void (el.innerHTML = "");
  const lost = isTabbed() ? "" : lostBidsHTML(windowIsOpen());
  el.innerHTML = `${intro}<div class="academy-transfers">${lost ? `<div class="academy-recruit">${lost}</div>` : ""}${prospectsHTML(academy, team, windowIsOpen())}</div>`;
}

/** Choix de l'académie affichée, quand l'antenne est ouverte. */
function kindPills(/** @type {any} */ team) {
  const { academy, outpost } = state.career;
  if (!outpost) return "";
  const names = /** @type {const} */ ([["main", t("Academy {region}", { region: academy?.region ?? team.region })], ["outpost", t("Second academy {region}", { region: outpost.region })]]);
  return `<span class="academy-kind" role="group" aria-label="${esc(t("Academy shown"))}">${names.map(([key, label]) => `<button type="button" data-academy-kind="${key}" aria-pressed="${key === viewedAcademy()}">${esc(label)}</button>`).join("")}</span>`;
}

/** Ouvre « La saison » de l'académie depuis un autre écran. */
export const showAcademySeason = () => showView("season");

/** Affiche les jeunes, le palmarès ou le recrutement. */
function showView(/** @type {AcademyTabView} */ next) {
  view = next;
  notebookOf = null;
  notice = "";
  renderBoth();
  /** @type {HTMLElement | null} */ (document.querySelector(`#academy-view [data-academy-view="${next}"]`))?.focus();
}

/** Redessine les deux vues de l'académie après une action (message compris). */
function renderBoth() {
  renderAcademy();
  renderAcademyTransfers();
}

/** Branche les boutons de l'onglet (délégation, une seule fois). onAction(kind, id) est async et renvoie un message ou null. */
export function initAcademy(/** @type {(kind: string, id: string) => Promise<string | null>} */ onAction) {
  document.getElementById("academy-view")?.addEventListener("click", (e) => {
    const kind = /** @type {HTMLElement} */ (e.target).closest("[data-academy-kind]")?.getAttribute("data-academy-kind");
    if (kind) {
      viewAcademy(kind === "outpost" ? "outpost" : "main");
      showView(view);
      return void /** @type {HTMLElement | null} */ (document.querySelector(`#academy-view [data-academy-kind="${kind}"]`))?.focus();
    }
    const next = /** @type {HTMLElement} */ (e.target).closest("[data-academy-view]")?.getAttribute("data-academy-view");
    if (next) showView(/** @type {AcademyTabView} */ (next));
  });
  for (const el of [root(), transfersRoot()]) {
    // Titulaire / banc au circuit académique : data-id = "id|rôle" (rôle vide = automatique).
    el?.addEventListener("change", async (e) => {
      const select = /** @type {HTMLSelectElement | null} */ (/** @type {HTMLElement} */ (e.target).closest("select[data-academy-role]"));
      if (!select) return;
      select.disabled = true;
      notice = (await onAction("academyRole", `${select.dataset.academyRole ?? ""}|${select.value}`)) ?? "";
      renderBoth();
    });
    el?.addEventListener("click", async (e) => {
      const target = /** @type {HTMLElement} */ (e.target);
      if (target.closest("[data-notebook-close]")) {
        notebookOf = null;
        return renderAcademy();
      }
      if (onRetireesClick(target)) return;
      if (onHonoursClick(target) || onNotebookClick(target) || onSeasonClick(target)) return renderAcademy();
      const btn = /** @type {HTMLButtonElement | null} */ (/** @type {HTMLElement} */ (e.target).closest("button[data-club]"));
      if (!btn || btn.disabled) return;
      if (btn.dataset.club === "guide") return openAcademyGuide(); // le tuto gère lui-même la fondation
      if (btn.dataset.club === "allAcademies") return openAllAcademies((value) => onAction("bidAcademyKid", value), renderBoth);
      if (btn.dataset.club === "openFund") return openFundModal();
      if (btn.dataset.club === "openAmbassador") return openAmbassadorModal();
      if (btn.dataset.club === "notebook") {
        btn.closest("dialog")?.close();
        notebookOf = btn.dataset.id ?? null;
        resetNotebook();
        return renderAcademy();
      }
      // Avenir d'un jeune : promu, gardé, prêté, vendu ou libéré.
      if (btn.dataset.club === "youngFuture") {
        const kid = inAcademy(viewedAcademy(), academyOf)?.players.find((/** @type {Player} */ x) => x.id === btn.dataset.id);
        const choice = kid && (await askYoungFuture(kid));
        if (!choice) return;
        notice = (await onAction("academyExit", choice)) ?? "";
        renderBoth();
        if (choice.includes("|offerMore") && !notice) root()?.querySelector(`button[data-club="youngFuture"][data-id="${CSS.escape(kid.id)}"]`)?.dispatchEvent(new MouseEvent("click", { bubbles: true })); // leur réponse
        return;
      }
      if (btn.dataset.club === "gotoTransfers") return showView("recruit");
      if (btn.dataset.club === "hireGraduate") {
        const coach = ownGraduate();
        document.querySelector("[data-tab='market']")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        return void requestAnimationFrame(() => coach && focusMarketOn(coach)); // après le rendu du mercato
      }
      // Déménagement : la valeur vient du menu voisin.
      let id = btn.dataset.id ?? "";
      if (btn.dataset.club === "moveAcademy") {
        const pick = /** @type {HTMLSelectElement | null} */ (root()?.querySelector("select[data-academy-move]") ?? null);
        if (!pick?.value) return;
        id = pick.value;
      }
      if (btn.dataset.club === "openOutpost") {
        const box = btn.closest("dialog");
        id = /** @type {HTMLInputElement | null} */ (box?.querySelector("input[name=outpost-region]:checked") ?? null)?.value ?? "";
        box?.close();
      }
      if (btn.dataset.club === "closeAcademy") {
        const box = btn.closest("dialog, details");
        id = [...(box?.querySelectorAll("select[data-academy-fate]") ?? [])].map((el) => /** @type {HTMLSelectElement} */ (el)).map((el) => `${el.dataset.academyFate}:${el.value}`).join(",");
        if (box instanceof HTMLDialogElement) box.close();
      }
      btn.disabled = true;
      notice = (await onAction(btn.dataset.club ?? "", id)) ?? "";
      if (btn.dataset.club === "openOutpost" && !notice) viewAcademy("outpost");
      renderBoth();
    });
  }
}

/** Pastille de l'onglet : un jeune est sur le point de partir, ou un titulaire blessé peut être remplacé par un jeune de l'académie. */
export const academyAlertCount = () =>
  !state.career || !eachAcademy(() => academyOf()?.players.length).some(Boolean) ? 0 : windowIsOpen() ? everyLeaver().length + Number(Boolean(pendingYouthOffer())) : callUpNeeds().length;

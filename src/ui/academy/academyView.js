// @ts-check
// Onglet Académie (demande de Gauthier, 30/11/2026) : jeunes de l'académie avec OVR, potentiel et parcours
// (arrivée, progression, circuit académique saison par saison), prospects du ranked, coach et anciens ;
// le circuit académique de la saison est dans une colonne à droite (01/12/2026).
// Titulaires / banc du circuit académique au choix (01/12/2026), automatique par défaut.
// Affichage seulement : règles dans sim/academy.js, actions dans sim/career.js (branchées par app.js).
import { state, teamById } from "../../app/state.js";
import { esc, formatMoney } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { overall } from "../../infra/persistence/loader.js";
import { seasonYear } from "../../domain/history/honours.js";
import { ACADEMY } from "../../domain/rules/economy.js";
import { POSITIONS, PRO_MIN_AGE, REGEN_NORMAL } from "../../domain/rules/playerRules.js";
import { positionOf } from "../../domain/players/positions.js";
import { moraleOf } from "../../domain/players/morale.js";
import {
  academyOf, aiAcademies, academyScouting, canFoundAcademy, academyCost, academyRegion, prospectList, rivalFor,
  academyFoundingCost, academyUpkeep, cheapestFoundingCost, fundingState, sponsoredAcademies,
  academyCoachCandidates, callUpNeeds, calledUpPlayers, academyCircuit, academyRoles, userAcademyLineup,
  academyLeavers, academyMoveCost, moveRefusal, closingFates, closingRefusal, graduateBuyers, youngProTargets, counterTargets,
} from "../../domain/academy/academy.js";
import { isGraduate } from "../../domain/academy/academyShared.js";
import { REGIONS } from "../../domain/rules/constants.js";
import { ACADEMY_STARTERS } from "../../domain/academy/academyCircuit.js";
import { coachingOf } from "../../domain/clubs/coachInfluence.js";
import { coachSalary } from "../../domain/clubs/coaches.js";
import { windowIsOpen } from "../../app/career.js";
import { openAcademyGuide } from "./academyGuide.js";
import { nationName, playerNameHTML } from "../components/flag.js";
import { potPill } from "../components/potential.js";
import { findPerson } from "../players/playerSheet.js";
import { homegrownDemand } from "../../domain/academy/homegrownPay.js";
import { exitOptionsHTML } from "./youngExitModal.js";
import { openAllAcademies } from "./allAcademiesModal.js";
import { openFundModal } from "./fundModal.js";
import { openAmbassadorModal } from "./ambassadorModal.js";
import { ambassadorNow } from "../../domain/regions/ambassador.js";
import { openContract } from "../market/contractModal.js";
import { TRAIT_LABEL, TRAIT_HELP } from "../market/marketView.js";
import { faceHTML, withFace } from "../components/face.js";
import { isTabbed, foldButton } from "../components/fit.js";
import { miniTabsHTML } from "../components/miniTabs.js";
import { rosterGroups } from "../club/teamSheet.js";
import { optionHTML } from "../components/dropdown.js";
import { ratingPill, teamLinkHTML, tierClass } from "../components/teamLink.js";

/** @typedef {import("../../domain/players/players.js").Player} Player */
/** @typedef {{ season: number, event: string, title: string, place: number, of: number, potential: number }} CircuitLogEntry */
/** @typedef {{ season: number, age: number, ovr: number, potential: number, salary: number }} AcademyJoin */
/**
 * @typedef {{
 *   id: string, name: string, nationality?: string, season: number, kind: "promoted" | "released" | "aged" | "sold" | "loaned",
 *   age: number, ovr: number, potential: number, join: AcademyJoin | null, log: CircuitLogEntry[]
 * }} Alumnus
 */

const ALUMNUS_LABEL = { promoted: "Promoted to the roster", released: "Released", aged: "Left at 19", sold: "Sold", loaned: "Loaned out" };

let notice = "";
/** Vue affichée : les jeunes, ou les listes de recrutement (seulement avec une académie). @type {"kids" | "recruit"} */
let view = "kids";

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

/** Bilan du circuit académique d'un jeune : événements joués, victoires, meilleure place, potentiel gagné. */
export function circuitRecord(/** @type {CircuitLogEntry[]} */ log = []) {
  return {
    events: log.length,
    wins: log.filter((e) => e.place === 1).length,
    best: log.length ? Math.min(...log.map((e) => e.place)) : null,
    potential: log.reduce((s, e) => s + e.potential, 0),
  };
}

/** Parcours d'un jeune : arrivée à l'académie puis, saison par saison, ses résultats au circuit. */
function journeyHTML(/** @type {AcademyJoin | null | undefined} */ join, /** @type {CircuitLogEntry[]} */ log = []) {
  const arrival = join
    ? `<p>${t("Joined in {year} at {age}: OVR {ovr}, potential {pot}.", { year: seasonYear(join.season), age: join.age, ovr: join.ovr, pot: join.potential })}</p>`
    : "";
  /** @type {Map<number, CircuitLogEntry[]>} */
  const bySeason = new Map();
  for (const e of log) bySeason.set(e.season, [...(bySeason.get(e.season) ?? []), e]);
  const seasons = [...bySeason.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([season, events]) => {
      const items = events
        .map((e) => `${esc(t("Academy {event}", { event: tr(e.title) }))} <b>${e.place}/${e.of}</b>${e.potential ? ` <span class="guide-ok">${t("+1 Pot.")}</span>` : ""}`)
        .join(" · ");
      return `<li><b>${seasonYear(season)}</b> : ${items}</li>`;
    })
    .join("");
  return `${arrival}${seasons ? `<ul class="academy-journey">${seasons}</ul>` : `<p class="dim">${t("No academy circuit event played yet.")}</p>`}`;
}

/** Colonnes « parcours » : arrivée, progression depuis l'arrivée, bilan du circuit. */
function journeyCells(/** @type {Player & { academyJoin?: AcademyJoin, academyLog?: CircuitLogEntry[] }} */ p) {
  const join = p.academyJoin;
  const rec = circuitRecord(p.academyLog);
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

/** Alignement du circuit : titulaires (jeunes, puis coach s'il en manque), mode auto ou manuel. */
function lineupHTML(/** @type {any} */ academy) {
  const lineup = userAcademyLineup();
  const names = lineup.starterIds.map((id) => playerNameHTML(academy.players.find((/** @type {Player} */ p) => p.id === id)));
  if (lineup.coachPlays && academy.coach) names.push(`${playerNameHTML(academy.coach)} <span class="dim">(${t("coach")})</span>`);
  const mode = lineup.auto
    ? `<span class="dim">${t("Auto: the {n} best young players play.", { n: ACADEMY_STARTERS })}</span>`
    : `<span class="dim">${t("Your choice, completed automatically if a starter is missing.")}</span> ${button("resetAcademyRoles", "academy", t("Back to Auto"), "btn--quiet")}`;
  return `<p class="academy-lineup"><b>${t("Academy circuit lineup:")}</b> ${names.join(", ") || `<span class="dim">–</span>`} · ${mode}</p>`;
}

/**
 * Jeune à 75 d'OVR (Gauthier 03/12/2026) : il doit quitter l'académie. Pendant la fenêtre : vente ou prêt au choix
 * (menu + bouton Valider, data-club="academyExit"), en plus de Promouvoir ; sinon il part à la validation du mercato.
 */
function graduateHTML(/** @type {Player} */ p, /** @type {boolean} */ open) {
  const why = `<br><span class="summary-why">${t("{ovr} OVR: too strong for the academy. Promote, loan or sell him before you finish your transfer window.", { ovr: ACADEMY.graduateOvr })}</span>`;
  if (!open) return why;
  const clubs = exitOptionsHTML(p);
  if (!clubs) return `${why}<br><span class="dim">${t("No club wants him right now: promote him.")}</span>`;
  return `${why}<br><select data-academy-exit="${esc(p.id)}" aria-label="${esc(t("Sale or loan of {name}", { name: p.name }))}" style="width:auto">${clubs}</select> ${button("academyExit", p.id, t("Confirm"), "btn--primary")}`;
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
      const aged = p.age > ACADEMY.maxAge;
      const mood = moraleOf(p) >= 70 ? "Happy" : moraleOf(p) >= 40 ? "Settled" : "Unhappy"; // mêmes paliers que la fiche joueur
      const agedTag = `<br><span class="academy-aged">${t("Age limit reached: sign him or confirm his exit before the end of the window.")}</span> <span class="dim">${t("Morale: {label}", { label: t(mood) })}</span>`;
      const tag = isGraduate(p) ? graduateHTML(p, open) : aged ? agedTag : p.age === ACADEMY.maxAge ? `<br><span class="dim">${t("Last season in the academy")}</span>` : tooYoung ? `<br><span class="dim">${t("Waiting contract until {age}", { age: PRO_MIN_AGE })}</span>` : "";
      const actions = aged
        ? `${button("promoteOpen", p.id, t("Sign him"), "btn--primary", !open)} ${button("releaseYoung", p.id, t("Confirm his exit"))}${tag}`
        : `${callUp}${button("promoteOpen", p.id, t("Promote"), "btn--primary", !open || tooYoung)} ${button("releaseYoung", p.id, t("Release"))}${tag}`;
      const plays = starters.has(p.id);
      const role = `<span class="role${plays ? " role--starter" : ""}">${t(plays ? "Starter" : "On the bench")}</span><br>${circuitRoleSelect(p, roles, startersFull)}`;
      return `<tr>${baseCells(p)}<td>${role}</td>${journeyCells(p)}${demandCell(p, team)}<td>${actions}</td></tr>
        <tr class="academy-journey-row"><td colspan="11"><details><summary>${t("Journey of {name}", { name: esc(p.name) })}</summary>${journeyHTML(p.academyJoin, p.academyLog)}</details></td></tr>`;
    })
    .join("");
  const head = `${baseHead}<th>${t("Circuit role")}</th><th>${t("In the academy since")}</th><th>${t("Progress")}</th><th>${t("Academy circuit")}</th><th class="num" title="${esc(t("Salary he asks for if you promote him now: in line with your club's finances, higher if he is money-driven, lower if he is loyal."))}">${t("Salary demand")}</th><th></th>`;
  return `${lineupHTML(academy)}${table(head, rows)}`;
}

function coachHTML(/** @type {any} */ academy, /** @type {boolean} */ open) {
  if (academy.coach) {
    const c = academy.coach;
    return `<p>${faceHTML(c)} ${t("Academy coach:")} <b>${playerNameHTML(c)}</b> <span class="dim">· ${t("coaching {n}", { n: Math.round(coachingOf(c)) })} · ${t("{cost} per season", { cost: formatMoney(c.contract.salary) })}</span> ${button("releaseAcademyCoach", c.id, t("Release"))}</p>`;
  }
  if (!open) return `<p class="hint">${t("No academy coach: your first-team coach trains the young players. Hire one during a transfer window.")}</p>`;
  const choices = academyCoachCandidates()
    .map((c) => `<tr><td>${withFace(c, `<b>${playerNameHTML(c)}</b>`)}</td><td class="num">${c.age}</td><td class="num">${Math.round(coachingOf(c))}</td><td class="num">${formatMoney(coachSalary(coachingOf(c)))}</td><td>${button("hireAcademyCoach", c.id, t("Hire"), "btn--primary")}</td></tr>`)
    .join("");
  return `<p class="hint">${t("Hire an academy coach (your second coach): he trains the young players and plays in the academy circuit when a spot is empty.")}</p>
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
  const room = academy.players.length < ACADEMY.maxPlayers;
  const canBid = open && room;
  const why = !open ? t("Offers open with the next transfer window.") : !room ? t("Academy full ({n} young players).", { n: ACADEMY.maxPlayers }) : "";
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

/** Places du classement montrées dans la colonne (le reste dans l'onglet Circuit académique). */
const SIDE_STANDINGS = 8;

/**
 * Colonne de droite de l'onglet (demande de Gauthier, 01/12/2026 : « tout en bas, c'est nul ») : le circuit
 * académique de la saison, toujours visible à côté des jeunes, avec ou sans académie.
 */
function circuitHTML(/** @type {string} */ teamId) {
  const circuit = academyCircuit();
  // Sans académie engagée : ni points ni colonne « Votre place ».
  const entered = teamId in circuit.points;
  const head = `<h3>${t("Academy circuit")} <span class="dim">· ${seasonYear(circuit.season)}${entered ? ` · ${t("{n} pts", { n: circuit.points[teamId] })}` : ""}</span></h3>`;
  const intro = `<p class="hint">${t("Academy Opens, Majors and Worlds are played alongside the RLCS. No OVR gain: only a small potential boost for the best placed.")}</p>`;
  const more = `<p>${button("showCircuit", "circuit", t("See the whole circuit"), "btn--quiet")} ${button("allAcademies", "academy", t("See all academy players"), "btn--quiet")}</p>`;
  if (!circuit.events.length) return `${head}${intro}<p class="dim">${t("No academy event played yet this season.")}</p>${more}`;
  const names = Object.assign({}, ...circuit.events.map((/** @type {any} */ e) => e.names));
  const events = circuit.events
    .map((/** @type {any} */ e) => {
      const place = e.ranking.indexOf(teamId);
      const mine = entered ? `<td class="num">${place >= 0 ? `${place + 1}/${e.ranking.length}` : "–"}</td>` : "";
      return `<tr><td>${t("Academy {event}", { event: tr(e.title) })}</td><td>${esc(e.names[e.ranking[0]])}</td>${mine}</tr>`;
    })
    .join("");
  const ranked = Object.entries(circuit.points).sort((a, b) => b[1] - a[1]);
  const userRank = ranked.findIndex(([id]) => id === teamId);
  // Top 8, plus la ligne de l'utilisateur s'il est plus bas.
  const standings = ranked
    .map(([id, pts], i) => (i >= SIDE_STANDINGS && i !== userRank ? "" : `<tr${id === teamId ? ' class="is-user"' : ""}><td class="num">${i + 1}</td><td>${esc(names[id] ?? id)}</td><td class="num">${pts}</td></tr>`))
    .join("");
  return `${head}
    ${standings ? `<h4>${t("Academy standings")}</h4>${table(`<th class="num">#</th><th>${t("Academy")}</th><th class="num">${t("Points")}</th>`, standings)}` : ""}
    <h4>${t("Results")}</h4>
    ${table(`<th>${t("Event")}</th><th>${t("Winner")}</th>${entered ? `<th class="num">${t("Your place")}</th>` : ""}`, events)}
    ${more}`;
}

/**
 * Récap de l'année (circuit académique) dans une colonne à gauche, jeunes au centre, recrutement en dessous
 * (Gauthier 03/12/2026 ; empilés sur petit écran).
 */
const withCircuit = (/** @type {string} */ main, /** @type {string} */ teamId) =>
  `<div class="academy-grid"><aside class="academy-side" aria-label="${esc(t("Academy circuit"))}">${circuitHTML(teamId)}</aside><div class="academy-main">${main}</div></div>`;

/** Où joue un ancien aujourd'hui : équipe pro, autre académie, retour en ranked, ou plus de trace (retraite). */
function whereNow(/** @type {string} */ id) {
  const pro = state.players[id];
  if (pro) {
    const team = pro.contract?.teamId ? teamById(pro.contract.teamId) : null;
    return `${team ? esc(team.name) : t("Free agent")} · OVR ${ovr(pro)}`;
  }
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
      return `<tr><td><b>${playerNameHTML(a, { link: Boolean(findPerson(a.id)) })}</b></td><td>${t(ALUMNUS_LABEL[a.kind])} <span class="dim">· ${seasonYear(a.season)} · ${a.age} ${t("y.o.")}</span></td><td class="num">${ratingPill(a.ovr)}</td><td class="num">${ratingPill(a.potential)}</td><td>${current}</td></tr>
        <tr class="academy-journey-row"><td colspan="5"><details><summary>${t("Journey of {name}", { name: esc(a.name) })}</summary>${journeyHTML(a.join, a.log)}</details></td></tr>`;
    })
    .join("");
  return `<h3>${t("Former academy players")}</h3>${table(`<th>${t("Player")}</th><th>${t("Departure")}</th><th class="num">OVR</th><th class="num">${t("Pot.")}</th><th>${t("Now")}</th>`, rows)}`;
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
  if (!academy) return withCircuit(foundingHTML(team) + help, team.id);
  // Effectif illimité : un jeune promu au-delà de 3 + 1 commence en réserve.
  const promoteTip = !open ? t("During a transfer window") : "";
  const needs = open ? [] : callUpNeeds();
  const called = calledUpPlayers()
    .map((p) => `<li>${t("{kid} replaces {injured} (injured) in your roster.", { kid: playerNameHTML(p), injured: esc(state.players[p.callUp?.forId ?? ""]?.name ?? "?") })} ${button("sendBack", p.id, t("Send back"))}</li>`)
    .join("");
  const rivals = Object.keys(aiAcademies()).length;
  return withCircuit(`<p class="academy-meta">${esc(academyRegion() ?? team.region)} · ${academy.players.length}/${ACADEMY.maxPlayers} · ${t("{cost} per season", { cost: formatMoney(academyCost()) })} · ${t("{n} AI academies", { n: rivals })} ${button("guide", "academy", t("Guide"), "btn--quiet")}</p>
    <p class="hint">${t("Young players train every off-season (+{bonus} OVR on top of their normal growth) and play the academy circuit. Promote one to your roster during a transfer window from {min} years old; at {age} you sign him or confirm his exit (if he played little, he may refuse to sign).", { bonus: ACADEMY.trainingBonus, min: PRO_MIN_AGE, age: ACADEMY.maxAge + 1 })}${promoteTip ? ` ${t("Promotion: {why}.", { why: promoteTip })}` : ""}</p>
    ${moveHTML(team, open)}
    ${needs.length ? `<p class="summary-why">${t("A starter is injured: a young player of the academy, whatever his age, can replace him until he is back. The academy coach takes his place in the academy circuit.")}</p>` : ""}
    ${called ? `<ul class="hint">${called}</ul>` : ""}
    <h3>${t("Your young players")}</h3>
    ${squadHTML(academy, team, open)}
    <p>${button("gotoTransfers", "academy", t("Recruit for the academy"), "btn--secondary")}</p>
    <h3>${t("Academy coach")}</h3>
    ${coachHTML(academy, open)}
    ${help}
    ${alumniHTML(academy)}
    ${closingRefusal() ? "" : `<details><summary>${t("Close the academy")}</summary>${closeHTML(academy, team)}</details>`}`, team.id);
}

// ---------- Ordinateur : les jeunes en barres, le reste à droite ----------
const foldHTML = (/** @type {string} */ id, /** @type {string} */ html) => `<dialog id="${id}" class="fold"><div class="fold-body"><button type="button" class="btn btn--quiet fold-close" data-fold-close>${t("Close")}</button>${html}</div></dialog>`;

/** Une ligne par jeune : niveau et potentiel sur la même barre, rôle au circuit, promotion ou départ. */
function youngRow(/** @type {any} */ p, /** @type {any} */ team, /** @type {boolean} */ open, /** @type {Record<string, string>} */ roles, /** @type {boolean} */ startersFull, /** @type {boolean} */ injured) {
  const tooYoung = p.age < PRO_MIN_AGE, aged = p.age > ACADEMY.maxAge;
  const { salary } = homegrownDemand(p, team);
  const state_ = isGraduate(p) ? t("Too strong for the academy") : aged ? t("Age limit reached") : p.age === ACADEMY.maxAge ? t("Last season in the academy") : tooYoung ? t("Promotion from {age}", { age: PRO_MIN_AGE }) : `${t("Asks for")} ${formatMoney(salary)}`;
  const exit = isGraduate(p) && open ? graduateHTML(p, open) : "";
  return `<li class="kid"><span class="fx">${faceHTML(p, "xl")}</span><div class="kid-who"><h3>${playerNameHTML(p)}</h3><p>${t("{age} y.o.", { age: p.age })}, ${t(POSITIONS.label[positionOf(p)]).split(" · ")[0]}</p><p class="${isGraduate(p) || aged ? "is-warn" : ""}">${state_}</p></div>
    <div class="kid-bar" role="img" aria-label="OVR ${ovr(p)}, ${t("Potential")} ${p.potential}"><i class="${tierClass(p.potential)}" style="width:${p.potential}%"><b>${p.potential}</b></i><i class="${tierClass(ovr(p))}" style="width:${ovr(p)}%"><b>${ovr(p)}</b></i></div>
    <div class="kid-acts">${injured ? button("callUp", p.id, t("Replace the injured"), "btn--primary") : ""}${circuitRoleSelect(p, roles, startersFull)}${button("promoteOpen", p.id, t(aged ? "Sign him" : "Promote"), "btn--secondary", !open || (tooYoung && !aged))}${foldButton(`kid-${p.id}`, t("Journey"))}</div>
    ${foldHTML(`kid-${p.id}`, `<h2>${playerNameHTML(p)}</h2>${journeyHTML(p.academyJoin, p.academyLog)}${exit}<p class="actions">${button("releaseYoung", p.id, t(aged ? "Confirm his exit" : "Release"), "btn--quiet")}</p>`)}</li>`;
}

function academyPageHTML(/** @type {any} */ team) {
  const academy = academyOf();
  const open = windowIsOpen();
  const trio = rosterGroups(team).starters.map((id) => state.players[id]).filter(Boolean).map((p) => `<li>${faceHTML(p)}<b>${playerNameHTML(p)}</b><strong class="${tierClass(ovr(p))}">${ovr(p)}</strong></li>`).join("");
  const circuit = `<section><h3>${t("Academy circuit")}</h3><p class="hint">${academyCircuit().events.length ? t("{n} events played this season", { n: academyCircuit().events.length }) : t("No academy event played yet this season.")}</p><div class="actions">${foldButton("academy-year", t("Standings"))}${button("showCircuit", "circuit", t("Whole circuit"), "btn--quiet")}${button("allAcademies", "academy", t("See all academy players"), "btn--quiet")}</div></section>`;
  const help = `<section><h3>${t("Help another team")}</h3>${fundHTML()}</section>`;
  const side = (/** @type {string} */ html) => `<aside class="race-side kids-side"><section><h3>${t("Level of your trio")}</h3><ul>${trio}</ul></section>${html}${help}${circuit}</aside>${foldHTML("academy-year", circuitHTML(team.id))}${paidHTML()}`;
  if (!academy) return `<div class="race"><section class="race-main kids-none"><h2>${t("Train your own champions")}</h2>${foundingHTML(team)}</section>${side("")}</div>`;
  const roles = academyRoles();
  const startersFull = academy.players.filter((/** @type {Player} */ p) => roles[p.id] === "starter").length >= ACADEMY_STARTERS;
  const injured = !open && callUpNeeds().length > 0;
  const kids = academy.players.map((/** @type {any} */ p) => youngRow(p, team, open, roles, startersFull, injured)).join("");
  const free = Math.max(0, ACADEMY.maxPlayers - academy.players.length);
  const called = calledUpPlayers().map((p) => `<p>${t("{kid} replaces {injured} (injured) in your roster.", { kid: playerNameHTML(p), injured: esc(state.players[p.callUp?.forId ?? ""]?.name ?? "?") })} ${button("sendBack", p.id, t("Send back"), "btn--quiet")}</p>`).join("");
  const coach = academy.coach;
  const coachBox = `<section><h3>${t("Academy coach")}</h3>${coach ? `<ul><li>${faceHTML(coach)}<b>${playerNameHTML(coach)}</b><strong>${Math.round(coachingOf(coach))}</strong></li></ul>` : `<p class="hint">${t("None. He makes them progress faster.")}</p>`}<div class="actions">${foldButton("academy-staff", t(coach || !open ? "Details" : "Hire a coach"))}</div></section>`;
  const more = `<section><h3>${esc(academyRegion() ?? team.region)}, ${t("{cost} per season", { cost: formatMoney(academyCost()) })}</h3><div class="actions">${open ? foldButton("academy-move", t("Move")) : ""}${academy.alumni?.length ? foldButton("academy-alumni", t("Former players")) : ""}${button("guide", "academy", t("Guide"), "btn--quiet")}${closingRefusal() ? "" : foldButton("academy-close", t("Close the academy"))}</div></section>`;
  return `<div class="race"><section class="race-main"><header><h2>${t("Who will be ready for the first team?")}</h2>${button("gotoTransfers", "academy", t("Recruit a young player"), "btn--primary")}</header>${called}
      <ol class="kids">${kids}${free ? `<li class="kid kid--free">${t(free > 1 ? "{n} free places in the academy" : "1 free place in the academy", { n: free })}</li>` : ""}</ol></section>${side(`${coachBox}${more}`)}</div>
    ${foldHTML("academy-staff", `<h2>${t("Academy coach")}</h2>${coachHTML(academy, open)}`)}${open ? foldHTML("academy-move", moveHTML(team, open)) : ""}${closingRefusal() ? "" : foldHTML("academy-close", `<h2>${t("Close the academy")}</h2>${closeHTML(academy, team)}`)}${academy.alumni?.length ? foldHTML("academy-alumni", alumniHTML(academy)) : ""}`;
}

/** Remplit l'onglet Académie. */
export function renderAcademy() {
  const el = root();
  if (!el) return;
  if (!state.career) return void (el.innerHTML = "");
  const team = teamById(state.career.userTeamId);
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
export function renderAcademyTransfers() {
  const el = transfersRoot();
  if (!el) return;
  if (!state.career) return void (el.innerHTML = "");
  const team = teamById(state.career.userTeamId);
  const academy = academyOf();
  const intro = notice ? `<p class="summary-why" role="status">${esc(tr(notice))}</p>` : "";
  const recruiting = Boolean(academy) && view === "recruit";
  const pills = document.getElementById("academy-view");
  if (pills) {
    pills.hidden = !academy;
    pills.innerHTML = [["kids", t("Your young players")], ["recruit", t("Recruit")]].map(([key, label]) => `<button type="button" data-academy-view="${key}" aria-pressed="${(key === "recruit") === recruiting}">${label}</button>`).join("");
  }
  el.hidden = !recruiting;
  const kids = root();
  if (kids) kids.hidden = recruiting;
  if (!academy) return void (el.innerHTML = "");
  const lost = isTabbed() ? "" : lostBidsHTML(windowIsOpen());
  el.innerHTML = `${intro}<div class="academy-transfers">${lost ? `<div class="academy-recruit">${lost}</div>` : ""}${prospectsHTML(academy, team, windowIsOpen())}</div>`;
}

/** Affiche les jeunes ou le recrutement. */
function showView(/** @type {"kids" | "recruit"} */ next) {
  view = next;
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
    const next = /** @type {HTMLElement} */ (e.target).closest("[data-academy-view]")?.getAttribute("data-academy-view");
    if (next) showView(next === "recruit" ? "recruit" : "kids");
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
      const btn = /** @type {HTMLButtonElement | null} */ (/** @type {HTMLElement} */ (e.target).closest("button[data-club]"));
      if (!btn || btn.disabled) return;
      if (btn.dataset.club === "guide") return openAcademyGuide(); // le tuto gère lui-même la fondation
      if (btn.dataset.club === "allAcademies") return openAllAcademies();
      if (btn.dataset.club === "openFund") return openFundModal();
      if (btn.dataset.club === "openAmbassador") return openAmbassadorModal();
      // Promouvoir : pop-up de contrat avec sa prétention salariale (contractModal.js), puis la promotion confirmée.
      if (btn.dataset.club === "promoteOpen") {
        const kid = academyOf()?.players.find((/** @type {Player} */ x) => x.id === btn.dataset.id);
        return openContract(kid, "promote", async () => {
          notice = (await onAction("promote", kid?.id ?? "")) ?? "";
          renderBoth();
        });
      }
      if (btn.dataset.club === "gotoTransfers") return showView("recruit");
      if (btn.dataset.club === "showCircuit") {
        const full = /** @type {HTMLDetailsElement | null} */ (document.getElementById("academy-circuit-full"));
        if (full) full.open = true;
        if (isTabbed()) return /** @type {HTMLDialogElement | null} */ (document.getElementById("academy-circuit-fold"))?.showModal();
        return full?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      // Vente / prêt d'un jeune à 75 et déménagement : la valeur vient du menu voisin.
      let id = btn.dataset.id ?? "";
      if (btn.dataset.club === "academyExit") {
        const pick = /** @type {HTMLSelectElement | null} */ (btn.parentElement?.querySelector("select[data-academy-exit]") ?? null);
        if (!pick?.value) return;
        id = `${id}|${pick.value}`;
      }
      if (btn.dataset.club === "moveAcademy") {
        const pick = /** @type {HTMLSelectElement | null} */ (root()?.querySelector("select[data-academy-move]") ?? null);
        if (!pick?.value) return;
        id = pick.value;
      }
      if (btn.dataset.club === "closeAcademy") {
        const box = btn.closest("dialog, details");
        id = [...(box?.querySelectorAll("select[data-academy-fate]") ?? [])].map((el) => /** @type {HTMLSelectElement} */ (el)).map((el) => `${el.dataset.academyFate}:${el.value}`).join(",");
        if (box instanceof HTMLDialogElement) box.close();
      }
      btn.disabled = true;
      notice = (await onAction(btn.dataset.club ?? "", id)) ?? "";
      renderBoth();
    });
  }
}

/** Pastille de l'onglet : un jeune est sur le point de partir, ou un titulaire blessé peut être remplacé par un jeune de l'académie. */
export const academyAlertCount = () =>
  !state.career || !academyOf()?.players.length ? 0 : windowIsOpen() ? academyLeavers().length : callUpNeeds().length;

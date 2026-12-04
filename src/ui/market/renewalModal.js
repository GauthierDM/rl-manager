// @ts-check
// Pop-up « Renouveler contrat » (Gauthier 04/12/2026, mélange des styles 2 et 3 proposés) : la liste du mercato ne
// montre plus que « Fin de contrat » et un bouton ; la pop-up reprend les conditions (durée, salaire, poste, clause
// Remplaçant, Prolonger, Le laisser partir) avec, à gauche, la carte du joueur et, à droite, votre offre face à sa
// prétention salariale (renewalDemand, recalculée à chaque changement) et une jauge qui dit comment il répondra.
// Affichage seulement : la négociation reste dans domain/market/renewals.js (offerRenewal).
import { esc, formatMoney } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { overall } from "../../infra/persistence/loader.js";
import { POSITIONS, CONTRACT_TALKS } from "../../domain/rules/playerRules.js";
import { DEBT } from "../../domain/rules/economy.js";
import { renewalDemand, wouldStart } from "../../domain/market/transfers.js";
import { teamDebtLevel } from "../../domain/economy/debt.js";
import { isOrg, salaryFor } from "../../domain/players/players.js";
import { coachSalary } from "../../domain/clubs/coaches.js";
import { coachingOf } from "../../domain/clubs/coachInfluence.js";
import { positionOf, assignedPosition } from "../../domain/players/positions.js";
import { traitOf, isHomeClub } from "../../domain/players/personality.js";
import { playerNameHTML } from "../components/flag.js";
import { TRAIT_LABEL, TRAIT_HELP } from "./marketView.js";

/** @typedef {{ seasons: number, salary: number, position?: string, bench: boolean }} Terms */
/** @typedef {(kind: "renew" | "letGo", value: Terms | null) => Promise<void>} RenewalAction */

/** @type {HTMLDialogElement | null} */
let dialog = null;

const world = () => ({ players: state.players, teams: state.teams });
const isCoachP = (/** @type {any} */ p) => p.role === "coach";

/**
 * Réponse attendue à une offre (mêmes seuils que offerRenewal) : signe, contre-propose, trop bas, ou part libre.
 * @param {number} offer
 * @param {number} demand
 */
export function offerVerdict(offer, demand) {
  const ratio = demand > 0 ? offer / demand : 1;
  if (ratio >= 1) return { key: "signs", ratio, text: "He signs." };
  if (ratio >= CONTRACT_TALKS.counterFrom) return { key: "counter", ratio, text: "{pct} % of his demand: he will make a counter-offer." };
  if (ratio >= CONTRACT_TALKS.walkAwayBelow) return { key: "low", ratio, text: "{pct} % of his demand: too low, you can try again." };
  return { key: "walk", ratio, text: "{pct} % of his demand: he feels undervalued and leaves for free." };
}

/** Carte du joueur (style 3) : OVR, nom, âge, potentiel, poste, mentalité. */
function cardHTML(/** @type {any} */ p) {
  const trait = traitOf(p);
  const home = isHomeClub(p, p.teamId) ? `<small>${esc(t("trained here"))}</small>` : "";
  const main = isCoachP(p)
    ? `<b class="rn-ovr">${Math.round(coachingOf(p))}</b><span class="rn-label">${t("Coaching")}</span>`
    : `<b class="rn-ovr">${Math.round(overall(p))}</b><span class="rn-label">OVR</span>`;
  const line = isCoachP(p)
    ? t("Coach · {age} y.o.", { age: p.age })
    : t("{age} y.o. · Pot. {pot} · {pos}", { age: p.age, pot: p.potential, pos: t(POSITIONS.short[positionOf(p)]) });
  return `<div class="rn-player">
    ${main}
    <p class="rn-name">${playerNameHTML(p, { link: false })}</p>
    <p class="rn-line">${esc(line)}</p>
    <p class="rn-trait" title="${esc(t(TRAIT_HELP[trait]))}">${esc(t(TRAIT_LABEL[trait]))}${home}</p>
  </div>`;
}

/** Conditions du contrat : durée, poste, clause Remplaçant (pas pour le coach). */
function termsHTML(/** @type {any} */ p) {
  const seasons = CONTRACT_TALKS.seasons.map((n) => `<option value="${n}"${n === 2 ? " selected" : ""}>${t(n > 1 ? "{n} seasons" : "{n} season", { n })}</option>`).join("");
  const position = isCoachP(p)
    ? ""
    : `<label>${t("Position")} <select data-rn="position">${POSITIONS.list.map((pos) => `<option value="${pos}"${pos === assignedPosition(p) ? " selected" : ""}>${t(POSITIONS.label[pos])}</option>`).join("")}</select></label>`;
  const pct = Math.round(100 * (1 - CONTRACT_TALKS.benchFactor));
  const bench = isCoachP(p)
    ? ""
    : `<label class="rn-check bench-clause" title="${esc(t("He only plays when a starter is injured and asks {pct} % less. A player who would start in your team refuses it.", { pct }))}"><input type="checkbox" data-rn="bench"${p.contract.benchClause ? " checked" : ""}> ${t("Bench clause (−{pct} %)", { pct })}</label>`;
  return `<div class="rn-terms"><label>${t("Contract length")} <select data-rn="seasons">${seasons}</select></label>${position}${bench}</div>`;
}

/** Contenu de la pop-up (exporté pour les tests). */
export function renewalHTML(/** @type {any} */ p) {
  const team = teamById(state.career.market.userTeamId);
  const level = isCoachP(p) ? coachSalary(coachingOf(p)) : salaryFor(overall(p), p.region);
  const debt = teamDebtLevel(state.career.budgets, team.id) !== "none" && isOrg(team)
    ? `<p class="rn-warning">${t("Your club is in debt: the board only extends players aged {age} or under, and never the coach.", { age: DEBT.youthAge })}</p>`
    : "";
  return `<form method="dialog" class="rn-card">
    <div class="rn-head"><span class="rn-tag">${t("Contract ending")}</span><button type="button" class="btn btn--quiet" data-rn-close aria-label="${esc(t("Close"))}">✕</button></div>
    <div class="rn-body">
      ${cardHTML(p)}
      <div class="rn-talks">
        <p class="rn-now">${t("Current salary {amount}", { amount: formatMoney(p.contract.salary) })} · ${t("Usual salary at his level: {amount}", { amount: formatMoney(level) })}</p>
        <div class="rn-duel">
          <div><span class="rn-label">${t("Your offer")}</span><b class="rn-big" data-rn-out="offer"></b></div>
          <span class="rn-vs">vs</span>
          <div class="rn-right"><span class="rn-label">${t("Salary demand")}</span><b class="rn-big rn-demand" data-rn-out="demand"></b></div>
        </div>
        <div class="rn-gauge" aria-hidden="true"><i data-rn-out="bar"></i><span class="rn-mark"></span></div>
        <p class="rn-verdict" data-rn-out="verdict" role="status"></p>
        <div class="rn-offer">
          <button type="button" class="btn btn--secondary" data-rn-step="-5">− 5K</button>
          <label>${t("Salary per season ($K)")} <input type="number" min="0" step="5" data-rn="salary"></label>
          <button type="button" class="btn btn--secondary" data-rn-step="5">+ 5K</button>
          <button type="button" class="btn btn--quiet" data-rn-match>${t("Match his demand")}</button>
        </div>
        ${termsHTML(p)}
        ${debt}
        <div class="rn-actions">
          <button value="renew" class="btn btn--primary">${t("Extend")}</button>
          <button value="letGo" class="btn btn--secondary">${t("Let him go")}</button>
        </div>
      </div>
    </div>
  </form>`;
}

/** Conditions lues dans la pop-up. */
function readTerms(/** @type {HTMLElement} */ d) {
  const val = (/** @type {string} */ name) => /** @type {HTMLInputElement | HTMLSelectElement | null} */ (d.querySelector(`[data-rn="${name}"]`))?.value;
  const bench = /** @type {HTMLInputElement | null} */ (d.querySelector('[data-rn="bench"]'))?.checked ?? false;
  return { seasons: Number(val("seasons")), salary: Math.max(0, Math.round(Number(val("salary") ?? 0))), position: val("position") || undefined, bench };
}

/** Met à jour la prétention, la jauge et le verdict après chaque changement. */
function refresh(/** @type {HTMLElement} */ d, /** @type {any} */ p) {
  const team = teamById(state.career.market.userTeamId);
  const terms = readTerms(d);
  const demand = renewalDemand(/** @type {any} */ (world()), p, team, terms);
  const out = (/** @type {string} */ k) => /** @type {HTMLElement} */ (d.querySelector(`[data-rn-out="${k}"]`));
  out("offer").textContent = formatMoney(terms.salary);
  out("demand").textContent = formatMoney(demand);
  const benchRefused = terms.bench && wouldStart(/** @type {any} */ (world()), team, p);
  const v = offerVerdict(terms.salary, demand);
  const pct = Math.round(100 * v.ratio);
  out("bar").style.width = `${Math.min(100, Math.round((100 * v.ratio) / 1.2))}%`;
  d.querySelector(".rn-card")?.setAttribute("data-verdict", benchRefused ? "walk" : v.key);
  out("verdict").textContent = benchRefused
    ? t("He is one of your 3 best players: he refuses the bench clause. Offer a contract without it.")
    : t(v.text, { pct });
  return demand;
}

/**
 * Ouvre la pop-up de renouvellement d'un joueur (ou du coach) en fin de contrat.
 * @param {string} id
 * @param {RenewalAction} onAction Prolonger ou laisser partir (marketView.js : action, puis réaffichage)
 */
export function openRenewal(id, onAction) {
  const p = state.players[id];
  if (!p || !state.career?.market) return;
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.className = "renewal-dialog";
    document.body.append(dialog);
  }
  const d = dialog;
  d.innerHTML = renewalHTML(p);
  const salary = /** @type {HTMLInputElement} */ (d.querySelector('[data-rn="salary"]'));
  const pending = state.career.market.renewals?.find((/** @type {any} */ r) => r.playerId === id && r.status === "pending");
  // Offre de départ : sa demande précédente s'il a déjà contre-proposé, sinon sa prétention actuelle.
  salary.value = String(pending?.demand ?? refresh(d, p));
  let demand = refresh(d, p);
  d.oninput = () => void (demand = refresh(d, p));
  d.onchange = () => void (demand = refresh(d, p));
  d.onclick = (e) => {
    const el = /** @type {HTMLElement} */ (e.target);
    if (el.closest("[data-rn-close]")) return d.close();
    const step = /** @type {HTMLElement | null} */ (el.closest("[data-rn-step]"));
    if (step) salary.value = String(Math.max(0, Number(salary.value || 0) + Number(step.dataset.rnStep)));
    else if (el.closest("[data-rn-match]")) salary.value = String(demand);
    else return;
    demand = refresh(d, p);
  };
  d.onclose = () => {
    if (d.returnValue === "renew") void onAction("renew", readTerms(d));
    else if (d.returnValue === "letGo") void onAction("letGo", null);
  };
  d.returnValue = "";
  d.showModal();
  salary.focus();
  salary.select();
}

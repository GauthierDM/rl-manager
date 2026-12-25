// @ts-check
// Pop-up de contrat (Gauthier 04/12/2026, mélange des styles 2 et 3 proposés), la même partout :
// - « renew » : renouveler un joueur ou le coach en fin de contrat (renewalDemand) ;
// - « recruit » : contrat d'une recrue une fois son club d'accord (contractDemand) ;
// - « promote » : promotion d'un jeune de l'académie, qui signe à ses prétentions (homegrownDemand).
// À gauche la carte du joueur ; à droite votre offre face à sa prétention salariale (recalculée à chaque changement)
// et une jauge qui dit comment il répondra. Pour la promotion : sa prétention face au prix du marché, sans négociation.
// Affichage seulement : la négociation reste dans domain/market (offerRenewal, offerContract) et domain/academy.
import { esc, formatMoney } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { overall } from "../../infra/persistence/loader.js";
import { POSITIONS, CONTRACT_TALKS } from "../../domain/rules/playerRules.js";
import { DEBT } from "../../domain/rules/economy.js";
import { renewalDemand, contractDemand, wouldStart } from "../../domain/market/transfers.js";
import { teamDebtLevel } from "../../domain/economy/debt.js";
import { isOrg, salaryFor } from "../../domain/players/players.js";
import { coachSalary } from "../../domain/clubs/coaches.js";
import { coachingOf } from "../../domain/clubs/coachInfluence.js";
import { positionOf, assignedPosition } from "../../domain/players/positions.js";
import { traitOf, isHomeClub } from "../../domain/players/personality.js";
import { homegrownDemand } from "../../domain/academy/homegrownPay.js";
import { agentOf, clauseAmount } from "../../domain/market/transfers.js";
import { DEALS } from "../../domain/rules/dealRules.js";
import { budgetForecast } from "./marketExtras.js";
import { potText } from "../components/potential.js";
import { playerNameHTML } from "../components/flag.js";
import { TRAIT_LABEL, TRAIT_HELP } from "./marketView.js";
import { faceHTML } from "../components/face.js";

/** @typedef {"renew" | "recruit" | "promote" | "extend" | "preContract"} Mode extend, preContract : pour la saison suivante (preContractView.js) */
/** @typedef {{ seasons: number, salary: number, position?: string, bench: boolean, clause?: boolean }} Terms */
/** @typedef {(action: string, terms: Terms | null) => Promise<void> | void} ContractAction */

/** @type {HTMLDialogElement | null} */
let dialog = null;

const world = () => ({ players: state.players, teams: state.teams });
const isCoachP = (/** @type {any} */ p) => p.role === "coach";
const userTeam = () => /** @type {import("../../domain/market/offseason.js").Team} */ (teamById(state.career.userTeamId));

/**
 * Réponse attendue à une offre (mêmes seuils que offerRenewal et offerContract) : signe, contre-propose, trop bas, ou part.
 * @param {number} offer
 * @param {number} demand
 */
export function offerVerdict(offer, demand) {
  const ratio = demand > 0 ? offer / demand : 1;
  if (ratio >= 1) return { key: "signs", ratio, text: "He signs." };
  if (ratio >= CONTRACT_TALKS.counterFrom) return { key: "counter", ratio, text: "{pct} % of his demand: he may accept, otherwise he makes a counter-offer." };
  if (ratio >= CONTRACT_TALKS.walkAwayBelow) return { key: "low", ratio, text: "{pct} % of his demand: too low, you can try again." };
  return { key: "walk", ratio, text: "{pct} % of his demand: he will most likely feel undervalued and leave." };
}

/** Prolongation d'un joueur du club, en fin de contrat ou en avance. */
const isRenewal = (/** @type {Mode} */ mode) => mode === "renew" || mode === "extend";

const AGENT_LABEL = /** @type {Record<string, string>} */ ({ friendly: "easy-going", patient: "patient", greedy: "greedy", showman: "showman" });
const AGENT_HELP = /** @type {Record<string, string>} */ ({
  friendly: "He keeps the talks simple and asks for a little less.",
  patient: "He takes his time and sticks to the market price.",
  greedy: "He asks for more, and sometimes brings up another club.",
  showman: "He loves to talk about rival offers, true or not.",
});

/** Textes propres à chaque usage : étiquette, boutons, réponse quand il part. */
const MODES = {
  renew: { tag: "Contract ending", main: ["renew", "Extend"], second: ["letGo", "Let him go"] },
  recruit: { tag: "Club agreed", main: ["contract", "Offer contract"], second: null },
  extend: { tag: "Last season of contract", main: ["pre", "Extend"], second: null },
  preContract: { tag: "Pre-contract", main: ["pre", "Offer a pre-contract"], second: null },
  promote: { tag: "Academy", main: ["promote", "Promote"], second: null },
};

/** Carte du joueur (style 3) : OVR, nom, âge, potentiel, poste, mentalité (celle qu'il aura une fois promu, pour un jeune). */
function cardHTML(/** @type {any} */ p, /** @type {Mode} */ mode, /** @type {string | null} */ promoTrait) {
  const trait = /** @type {keyof typeof TRAIT_LABEL} */ (promoTrait ?? traitOf(p));
  const home = mode === "promote" || isHomeClub(p, state.career.userTeamId) ? `<small>${esc(t("trained here"))}</small>` : "";
  const main = isCoachP(p)
    ? `<b class="rn-ovr">${Math.round(coachingOf(p))}</b><span class="rn-label">${t("Coaching")}</span>`
    : `<b class="rn-ovr">${Math.round(overall(p))}</b><span class="rn-label">OVR</span>`;
  const line = isCoachP(p)
    ? t("Coach · {age} y.o.", { age: p.age })
    : t("{age} y.o. · Pot. {pot} · {pos}", { age: p.age, pot: potText(p), pos: t(POSITIONS.short[positionOf(p)]) });
  return `<div class="rn-player">
    ${main}
    ${faceHTML(p, "m")}
    <p class="rn-name">${playerNameHTML(p, { link: false })}</p>
    <p class="rn-line">${esc(line)}</p>
    ${isCoachP(p) ? "" : `<p class="rn-line" title="${esc(t(AGENT_HELP[agentOf(p)]))}">${t("Agent: {kind}", { kind: t(AGENT_LABEL[agentOf(p)]) })}</p>`}
    <p class="rn-trait" title="${esc(t(TRAIT_HELP[trait]))}">${esc(t(TRAIT_LABEL[trait]))}${home}</p>
  </div>`;
}

/** Conditions du contrat : durée, poste, clause Remplaçant (pas pour le coach). */
function termsHTML(/** @type {any} */ p, /** @type {Mode} */ mode) {
  const seasons = CONTRACT_TALKS.seasons.map((n) => `<option value="${n}"${n === 2 ? " selected" : ""}>${t(n > 1 ? "{n} seasons" : "{n} season", { n })}</option>`).join("");
  const current = isRenewal(mode) ? assignedPosition(p) : positionOf(p);
  const position = isCoachP(p)
    ? ""
    : `<label>${t("Position")} <select data-rn="position">${POSITIONS.list.map((pos) => `<option value="${pos}"${pos === current ? " selected" : ""}>${t(/** @type {Record<string, string>} */ (POSITIONS.label)[pos])}</option>`).join("")}</select></label>`;
  const pct = Math.round(100 * (1 - CONTRACT_TALKS.benchFactor));
  const checked = isRenewal(mode) && p.contract?.benchClause;
  const bench = isCoachP(p)
    ? ""
    : `<label class="rn-check bench-clause" title="${esc(t("He only plays when a starter is injured and asks {pct} % less. A player who would start in your team refuses it.", { pct }))}"><input type="checkbox" data-rn="bench"${checked ? " checked" : ""}> ${t("Bench clause (−{pct} %)", { pct })}</label>`;
  const clause = isCoachP(p) || !isOrg(userTeam())
    ? ""
    : `<label class="rn-check" title="${esc(t("Any club that pays {amount} can take him, and you cannot refuse.", { amount: formatMoney(clauseAmount(p)) }))}"><input type="checkbox" data-rn="clause"${p.contract?.clause && isRenewal(mode) ? " checked" : ""}> ${t("Release clause {amount} (−{pct} %)", { amount: formatMoney(clauseAmount(p)), pct: Math.round(100 * (1 - DEALS.clause.salaryFactor)) })}</label>`;
  return `<div class="rn-terms"><label>${t("Contract length")} <select data-rn="seasons">${seasons}</select></label>${position}${bench}${clause}</div>`;
}

/** Ligne de repères au-dessus du duel : salaire actuel ou indemnité, salaire habituel à son niveau. */
function contextLine(/** @type {any} */ p, /** @type {Mode} */ mode, /** @type {{ fee?: number }} */ extra) {
  const level = isCoachP(p) ? coachSalary(coachingOf(p)) : salaryFor(overall(p), p.region);
  const usual = t("Usual salary at his level: {amount}", { amount: formatMoney(level) });
  if (isRenewal(mode) || mode === "preContract") return `${t("Current salary {amount}", { amount: formatMoney(p.contract.salary) })} · ${usual}`;
  if (mode === "recruit") return `${t("Transfer fee agreed: {amount}", { amount: formatMoney(extra.fee ?? 0) })} · ${usual}`;
  return t("Waiting contract {amount}", { amount: formatMoney(p.contract?.salary ?? 0) });
}

/** Contre-offre du joueur après une offre entre 85 et 100 % de sa demande : son prix, et un bouton pour l'accepter. */
function counterHTML(/** @type {number | null | undefined} */ counter) {
  if (!counter) return "";
  return `<div class="rn-counter" role="status">
      <p>${t("Counter-offer: he asks for {amount} per season with these terms.", { amount: `<b>${esc(formatMoney(counter))}</b>` })}</p>
    </div>`;
}

/** Partie négociation (renouvellement, recrue) : duel, jauge, verdict, offre et conditions. */
function talksHTML(/** @type {any} */ p, /** @type {Mode} */ mode, /** @type {number | null | undefined} */ counter) {
  return `${counterHTML(counter)}<div class="rn-duel">
      <div><span class="rn-label">${t("Your offer")}</span><b class="rn-big" data-rn-out="offer"></b></div>
      <span class="rn-vs">vs</span>
      <div class="rn-right"><span class="rn-label">${t("Salary demand")}</span><b class="rn-big rn-demand" data-rn-out="demand"></b></div>
    </div>
    <div class="rn-gauge" aria-hidden="true"><i data-rn-out="bar"></i><span class="rn-mark"></span></div>
    <p class="rn-verdict" data-rn-out="verdict" role="status"></p>
    <p class="hint" data-rn-out="forecast"></p>
    <div class="rn-offer">
      <button type="button" class="btn btn--secondary" data-rn-step="-5">− 5K</button>
      <label>${t("Salary per season ($K)")} <input type="number" min="0" step="1" inputmode="numeric" data-rn="salary"></label>
      <button type="button" class="btn btn--secondary" data-rn-step="5">+ 5K</button>
      <button type="button" class="btn btn--quiet" data-rn-match>${t("Match his demand")}</button>
    </div>
    ${termsHTML(p, mode)}`;
}

/** Partie promotion : sa prétention (il signe à ce salaire) face au prix du marché de son niveau. */
function promoteHTML(/** @type {any} */ p) {
  const { salary, trait, market } = homegrownDemand(p, userTeam());
  const ratio = market > 0 ? salary / market : 1;
  const why = trait === "money"
    ? "Money-driven: he wants at least the market price of his level, plus a premium, whatever your finances."
    : trait === "loyal"
      ? "Loyal to the club that trained him: he accepts to be paid less than what your finances allow."
      : "He asks for a salary in line with your club's finances.";
  return `<div class="rn-duel">
      <div><span class="rn-label">${t("Market price")}</span><b class="rn-big">${esc(formatMoney(market))}</b></div>
      <span class="rn-vs">vs</span>
      <div class="rn-right"><span class="rn-label">${t("Salary demand")}</span><b class="rn-big rn-demand">${esc(formatMoney(salary))}</b></div>
    </div>
    <div class="rn-gauge" aria-hidden="true"><i style="width:${Math.min(100, Math.round((100 * ratio) / 1.5))}%"></i><span class="rn-mark rn-mark--market"></span></div>
    <p class="rn-verdict">${esc(t(why))}</p>
    <p class="rn-now">${t("Promoted, he signs a pro contract at {amount} per season.", { amount: formatMoney(salary) })}</p>`;
}

/**
 * Contenu de la pop-up (exporté pour les tests).
 * @param {any} p
 * @param {Mode} mode
 * @param {{ fee?: number, counter?: number | null }} [extra]
 */
export function contractHTML(p, mode, extra = {}) {
  const team = userTeam();
  const M = MODES[mode];
  const promoTrait = mode === "promote" ? homegrownDemand(p, team).trait : null;
  const debt = isRenewal(mode) && teamDebtLevel(state.career.budgets, team.id) !== "none" && isOrg(team)
    ? `<p class="rn-warning">${t("Your club is in debt: the board only extends players aged {age} or under, and never the coach.", { age: DEBT.youthAge })}</p>`
    : "";
  const second = M.second ? `<button value="${M.second[0]}" class="btn btn--secondary">${t(M.second[1])}</button>` : `<button type="button" class="btn btn--secondary" data-rn-close>${t("Cancel")}</button>`;
  return `<form method="dialog" novalidate class="rn-card"${mode === "promote" ? ' data-verdict="promote"' : ""}>
    <div class="rn-head"><span class="rn-tag${mode === "renew" ? "" : " rn-tag--neutral"}">${t(M.tag)}</span><button type="button" class="btn btn--quiet" data-rn-close aria-label="${esc(t("Close"))}">✕</button></div>
    <div class="rn-body">
      ${cardHTML(p, mode, promoTrait)}
      <div class="rn-talks">
        <p class="rn-now">${contextLine(p, mode, extra)}</p>
        ${mode === "promote" ? promoteHTML(p) : talksHTML(p, mode, extra.counter)}
        ${debt}
        <div class="rn-actions">
          ${extra.counter ? `<button value="${M.main[0]}" class="btn btn--primary" data-rn-accept>${t("Accept his counter-offer")}</button>` : ""}
          <button value="${M.main[0]}" class="btn ${extra.counter ? "btn--secondary" : "btn--primary"}">${t(M.main[1])}</button>
          ${second}
        </div>
      </div>
    </div>
  </form>`;
}

/** Conditions lues dans la pop-up. */
function readTerms(/** @type {HTMLElement} */ d) {
  const val = (/** @type {string} */ name) => /** @type {HTMLInputElement | HTMLSelectElement | null} */ (d.querySelector(`[data-rn="${name}"]`))?.value;
  const bench = /** @type {HTMLInputElement | null} */ (d.querySelector('[data-rn="bench"]'))?.checked ?? false;
  return { seasons: Number(val("seasons")), salary: Math.max(0, Math.round(Number(val("salary") ?? 0))), position: val("position") || undefined, bench, clause: /** @type {HTMLInputElement | null} */ (d.querySelector('[data-rn="clause"]'))?.checked ?? false };
}

/** Prétention pour ces conditions : renouvellement ou recrue. */
const demandFor = (/** @type {any} */ p, /** @type {Mode} */ mode, /** @type {Terms} */ terms) =>
  isRenewal(mode) ? renewalDemand(/** @type {any} */ (world()), p, userTeam(), terms) : contractDemand(/** @type {any} */ (world()), p, userTeam(), terms);

/** Met à jour la prétention, la jauge et le verdict après chaque changement. */
function refresh(/** @type {HTMLElement} */ d, /** @type {any} */ p, /** @type {Mode} */ mode) {
  const terms = readTerms(d);
  const demand = demandFor(p, mode, terms);
  const out = (/** @type {string} */ k) => /** @type {HTMLElement} */ (d.querySelector(`[data-rn-out="${k}"]`));
  out("offer").textContent = formatMoney(terms.salary);
  out("demand").textContent = formatMoney(demand);
  const benchRefused = terms.bench && wouldStart(/** @type {any} */ (world()), userTeam(), p);
  const v = offerVerdict(terms.salary, demand);
  const pct = Math.round(100 * v.ratio);
  out("bar").style.width = `${Math.min(100, Math.round((100 * v.ratio) / 1.2))}%`;
  d.querySelector(".rn-card")?.setAttribute("data-verdict", benchRefused ? "walk" : v.key);
  out("verdict").textContent = benchRefused
    ? t("He is one of your 3 best players: he refuses the bench clause. Offer a contract without it.")
    : t(v.text, { pct });
  // Projection : ce qu'il reste en fin de saison si l'offre est acceptée (la prolongation remplace l'ancien salaire).
  const later = mode === "preContract" || mode === "extend";
  const cost = mode === "recruit" ? { upfront: Number(d.dataset.fee ?? 0), salary: terms.salary } : mode === "renew" ? { salary: terms.salary - (p.contract?.salary ?? 0) } : {};
  const end = budgetForecast(cost);
  out("forecast").textContent = later || !isOrg(userTeam()) ? "" : t("If he signs, your budget at the end of the season: about {amount}, before cash prizes.", { amount: formatMoney(end) });
  return demand;
}

/**
 * Ouvre la pop-up de contrat.
 * @param {any} p joueur, coach ou jeune de l'académie
 * @param {Mode} mode
 * @param {ContractAction} onAction action choisie (renew, letGo, contract, promote) avec les conditions lues
 * @param {{ fee?: number, startSalary?: number | null, counter?: number | null, terms?: Terms | null }} [extra]
 *   indemnité convenue (recrue), offre de départ (sa dernière demande), contre-offre qu'il vient de faire et conditions de l'offre d'avant
 */
export function openContract(p, mode, onAction, extra = {}) {
  if (!p || !state.career) return;
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.className = "renewal-dialog";
    document.body.append(dialog);
  }
  const d = dialog;
  d.dataset.fee = String(extra.fee ?? 0);
  d.innerHTML = contractHTML(p, mode, extra);
  if (extra.terms) keepTerms(d, extra.terms);
  const salary = /** @type {HTMLInputElement | null} */ (d.querySelector('[data-rn="salary"]'));
  let demand = 0;
  if (salary) {
    // Offre de départ : sa demande précédente s'il a déjà contre-proposé, sinon sa prétention actuelle.
    salary.value = String(demandFor(p, mode, readTerms(d)));
    if (extra.startSalary) salary.value = String(extra.startSalary);
    demand = refresh(d, p, mode);
  }
  d.oninput = () => void (salary && (demand = refresh(d, p, mode)));
  d.onchange = d.oninput;
  d.onclick = (e) => {
    const el = /** @type {HTMLElement} */ (e.target);
    if (el.closest("[data-rn-close]")) return d.close();
    if (!salary) return;
    const step = /** @type {HTMLElement | null} */ (el.closest("[data-rn-step]"));
    if (el.closest("[data-rn-accept]") && extra.counter) return void (salary.value = String(extra.counter)); // puis envoi du formulaire
    if (step) salary.value = String(Math.max(0, Number(salary.value || 0) + Number(step.dataset.rnStep)));
    else if (el.closest("[data-rn-match]")) salary.value = String(demand);
    else return;
    demand = refresh(d, p, mode);
  };
  d.onclose = () => {
    const value = d.returnValue;
    if (value && value !== "close") void onAction(value, salary ? readTerms(d) : null);
  };
  d.returnValue = "";
  d.showModal();
  if (salary) {
    salary.focus();
    salary.select();
  }
}

/** Remet les conditions de l'offre précédente (contre-offre : son prix vaut pour ces conditions-là). */
function keepTerms(/** @type {HTMLElement} */ d, /** @type {Terms} */ terms) {
  const field = (/** @type {string} */ name) => /** @type {HTMLInputElement | HTMLSelectElement | null} */ (d.querySelector(`[data-rn="${name}"]`));
  const seasons = field("seasons");
  if (seasons) seasons.value = String(terms.seasons);
  const position = field("position");
  if (position && terms.position) position.value = terms.position;
  const bench = /** @type {HTMLInputElement | null} */ (field("bench"));
  if (bench) bench.checked = Boolean(terms.bench);
  const clause = /** @type {HTMLInputElement | null} */ (field("clause"));
  if (clause) clause.checked = Boolean(terms.clause);
}

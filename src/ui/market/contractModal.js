// @ts-check
// Pop-up de contrat (Gauthier 04/12/2026, mélange des styles 2 et 3 proposés), la même partout :
// - « renew » : renouveler un joueur ou le coach en fin de contrat (renewalDemand) ;
// - « recruit » : contrat d'une recrue une fois son club d'accord (contractDemand) ;
// - « promote » : promotion d'un jeune de l'académie, qui signe à ses prétentions (homegrownDemand) ;
// - « amateur » : joueur de ranked qui rejoint l'équipe amateur de l'utilisateur (Gauthier 08/12/2026) : pas de salaire,
//   l'objectif promis face à l'objectif qu'il exige pour rester dans le roster (domain/clubs/amateurTalks.js), banc possible.
// Prime par titre (Gauthier 08/12/2026, domain/market/contractBonus.js) dans tous les modes sauf la promotion : elle fait
// baisser sa prétention salariale, ou son exigence d'objectif d'un ou deux crans pour un joueur de ranked.
// À gauche la carte du joueur ; à droite votre offre face à sa prétention salariale (recalculée à chaque changement)
// et une jauge qui dit comment il répondra. Pour la promotion : sa prétention face au prix du marché, sans négociation.
// Affichage seulement : la négociation reste dans domain/market (offerRenewal, offerContract) et domain/academy.
import { regionPremium, wantsFarewell } from "../../domain/regions/attractiveness.js";
import { GOLDEN_RETIREMENT } from "../../domain/rules/regionRules.js";
import { esc, formatMoney } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { overall } from "../../infra/persistence/loader.js";
import { POSITIONS, CONTRACT_TALKS } from "../../domain/rules/playerRules.js";
import { DEBT, CONTRACT_BONUS, AMATEUR_TALKS } from "../../domain/rules/economy.js";
import { AMATEUR_GOALS, amateurDemand, amateurGoalText, stepsBelow, bonusSteps, bonusStepValue } from "../../domain/clubs/amateurTalks.js";
import { salaryDemandWithBonus, cleanTitleBonus } from "../../domain/market/contractBonus.js";
import { renewalDemand, contractDemand, clubShare, wouldStart } from "../../domain/market/transfers.js";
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
import { potPill } from "../components/potential.js";
import { playerNameHTML } from "../components/flag.js";
import { TRAIT_LABEL, TRAIT_HELP } from "./marketView.js";
import { faceHTML } from "../components/face.js";
import { positionOptions } from "../components/dropdown.js";
import { tierClass } from "../components/teamLink.js";

/** @typedef {"renew" | "recruit" | "promote" | "extend" | "preContract" | "amateur"} Mode extend, preContract : pour la saison suivante (preContractView.js) */
/** @typedef {{ seasons: number, salary: number, position?: string, bench: boolean, clause?: boolean, goal?: string, titleBonus?: number }} Terms */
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
  recruit: { tag: "Club agreed", main: ["contract", "Offer contract"], second: ["cancelBid", "Cancel the talks"] },
  extend: { tag: "Last season of contract", main: ["pre", "Extend"], second: null },
  preContract: { tag: "Pre-contract", main: ["pre", "Offer a pre-contract"], second: null },
  promote: { tag: "Academy", main: ["promote", "Promote"], second: null },
  amateur: { tag: "Ranked player", main: ["contract", "Make this promise"], second: ["cancelBid", "Cancel the talks"] },
};

/** Texte d'un objectif de saison. */
const goalText = (/** @type {string} */ goal) => t(amateurGoalText(goal));

/** Champ de la prime par titre (tous les contrats sauf la promotion). */
function titleBonusHTML(/** @type {string} */ hint) {
  return `<label class="rn-bonus" title="${esc(hint)}">${t("Title bonus ($K per title)")} <input type="number" min="0" step="5" inputmode="numeric" value="0" data-rn="titleBonus"></label>`;
}

/**
 * Réponse attendue à une promesse d'objectif (mêmes seuils que judgePromise, chance cachée non montrée).
 * @param {string} promised
 * @param {any} demand
 * @param {number} [steps] crans gagnés par la prime par titre
 */
export function promiseVerdict(promised, demand, steps = 0) {
  const below = stepsBelow(promised, demand, steps);
  if (below <= 0) return { key: "signs", below, text: "He signs. If your team misses this objective this season, he leaves at the end of it." };
  if (below === 1) return { key: "counter", below, text: "One step below his demand: he may accept, otherwise he insists on his objective." };
  return { key: "walk", below, text: "Far below his demand: he will most likely end the talks for this window." };
}

/** Partie négociation de l'équipe amateur : objectif promis face à son exigence, jauge, verdict, poste. */
function amateurHTML(/** @type {any} */ p, /** @type {string | null | undefined} */ counter) {
  const goals = AMATEUR_GOALS.map((g) => `<option value="${g}">${esc(goalText(g))}</option>`).join("");
  const insist = counter
    ? `<div class="rn-counter" role="status"><p>${t("He insists on his objective: {goal}.", { goal: `<b>${esc(goalText(counter))}</b>` })}</p></div>`
    : "";
  return `${insist}<div class="rn-duel">
      <div><span class="rn-label">${t("Your promise")}</span><b class="rn-big rn-goal" data-rn-out="offer"></b></div>
      <span class="rn-vs">vs</span>
      <div class="rn-right"><span class="rn-label">${t("His demand")}</span><b class="rn-big rn-demand rn-goal" data-rn-out="demand"></b></div>
    </div>
    <div class="rn-gauge" aria-hidden="true"><i data-rn-out="bar"></i><span class="rn-mark"></span></div>
    <p class="rn-verdict" data-rn-out="verdict" role="status"></p>
    <div class="rn-offer">
      <label>${t("Objective you promise this season")} <select data-rn="goal">${goals}</select></label>
      <button type="button" class="btn btn--quiet" data-rn-match>${t("Match his demand")}</button>
    </div>
    <div class="rn-terms"><label>${t("Position")} <select data-rn="position">${positionOptions(positionOf(p))}</select></label>
      <label class="rn-check bench-clause" title="${esc(t("He only plays when a starter is injured and aims one step lower. A player who would start in your team refuses it."))}"><input type="checkbox" data-rn="bench"> ${t("Bench")}</label>
      ${titleBonusHTML(t("Paid from your cash prizes each time your team wins an Open (×{open}), a Major (×{major}) or the Worlds (×{worlds}). Every {step} per title lowers his demand by one step ({max} at most).", { ...CONTRACT_BONUS, step: formatMoney(bonusStepValue(userTeam()?.region ?? p.region)), max: AMATEUR_TALKS.maxBonusSteps }))}</div>`;
}

/** Conditions lues dans la pop-up de l'équipe amateur. */
function readAmateur(/** @type {HTMLElement} */ d) {
  const field = (/** @type {string} */ name) => /** @type {HTMLInputElement} */ (d.querySelector(`[data-rn="${name}"]`));
  return { seasons: 0, salary: 0, goal: field("goal").value, position: field("position").value, bench: field("bench").checked, titleBonus: cleanTitleBonus(field("titleBonus").value) };
}

/** Met à jour son exigence, la jauge et le verdict (équipe amateur). */
function refreshAmateur(/** @type {HTMLElement} */ d, /** @type {any} */ p) {
  const terms = readAmateur(d);
  const team = userTeam();
  // Exigence affichée : prime comprise (chaque cran de prime le fait viser un cran plus bas).
  const steps = bonusSteps(terms.titleBonus, team.region);
  const base = amateurDemand(/** @type {any} */ (world()), p, team, { bench: terms.bench });
  const demand = AMATEUR_GOALS[Math.max(0, AMATEUR_GOALS.indexOf(base) - steps)];
  const out = (/** @type {string} */ k) => /** @type {HTMLElement} */ (d.querySelector(`[data-rn-out="${k}"]`));
  out("offer").textContent = goalText(terms.goal);
  out("demand").textContent = goalText(demand);
  const benchRefused = terms.bench && wouldStart(/** @type {any} */ (world()), team, p);
  const v = promiseVerdict(terms.goal, demand);
  out("bar").style.width = `${Math.min(100, Math.round((100 * (AMATEUR_GOALS.indexOf(/** @type {any} */ (terms.goal)) + 1)) / (AMATEUR_GOALS.indexOf(demand) + 1) / 1.2))}%`;
  d.querySelector(".rn-card")?.setAttribute("data-verdict", benchRefused ? "walk" : v.key);
  out("verdict").textContent = benchRefused ? t("He would be a starter in your team: he refuses the bench. Offer him a place without it.") : t(v.text);
  return demand;
}

/** Carte du joueur (style 3) : OVR, nom, âge, potentiel, poste, mentalité (celle qu'il aura une fois promu, pour un jeune). */
function cardHTML(/** @type {any} */ p, /** @type {Mode} */ mode, /** @type {string | null} */ promoTrait) {
  const trait = /** @type {keyof typeof TRAIT_LABEL} */ (promoTrait ?? traitOf(p));
  const home = mode === "promote" || isHomeClub(p, state.career.userTeamId) ? `<small>${esc(t("trained here"))}</small>` : "";
  const main = isCoachP(p)
    ? `<b class="rn-ovr ${tierClass(coachingOf(p))}">${Math.round(coachingOf(p))}</b><span class="rn-label">${t("Coaching")}</span>`
    : `<b class="rn-ovr ${tierClass(overall(p))}">${Math.round(overall(p))}</b><span class="rn-label">OVR</span>`;
  const line = isCoachP(p)
    ? t("Coach · {age} y.o.", { age: p.age })
    : t("{age} y.o. · Pot. {pot} · {pos}", { age: p.age, pot: "{pot}", pos: t(POSITIONS.short[positionOf(p)]) });
  return `<div class="rn-player">
    ${main}
    ${faceHTML(p, "m")}
    <p class="rn-name">${playerNameHTML(p, { link: false })}</p>
    <p class="rn-line">${esc(line).replace("{pot}", () => potPill(p))}</p>
    ${isCoachP(p) ? "" : `<p class="rn-line" title="${esc(t(AGENT_HELP[agentOf(p)]))}">${t("Agent: {kind}", { kind: t(AGENT_LABEL[agentOf(p)]) })}</p>`}
    <p class="rn-trait" title="${esc(t(TRAIT_HELP[trait]))}">${esc(t(TRAIT_LABEL[trait]))}${home}</p>
  </div>`;
}

/** Conditions du contrat : durée, poste, clause Remplaçant (pas pour le coach). */
function termsHTML(/** @type {any} */ p, /** @type {Mode} */ mode) {
  const lengths = mode === "recruit" && wantsFarewell(p, userTeam()) ? [1] : CONTRACT_TALKS.seasons;
  const seasons = lengths.map((n) => `<option value="${n}"${n === 2 ? " selected" : ""}>${t(n > 1 ? "{n} seasons" : "{n} season", { n })}</option>`).join("");
  const current = isRenewal(mode) ? assignedPosition(p) : positionOf(p);
  const position = isCoachP(p)
    ? ""
    : `<label>${t("Position")} <select data-rn="position">${positionOptions(current)}</select></label>`;
  const pct = Math.round(100 * (1 - CONTRACT_TALKS.benchFactor));
  const checked = isRenewal(mode) && p.contract?.benchClause;
  const bench = isCoachP(p)
    ? ""
    : `<label class="rn-check bench-clause" title="${esc(t("He only plays when a starter is injured and asks {pct} % less. A player who would start in your team refuses it.", { pct }))}"><input type="checkbox" data-rn="bench"${checked ? " checked" : ""}> ${t("Bench clause (−{pct} %)", { pct })}</label>`;
  const bonus = titleBonusHTML(t("Paid each time your team wins an Open (×{open}), a Major (×{major}) or the Worlds (×{worlds}). He counts every $K of it as {weight} $K of salary, up to {max} % of his demand.", { ...CONTRACT_BONUS, weight: CONTRACT_BONUS.salaryWeight, max: Math.round(100 * CONTRACT_BONUS.maxShare) }));
  const clause = isCoachP(p) || !isOrg(userTeam())
    ? ""
    : `<label class="rn-check" title="${esc(t("Any club that pays {amount} can take him, and you cannot refuse.", { amount: formatMoney(clauseAmount(p)) }))}"><input type="checkbox" data-rn="clause"${p.contract?.clause && isRenewal(mode) ? " checked" : ""}> ${t("Release clause {amount} (−{pct} %)", { amount: formatMoney(clauseAmount(p)), pct: Math.round(100 * (1 - DEALS.clause.salaryFactor)) })}</label>`;
  return `<div class="rn-terms"><label>${t("Contract length")} <select data-rn="seasons">${seasons}</select></label>${position}${bench}${clause}${bonus}</div>`;
}

/** Ligne de repères au-dessus du duel : salaire actuel ou indemnité, salaire habituel à son niveau. */
function contextLine(/** @type {any} */ p, /** @type {Mode} */ mode, /** @type {{ fee?: number }} */ deal) {
  const level = isCoachP(p) ? coachSalary(coachingOf(p)) : salaryFor(overall(p), p.region);
  // Retraite dorée (regions/goldenRetirement.js) : une saison, double salaire, un sponsor en paie la moitié.
  if (mode === "recruit" && wantsFarewell(p, userTeam())) return t("Golden retirement: he comes for one last season, for {n} times the market salary, then stops. A sponsor pays {pct} % of it.", { n: GOLDEN_RETIREMENT.salaryFactor, pct: GOLDEN_RETIREMENT.sponsorShare * 100 });
  const base = t("Usual salary at his level: {amount}", { amount: formatMoney(level) });
  // Surcoût d'un joueur loin de sa région, dans une région moins attractive (regions/attractiveness.js).
  const region = userTeam().region, extra = isOrg(userTeam()) ? regionPremium(p, region) : 0;
  const usual = extra ? `${base} · ${t("+{pct} %: {region} attracts him less than {home}, his region.", { pct: Math.round(100 * extra), region, home: p.region })}` : base;
  if (isRenewal(mode) || mode === "preContract") return `${t("Current salary {amount}", { amount: formatMoney(p.contract.salary) })} · ${usual}`;
  if (mode === "recruit") return `${t("Transfer fee agreed: {amount}", { amount: formatMoney(deal.fee ?? 0) })} · ${usual}`;
  if (mode === "amateur") return t("Your team is not pro: no salary. He names the objective your team must reach this season for him to stay in the roster.");
  return t("Waiting contract {amount}", { amount: formatMoney(p.contract?.salary ?? 0) });
}

/** Contre-offre du joueur après une offre entre 85 et 100 % de sa demande : son prix, et un bouton pour l'accepter. */
function counterHTML(/** @type {number | null | undefined} */ counter) {
  if (!counter) return "";
  return `<div class="rn-counter" role="status">
      <p>${t("Counter-offer: he asks for {amount} per season with these terms.", { amount: `<b>${esc(formatMoney(counter))}</b>` })}</p>
    </div>`;
}

/** Recrue : ce qu'il y a en caisse, ce que coûte le transfert, et ce qui reste pour son salaire (Gauthier, 27/12/2026). */
function moneyHTML(/** @type {number} */ buyout) {
  const budget = Math.round(state.career.budgets[state.career.userTeamId] ?? 0);
  const cell = (/** @type {string} */ label, /** @type {string} */ value, out = "") => `<div><dt>${t(label)}</dt><dd${out ? ` data-rn-out="${out}"` : ""}>${value}</dd></div>`;
  return `<dl class="rn-money">${cell("In the bank", esc(formatMoney(budget)))}${cell("Transfer to pay", buyout ? `−${esc(formatMoney(buyout))}` : t("Free of charge"))}${cell("Left for his salary", esc(formatMoney(budget - buyout)))}${cell("Left after one season", "", "left")}</dl>`;
}

/** Partie négociation (renouvellement, recrue) : duel, jauge, verdict, offre et conditions. */
function talksHTML(/** @type {any} */ p, /** @type {Mode} */ mode, /** @type {number | null | undefined} */ counter, buyout = 0) {
  return `${counterHTML(counter)}${mode === "recruit" && isOrg(userTeam()) ? moneyHTML(buyout) : ""}<div class="rn-duel">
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
 * @param {{ fee?: number, buyout?: number, counter?: number | null, counterGoal?: string | null }} [extra] buyout : ce qui se paie à la signature, indemnité et salaire restant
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
        ${mode === "promote" ? promoteHTML(p) : mode === "amateur" ? amateurHTML(p, extra.counterGoal) : talksHTML(p, mode, extra.counter, extra.buyout)}
        ${debt}
        <div class="rn-actions">
          ${extra.counter ? `<button value="${M.main[0]}" class="btn btn--primary" data-rn-accept>${t("Accept his counter-offer")}</button>` : ""}
          ${extra.counterGoal ? `<button value="${M.main[0]}" class="btn btn--primary" data-rn-accept>${t("Promise what he asks")}</button>` : ""}
          <button value="${M.main[0]}" class="btn ${extra.counter || extra.counterGoal ? "btn--secondary" : "btn--primary"}">${t(M.main[1])}</button>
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
  return { seasons: Number(val("seasons")), salary: Math.max(0, Math.round(Number(val("salary") ?? 0))), position: val("position") || undefined, bench, clause: /** @type {HTMLInputElement | null} */ (d.querySelector('[data-rn="clause"]'))?.checked ?? false, titleBonus: cleanTitleBonus(val("titleBonus")) };
}

/** Prétention pour ces conditions : renouvellement ou recrue, moins ce que vaut la prime par titre (contractBonus.js). */
const demandFor = (/** @type {any} */ p, /** @type {Mode} */ mode, /** @type {Terms} */ terms) =>
  salaryDemandWithBonus(isRenewal(mode) ? renewalDemand(/** @type {any} */ (world()), p, userTeam(), terms) : contractDemand(/** @type {any} */ (world()), p, userTeam(), terms), terms.titleBonus);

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
  const cost = mode === "recruit" ? { upfront: Number(d.dataset.buyout ?? 0), salary: clubShare(p, userTeam(), terms.salary) } : mode === "renew" ? { salary: terms.salary - (p.contract?.salary ?? 0) } : {};
  const end = budgetForecast(cost);
  out("forecast").textContent = later || !isOrg(userTeam()) ? "" : t("If he signs, your budget at the end of the season: about {amount}, before cash prizes.", { amount: formatMoney(end) });
  if (d.querySelector(".rn-money")) {
    const room = Math.round(state.career.budgets[state.career.userTeamId] ?? 0) - Number(d.dataset.buyout ?? 0), left = room - clubShare(p, userTeam(), terms.salary);
    out("left").textContent = formatMoney(left);
    out("left").classList.toggle("is-neg", left < 0);
    if (left < 0) {
      d.querySelector(".rn-card")?.setAttribute("data-verdict", "walk");
      out("verdict").textContent = room > 0 ? t("Too expensive for you: the most you can offer is {amount} per season.", { amount: formatMoney(room) }) : t("You no longer have enough money for this transfer. You can cancel the talks.");
    }
    // Une offre impossible à payer échouerait : le bouton s'éteint.
    for (const b of /** @type {NodeListOf<HTMLButtonElement>} */ (d.querySelectorAll('button[value="contract"]'))) b.disabled = b.hasAttribute("data-rn-accept") ? clubShare(p, userTeam(), Number(d.dataset.counter)) > room : left < 0;
  }
  return demand;
}

/**
 * Ouvre la pop-up de contrat.
 * @param {any} p joueur, coach ou jeune de l'académie
 * @param {Mode} mode
 * @param {ContractAction} onAction action choisie (renew, letGo, contract, promote) avec les conditions lues
 * @param {{ fee?: number, buyout?: number, startSalary?: number | null, counter?: number | null, counterGoal?: string | null, terms?: Terms | null }} [extra]
 *   indemnité convenue (recrue), offre de départ (sa dernière demande), contre-offre qu'il vient de faire et conditions de l'offre d'avant ;
 *   counterGoal : objectif qu'il redit après une promesse trop basse (équipe amateur)
 */
export function openContract(p, mode, onAction, extra = {}) {
  if (!p || !state.career) return;
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.className = "renewal-dialog";
    document.body.append(dialog);
  }
  const d = dialog;
  d.dataset.buyout = String(extra.buyout ?? 0);
  d.dataset.counter = String(extra.counter ?? 0);
  d.innerHTML = contractHTML(p, mode, extra);
  if (mode === "amateur") return openAmateur(d, p, onAction, extra);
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

/** Pop-up de l'équipe amateur : promesse de départ = son exigence (ou la promesse d'avant s'il vient de la refuser). */
function openAmateur(/** @type {HTMLDialogElement} */ d, /** @type {any} */ p, /** @type {ContractAction} */ onAction, /** @type {{ counterGoal?: string | null, terms?: Terms | null }} */ extra) {
  const goal = /** @type {HTMLSelectElement} */ (d.querySelector('[data-rn="goal"]'));
  const position = /** @type {HTMLSelectElement} */ (d.querySelector('[data-rn="position"]'));
  let demand = amateurDemand(/** @type {any} */ (world()), p, userTeam());
  goal.value = extra.terms?.goal ?? demand;
  if (extra.terms?.position) position.value = extra.terms.position;
  if (extra.terms) keepTerms(d, extra.terms);
  demand = refreshAmateur(d, p);
  const read = () => readAmateur(d);
  d.oninput = () => void (demand = refreshAmateur(d, p));
  d.onchange = d.oninput;
  d.onclick = (e) => {
    const el = /** @type {HTMLElement} */ (e.target);
    if (el.closest("[data-rn-close]")) return d.close();
    if (el.closest("[data-rn-accept]") && extra.counterGoal) return void (goal.value = extra.counterGoal); // puis envoi du formulaire
    if (!el.closest("[data-rn-match]")) return;
    goal.value = demand;
    demand = refreshAmateur(d, p);
  };
  d.onclose = () => {
    const value = d.returnValue;
    if (value && value !== "close") void onAction(value, read());
  };
  d.returnValue = "";
  d.showModal();
  goal.focus();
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
  const bonus = field("titleBonus");
  if (bonus) bonus.value = String(terms.titleBonus ?? 0);
}

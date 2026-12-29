// Tutoriel « Créer son équipe académique » (mis à jour le 29/11/2026, section 5 du cahier) : fenêtre en 5 étapes, ouverte depuis l'onglet Roster.
// Affichage seulement : les règles et montants viennent de sim/academy.js et data/economy.js (ACADEMY),
// la fondation passe par l'action « found » de l'onglet (sim/career.js → createAcademy).
// Chaque étape est marquée faite d'après l'état de la carrière ; le tuto s'ouvre sur la première étape pas encore faite.
import { state } from "../../app/state.js";
import { esc, formatMoney } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { ACADEMY, MINOR_REGIONS, MINOR_SALARY_FACTOR } from "../../domain/rules/economy.js";
import { REGIONS, REGION_LEVEL } from "../../domain/rules/constants.js";
import { PRO_MIN_AGE, PERSONALITY, REGEN_NORMAL } from "../../domain/rules/playerRules.js";
import { isOrg } from "../../domain/players/players.js";
import { seasonYear } from "../../domain/history/honours.js";
import { academyOf, academyRegion, canFoundAcademy, academyFoundingCost, academyUpkeep, cheapestFoundingCost } from "../../domain/academy/academy.js";
import { optionHTML } from "../components/dropdown.js";

/** @typedef {{ id: string, title: string, done: boolean, body: () => string }} GuideStep */

/** @type {HTMLDialogElement | null} */
let dialog = null;
let current = 0;
/** @type {(region: string) => Promise<string | null>} */
let onFound = async () => null;
let notice = "";

const userTeam = () => state.teams.find((x) => x.id === state.career?.userTeamId);
const budgetOf = () => state.career?.budgets?.[state.career.userTeamId] ?? 0;
const m = (/** @type {number} */ v) => formatMoney(Math.round(v));

/**
 * Libellé d'une région dans le sélecteur : code, niveau des jeunes, salaires réduits pour les régions mineures,
 * prix de fondation et d'entretien de la région (ACADEMY.regionPricing). Région trop chère pour la trésorerie : grisée.
 */
function regionOption(/** @type {string} */ region, /** @type {string} */ home, /** @type {string} */ selected) {
  const tags = [t("talent level {n}", { n: REGION_LEVEL[region] })];
  if (MINOR_REGIONS.includes(region)) tags.push(t("cheaper contracts"));
  tags.push(t("{cost}, then {upkeep} per season", { cost: m(academyFoundingCost(region)), upkeep: m(academyUpkeep(region)) }));
  const label = `${region}${region === home ? ` (${t("your region")})` : ""}`;
  return optionHTML(region, label, { detail: tags.join(" · "), selected: region === selected, disabled: !canFoundAcademy(region) });
}

/** Formulaire de fondation (sélecteur de région + bouton), utilisé dans l'étape 3. Présélection : sa région si payable. */
function foundForm(/** @type {string} */ home) {
  const selected = canFoundAcademy(home) ? home : REGIONS.find((r) => canFoundAcademy(r)) ?? home;
  const options = REGIONS.map((r) => regionOption(r, home, selected)).join("");
  return `<div class="guide-found">
    <label for="guide-region">${t("Academy region")}</label>
    <select id="guide-region">${options}</select>
    <button class="btn btn--primary" data-guide="found">${t("Found the academy")}</button>
  </div>`;
}

/** Explication des prix par région (étape 2). */
function pricingNote() {
  const P = ACADEMY.regionPricing;
  const premium = Object.keys(P.upkeepPremium).filter((r) => P.upkeepPremium[r] > 1);
  return `<p>${t("Prices depend on the region's strength (recent Major and Worlds results, level of the best teams): in the {n} weakest regions, founding and running an academy cost less, and the discount shrinks as the region catches up with the top.", { n: P.weakRegions })}${premium.length ? ` ${t("Upkeep costs more in {regions}.", { regions: premium.join(", ") })}` : ""}</p>`;
}

/** Étapes du tuto, recalculées à chaque affichage. */
function steps() {
  const team = userTeam();
  const home = team?.region ?? "EU";
  const academy = academyOf();
  const budget = budgetOf();
  // Montants affichés : ceux de sa région ; seuil d'argent : la fondation la moins chère (ACADEMY.regionPricing).
  const cost = academyFoundingCost(home);
  const upkeep = academyUpkeep(academy ? undefined : home);
  const unlock = cheapestFoundingCost();
  const unlocked = Boolean(academy) || budget >= unlock;
  const signedOnce = Boolean(academy && (academy.players.length || academy.left?.length));
  const minorCut = Math.round((1 - MINOR_SALARY_FACTOR) * 100);
  const pct = Math.min(100, Math.round((budget / unlock) * 100));

  /** @type {GuideStep[]} */
  return [
    {
      id: "treasury",
      title: t("Get the founding money"),
      done: unlocked,
      body: () => `<p>${t("No treasury threshold: you only need {cost} to found the academy, then {upkeep} per season. Money comes from prize money, sponsors and selling players.", { cost: m(cost), upkeep: m(upkeep) })}</p>
        ${academy ? "" : `<div class="guide-meter" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div>
        <p class="guide-figure">${t("Treasury: {budget} of {unlock} needed.", { budget: m(budget), unlock: m(unlock) })}</p>`}
        ${team && !isOrg(team) ? `<p class="guide-warn">${t("A team without an org cannot found an academy: wait until an org buys your roster.")}</p>` : ""}`,
    },
    {
      id: "region",
      title: t("Choose where it scouts"),
      done: Boolean(academy),
      body: () => `<p>${t("Your academy scouts in one region, chosen when you found it. It cannot be changed afterwards.")}</p>
        <div class="guide-choices">
          <div class="guide-choice"><h4>${t("Same region ({region})", { region: home })}</h4>
            <p>${t("Young players from your own league. Promoted, they join your roster like any local player.")}</p></div>
          <div class="guide-choice"><h4>${t("Another region")}</h4>
            <p>${t("A strong region (higher talent level) gives more advanced prospects. In {minor}, contracts cost {cut}% less: a promoted player keeps the salary scale of his home region.", { minor: MINOR_REGIONS.join(", "), cut: minorCut })}</p></div>
        </div>
        ${pricingNote()}
        ${academy ? `<p class="guide-ok">${t("Your academy scouts in {region}.", { region: academyRegion() ?? home })}</p>` : ""}`,
    },
    {
      id: "found",
      title: t("Found the academy"),
      done: Boolean(academy),
      body: () => `<p>${t("Founding costs {cost}, then {upkeep} per season plus the young players' contracts and the academy coach's salary, paid at each off-season.", { cost: m(cost), upkeep: m(upkeep) })}</p>
        <p>${t("Your academy has its own coach: 2 coaches in your structure. Hire him from the Academy tab during a transfer window; without him, your first-team coach trains the young players.")}</p>
        ${academy
          ? `<p class="guide-ok">${t("Done: academy founded in {year}.", { year: seasonYear(academy.founded) })}</p>`
          : canFoundAcademy()
            ? foundForm(home)
            : `<p class="guide-figure">${t("Not yet: come back once your treasury reaches {unlock}.", { unlock: m(unlock) })}</p>`}`,
    },
    {
      id: "sign",
      title: t("Sign young talents"),
      done: signedOnce,
      body: () => `<p>${t("Young players appear in ranked from {age} years old. The Academy tab lists the prospects under {under} of the academy region, then the best young players aged {under} and over.", { age: REGEN_NORMAL.age, under: ACADEMY.prospects.underAge })}</p>
        <p>${t("You sign them on a small waiting contract ({bids} per season). Rich AI orgs have academies too: if one wants the same player, the highest offer wins and you only see theirs once you lose. Too low, and he signs for them; you can still try one counter-offer, but he rarely changes his mind.", { bids: ACADEMY.bids.map(m).join(" / ") })}</p>
        <p>${t("Up to {max} young players. Look at potential (Pot.) more than OVR: it is how high they can grow.", { max: ACADEMY.maxPlayers })}</p>`,
    },
    {
      id: "promote",
      title: t("Train and promote"),
      done: false,
      body: () => `<p>${t("Every off-season, young players train with the academy coach: +{bonus} OVR on top of their normal growth.", { bonus: ACADEMY.trainingBonus })}</p>
        <p>${t("They play the academy circuit (Opens, Majors and Worlds) alongside the RLCS. No OVR gain there: the best placed can win a point of potential.")}</p>
        <p>${t("Promote one to your roster during a transfer window (from {age} years old, if a roster spot is free). He gets a pro contract, and your club becomes his home club: {loyal}% of them turn loyal.", { age: PRO_MIN_AGE, loyal: Math.round(PERSONALITY.academyLoyalChance * 100) })}</p>
        <p>${t("Injured starter: any young player of the academy, whatever his age, can replace him until he is back. Outside a real injury, nobody under {age} can play pro.", { age: PRO_MIN_AGE })}</p>
        <p>${t("From {strong} OVR, keeping him costs {low} to {high} per season. At {leave} OVR or at {age}, he has to leave: promote, sell or release him.", { strong: ACADEMY.graduateOvr, low: m(ACADEMY.keepSalaries[ACADEMY.graduateOvr]), high: m(ACADEMY.keepSalaries[ACADEMY.leaveOvr - 1]), leave: ACADEMY.leaveOvr, age: ACADEMY.maxAge + 1 })}</p>`,
    },
  ];
}

function render() {
  const d = /** @type {HTMLDialogElement} */ (dialog);
  const list = steps();
  current = Math.max(0, Math.min(current, list.length - 1));
  const step = list[current];
  const rail = list
    .map((s, i) => `<li><button type="button" data-guide-step="${i}" class="${i === current ? "is-current" : ""}${s.done ? " is-done" : ""}"${i === current ? ' aria-current="step"' : ""}>
      <span class="guide-dot">${s.done ? "✓" : i + 1}</span><span class="guide-step-name">${esc(s.title)}</span></button></li>`)
    .join("");
  d.innerHTML = `<div class="guide-card">
    <header class="guide-head"><h2>${t("Build your academy team")}</h2>
      <button type="button" class="btn btn--quiet guide-close" data-guide="close" aria-label="${t("Close")}">×</button></header>
    <ol class="guide-rail">${rail}</ol>
    <section class="guide-body" aria-live="polite">
      <p class="guide-count">${t("Step {n} of {total}", { n: current + 1, total: list.length })}</p>
      <h3>${esc(step.title)}</h3>
      ${step.body()}
      ${notice ? `<p class="guide-warn" role="status">${esc(notice)}</p>` : ""}
    </section>
    <footer class="guide-actions">
      <button type="button" class="btn btn--secondary" data-guide="prev"${current === 0 ? " disabled" : ""}>${t("Back")}</button>
      ${current < list.length - 1
        ? `<button type="button" class="btn btn--primary" data-guide="next">${t("Next")}</button>`
        : `<button type="button" class="btn btn--primary" data-guide="close">${t("Got it")}</button>`}
    </footer>
  </div>`;
}

function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.className = "guide-dialog";
  dialog.setAttribute("aria-label", t("Build your academy team"));
  dialog.addEventListener("click", async (e) => {
    const d = /** @type {HTMLDialogElement} */ (dialog);
    if (e.target === d) return d.close(); // clic sur le fond
    const target = /** @type {HTMLElement} */ (e.target);
    const stepBtn = /** @type {HTMLElement | null} */ (target.closest("[data-guide-step]"));
    if (stepBtn) {
      current = Number(stepBtn.dataset.guideStep);
      notice = "";
      return render();
    }
    const btn = /** @type {HTMLButtonElement | null} */ (target.closest("button[data-guide]"));
    if (!btn || btn.disabled) return;
    const action = btn.dataset.guide;
    if (action === "close") return d.close();
    if (action === "prev" || action === "next") {
      current += action === "next" ? 1 : -1;
      notice = "";
      return render();
    }
    if (action === "found") {
      btn.disabled = true;
      const region = /** @type {HTMLSelectElement} */ (d.querySelector("#guide-region")).value;
      const error = await onFound(region);
      notice = error ? tr(error) : "";
      if (!error) current += 1; // fondée : on passe à « Recruter »
      render();
    }
  });
  document.body.append(dialog);
  return dialog;
}

/**
 * Branche la fondation depuis le tuto (une seule fois, au démarrage).
 * @param {(region: string) => Promise<string | null>} found renvoie le message d'erreur, ou null
 */
export function initAcademyGuide(found) {
  onFound = found;
}

/** Ouvre le tuto sur la première étape pas encore faite. */
export function openAcademyGuide() {
  if (!state.career) return;
  const d = ensureDialog();
  const list = steps();
  const firstTodo = list.findIndex((s) => !s.done);
  current = firstTodo === -1 ? list.length - 1 : firstTodo;
  notice = "";
  render();
  if (!d.open) d.showModal();
}

// Onglet Roster : équipe académique (cahier des charges, point 13) et primes de performance (point 14).
// Affichage seulement : les règles sont dans sim/academy.js et sim/bonuses.js, les actions dans sim/career.js.
import { state, teamById } from "../core/state.js";
import { esc, formatMoney } from "../core/format.js";
import { t, tr } from "../core/i18n.js";
import { overall } from "../data/loader.js";
import { seasonYear } from "../data/honours.js";
import { ACADEMY, PERFORMANCE_BONUSES, BONUS_LIMITS } from "../data/economy.js";
import { POSITIONS, PRO_MIN_AGE } from "../data/playerRules.js";
import { positionOf } from "../sim/positions.js";
import { rosterTarget } from "../sim/lineup.js";
import { academyOf, academyScouting, canFoundAcademy, academyCost } from "../sim/academy.js";
import { pendingBonuses, allBonuses, bonusMorale } from "../sim/bonuses.js";
import { windowIsOpen } from "../sim/career.js";

const FEAT_LABEL = {
  perfectMajor: "Perfect Major",
  splitSweep: "Split Grand Slam",
  perfectSplit: "Perfect Split",
  perfectWorlds: "Perfect Worlds",
  goldenRoad: "Golden Road",
};
const FEAT_TEXT = {
  perfectMajor: "Won the Major without losing a single series.",
  splitSweep: "Won the 3 Opens and the Major of the split.",
  perfectSplit: "Won the 3 Opens and the Major of the split without losing a single series.",
  perfectWorlds: "Won the Worlds without losing a single series.",
  goldenRoad: "Won both Majors and the Worlds in the same season.",
};
const STATUS_LABEL = { paid: "Paid", declined: "Declined", expired: "Expired" };

let notice = "";

// Crée (une fois) la section sous le roster, sans toucher à index.html.
function panel() {
  let el = document.getElementById("club-projects");
  if (!el) {
    el = document.createElement("div");
    el.id = "club-projects";
    document.querySelector('[data-tab-panel="roster"]')?.append(el);
  }
  return el;
}

const button = (action, id, label, cls = "btn--secondary", disabled = false) =>
  `<button class="btn ${cls}" data-club="${action}" data-id="${esc(id)}"${disabled ? " disabled" : ""}>${label}</button>`;
const table = (head, rows) => `<div class="scroll"><table class="sheet"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
const youngRow = (p, actions) =>
  `<tr><td><b>${esc(p.name)}</b></td><td class="num">${p.age}</td><td>${t(POSITIONS.short[positionOf(p)])}</td><td class="num">${Math.round(overall(p))}</td><td class="num">${p.potential}</td><td>${actions}</td></tr>`;
const youngHead = `<th>${t("Player")}</th><th class="num">${t("Age")}</th><th>${t("Position")}</th><th class="num">OVR</th><th class="num">${t("Pot.")}</th><th></th>`;

function academyHTML(team) {
  const academy = academyOf();
  const budget = state.career.budgets[team.id] ?? 0;
  if (!academy) {
    const intro = t("An academy team trains young talents next to your main roster. You can found it once your treasury reaches {unlock} (founding cost {cost}, then {upkeep} per season plus {salary} per young player).", {
      unlock: formatMoney(ACADEMY.unlockTreasury), cost: formatMoney(ACADEMY.foundingCost), upkeep: formatMoney(ACADEMY.upkeep), salary: formatMoney(ACADEMY.salary),
    });
    const status = canFoundAcademy()
      ? button("found", "academy", t("Found the academy ({cost})", { cost: formatMoney(ACADEMY.foundingCost) }), "btn--primary")
      : `<span class="dim">${t("Treasury: {budget} of {unlock} needed.", { budget: formatMoney(Math.round(budget)), unlock: formatMoney(ACADEMY.unlockTreasury) })}</span>`;
    return `<h3>${t("Academy")}</h3><p class="hint">${intro}</p><p>${status}</p>`;
  }
  const open = windowIsOpen();
  const full = team.playerIds.length >= rosterTarget(team);
  const promoteTip = !open ? t("During a transfer window") : full ? t("Roster full") : "";
  const rows = academy.players
    .map((p) =>
      youngRow(p, `${button("promote", p.id, t("Promote"), "btn--primary", !open || full || p.age < PRO_MIN_AGE)} ${button("releaseYoung", p.id, t("Release"))}${
        p.age === ACADEMY.maxAge ? ` <span class="dim">${t("Last season in the academy")}</span>` : ""
      }`)
    )
    .join("");
  const scouting = open && academy.players.length < ACADEMY.maxPlayers ? academyScouting() : [];
  const scoutRows = scouting.map((p) => youngRow(p, button("signYoung", p.id, t("Sign ({salary}/season)", { salary: formatMoney(ACADEMY.salary) }), "btn--primary"))).join("");
  return `<h3>${t("Academy")} <span class="dim">· ${academy.players.length}/${ACADEMY.maxPlayers} · ${t("{cost} per season", { cost: formatMoney(academyCost()) })}</span></h3>
    <p class="hint">${t("Young players train every off-season with your coach (+{bonus} OVR on top of their normal growth). Promote one to your roster during a transfer window; at {age} a young player not promoted leaves the academy.", { bonus: ACADEMY.trainingBonus, age: ACADEMY.maxAge + 1 })}${promoteTip ? ` ${t("Promotion: {why}.", { why: promoteTip })}` : ""}</p>
    ${rows ? table(youngHead, rows) : `<p class="hint">${t("No young player yet.")}</p>`}
    ${scoutRows ? `<h3>${t("Young talents of your region")}</h3>${table(youngHead, scoutRows)}` : open ? "" : `<p class="hint">${t("Scouting opens with the next transfer window.")}</p>`}`;
}

function bonusesHTML(team) {
  const pending = pendingBonuses();
  const past = allBonuses().filter((b) => b.status !== "pending").slice(0, 8);
  const morale = bonusMorale(team);
  const intro = t("After a major feat, you can pay your squad a bonus. Paid: +{morale} team rating at most for the season (the next one for a feat at the Worlds) and players ask up to {loyalty}% less to extend their contract for {seasons} seasons.", {
    morale: BONUS_LIMITS.maxMorale, loyalty: Math.round(BONUS_LIMITS.maxLoyalty * 100), seasons: BONUS_LIMITS.loyaltySeasons,
  });
  if (!pending.length && !past.length) return `<h3>${t("Performance bonuses")}</h3><p class="hint">${intro}</p><p class="hint">${t("No feat yet: Perfect Major, Split Grand Slam, Perfect Split, Perfect Worlds, Golden Road.")}</p>`;
  const budget = state.career.budgets[team.id] ?? 0;
  const pendingRows = pending
    .map((b) => {
      const rule = PERFORMANCE_BONUSES[b.kind];
      const effect = t("+{morale} team rating · −{loyalty}% on renewals", { morale: rule.morale, loyalty: Math.round(rule.loyalty * 100) });
      return `<tr><td><b>${t(FEAT_LABEL[b.kind])}</b><br><span class="dim">${esc(tr(b.event))} · ${t(FEAT_TEXT[b.kind])}</span></td><td class="num">${formatMoney(b.amount)}</td><td>${effect}</td><td>${button("payBonus", b.id, t("Pay"), "btn--primary", budget < b.amount)} ${button("declineBonus", b.id, t("Decline"))}</td></tr>`;
    })
    .join("");
  const pastRows = past
    .map((b) => `<tr><td>${t(FEAT_LABEL[b.kind])} <span class="dim">· ${seasonYear(b.season)} · ${esc(tr(b.event))}</span></td><td class="num">${b.status === "paid" ? formatMoney(b.amount) : "–"}</td><td colspan="2">${t(STATUS_LABEL[b.status])}</td></tr>`)
    .join("");
  const head = `<th>${t("Feat")}</th><th class="num">${t("Total")}</th><th>${t("Effect")}</th><th></th>`;
  return `<h3>${t("Performance bonuses")}${morale ? ` <span class="dim">· ${t("Morale +{n} this season", { n: morale })}</span>` : ""}</h3><p class="hint">${intro}</p>
    ${pendingRows ? table(head, pendingRows) : ""}
    ${pastRows ? `<details><summary>${t("Past bonuses")}</summary>${table(head, pastRows)}</details>` : ""}`;
}

/** Nombre de primes en attente (pastille de l'onglet Roster). */
export const pendingBonusCount = () => (state.career ? pendingBonuses().length : 0);

/** Affiche l'académie et les primes sous le roster. */
export function renderClubProjects() {
  const el = panel();
  if (!state.career) return (el.innerHTML = "");
  const team = teamById(state.career.userTeamId);
  el.innerHTML = `${notice ? `<p class="summary-why" role="status">${esc(tr(notice))}</p>` : ""}${bonusesHTML(team)}${academyHTML(team)}`;
}

/** Branche les boutons (délégation, une seule fois). onAction(kind, id) est async et renvoie un message ou null. */
export function initClubProjects(onAction) {
  panel().addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-club]");
    if (!btn || btn.disabled) return;
    btn.disabled = true;
    notice = (await onAction(btn.dataset.club, btn.dataset.id)) ?? "";
    renderClubProjects();
  });
}

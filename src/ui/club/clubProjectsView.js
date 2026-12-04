// Onglet Roster : primes de performance (cahier des charges, point 14). L'académie a son propre onglet (ui/academyView.js).
// Affichage seulement : les règles sont dans sim/bonuses.js, les actions dans sim/career.js.
import { state, teamById } from "../../app/state.js";
import { esc, formatMoney } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { seasonYear } from "../../domain/history/honours.js";
import { PERFORMANCE_BONUSES, BONUS_LIMITS } from "../../domain/rules/economy.js";
import { pendingBonuses, allBonuses, bonusMorale } from "../../domain/economy/bonuses.js";
import { proProgress, lowSalary } from "../../domain/clubs/myTeam.js";
import { managerReputation } from "../../domain/clubs/reputation.js";
import { MY_TEAM_PRO } from "../../domain/rules/economy.js";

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

/** Équipe My Team en ranked ou équipe amateur : la route vers le passage pro (Top 8 d'Open, caisse), la réputation et le bouton. */
function proPathHTML() {
  const p = proProgress();
  if (!p) return "";
  const mark = (/** @type {boolean} */ ok) => (ok ? "✓" : "○");
  const team = teamById(state.career.userTeamId);
  const amateur = Boolean(state.career.myTeam?.cause);
  const params = { n: p.playoffsNeeded, seasons: MY_TEAM_PRO.salarySeasons, salary: formatMoney(lowSalary(team?.region ?? "EU")) };
  const rep = managerReputation();
  return `<section class="pro-path"><h3>${t("Turn pro")}</h3>
    <p class="hint">${t(amateur ? "Your org has left esports: your team is amateur again. No salaries, you keep all your cash prizes, and you only sign ranked players or your former players. Your players are listed as free: an org can take them, unless your reputation convinces them to stay. To turn pro again, reach the playoffs (Top 8) of {n} Opens and save enough to pay {seasons} seasons of low salaries ({salary} per player), or win a Major or the Worlds." : "Your team plays in ranked: no org, no salaries, you keep all your cash prizes and you only sign ranked players. To turn pro, reach the playoffs (Top 8) of {n} Opens and save enough to pay {seasons} seasons of low salaries ({salary} per player). Sponsors then add a season of revenue.", params)}</p>
    <p class="hint">${t("Manager reputation: {rep} / 100 ({titles} from titles, {players} from the players you managed: {developed})", { rep: rep.total, titles: rep.titles, players: rep.players, developed: rep.developed })}</p>
    <ul class="pro-steps">
      <li>${mark(p.playoffs >= p.playoffsNeeded)} ${t("Open playoffs: {done} / {needed}", { done: p.playoffs, needed: p.playoffsNeeded })}</li>
      <li>${mark(p.cash >= p.cashNeeded)} ${t("Cash: {cash} / {needed}", { cash: formatMoney(p.cash), needed: formatMoney(p.cashNeeded) })}</li>
    </ul>
    ${button("turnPro", "team", t("Turn pro"), "btn--primary", !p.ready)}</section>`;
}

/** Nombre de primes en attente (pastille de l'onglet Roster). */
export const pendingBonusCount = () => (state.career ? pendingBonuses().length : 0);

/** Affiche les primes sous le roster. */
export function renderClubProjects() {
  const el = panel();
  if (!state.career) return (el.innerHTML = "");
  const team = teamById(state.career.userTeamId);
  el.innerHTML = `${notice ? `<p class="summary-why" role="status">${esc(tr(notice))}</p>` : ""}${proPathHTML()}${bonusesHTML(team)}`;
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

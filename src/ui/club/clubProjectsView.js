// Onglet Roster : route vers le passage pro de l'équipe My Team. Les primes de performance (point 14) ont été retirées
// (Gauthier 08/12/2026) : la prime par titre est négociée dans les contrats (domain/market/contractBonus.js).
// L'académie a son propre onglet (ui/academyView.js).
// Affichage seulement : les règles sont dans domain/clubs/myTeam.js, les actions dans app/career.js.
import { state, teamById } from "../../app/state.js";
import { esc, formatMoney } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { proProgress, lowSalary } from "../../domain/clubs/myTeam.js";
import { managerReputation } from "../../domain/clubs/reputation.js";
import { MY_TEAM_PRO } from "../../domain/rules/economy.js";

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

/** Affiche la route vers le passage pro sous le roster. */
export function renderClubProjects() {
  const el = panel();
  if (!state.career) return (el.innerHTML = "");
  el.innerHTML = `${notice ? `<p class="summary-why" role="status">${esc(tr(notice))}</p>` : ""}${proPathHTML()}`;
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

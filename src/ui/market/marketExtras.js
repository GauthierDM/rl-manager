// Compléments du panneau du mercato : montage d'offre, joueurs suivis, rumeurs, dernier jour, projection du budget.
// Règles : domain/market/dealTerms.js, scouting.js, deadline.js.
import { esc, formatMoney } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { overall } from "../../infra/persistence/loader.js";
import { DEALS, DEADLINE } from "../../domain/rules/dealRules.js";
import { projectBudget, duesTotal, swapValue, canStartDeadline } from "../../domain/market/transfers.js";
import { watchNews } from "../../domain/market/scouting.js";
import { payrollOf } from "../../domain/market/loans.js";
import { academyCost } from "../../domain/academy/academy.js";
import { clubRevenue } from "../../domain/clubs/clubs.js";
import { officePrice } from "../../domain/clubs/clubOffice.js";
import { OFFICE } from "../../domain/rules/officeRules.js";
import { findPerson } from "../../domain/history/people.js";
import { isOrg } from "../../domain/players/players.js";
import { playerNameByIdHTML } from "../components/flag.js";
import { teamLinkHTML } from "../components/teamLink.js";
import { playerOption } from "../components/dropdown.js";

/** Montage choisi pour les prochaines offres. */
export const deal = { split: false, sellOn: false, bonus: 0, swapId: "" };
export const currentDeal = () => (deal.split || deal.sellOn || deal.bonus || deal.swapId ? { ...deal, swapId: deal.swapId || null } : null);

export function dealHTML(team) {
  if (!isOrg(team)) return "";
  const swaps = team.playerIds.map((id) => state.players[id]).filter((p) => p && p.contract.seasonsLeft > 0 && !p.loan)
    .map((p) => playerOption(p, { detail: `OVR ${Math.round(overall(p))}`, number: formatMoney(swapValue(p)), selected: p.id === deal.swapId })).join("");
  const on = currentDeal() ? " open" : "";
  return `<details class="deal-builder"${on}><summary>${t("Build the offer: swap, instalments, bonus")}</summary><div class="deal-grid">
      <label class="deal-check"><input type="checkbox" data-deal="split"${deal.split ? " checked" : ""}> ${t("Pay half now, half at the end of the season (asking price +{pct} %)", { pct: Math.round(100 * (DEALS.split.markup - 1)) })}</label>
      <label class="deal-check"><input type="checkbox" data-deal="sellOn"${deal.sellOn ? " checked" : ""}> ${t("Give the seller {share} % of a future sale (asking price −{pct} %)", { share: 100 * DEALS.sellOn.share, pct: 100 * DEALS.sellOn.discount })}</label>
      <label>${t("Bonus if you play the Worlds ($K)")} <input type="number" min="0" step="10" value="${deal.bonus}" data-deal="bonus"></label>
      <label>${t("Player offered in exchange")} <select data-deal="swapId"><option value="">${t("Nobody")}</option>${swaps}</select></label>
    </div><p class="hint">${t("Applies to your next offers for players under contract. The club counts a bonus for half its value.")}</p></details>`;
}

/** Résumé d'un montage, sous une offre envoyée. */
export function dealText(d) {
  if (!d) return "";
  return [d.split && t("half now, half later"), d.sellOn && t("{n} % of a future sale", { n: 100 * DEALS.sellOn.share }), d.bonus && t("bonus {amount}", { amount: formatMoney(d.bonus) }), d.swapId && t("with {name}", { name: findPerson(d.swapId)?.person?.name ?? "" })].filter(Boolean).join(" · ");
}

/** Budget prévu en fin de saison, avec ou sans une recrue. hire : { upfront, later, salary }. */
export function budgetForecast(hire) {
  const { career } = state;
  const team = teamById(career.userTeamId);
  const office = career.office;
  const staff = (office?.staff ?? []).reduce((s, r) => s + officePrice(office, OFFICE.staff[r].salary), 0);
  const levels = Object.values(office?.facilities ?? {}).reduce((a, b) => a + b, 0);
  return projectBudget({
    budget: career.budgets[team.id] ?? 0, revenue: clubRevenue(team), payroll: payrollOf(state.players, team), academy: academyCost(), dues: duesTotal(career),
    office: (office?.sponsor?.seasons > 1 ? office.sponsor.fixed : 0) - staff - (levels ? levels * officePrice(office, OFFICE.facilities.upkeep) : 0),
  }, hire);
}

export function forecastHTML(team) {
  if (!isOrg(team)) return "";
  const end = budgetForecast();
  const dues = duesTotal(state.career);
  return `<p class="hint">${t("Budget expected at the end of the season, before cash prizes: {amount}.", { amount: `<b class="${end < 0 ? "is-neg" : ""}">${esc(formatMoney(end))}</b>` })}${dues ? ` ${t("Still to pay on past transfers: {amount}.", { amount: esc(formatMoney(dues)) })}` : ""}</p>`;
}

const TAG_LABEL = { gone: "Left the game", free: "Free", ending: "Contract ending", listed: "Transfer-listed", wantsOut: "Wants to leave", injured: "Injured", preContract: "Pre-contract" };
const findAny = (id) => {
  const found = findPerson(id);
  return found && !found.retired ? found.person : undefined;
};
const news = () => watchNews(state.career, findAny);
/** Nouvelles non lues des joueurs suivis. */
export const watchAlertCount = () => (state.career?.watchlist?.length ? news().filter((x) => x.fresh.length || x.moved).length : 0);
export const markWatchRead = () => void watchNews(state.career, findAny, true);

/** Remplit #watchlist, visible même fenêtre fermée. */
export function renderWatchlist() {
  const el = document.getElementById("watchlist");
  const list = news();
  el.hidden = !list.length;
  if (!list.length) return (el.innerHTML = "");
  const rows = list.map((x) => `<tr><td><b>${findAny(x.id) ? playerNameByIdHTML(x.id) : esc(x.name)}</b></td><td>${x.teamId ? teamLinkHTML(x.teamId, { region: true }) : `<span class="dim">-</span>`}</td>
      <td>${x.moved ? `<span class="tag tag--new">${t("New club")}</span> ` : ""}${x.tags.map((k) => `<span class="tag${x.fresh.includes(k) ? " tag--new" : ""}">${t(TAG_LABEL[k])}</span>`).join(" ") || `<span class="dim">${t("Nothing new")}</span>`}</td>
      <td><button type="button" class="btn btn--quiet" data-unwatch="${esc(x.id)}">${t("Stop following")}</button></td></tr>`).join("");
  el.innerHTML = `<h2>${t("Players you follow")}</h2><div class="scroll"><table class="sheet"><thead><tr><th>${t("Player")}</th><th>${t("Club")}</th><th>${t("News")}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

const rumourLine = (r) => `<li><span>${esc(t(r.key, r.params))}</span></li>`;
export const rumoursHTML = (market) => (market.rumours?.length ? `<details class="rumours"><summary>${t("Rumours ({n})", { n: market.rumours.length })}</summary><ul class="life-list">${market.rumours.map(rumourLine).join("")}</ul><p class="hint">${t("Some are true, some are not.")}</p></details>` : "");

/** Dernier jour : bouton pour le lancer, puis le fil heure par heure. */
export function deadlineHTML(market) {
  const day = market.deadline;
  if (!day) {
    return canStartDeadline(market) ? `<div class="callout"><p class="hint">${t("Last day of the window: last-minute offers and one-hour bargains, hour by hour, before you finish.")}</p><button type="button" class="btn btn--secondary" data-deadline>${t("Play the last day")}</button></div>` : "";
  }
  const over = day.hour >= DEADLINE.hours.length;
  const feed = day.news.map((n) => `<li><span><b>${n.hour}:00</b> ${esc(t(n.key, n.params))}</span></li>`).join("");
  return `<section class="deadline"><div class="deadline-head"><h3>${over ? t("Midnight: the last day is over") : t("Last day · {hour}:00", { hour: DEADLINE.hours[day.hour] })}</h3>${over ? "" : `<button type="button" class="btn btn--primary" data-deadline>${t("Next hour")}</button>`}</div>
    <ul class="life-list" aria-live="polite">${feed}</ul></section>`;
}

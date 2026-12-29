// Compléments du panneau du mercato : montage d'offre, joueurs suivis, projection du budget.
// Règles : domain/market/dealTerms.js, scouting.js.
import { esc, formatMoney } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { overall } from "../../infra/persistence/loader.js";
import { DEALS } from "../../domain/rules/dealRules.js";
import { askingPrice, contractDemand, projectBudget, duesTotal, swapValue } from "../../domain/market/transfers.js";
import { watchNews } from "../../domain/market/scouting.js";
import { payrollOf } from "../../domain/market/loans.js";
import { allAcademiesCost, sponsoringCost } from "../../domain/academy/academy.js";
import { clubRevenue } from "../../domain/clubs/clubs.js";
import { officePrice } from "../../domain/clubs/clubOffice.js";
import { OFFICE } from "../../domain/rules/officeRules.js";
import { findPerson } from "../../domain/history/people.js";
import { positionOf } from "../../domain/players/positions.js";
import { windowIsOpen } from "../../app/career.js";
import { withFace } from "../components/face.js";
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
    budget: career.budgets[team.id] ?? 0, revenue: clubRevenue(team), payroll: payrollOf(state.players, team), academy: allAcademiesCost() + sponsoringCost(), dues: duesTotal(career),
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

/** Salaire demandé par un joueur ou un coach d'un autre club, pour deux saisons à son poste (0 sans org). */
export const wageDemand = (p) => contractDemand({ players: state.players, teams: state.teams }, p, teamById(state.career.userTeamId), { seasons: 2, salary: 0, ...(p.role === "coach" ? {} : { position: positionOf(p) }) });

/** Ce qu'il coûterait, ou null pour un joueur du club. Hors mercato : le prix normal d'un club, qui peut encore changer. */
function costOf(p, team) {
  if (!p || team.playerIds.includes(p.id) || team.coachId === p.id) return null;
  const price = askingPrice({ players: state.players, teams: state.teams }, p, windowIsOpen() ? state.career.market : {});
  const wage = wageDemand(p), need = price.total + wage;
  return { price, wage, need, short: Math.max(0, need - (state.career.budgets[team.id] ?? 0)) };
}

/** Indemnité, salaire restant à payer, salaire demandé, et le budget qu'il faut pour les trois. */
function costCells(cost) {
  if (!cost) return `<td class="num dim">-</td>`.repeat(4);
  const { price, wage, need, short } = cost;
  const cell = (n) => `<td class="num">${n ? esc(formatMoney(n)) : `<span class="dim">-</span>`}</td>`;
  return `${cell(price.fee)}${cell(price.salaryLeft)}${cell(wage)}<td class="num"><b class="${short ? "is-neg" : ""}">${esc(formatMoney(need))}</b></td>`;
}

/** Remplit #watchlist, visible même fenêtre fermée. canTalk(personne) : on peut lui faire une offre maintenant. */
export function renderWatchlist(canTalk = () => false) {
  const el = document.getElementById("watchlist");
  const list = news();
  el.hidden = !list.length;
  if (!list.length) return (el.innerHTML = "");
  const team = teamById(state.career.userTeamId);
  const rows = list.map((x) => {
    const p = findAny(x.id), cost = costOf(p, team);
    const tags = `${x.moved ? `<span class="tag tag--new">${t("New club")}</span> ` : ""}${x.tags.map((k) => `<span class="tag${x.fresh.includes(k) ? " tag--new" : ""}">${t(TAG_LABEL[k])}</span>`).join(" ")}` || `<span class="dim">${t("Nothing new")}</span>`;
    return `<tr><td>${p ? withFace(p, `<b>${playerNameByIdHTML(x.id)}</b>`) : `<b>${esc(x.name)}</b>`}</td><td>${x.teamId ? teamLinkHTML(x.teamId, { region: true }) : `<span class="dim">-</span>`}</td><td>${tags}</td>${costCells(cost)}
      <td><span class="actions">${p && canTalk(p) ? `<button type="button" class="btn btn--primary" data-watch-talk="${esc(x.id)}"${cost?.short ? " disabled" : ""}>${cost?.short ? t("{amount} short", { amount: esc(formatMoney(cost.short)) }) : t("Negotiate")}</button>` : ""}<button type="button" class="btn btn--quiet" data-unwatch="${esc(x.id)}">${t("Stop following")}</button></span></td></tr>`;
  }).join("");
  const head = [["Asking fee", "Paid to his club."], ["Salary left to pay", "What is left of his current contract: you buy it out from his club, once."], ["Salary he wants", "What he will earn with you, every season."], ["Budget needed", "The first three added up."]].map(([k, help]) => `<th class="num" title="${esc(t(help))}">${t(k)}</th>`).join("");
  el.innerHTML = `<h2>${t("Players you follow")}</h2><div class="scroll"><table class="sheet"><thead><tr><th>${t("Player")}</th><th>${t("Club")}</th><th>${t("News")}</th>${head}<th></th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="hint">${t("Salary left to pay: what is left of his current contract, paid once to his club. Salary he wants: what he earns with you, every season.")}${windowIsOpen() ? "" : ` ${t("Prices are an estimate while the transfer window is closed.")}`}</p>`;
}

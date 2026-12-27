// Panneau « Transfer window » de l'accueil : offres reçues, recrues, coach, et offres de l'utilisateur.
// Affichage seulement : les règles sont dans sim/transfers.js, les actions dans sim/career.js.
import { state, teamById } from "../../app/state.js";
import { esc, formatMoney } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { overall } from "../../infra/persistence/loader.js";
import { POSITIONS, CONTRACT_TALKS, RELEASE } from "../../domain/rules/playerRules.js";
import { pendingOffers, pendingRenewals, searchTargets, releaseCost, pitchChance, clubShare, askingPrice, loanHosts, mustAcceptOffers } from "../../domain/market/transfers.js";
import { teamDebtLevel, fireSaleFactor } from "../../domain/economy/debt.js";
import { loanedOut } from "../../domain/market/loans.js";
import { LOANS, DEBT } from "../../domain/rules/economy.js";
import { coachSalary } from "../../domain/clubs/coaches.js";
import { salaryFor, isOrg } from "../../domain/players/players.js";
import { coachingOf } from "../../domain/clubs/coachInfluence.js";
import { positionOf, assignedPosition, positionMalus } from "../../domain/players/positions.js";
import { lineupIds, squadOf } from "../../domain/clubs/lineup.js";
import { windowIsOpen, takeLastTalks } from "../../app/career.js";
import { teamLinkHTML, tierClass } from "../components/teamLink.js";
import { playerNameHTML } from "../components/flag.js";
import { withFace, faceHTML } from "../components/face.js";
import { STAT_LABEL } from "../components/statBars.js";
import { isTabbed, foldButton } from "../components/fit.js";
import { miniTabsHTML, pickTab } from "../components/miniTabs.js";
import { stackTable as table } from "../components/stackTable.js";
import { traitOf, isHomeClub } from "../../domain/players/personality.js";
import { showMoneyAlert } from "../components/moneyAlert.js";
import { settleYoungExits } from "../academy/youngExitModal.js";
import { askSurpriseOffer } from "./surpriseModal.js";
import { showMarketRecap } from "./transferBoard.js";
import { openContract } from "./contractModal.js";
import { userRetirements } from "../../domain/players/retirements.js";
import { isListed, moraleOf, pendingExitRequests, inContractTalks } from "../../domain/players/morale.js";
import { potPill } from "../components/potential.js";
import { deal, currentDeal, dealHTML, dealText, forecastHTML, wageDemand, watchAlertCount } from "./marketExtras.js";
import { upfront } from "../../domain/market/transfers.js";
import { optionHTML, positionOptions, regionOptions } from "../components/dropdown.js";

const WINDOW_LABEL = {
  preseason: "Pre-season transfer window",
  midSeason: "Mid-season transfer window",
  worlds: "Transfer window during the Worlds",
  postWorlds: "Post-Worlds transfer window",
};
const STATUS_LABEL = {
  accepted: "Accepted", refused: "Refused", countered: "Counter-offer",
  agreed: "Club agreed", signed: "Signed", walkedAway: "Player said no", stays: "Stays with his teammates", cancelled: "Talks cancelled",
};

// Filtres de recherche et dernier message, gardés entre deux rendus.
const search = { region: "", query: "", kind: "player", position: "", sort: "ovr", listed: false };
/** Joueur ou coach choisi dans les cartes : son offre s'affiche à côté. */
let targetId = "";
/** Page du carrousel des cibles, sur ordinateur. */
let shelf = 0;
const PER_SHELF = 7;

// OVR de match d'un joueur placé à ce poste : malus hors de son poste préféré (sim/positions.js).
const ovrAt = (p, pos) => overall(p) - positionMalus(p, pos);

// Postes que les titulaires de l'utilisateur ne couvrent pas.
function openPositions(team) {
  const covered = new Set(lineupIds(team, state.players).map((id) => state.players[id]).filter((p) => p && p.role !== "coach").map(assignedPosition));
  return POSITIONS.list.filter((pos) => !covered.has(pos));
}

// Tri des résultats de recherche (joueurs) : OVR, OVR à un poste, âge, prix.
const SORTS = {
  ovr: ["Best OVR", (a, b) => overall(b.player) - overall(a.player)],
  first: ["Best OVR as 1st man", (a, b) => ovrAt(b.player, "first") - ovrAt(a.player, "first")],
  second: ["Best OVR as 2nd man", (a, b) => ovrAt(b.player, "second") - ovrAt(a.player, "second")],
  third: ["Best OVR as 3rd man", (a, b) => ovrAt(b.player, "third") - ovrAt(a.player, "third")],
  age: ["Youngest", (a, b) => a.player.age - b.player.age],
  fee: ["Cheapest", (a, b) => a.price.total - b.price.total],
};

let notice = "";

// Crée (une fois) la section en tête de la colonne principale, sans toucher à index.html.
function panel() {
  let el = document.getElementById("market");
  if (!el) {
    el = document.createElement("section");
    el.id = "market";
    el.className = "panel";
    document.querySelector("#home .home-main")?.prepend(el);
  }
  return el;
}

const playerLine = (p) => withFace(p,
  p.role === "coach"
    ? `<b>${playerNameHTML(p)}</b> <span class="role">${t("Coach · {age} y.o. · Coaching {coaching} · Pot. {pot}", { age: p.age, coaching: Math.round(coachingOf(p)), pot: p.coachPotential ?? "-" })}</span>`
    : `<b>${playerNameHTML(p)}</b> <span class="role">${t("{age} y.o. · {pos} man · OVR {ovr} · Pot. {pot}", { age: p.age, pos: t(POSITIONS.short[positionOf(p)]), ovr: Math.round(overall(p)), pot: potPill(p) })} · ${traitHTML(p)}</span>${moodHTML(p)}`);
// Liste des transferts et demande de départ (sim/morale.js).
const moodHTML = (p) =>
  (isListed(p) ? `<span class="role" title="${esc(t("His club accepts to sell him: cheaper fee, more offers."))}"> · <b>${t("Transfer-listed")}</b></span>` : "") +
  (p.wantsOut ? `<span class="role" title="${esc(t("Morale {n}/100", { n: moraleOf(p) }))}"> · <b>${t(p.newChallenge ? "Wants a new challenge" : "Wants to leave")}</b></span>` : "");
// Personnalité du joueur (sim/personality.js), avec son effet au survol.
export const TRAIT_LABEL = { balanced: "Balanced", loyal: "Loyal to his club", money: "Money-driven", trophies: "Glory hunter" };
export const TRAIT_HELP = {
  balanced: "No special demand.",
  loyal: "Hard to take away from his club (even more from the club that trained him), cheaper to keep.",
  money: "Asks for a higher salary and only moves to a richer org.",
  trophies: "Refuses weaker teams, accepts less to join a much stronger one, wants to leave a team that missed its goal.",
};
export function traitHTML(p) {
  const trait = traitOf(p);
  const home = isHomeClub(p, p.teamId) ? ` (${t("trained here")})` : "";
  return `<span title="${esc(t(TRAIT_HELP[trait]))}">${esc(t(TRAIT_LABEL[trait]))}${esc(home)}</span>`;
}
const findPerson = (id) =>
  state.players[id] ?? state.career.prospects?.find((x) => x.id === id) ?? state.career.coachPool?.find((x) => x.id === id) ?? { name: id, stats: {} };
const button = (action, id, label, cls = "btn--secondary") =>
  `<button class="btn ${cls}" data-market="${action}" data-id="${esc(id)}">${label}</button>`;

// Mode dette (sim/debt.js) : bandeau rouge qui explique les règles tant que le budget est sous zéro.
function debtBannerHTML(market) {
  const budget = state.career.budgets?.[market.userTeamId] ?? 0;
  const level = teamDebtLevel(state.career.budgets, market.userTeamId);
  if (level === "none" || !isOrg(teamById(market.userTeamId))) return "";
  const pct = Math.round(100 * (1 - fireSaleFactor(level)));
  return `<div class="debt-banner" role="alert"><strong>${t(level === "deep" ? "Deep debt: {amount}" : "Your club is in debt: {amount}", { amount: formatMoney(budget) })}</strong>
    <p>${t("The AI teams jump on your players: they pay {pct} % less than their value and you cannot refuse their offers. Only players aged {age} or under can be extended. Sell, then play your academy youngsters until the budget is back above zero.", { pct, age: DEBT.youthAge })}</p></div>`;
}

function offersHTML(market) {
  if (!market.offers.length) return "";
  const forced = mustAcceptOffers(market);
  const rows = market.offers
    .map((o) => {
      const p = state.players[o.playerId] ?? { name: o.playerId, age: "-", potential: "-", stats: {} };
      const actions =
        o.status === "pending"
          ? `${button("accept", o.id, t("Accept"), "btn--primary")} ${o.clause ? `<span class="role">${t("Release clause paid: cannot refuse")}</span>` : forced ? `<span class="role">${t("In debt: cannot refuse")}</span>` : button("refuse", o.id, t("Refuse"))}`
          : `<span class="role">${t(STATUS_LABEL[o.status])}</span>`;
      return `<tr><td>${o.status === "accepted" ? withFace(p, `<b>${playerNameHTML(p)}</b>`) : playerLine(p)}</td><td>${teamLinkHTML(o.toTeamId, { region: true })}</td>
        <td class="num">${o.fee}</td><td class="num">${o.salaryLeft}</td><td class="num"><b>${o.total}</b></td><td>${actions}</td></tr>`;
    })
    .join("");
  return `<h3>${t("Offers for your players")}</h3>` +
    table(`<th>${t("Player")}</th><th>${t("Bidding club")}</th><th class="num">${t("Fee ($K)")}</th><th class="num">${t("Salary left ($K)")}</th><th class="num">${t("You receive ($K)")}</th><th></th>`, rows);
}

function candidatesHTML(market) {
  if (!market.candidates.length) return "";
  const rows = market.candidates
    .map((p) => `<tr><td>${playerLine(p)}</td><td class="num">${p.contract.salary}</td><td class="num">${p.contract.seasonsLeft}</td>
      <td>${button("sign", p.id, t("Sign"), "btn--primary")}</td></tr>`)
    .join("");
  return `<h3>${t("Your roster is incomplete: pick a recruit or buy a player below")}</h3>` +
    table(`<th>${t("Player")}</th><th class="num">${t("Salary ($K)")}</th><th class="num">${t("Contract")}</th><th></th>`, rows);
}

function coachesHTML(market) {
  if (!market.coachCandidates?.length || teamById(market.userTeamId)?.coachId) return "";
  const rows = market.coachCandidates
    .map((c) => `<tr><td>${withFace(c, `<b>${playerNameHTML(c)}</b> <span class="role">${t("{age} y.o.", { age: c.age })}${state.career.retired?.[c.id] ? ` · ${t("former pro")}` : ""}</span>`)}</td><td class="num">${Math.round(coachingOf(c))}</td>
      <td class="num">${c.coachPotential ?? "-"}</td><td class="num">${c.contract.salary}</td><td>${button("hire", c.id, t("Hire"))}</td></tr>`)
    .join("");
  return `<h3>${t("Your team has no coach")}</h3><p class="hint">${t("A coach adds to your team strength in every match, more in Majors and at Worlds. Coaching grows with age up to the coach's potential. You can also poach the coach of another org below.")}</p>` +
    table(`<th>${t("Coach")}</th><th class="num">${t("Coaching")}</th><th class="num">${t("Potential")}</th><th class="num">${t("Salary ($K)")}</th><th></th>`, rows);
}

// Rappel du déroulé et bouton pour finir son mercato (les autres clubs réagissent aussitôt).
function phasesHTML(market, todo) {
  if (market.window === "worlds") return "";
  return `<div class="callout"><p class="hint">${t("The other clubs have made their first moves, it is your turn. When you finish, the window closes and you see who moved after you.")}</p>
    <button class="btn btn--primary" data-market="finish" data-id=""${todo ? " disabled" : ""}>${t("Finish my transfer window")}</button></div>`;
}

// Demandes de départ de ses joueurs : accepter le met sur la liste des transferts, refuser le garde (malus, pas de prolongation).
function exitRequestsHTML(market) {
  const world = { players: state.players, teams: state.teams };
  const pending = pendingExitRequests(world, market.userTeamId);
  if (!pending.length) return "";
  const rows = pending
    .map((p) => `<tr><td>${playerLine(p)}<br><span class="role">${t("Morale {n}/100", { n: moraleOf(p) })}${p.newChallenge ? ` · ${t("Champion, wants a new challenge")}` : ""}</span></td>
      <td><span class="actions">${button("exitAccept", p.id, t("Accept (transfer-list him)"), "btn--primary")} ${button("exitRefuse", p.id, t("Refuse"))}</span></td></tr>`)
    .join("");
  return `<h3>${t("Players asking to leave")}</h3>
    <p class="hint">${t("Bench time, a team below his level, a missed season goal or a low salary hurt morale. Accept: he goes on the transfer list. Refuse: he stays but drags the team down ({malus} team rating) and will not extend his contract.", { malus: 0.5 })}</p>` +
    table(`<th>${t("Player")}</th><th></th>`, rows);
}

// Fins de contrat de ses joueurs : prolonger (durée, salaire, poste) ou laisser partir.
function renewalsHTML(market) {
  const pending = pendingRenewals(market);
  if (!pending.length) return "";
  const rows = pending
    .map((r) => {
      // Gauthier 04/12/2026 : seulement « Fin de contrat » et un bouton ; les conditions et sa prétention salariale
      // sont dans la pop-up (contractModal.js).
      const p = state.players[r.playerId];
      return `<tr><td>${playerLine(p)}</td>
        <td><span class="actions"><span class="contract-end-tag">${t("Contract ending")}</span>
          ${button("renewOpen", p.id, t("Renew contract"), "btn--primary")}</span></td></tr>`;
    })
    .join("");
  const debtHint = teamDebtLevel(state.career.budgets, market.userTeamId) !== "none" && isOrg(teamById(market.userTeamId))
    ? `<p class="hint release-warning">${t("Your club is in debt: the board only extends players aged {age} or under, and never the coach.", { age: DEBT.youthAge })}</p>`
    : "";
  return `<h3>${t("Contracts ending: extend or let go")}</h3>
    <p class="hint">${t("These contracts have ended. Open Renew contract to see his salary demand and offer a new one (he answers like a recruit: signs, names his price, or leaves if he feels undervalued), or let him go for free.")}</p>${debtHint}` +
    table(`<th>${t("Player")}</th><th></th>`, rows);
}

// Joueur d'un trio sans org : bouton pour le convaincre de quitter son projet, avec la chance de réussite.
function pitchButton(b, p) {
  const world = { players: state.players, teams: state.teams };
  const chance = Math.round(pitchChance(world, p, teamById(state.career.userTeamId)) * 100);
  return button("pitch", b.id, t("Convince him to leave his trio ({pct}% chance)", { pct: chance }), "btn--primary");
}

function bidsHTML(market) {
  const bids = market.bids ?? [];
  if (!bids.length) return "";
  const rows = bids
    .map((b) => {
      const p = findPerson(b.playerId);
      const action =
        b.status === "countered" ? button("counter", b.id, t("Pay {amount}", { amount: formatMoney(b.asking) }), "btn--primary")
        : b.status === "pitch" ? pitchButton(b, p)
        : b.status === "agreed" && b.amateur ? `<span class="actions"><span class="contract-end-tag contract-end-tag--ok">${t("Sets his conditions")}</span>${button("contractOpen", b.id, t("Negotiate conditions"), "btn--primary")}</span>`
        : b.status === "agreed" ? `<span class="actions"><span class="contract-end-tag contract-end-tag--ok">${t("Club agreed")}</span>${button("contractOpen", b.id, t("Negotiate contract"), "btn--primary")}</span>`
        : `<span class="role">${t(STATUS_LABEL[b.status] ?? b.status)}</span>`;
      return `<tr><td>${b.status === "signed" ? withFace(p, `<b>${playerNameHTML(p)}</b>`) : playerLine(p)}</td><td>${b.fromTeamId ? teamLinkHTML(b.fromTeamId, { fallback: t("Free") }) : esc(t("Free"))}</td><td class="num">${b.fee}${b.deal ? `<br><small class="dim">${esc(dealText(b.deal))}</small>` : ""}</td><td class="num">${b.asking}</td><td><span class="actions">${action}${["countered", "pitch", "agreed"].includes(b.status) ? button("cancelBid", b.id, t("Cancel the talks"), "btn--quiet") : ""}</span></td></tr>`;
    })
    .join("");
  return `<h3>${t("Your offers")}</h3>
    <p class="hint">${t("Once the club agrees, open Negotiate contract to see his salary demand and offer a contract: length, salary per season and position. Close to what he wants, he names his price; far below, he ends the talks. He asks more to play out of his position or to join a clearly weaker team; a veteran wants a long deal, a young talent a short one.")}</p>` +
    table(`<th>${t("Target")}</th><th>${t("Club")}</th><th class="num">${t("Your fee ($K)")}</th><th class="num">${t("Asking ($K)")}</th><th></th>`, rows);
}

// Titulaire que la cible remplacerait : celui qui tient son poste, sinon le moins fort.
function rivalOf(p) {
  const trio = lineupIds(teamById(state.career.userTeamId), state.players).map((id) => state.players[id]).filter((x) => x && x.role !== "coach");
  return trio.find((x) => assignedPosition(x) === positionOf(p)) ?? trio.sort((a, b) => overall(a) - overall(b))[0] ?? null;
}

function compareHTML(p) {
  const mine = rivalOf(p);
  if (!mine) return "";
  const row = (label, a, b) => `<tr><th scope="row">${label}</th><td>${Math.round(a)}</td><td${Math.round(b) > Math.round(a) ? ` class="is-up"` : ""}>${Math.round(b)}</td></tr>`;
  return `<table class="deal-vs"><thead><tr><th scope="col">${t("Instead of")}</th><th scope="col">${esc(mine.name)}</th><th scope="col">${esc(p.name)}</th></tr></thead><tbody>${row("OVR", overall(mine), overall(p))}${Object.keys(STAT_LABEL).filter((k) => p.stats?.[k] != null).map((k) => row(t(STAT_LABEL[k]), mine.stats[k], p.stats[k])).join("")}</tbody></table>`;
}

const clubHTML = (team) => (team ? `${teamLinkHTML(team)}${team.org === false ? ` ${t("(no org)")}` : ""}` : t("Free"));

/** Salaire qu'il demandera une fois son club d'accord. */
const wageHTML = (p) => {
  const wage = wageDemand(p);
  return wage ? `<div><dt>${t("Salary he wants")}</dt><dd>${formatMoney(wage)}</dd></div>` : "";
};

/** Argent qui manque pour aller au bout : ce qui se paie tout de suite, puis sa première saison de salaire. */
const missingFor = (fee, left, wage) => Math.max(0, upfront(Math.max(0, Math.round(fee)) + left, currentDeal()) + wage - (state.career.budgets?.[state.career.userTeamId] ?? 0));
/** Bouton de l'offre, éteint tant que l'argent manque (Gauthier, 27/12/2026) ; il dit combien. */
const bidButton = (p, price) => {
  const label = t(price.total ? "Make offer" : "Talk (free)"), short = missingFor(price.fee, price.salaryLeft, wageDemand(p));
  return `<button class="btn btn--primary" data-market="bid" data-id="${esc(p.id)}" data-label="${esc(label)}"${short ? " disabled" : ""}>${short ? t("{amount} short", { amount: formatMoney(short) }) : label}</button>`;
};
/** Une offre plus basse ou payée en deux fois peut rallumer le bouton. */
function refreshBidButton() {
  const input = panel().querySelector("[data-fee-for]"), btn = panel().querySelector('[data-market="bid"]');
  if (!input || !btn) return;
  const short = missingFor(Number(input.value) || 0, Number(input.dataset.left), Number(input.dataset.wage));
  btn.disabled = short > 0;
  btn.textContent = short ? t("{amount} short", { amount: formatMoney(short) }) : btn.dataset.label;
}

/** Carte de la cible choisie : face-à-face avec ton titulaire, prix et offre. */
function dealCardHTML({ player: p, team, price }, coach) {
  const facts = coach
    ? `<div><dt>${t("Coaching")}</dt><dd>${Math.round(coachingOf(p))}</dd></div><div><dt>${t("Potential")}</dt><dd>${p.coachPotential ?? "-"}</dd></div>`
    : `${POSITIONS.list.map((pos) => `<div title="${t("OVR at this position")}"><dt>${t(POSITIONS.short[pos])}</dt><dd>${Math.round(ovrAt(p, pos))}</dd></div>`).join("")}<div><dt>${t("Potential")}</dt><dd>${potPill(p)}</dd></div>`;
  return `<aside class="deal-card" data-target-card>
    <div class="deal-face">${faceHTML(p, "xl")}</div>
    <div class="deal-body"><h3>${playerNameHTML(p)}</h3>
      <p class="deal-who">${t("{age} y.o.", { age: p.age })}, ${coach ? t("Coach") : t(POSITIONS.label[positionOf(p)])}, ${clubHTML(team)}${coach ? "" : `<br>${traitHTML(p)}${moodHTML(p)}`}</p>
      <dl class="facts">${facts}</dl>
      <dl class="deal-price"><div><dt>${t("Asking fee")}</dt><dd>${price.fee ? formatMoney(price.fee) : t("Free of charge")}</dd></div>${price.salaryLeft ? `<div><dt>${t("Salary left to pay")}</dt><dd>${formatMoney(price.salaryLeft)}</dd></div>` : ""}${wageHTML(p)}</dl>${holdHTML(price)}
      <div class="deal-offer"><label><span>${t("Your fee ($K)")}</span><input type="number" min="0" step="5" value="${price.fee}" data-fee-for="${esc(p.id)}" data-left="${price.salaryLeft}" data-wage="${wageDemand(p)}" aria-label="${t("Your fee for {name}", { name: esc(p.name) })}"></label>
      ${bidButton(p, price)}</div>
      ${coach ? "" : compareHTML(p)}</div></aside>`;
}

function targetCardHTML({ player: p, team, price }, coach, chosen) {
  const v = Math.round(coach ? coachingOf(p) : overall(p));
  return `<button type="button" class="target" data-target="${esc(p.id)}" aria-pressed="${chosen}"><span class="target-face">${faceHTML(p, "xl")}<b class="card-ovr ${tierClass(v)}">${v}</b></span>
    <span class="target-info"><b>${esc(p.name)}</b><span>${t("{age} y.o.", { age: p.age })}, ${coach ? t("Coach") : t(POSITIONS.short[positionOf(p)])}</span><span>${esc(team?.name ?? t("Free"))}</span><strong>${price.total ? formatMoney(price.total) : t("Free of charge")}${isListed(p) ? ` <em>${t("Listed")}</em>` : ""}</strong></span></button>`;
}

/** Un gros club tient à sa star : ce qu'il accepterait à la place du prix fort. */
const holdHTML = (price) => (price.hold ? `<p class="deal-hold">${t("His club wants to keep him. With a replacement of {ovr} OVR or more in exchange, the fee drops to {fee}.", { ovr: price.hold.minOvr, fee: formatMoney(price.hold.fee) })}</p>` : "");
const COACH_STATS = { coaching: "Coaching", mental: "Mental", pressure: "Pressure" };

/** Ordinateur : ton titulaire face à la cible, et le carrousel des autres joueurs en bas. */
function duelHTML({ filters, found, chosen, coaches, build }) {
  if (!chosen) return `<div class="duel is-empty"><p>${t("Nothing found.")}</p></div><div class="shelf">${filters}</div>`;
  const { player: p, team, price } = chosen;
  const user = teamById(state.career.userTeamId);
  const mine = coaches ? state.players[user.coachId] ?? null : rivalOf(p);
  const big = (x) => { const v = Math.round(coaches ? coachingOf(x) : overall(x)); return `<b class="mx-ovr ${tierClass(v)}">${v}</b>`; };
  const labels = coaches ? COACH_STATS : STAT_LABEL;
  const rows = Object.keys(labels).filter((k) => p.stats?.[k] != null).map((k) => {
    const [a, b] = [mine?.stats?.[k], p.stats[k]].map((v) => (v == null ? null : Math.round(v)));
    return `<li><b${a > b ? ` class="is-up"` : ""}>${a ?? "-"}</b><span>${t(labels[k])}</span><b${b > (a ?? 0) ? ` class="is-up"` : ""}>${b}</b></li>`;
  }).join("");
  const facts = coaches ? `${t("Potential")} ${p.coachPotential ?? "-"}` : `${POSITIONS.list.map((pos) => `<span title="${t("OVR at this position")}">${t(POSITIONS.short[pos])} <b>${Math.round(ovrAt(p, pos))}</b></span>`).join("")}<span>${t("Pot.")} ${potPill(p)}</span>`;
  const pages = Math.ceil(found.length / PER_SHELF);
  shelf = Math.min(shelf, pages - 1);
  return `<div class="duel" data-target-card>
      <div class="duel-side"><span class="fx">${mine ? faceHTML(mine, "xl") : ""}</span><footer><div><h3>${mine ? playerNameHTML(mine) : t("Free place")}</h3><p>${mine ? (coaches ? t("Your coach") : `${t(POSITIONS.label[assignedPosition(mine)]).split(" · ")[0]}, ${t("{age} y.o.", { age: mine.age })}`) : ""}</p></div>${mine ? big(mine) : ""}</footer></div>
      <div class="duel-middle"><ul>${rows}</ul><p class="duel-facts">${facts}</p>
        <dl class="facts"><div><dt>${t("Asking fee")}</dt><dd>${price.fee ? formatMoney(price.fee) : t("Free of charge")}</dd></div><div><dt>${t("Salary left to pay")}</dt><dd>${price.salaryLeft ? formatMoney(price.salaryLeft) : "-"}</dd></div>${wageHTML(p)}</dl>
        ${holdHTML(price)}<div class="deal-offer"><label><span>${t("Your fee ($K)")}</span><input type="number" min="0" step="5" value="${price.fee}" data-fee-for="${esc(p.id)}" data-left="${price.salaryLeft}" data-wage="${wageDemand(p)}" aria-label="${t("Your fee for {name}", { name: esc(p.name) })}"></label>${bidButton(p, price)}${build ? foldButton("deal-build", t("Swap, bonus")) : ""}</div></div>
      <div class="duel-side is-target"><span class="fx">${faceHTML(p, "xl")}</span><footer><div><h3>${playerNameHTML(p)}</h3><p>${coaches ? t("Coach") : t(POSITIONS.label[positionOf(p)]).split(" · ")[0]}, ${t("{age} y.o.", { age: p.age })}, ${clubHTML(team)}${coaches ? "" : `<br>${traitHTML(p)}${moodHTML(p)}`}</p></div>${big(p)}</footer></div></div>
    <div class="shelf">${filters}<div class="shelf-cards">${found.slice(shelf * PER_SHELF, (shelf + 1) * PER_SHELF).map((r) => targetCardHTML(r, coaches, r === chosen)).join("")}</div>
      <div class="shelf-nav"><button type="button" data-shelf="-1" aria-label="${t("Previous")}"${shelf ? "" : " disabled"}>‹</button><span>${shelf + 1} / ${pages}</span><button type="button" data-shelf="1" aria-label="${t("Next")}"${shelf < pages - 1 ? "" : " disabled"}>›</button></div></div>
    ${build ? `<dialog id="deal-build" class="fold"><div class="fold-body">${build}<button type="button" class="btn btn--primary" data-fold-close>${t("OK")}</button></div></dialog>` : ""}`;
}

function targetsHTML(market) {
  const regionChoices = regionOptions(search.region);
  const kindOptions = [["player", "Players"], ["coach", "Coaches"]].map(([v, l]) => `<option value="${v}"${v === search.kind ? " selected" : ""}>${t(l)}</option>`).join("");
  const coaches = search.kind === "coach";
  const positionChoices = optionHTML("", t("All positions")) + positionOptions(search.position);
  const sortOptions = Object.entries(SORTS).map(([v, [l]]) => `<option value="${v}"${v === search.sort ? " selected" : ""}>${t(l)}</option>`).join("");
  const open = openPositions(teamById(market.userTeamId));
  const openHint = coaches || !open.length ? "" : `<p class="hint">${t("Positions your starters leave open: {list}. A player out of his preferred position plays {min} to {max} OVR lower depending on his stats.", { list: open.map((pos) => t(POSITIONS.label[pos])).join(", "), ...POSITIONS.outOfPosition })}</p>`;
  const world = { players: state.players, teams: state.teams, prospects: state.career.prospects ?? [], retired: {}, coachPool: state.career.coachPool ?? [] };
  const found = searchTargets(world, market, search);
  if (!coaches) found.sort(SORTS[search.sort]?.[1] ?? SORTS.ovr[1]);
  let chosen = found.find((r) => r.player.id === targetId);
  if (!chosen) {
    // Rien de choisi : le premier que le club peut payer, et sa page du carrousel.
    const budget = state.career.budgets?.[market.userTeamId] ?? 0;
    chosen = found.find((r) => r.price.total <= budget) ?? found[0];
    // Gardé comme un choix : sinon chaque affichage ramènerait à sa page, et les flèches ne feraient rien.
    if (chosen) {
      targetId = chosen.player.id;
      shelf = Math.floor(found.indexOf(chosen) / PER_SHELF);
    }
  }
  const filters = `<div class="filters">
      <select data-search="kind" aria-label="${t("Players or coaches")}" style="width:auto">${kindOptions}</select>
      <select data-search="region" aria-label="${t("Region")}" style="width:auto">${regionChoices}</select>
      ${coaches ? "" : `<select data-search="position" aria-label="${t("Preferred position")}" style="width:auto">${positionChoices}</select>
      <select data-search="sort" aria-label="${t("Sort by")}" style="width:auto">${sortOptions}</select>`}
      ${coaches ? "" : `<select data-search="listed" aria-label="${t("Transfer list")}" style="width:auto"><option value="">${t("All players")}</option><option value="1"${search.listed ? " selected" : ""}>${t("Transfer-listed only")}</option></select>`}
      <input type="search" data-search="query" value="${esc(search.query)}" placeholder="${t("Name or team")}" style="width:auto">
      ${button("search", "", t("Search"))}
    </div>`;
  const build = dealHTML(teamById(market.userTeamId));
  if (isTabbed()) return duelHTML({ filters, found, chosen, coaches, build });
  return `<h3>${t("Buy a player or a coach")}</h3>
    <p class="hint">${t("The club accepts at its asking price, makes a counter-offer from 75 %, and stops talking below. The buyout also covers the salary left on the contract. Players without an org, free agents and free coaches (often former pros) cost nothing.")}</p>
    ${filters}${build}${openHint}` +
    (chosen
      ? `<div class="shop"><div class="targets">${found.map((r) => targetCardHTML(r, coaches, r === chosen)).join("")}</div>${dealCardHTML(chosen, coaches)}</div>`
      : `<p class="hint">${t("Nothing found.")}</p>`);
}

// Affiche le panneau : la fenêtre ouverte avec toutes ses actions, ou rien quand elle est fermée.
// ---------- Fiche joueur (ui/playerSheet.js) : bouton Négocier ----------
const searchWorld = () => ({ players: state.players, teams: state.teams, prospects: state.career.prospects ?? [], retired: {}, coachPool: state.career.coachPool ?? [] });

/** La personne sort-elle dans la recherche du mercato (mêmes règles que l'onglet : Worlds, agents libres prêts...) ? */
export function canTarget(person) {
  const market = state.career?.market;
  if (!market || !windowIsOpen() || !person?.name) return false;
  const kind = person.role === "coach" ? "coach" : "player";
  return searchTargets(searchWorld(), market, { query: person.name, kind }).some((r) => r.player.id === person.id);
}

// Met une ligne du panneau en vue, la surligne un instant et place le curseur dans son champ.
function focusRow(selector) {
  const input = panel().querySelector(selector);
  const row = input?.closest("tr, [data-target-card]");
  if (!row) return;
  row.scrollIntoView({ block: "center" });
  row.classList.add("row-flash");
  input.focus({ preventScroll: true });
}

/** Recherche ciblée sur une personne (pseudo exact, toutes régions), puis sa ligne d'offre mise en vue. */
export function focusMarketOn(person) {
  Object.assign(search, { kind: person.role === "coach" ? "coach" : "player", query: person.name ?? "", region: "", position: "" });
  notice = "";
  targetId = person.id;
  pickTab("market", "buy");
  renderMarket();
  focusRow(`[data-fee-for="${CSS.escape(person.id)}"]`);
}

/** Met en vue la prolongation de contrat d'un joueur de l'utilisateur. */
/** Fiche joueur → « Prolonger » : ouvre la pop-up de renouvellement (contractModal.js). */
export const focusRenewal = (id) => {
  pickTab("market", "deals");
  renderMarket();
  focusRow(`[data-market="renewOpen"][data-id="${CSS.escape(id)}"]`);
  openRenewalOf(id);
};

/** Action du panneau (initMarket), gardée pour la pop-up de renouvellement. */
let marketAction = null;
/** Ouvre la pop-up de renouvellement ; Prolonger / Le laisser partir passent par l'action du panneau puis le réaffichent. */
function openRenewalOf(id) {
  const pending = state.career.market?.renewals?.find((r) => r.playerId === id && r.status === "pending");
  openContract(state.players[id], "renew", contractAction(id), { startSalary: pending?.demand ?? null });
}
/** Ce qui se paie à la signature : indemnité et salaire restant, ou la première moitié. */
const buyoutOf = (bid) => upfront(bid.fee + askingPrice({ players: state.players, teams: state.teams }, findPerson(bid.playerId), state.career.market).salaryLeft, bid.deal);
/** Recrue dont le club est d'accord : même pop-up, contrat proposé au joueur (offerContract). */
function openRecruitOf(bidId) {
  const bid = state.career.market?.bids?.find((b) => b.id === bidId);
  if (!bid) return;
  // Équipe amateur : le joueur de ranked pose ses conditions (objectif à atteindre pour rester), pas de salaire.
  if (bid.amateur) return openContract(findPerson(bid.playerId), "amateur", contractAction(bidId), { counterGoal: bid.demandGoal ?? null });
  openContract(findPerson(bid.playerId), "recruit", contractAction(bidId), { fee: bid.fee, buyout: buyoutOf(bid), startSalary: bid.demand ?? null });
}
/** Action d'un bouton de la pop-up de contrat : manque d'argent, sinon action du panneau puis réaffichage. */
const contractAction = (id) => async (kind, value) => {
  if (!marketAction) return;
  const short = moneyShortfall(kind, id, value);
  if (short) return showMoneyAlert(short);
  takeLastTalks();
  notice = (await marketAction(kind, id, value)) ?? "";
  renderMarket();
  // Contre-offre : la pop-up se rouvre avec son prix et les mêmes conditions, à accepter ou à négocier encore.
  const talks = takeLastTalks();
  if (talks?.status !== "countered") return;
  const extra = { startSalary: talks.demand, counter: talks.demand, terms: value };
  if (kind === "renew") openContract(state.players[id], "renew", contractAction(id), extra);
  else if (kind === "contract") {
    const bid = state.career.market?.bids?.find((b) => b.id === id);
    if (bid?.amateur) openContract(findPerson(bid.playerId), "amateur", contractAction(id), { counterGoal: talks.goal, terms: value });
    else if (bid) openContract(findPerson(bid.playerId), "recruit", contractAction(id), { ...extra, fee: bid.fee, buyout: buyoutOf(bid) });
  }
};

export function renderMarket() {
  const el = panel();
  const market = state.career?.market;
  const open = Boolean(market) && windowIsOpen();
  el.style.display = open ? "block" : "none";
  if (!open) return (el.innerHTML = "");
  const team = teamById(market.userTeamId);
  const todo = market.window !== "worlds" && (pendingOffers(market).length || pendingRenewals(market).length || market.candidates.length);
  const worldsHint = market.window === "worlds"
    ? `<p class="hint">${t("Your team is not at the Worlds: you can already deal with the teams that are not playing. A player in the last season of his contract at one of those teams leaves for free.")}</p>`
    : "";
  if (isTabbed()) return void (el.innerHTML = marketTabsHTML(market, team, todo, worldsHint));
  el.innerHTML = `<h2>${t(WINDOW_LABEL[market.window])}</h2>${debtBannerHTML(market)}${worldsHint}
    ${todo ? `<p class="hint">${t("Answer every offer, settle ending contracts and complete your roster before the next matches.")}</p>` : ""}
    ${notice ? `<p class="summary-why" role="status">${esc(tr(notice))}</p>` : ""}
    <div class="market-now">${phasesHTML(market, todo)}</div>${forecastHTML(team)}${exitRequestsHTML(market)}${renewalsHTML(market)}${offersHTML(market)}${candidatesHTML(market)}${coachesHTML(market)}${bidsHTML(market)}${targetsHTML(market)}`;
}

/** Ordinateur : un onglet à la fois. Ce qui presse (offres, contrats, effectif incomplet) porte un compteur. */
function marketTabsHTML(market, team, todo, worldsHint) {
  const offers = pendingOffers(market).length + pendingExitRequests({ players: state.players, teams: state.teams }, market.userTeamId).length;
  const deals = pendingRenewals(market).length + (market.candidates.length ? 1 : 0) + (market.bids ?? []).filter((b) => ["countered", "agreed", "pitch"].includes(b.status)).length;
  const finish = market.window === "worlds" ? "" : `<button class="btn btn--secondary" data-market="finish" data-id=""${todo ? ` disabled title="${esc(t("Answer every offer, settle ending contracts and complete your roster before the next matches."))}"` : ""}>${t("Finish my transfer window")}</button>`;
  const alerts = `${debtBannerHTML(market)}${worldsHint}${notice ? `<p class="market-notice" role="status">${esc(tr(notice))}</p>` : ""}`;
  return `<h2 class="visually-hidden">${t(WINDOW_LABEL[market.window])}</h2><div class="market-actions">${finish}</div>${alerts}${miniTabsHTML("market", [
    { key: "buy", label: t("Buy"), html: targetsHTML(market) },
    { key: "offers", label: t("Offers received"), count: offers, html: `${exitRequestsHTML(market)}${offersHTML(market)}` || `<p class="hint">${t("No offer for your players.")}</p>` },
    { key: "deals", label: t("Talks and contracts"), count: deals, html: (`${candidatesHTML(market)}${renewalsHTML(market)}${bidsHTML(market)}${coachesHTML(market)}` || `<p class="hint">${t("No talks in progress. Make an offer in the Buy tab.")}</p>`) + forecastHTML(team) },
    // Le contenu vient de #pre-contracts et #watchlist, que styles/fit.css affiche avec cet onglet.
    { key: "watch", label: t("Players you follow"), count: watchAlertCount(), html: state.career.watchlist?.length ? "<i></i>" : `<p class="hint">${t("You follow nobody yet. Open a player's sheet to follow them.")}</p>` },
  ])}`;
}

/**
 * Argent qui manque pour recruter, faire une offre ou signer (mêmes règles que sim/transfers.js), ou null.
 * money : indemnité + salaire restant au-delà du budget ; salary : le budget ne couvre plus une saison de salaire.
 */
function moneyShortfall(kind, id, value) {
  const market = state.career.market;
  const user = teamById(market.userTeamId);
  const budget = state.career.budgets?.[market.userTeamId] ?? 0;
  const world = { players: state.players, teams: state.teams };
  const salaryLeftOf = (playerId) => askingPrice(world, findPerson(playerId), market).salaryLeft;
  const bid = market.bids?.find((b) => b.id === id);
  const money = (need) => (budget < need ? { type: "money", missing: need - budget, need, budget } : null);
  if (kind === "bid") return money(upfront(Math.max(0, Math.round(value.fee)) + salaryLeftOf(id), value.deal));
  if (kind === "counter" && bid) return bid.deal ? null : money(bid.asking + salaryLeftOf(bid.playerId)); // montage : vérifié par placeBid
  if (kind === "contract" && bid) {
    const buyout = buyoutOf(bid);
    const salary = isOrg(user) ? clubShare(findPerson(bid.playerId), user, Math.max(0, Math.round(value.salary))) : 0;
    return money(buyout) ?? (budget - buyout < salary ? { type: "salary", missing: buyout + salary - budget, need: buyout + salary, budget, buyout, salary } : null);
  }
  if (kind === "hire") {
    const salary = isOrg(user) ? market.coachCandidates?.find((c) => c.id === id)?.contract.salary ?? 0 : 0;
    return budget < salary ? { type: "salary", missing: salary - budget, need: salary, budget, buyout: 0, salary } : null;
  }
  return null;
}

/**
 * Branche le panneau (délégation, une seule fois).
 * onAction(kind, id, value) est async et renvoie un message à afficher ou null.
 * onSeen : récapitulatif de fin de mercato vu, à sauvegarder.
 * value : indemnité proposée (bid), conditions du contrat (contract) ou poste (position).
 */
export function initMarket(onAction, onSeen = () => {}) {
  marketAction = onAction;
  const el = panel();
  // Lit les filtres de recherche (région, nom, type, poste, tri) et relance l'affichage.
  const applySearch = () => {
    const read = (name, fallback) => el.querySelector(`[data-search="${name}"]`)?.value ?? fallback;
    search.region = read("region", "");
    search.query = read("query", "");
    search.kind = read("kind", "player");
    search.position = read("position", search.position);
    search.sort = read("sort", search.sort);
    search.listed = read("listed", search.listed ? "1" : "") === "1";
    notice = "";
    shelf = 0;
    renderMarket();
  };
  el.addEventListener("click", async (e) => {
    const turn = e.target.closest("[data-shelf]");
    if (turn) {
      shelf += Number(turn.dataset.shelf);
      renderMarket();
      el.querySelector(`[data-shelf="${turn.dataset.shelf}"]:not(:disabled)`)?.focus();
      return;
    }
    const card = e.target.closest("[data-target]");
    if (card) {
      targetId = card.dataset.target;
      renderMarket();
      el.querySelector(`[data-target="${CSS.escape(targetId)}"]`)?.focus({ preventScroll: true });
      // Écran étroit : l'offre est au-dessus des cartes, on y remonte.
      if (matchMedia("(max-width: 68rem)").matches) el.querySelector("[data-target-card]")?.scrollIntoView({ block: "start" });
      return;
    }
    const btn = e.target.closest("button[data-market]");
    if (!btn) return;
    const kind = btn.dataset.market;
    if (kind === "search") return applySearch();
    if (kind === "renewOpen") return openRenewalOf(btn.dataset.id);
    if (kind === "contractOpen") return openRecruitOf(btn.dataset.id);
    btn.disabled = true;
    const id = btn.dataset.id;
    const field = (name) => el.querySelector(`[data-terms="${name}"][data-for="${CSS.escape(id)}"]`)?.value;
    const bench = el.querySelector(`[data-terms="bench"][data-for="${CSS.escape(id)}"]`)?.checked ?? false;
    const value =
      kind === "contract" || kind === "renew"
        ? { seasons: Number(field("seasons")), salary: Number(field("salary") ?? 0), position: field("position"), bench }
        : kind === "bid"
          ? { fee: Number(el.querySelector(`[data-fee-for="${CSS.escape(id)}"]`)?.value ?? 0), deal: currentDeal() }
          : 0;
    // Pas assez d'argent : pop-up rouge avec le montant qui manque, l'offre n'est pas envoyée.
    const short = moneyShortfall(kind, id, value);
    if (short) {
      btn.disabled = false;
      return showMoneyAlert(short);
    }
    // Jeune sur le point de quitter l'académie, sans décision : le mercato reste ouvert.
    const waits = kind === "finish" && !(await settleYoungExits());
    if (kind === "finish" && !waits) await askSurpriseOffer();
    notice = (await onAction(waits ? "youngWaiting" : kind, id, value)) ?? "";
    // Une offre envoyée ou un contrat à négocier : l'onglet des discussions montre la suite.
    if (kind === "bid" && state.career.market?.bids?.some((b) => b.playerId === id)) pickTab("market", "deals");
    renderMarket();
    // Joueur de ranked (équipe amateur) : la négociation de ses conditions s'ouvre tout de suite.
    const talks = kind === "bid" ? state.career.market?.bids?.find((b) => b.playerId === id && b.status === "agreed" && b.amateur) : null;
    if (talks) return openRecruitOf(talks.id);
    // Les autres clubs ont réagi aussitôt : le récapitulatif dit qui est parti où.
    if (kind === "finish" && !notice) {
      await showMarketRecap({ always: true });
      onSeen();
    }
  });
  el.addEventListener("input", (e) => e.target.matches?.("[data-fee-for]") && refreshBidButton());
  el.addEventListener("change", (e) => {
    // Les listes de la recherche (type, région, poste, tri) s'appliquent tout de suite.
    if (e.target.matches?.("select[data-search]")) return applySearch();
    if (e.target.matches?.("[data-deal]")) {
      const key = e.target.dataset.deal;
      deal[key] = e.target.type === "checkbox" ? e.target.checked : key === "bonus" ? Math.max(0, Number(e.target.value) || 0) : e.target.value;
      refreshBidButton();
      return;
    }
  });
  el.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.matches?.('[data-search="query"]')) el.querySelector('[data-market="search"]')?.click();
  });
}

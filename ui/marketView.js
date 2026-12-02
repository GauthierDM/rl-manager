// Panneau « Transfer window » de l'accueil : offres reçues, recrues, coach, et offres de l'utilisateur.
// Affichage seulement : les règles sont dans sim/transfers.js, les actions dans sim/career.js.
import { state, teamById } from "../core/state.js";
import { esc, formatMoney } from "../core/format.js";
import { t, tr } from "../core/i18n.js";
import { overall } from "../data/loader.js";
import { REGIONS } from "../data/constants.js";
import { POSITIONS, CONTRACT_TALKS, RELEASE } from "../data/playerRules.js";
import { pendingOffers, pendingRenewals, searchTargets, releaseCost, pitchChance, askingPrice, loanHosts, mustAcceptOffers } from "../sim/transfers.js";
import { teamDebtLevel, fireSaleFactor } from "../sim/debt.js";
import { loanedOut } from "../sim/loans.js";
import { LOANS, DEBT } from "../data/economy.js";
import { coachSalary } from "../sim/coaches.js";
import { salaryFor, isOrg } from "../data/players.js";
import { coachingOf } from "../sim/coach.js";
import { positionOf, assignedPosition, positionMalus } from "../sim/positions.js";
import { lineupIds, squadOf } from "../sim/lineup.js";
import { windowIsOpen } from "../sim/career.js";
import { teamLinkHTML } from "./teamSheet.js";
import { playerNameHTML } from "./flag.js";
import { traitOf, isHomeClub } from "../sim/personality.js";
import { showMoneyAlert } from "./moneyAlert.js";
import { openTransferBoard, transferBoardCount } from "./transferBoard.js";
import { openRetirementBoard, lastRetirementRecap, retirementCount, fateText } from "./retirementBoard.js";
import { userRetirements } from "../sim/retirements.js";
import { isListed, moraleOf, pendingExitRequests } from "../sim/morale.js";

const WINDOW_LABEL = {
  preseason: "Pre-season transfer window",
  midSeason: "Mid-season transfer window",
  worlds: "Transfer window during the Worlds",
  postWorlds: "Post-Worlds transfer window",
};
const STATUS_LABEL = {
  accepted: "Accepted", refused: "Refused", countered: "Counter-offer",
  agreed: "Club agreed", signed: "Signed", walkedAway: "Player said no", stays: "Stays with his teammates",
};

// Filtres de recherche et dernier message, gardés entre deux rendus.
const search = { region: "", query: "", kind: "player", position: "", sort: "ovr", listed: false };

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

// Cellules OVR aux 3 postes : poste préféré en gras, postes libres de son équipe surlignés.
const positionCells = (p, open) =>
  POSITIONS.list
    .map((pos) => {
      const v = Math.round(ovrAt(p, pos));
      return `<td class="num${open.includes(pos) ? " pos-open" : ""}">${pos === positionOf(p) ? `<b>${v}</b>` : `<span class="dim">${v}</span>`}</td>`;
    })
    .join("");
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

const playerLine = (p) =>
  p.role === "coach"
    ? `<b>${playerNameHTML(p)}</b> <span class="role">${t("Coach · {age} y.o. · Coaching {coaching} · Pot. {pot}", { age: p.age, coaching: Math.round(coachingOf(p)), pot: p.coachPotential ?? "-" })}</span>`
    : `<b>${playerNameHTML(p)}</b> <span class="role">${t("{age} y.o. · {pos} man · OVR {ovr} · Pot. {pot}", { age: p.age, pos: t(POSITIONS.short[positionOf(p)]), ovr: Math.round(overall(p)), pot: p.potential })} · ${traitHTML(p)}</span>${moodHTML(p)}`;
// Liste des transferts et demande de départ (sim/morale.js).
const moodHTML = (p) =>
  (isListed(p) ? `<span class="role" title="${esc(t("His club accepts to sell him: cheaper fee, more offers."))}"> · <b>${t("Transfer-listed")}</b></span>` : "") +
  (p.wantsOut ? `<span class="role" title="${esc(t("Morale {n}/100", { n: moraleOf(p) }))}"> · <b>${t("Wants to leave")}</b></span>` : "");
// Personnalité du joueur (sim/personality.js), avec son effet au survol.
const TRAIT_LABEL = { balanced: "Balanced", loyal: "Loyal to his club", money: "Money-driven", trophies: "Trophy hunter" };
const TRAIT_HELP = {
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
const positionSelect = (attr, id, selected) =>
  `<select ${attr}="${esc(id)}" aria-label="${t("Position")}" style="width:auto">${POSITIONS.list.map((pos) => `<option value="${pos}"${pos === selected ? " selected" : ""}>${t(POSITIONS.label[pos])}</option>`).join("")}</select>`;
const table = (head, rows) => `<div class="scroll"><table class="sheet"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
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
          ? `${button("accept", o.id, t("Accept"), "btn--primary")} ${forced ? `<span class="role">${t("In debt: cannot refuse")}</span>` : button("refuse", o.id, t("Refuse"))}`
          : `<span class="role">${t(STATUS_LABEL[o.status])}</span>`;
      return `<tr><td>${o.status === "accepted" ? `<b>${playerNameHTML(p)}</b>` : playerLine(p)}</td><td>${teamLinkHTML(o.toTeamId)}</td>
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
    .map((c) => `<tr><td><b>${playerNameHTML(c)}</b> <span class="role">${t("{age} y.o.", { age: c.age })}${state.career.retired?.[c.id] ? ` · ${t("former pro")}` : ""}</span></td><td class="num">${Math.round(coachingOf(c))}</td>
      <td class="num">${c.coachPotential ?? "-"}</td><td class="num">${c.contract.salary}</td><td>${button("hire", c.id, t("Hire"))}</td></tr>`)
    .join("");
  return `<h3>${t("Your team has no coach")}</h3><p class="hint">${t("A coach adds to your team strength in every match, more in Majors and at Worlds. Coaching grows with age up to the coach's potential. You can also poach the coach of another org below.")}</p>` +
    table(`<th>${t("Coach")}</th><th class="num">${t("Coaching")}</th><th class="num">${t("Potential")}</th><th class="num">${t("Salary ($K)")}</th><th></th>`, rows);
}

// Mercato en 3 phases : rappel du déroulé et bouton pour clore sa phase (les IA réagissent ensuite).
function phasesHTML(market, todo) {
  if (market.window === "worlds") return "";
  return `<div class="callout"><p class="hint">${t("Phase 2 of 3: the AI teams have made their first moves, it is your turn. When you finish, the teams that lost a player react (phase 3) and the window closes.")}</p>
    <button class="btn btn--primary" data-market="finish" data-id=""${todo ? " disabled" : ""}>${t("Finish my transfer window")}</button></div>`;
}

// Demandes de départ de ses joueurs : accepter le met sur la liste des transferts, refuser le garde (malus, pas de prolongation).
function exitRequestsHTML(market) {
  const world = { players: state.players, teams: state.teams };
  const pending = pendingExitRequests(world, market.userTeamId);
  if (!pending.length) return "";
  const rows = pending
    .map((p) => `<tr><td>${playerLine(p)}<br><span class="role">${t("Morale {n}/100", { n: moraleOf(p) })}</span></td>
      <td><span class="actions">${button("exitAccept", p.id, t("Accept (transfer-list him)"), "btn--primary")} ${button("exitRefuse", p.id, t("Refuse"))}</span></td></tr>`)
    .join("");
  return `<h3>${t("Players asking to leave")}</h3>
    <p class="hint">${t("Bench time, a team below his level, a missed season goal or a low salary hurt morale. Accept: he goes on the transfer list. Refuse: he stays but drags the team down ({malus} team rating) and will not extend his contract.", { malus: 0.5 })}</p>` +
    table(`<th>${t("Player")}</th><th></th>`, rows);
}

// Prêt d'un joueur de la réserve : clubs qui l'accepteraient, puis bouton « Prêter ».
function loanCell(p, market) {
  const world = { players: state.players, teams: state.teams, prospects: [], retired: {}, coachPool: [] };
  const hosts = loanHosts(world, market, p, state.career.budgets ?? {});
  if (!hosts.length) return `<span class="dim">${t("No club wants him on loan")}</span>`;
  const options = hosts.slice(0, 12).map((h) => `<option value="${esc(h.id)}">${esc(h.name)} (${h.region})</option>`).join("");
  return `<span class="actions"><select data-loan-host-for="${esc(p.id)}" aria-label="${t("Loan {name} to", { name: esc(p.name) })}" style="width:auto">${options}</select>
    ${button("loan", p.id, t("Loan"))}</span>`;
}

// Ses propres joueurs : rôle dans l'effectif, poste tenu, liste des transferts, prêt (réserve) et libération (coût affiché).
function releaseHTML(team, market) {
  const cost = (p) => releaseCost(p, market.window);
  const costText = (c) => (c.total ? formatMoney(c.total) : t("free"));
  const squad = squadOf(team, state.players);
  const roleOf = (id) => (squad.starters.includes(id) ? "Starter" : squad.bench.includes(id) ? "Bench" : "Reserve");
  const rows = team.playerIds
    .map((id) => state.players[id])
    .map((p) => `<tr><td>${playerLine(p)}</td><td>${t(roleOf(p.id))}</td><td>${positionSelect("data-position-for", p.id, assignedPosition(p))}</td>
      <td class="num">${p.contract.salary}</td><td class="num">${p.contract.seasonsLeft}</td>
      <td><span class="actions">${button("list", p.id, t(isListed(p) ? "Remove from transfer list" : "Transfer-list"))}
      ${squad.reserve.includes(p.id) && p.contract.seasonsLeft > 0 ? loanCell(p, market) : ""}
      ${button("release", p.id, t("Release ({cost})", { cost: costText(cost(p)) }), "btn--danger")}</span></td></tr>`)
    .join("");
  const away = loanedOut(state.players, team.id)
    .map((p) => `<tr class="dim"><td>${playerLine(p)}</td><td colspan="2">${t("On loan at {team}", { team: esc(teamById(p.loan.toTeamId)?.name ?? "") })}</td>
      <td class="num">${Math.round(p.contract.salary * LOANS.ownerShare)}</td><td class="num">${p.contract.seasonsLeft}</td><td class="dim">${t("Back at the end of the season")}</td></tr>`)
    .join("");
  const coach = team.coachId ? state.players[team.coachId] : null;
  const coachRow = coach
    ? `<tr><td>${playerLine(coach)}</td><td class="dim">${t("Coach")}</td><td></td><td class="num">${coach.contract.salary}</td><td class="num">${coach.contract.seasonsLeft}</td>
      <td>${button("releaseCoach", coach.id, t("Release ({cost})", { cost: costText(cost(coach)) }), "btn--danger")}</td></tr>`
    : "";
  return `<details><summary>${t("Your squad: roles, positions, loans, transfer list and releases")}</summary>
    <p class="hint">${t("A transfer-listed player costs {pct} % less and gets more offers from the AI teams.", { pct: 20 })}
    ${t("No limit on contracts: 3 starters and 1 bench player play, the others are in the reserve. Only the 3 starters, the bench player and the coach get titles and cash prizes. Choose roles in the Roster tab.")}
    ${t("A reserve player can be loaned until the end of the season to a club he makes stronger (one loan per club): your club pays {owner} % of his salary, the host {host} %. He gets no titles or cash prizes there.", { owner: Math.round(100 * LOANS.ownerShare), host: Math.round(100 * LOANS.hostShare) })}</p>
    <p class="hint">${t("Cover the 3 positions with your starters: each missing one costs {missing} team rating. A player out of his preferred position plays {min} to {max} OVR lower, depending on how well his stats fit the new position.", { missing: POSITIONS.missingMalus, ...POSITIONS.outOfPosition })}
    ${t("Releasing costs the salary left this season plus {share} % of the following seasons; a contract ending this season is released for its salary only at mid-season or during the Worlds.", { share: Math.round(100 * RELEASE.severanceShare) })}</p>
    ${table(`<th>${t("Player")}</th><th>${t("Role")}</th><th>${t("Position")}</th><th class="num">${t("Salary ($K)")}</th><th class="num">${t("Seasons left")}</th><th></th>`, rows + away + coachRow)}</details>`;
}

// Fins de contrat de ses joueurs : prolonger (durée, salaire, poste) ou laisser partir.
function renewalsHTML(market) {
  const pending = pendingRenewals(market);
  if (!pending.length) return "";
  const rows = pending
    .map((r) => {
      const p = state.players[r.playerId];
      const level = p.role === "coach" ? coachSalary(coachingOf(p)) : salaryFor(overall(p), p.region);
      const seasons = CONTRACT_TALKS.seasons.map((n) => `<option value="${n}"${n === 2 ? " selected" : ""}>${t(n > 1 ? "{n} seasons" : "{n} season", { n })}</option>`).join("");
      const asks = r.demand ? t("Asks {amount}K/season", { amount: r.demand }) : t("Usual salary at his level: {amount}K", { amount: level });
      return `<tr><td>${playerLine(p)}<br><span class="role">${t("Current salary {amount}K", { amount: p.contract.salary })} · ${asks}</span></td>
        <td><span class="actions">
          <select data-terms="seasons" data-for="${esc(p.id)}" aria-label="${t("Contract length")}" style="width:auto">${seasons}</select>
          <input type="number" min="0" step="5" value="${r.demand ?? level}" data-terms="salary" data-for="${esc(p.id)}" aria-label="${t("Salary per season ($K)")}" style="width:6rem">
          ${p.role === "coach" ? "" : positionSelect('data-terms="position" data-for', p.id, assignedPosition(p))}
          ${p.role === "coach" ? "" : benchCheckbox(p.id, p.contract.benchClause)}
          ${button("renew", p.id, t("Extend"), "btn--primary")} ${button("letGo", p.id, t("Let him go"))}
        </span></td></tr>`;
    })
    .join("");
  const debtHint = teamDebtLevel(state.career.budgets, market.userTeamId) !== "none" && isOrg(teamById(market.userTeamId))
    ? `<p class="hint release-warning">${t("Your club is in debt: the board only extends players aged {age} or under, and never the coach.", { age: DEBT.youthAge })}</p>`
    : "";
  return `<h3>${t("Contracts ending: extend or let go")}</h3>
    <p class="hint">${t("These contracts have ended. Offer a new one (he answers like a recruit: signs, names his price, or leaves if he feels undervalued), or let him go for free.")}</p>${debtHint}` +
    table(`<th>${t("Player")}</th><th></th>`, rows);
}

// Contrat à proposer une fois le club d'accord : durée, salaire annuel, poste (joueurs).
function contractForm(b, p) {
  const seasons = CONTRACT_TALKS.seasons.map((n) => `<option value="${n}"${n === 2 ? " selected" : ""}>${t(n > 1 ? "{n} seasons" : "{n} season", { n })}</option>`).join("");
  // Repère : salaire habituel à son niveau (sa demande réelle dépend du poste, de la durée et de ton équipe).
  const level = p.role === "coach" ? coachSalary(coachingOf(p)) : salaryFor(overall(p), p.region);
  const asks = `<span class="role">${b.demand ? t("Asks {amount}K/season", { amount: b.demand }) : t("Usual salary at his level: {amount}K", { amount: level })}</span> `;
  return `${asks}<span class="actions">
    <select data-terms="seasons" data-for="${esc(b.id)}" aria-label="${t("Contract length")}" style="width:auto">${seasons}</select>
    <input type="number" min="0" step="5" value="${b.demand ?? level}" data-terms="salary" data-for="${esc(b.id)}" aria-label="${t("Salary per season ($K)")}" style="width:6rem">
    ${b.kind === "coach" ? "" : positionSelect('data-terms="position" data-for', b.id, positionOf(p))}
    ${b.kind === "coach" ? "" : benchCheckbox(b.id)}
    ${button("contract", b.id, t("Offer contract"), "btn--primary")}</span>`;
}

// Clause Remplaçant : il ne joue que si un titulaire est blessé, pour un salaire réduit.
function benchCheckbox(id, checked = false) {
  const pct = Math.round(100 * (1 - CONTRACT_TALKS.benchFactor));
  return `<label class="bench-clause" title="${t("He only plays when a starter is injured and asks {pct} % less. A player who would start in your team refuses it.", { pct })}">
    <input type="checkbox" data-terms="bench" data-for="${esc(id)}"${checked ? " checked" : ""}> ${t("Bench clause (−{pct} %)", { pct })}</label>`;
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
        : b.status === "agreed" ? contractForm(b, p)
        : `<span class="role">${t(STATUS_LABEL[b.status] ?? b.status)}</span>`;
      return `<tr><td>${b.status === "signed" ? `<b>${playerNameHTML(p)}</b>` : playerLine(p)}</td><td>${b.fromTeamId ? teamLinkHTML(b.fromTeamId, { fallback: t("Free") }) : esc(t("Free"))}</td><td class="num">${b.fee}</td><td class="num">${b.asking}</td><td>${action}</td></tr>`;
    })
    .join("");
  return `<h3>${t("Your offers")}</h3>
    <p class="hint">${t("Once the club agrees, offer a contract: length, salary per season and position. Close to what he wants, he names his price; far below, he ends the talks. He asks more to play out of his position or to join a clearly weaker team; a veteran wants a long deal, a young talent a short one.")}</p>` +
    table(`<th>${t("Target")}</th><th>${t("Club")}</th><th class="num">${t("Your fee ($K)")}</th><th class="num">${t("Asking ($K)")}</th><th></th>`, rows);
}

function targetsHTML(market) {
  const regionOptions = [`<option value="">${t("All regions")}</option>`, ...REGIONS.map((r) => `<option value="${r}"${r === search.region ? " selected" : ""}>${r}</option>`)].join("");
  const kindOptions = [["player", "Players"], ["coach", "Coaches"]].map(([v, l]) => `<option value="${v}"${v === search.kind ? " selected" : ""}>${t(l)}</option>`).join("");
  const coaches = search.kind === "coach";
  const positionOptions = [`<option value="">${t("All positions")}</option>`, ...POSITIONS.list.map((pos) => `<option value="${pos}"${pos === search.position ? " selected" : ""}>${t(POSITIONS.label[pos])}</option>`)].join("");
  const sortOptions = Object.entries(SORTS).map(([v, [l]]) => `<option value="${v}"${v === search.sort ? " selected" : ""}>${t(l)}</option>`).join("");
  const open = openPositions(teamById(market.userTeamId));
  const openHint = coaches ? "" : `<p class="hint">${open.length
    ? t("Positions your starters leave open: {list}. The highlighted columns show the OVR each player would have there: preferred position in bold, elsewhere {min} to {max} OVR lower depending on his stats.", { list: open.map((pos) => t(POSITIONS.label[pos])).join(", "), ...POSITIONS.outOfPosition })
    : t("Your starters cover the 3 positions. The columns show the OVR each player would have at each position: preferred position in bold, elsewhere {min} to {max} OVR lower depending on his stats.", POSITIONS.outOfPosition)}</p>`;
  const world = { players: state.players, teams: state.teams, prospects: state.career.prospects ?? [], retired: {}, coachPool: state.career.coachPool ?? [] };
  const found = searchTargets(world, market, search);
  if (!coaches) found.sort(SORTS[search.sort]?.[1] ?? SORTS.ovr[1]);
  const rows = found
    .map(({ player: p, team, price }) => {
      const club = team ? `${teamLinkHTML(team)}${team.org === false ? ` <span class="role">${t("(no org)")}</span>` : ""}` : `<span class="role">${t("Free")}</span>`;
      return `<tr><td>${playerLine(p)}</td>${coaches ? "" : positionCells(p, open)}<td>${club}</td><td class="num">${price.fee}</td><td class="num">${price.salaryLeft}</td>
        <td><input type="number" min="0" step="5" value="${price.fee}" data-fee-for="${esc(p.id)}" aria-label="${t("Your fee for {name}", { name: esc(p.name) })}" style="width:6.5rem"></td>
        <td>${button("bid", p.id, t(price.total ? "Make offer" : "Talk (free)"), "btn--primary")}</td></tr>`;
    })
    .join("");
  return `<h3>${t("Buy a player or a coach")}</h3>
    <p class="hint">${t("The club accepts at its asking price, makes a counter-offer from 75 %, and stops talking below. The buyout also covers the salary left on the contract. Players without an org, free agents and free coaches (often former pros) cost nothing.")}</p>
    <div class="actions" style="margin-bottom:var(--space-sm)">
      <select data-search="kind" aria-label="${t("Players or coaches")}" style="width:auto">${kindOptions}</select>
      <select data-search="region" aria-label="${t("Region")}" style="width:auto">${regionOptions}</select>
      ${coaches ? "" : `<select data-search="position" aria-label="${t("Preferred position")}" style="width:auto">${positionOptions}</select>
      <select data-search="sort" aria-label="${t("Sort by")}" style="width:auto">${sortOptions}</select>`}
      ${coaches ? "" : `<select data-search="listed" aria-label="${t("Transfer list")}" style="width:auto"><option value="">${t("All players")}</option><option value="1"${search.listed ? " selected" : ""}>${t("Transfer-listed only")}</option></select>`}
      <input type="search" data-search="query" value="${esc(search.query)}" placeholder="${t("Name or team")}" style="width:auto">
      ${button("search", "", t("Search"))}
    </div>${openHint}` +
    table(`<th>${t(coaches ? "Coach" : "Player")}</th>${coaches ? "" : POSITIONS.list.map((pos) => `<th class="num${open.includes(pos) ? " pos-open" : ""}" title="${t(POSITIONS.label[pos])}">${t(POSITIONS.short[pos])}</th>`).join("")}<th>${t("Club")}</th><th class="num">${t("Asking fee ($K)")}</th><th class="num">${t("Salary left ($K)")}</th><th>${t("Your fee ($K)")}</th><th></th>`, rows || `<tr><td colspan="${coaches ? 6 : 9}" class="dim">${t("Nothing found.")}</td></tr>`);
}

// Retraites de la dernière intersaison : celles du club de l'utilisateur en clair, et un bouton qui ouvre
// le récap de toutes les retraites (ui/retirementBoard.js).
function retiredHTML(market) {
  if (market.window !== "postWorlds") return "";
  const recap = lastRetirementRecap();
  if (!recap || !retirementCount()) return "";
  const mine = userRetirements(recap);
  const own = mine.length
    ? `<p class="summary-why">${t("Retired this off-season:")} ${mine.map((r) => `<b>${esc(r.name)}</b> (${r.age}, ${esc(fateText(r))})`).join(", ")}.</p>`
    : "";
  const summary = t("{players} players and {coaches} coaches retired this off-season.", { players: recap.players.length, coaches: recap.coaches.length });
  return `${own}<div class="callout tb-callout"><p class="hint">${summary}</p>${button("retirements", "", t("Retirements"), "btn--secondary")}</div>`;
}

// Transferts des équipes IA : un résumé et un bouton qui ouvre la pop-up « Qui va où ? » (ui/transferBoard.js).
function aiTransfersHTML(market) {
  const moves = market.aiTransfers ?? [];
  const count = transferBoardCount();
  if (!count) return "";
  const abroad = moves.filter((m) => m.international).length;
  const summary = moves.length
    ? t("{total} moves between the other teams this window, {abroad} international.", { total: moves.length, abroad })
    : t("No other team moved this window.");
  return `<div class="callout tb-callout"><p class="hint">${summary}</p>${button("board", "", t("Who goes where?"), "btn--secondary")}</div>`;
}

// Textes des événements financiers (sim/clubEvents.js) ; *User : la version pour le club de l'utilisateur.
export const CLUB_EVENT_TEXT = { // aussi utilisé par ui/clubEventModal.js
  sponsor: "{team} signs a new sponsorship deal (+{pct} % revenue).",
  megaSponsor: "A huge sponsor signs with {team}: it keeps its best player, hires a coach and buys two much stronger players.",
  megaSponsorUser: "A huge sponsor signs with {team}: your revenue is multiplied by 4 and you get a big transfer budget.",
  leagueSlot: "{team} buys a {league} slot in {game}: the Rocket League budget loses ${loss}K and revenue drops for {seasons} seasons.",
  otherGameTransfer: "{team} pays a big transfer in {game}: the Rocket League budget loses ${loss}K.",
  bootcampCancelled: "{team} cancels its bootcamp to save money: the team will play a bit worse next season.",
  salaryDelays: "{team} pays its players late: they will play a bit worse next season.",
  bankruptcy: "{team} goes bankrupt: it keeps one veteran on a reduced salary and starts again with young players.",
  bankruptcyUser: "Bankruptcy: your transfer and salary money is gone and your revenue drops to an underdog's.",
  pause: "{org} takes a year off: the org pulls out and its players play on without it as {orgless}. It plans to come back.",
  withdrawal: "{org} leaves Rocket League for a year: its players play on without an org as {orgless}. It plans to come back.",
  comeback: "{team} is back after a year off, with a smaller budget.",
  comebackRoster: "{team} is back after a year off, with a smaller budget, and buys the roster of {roster}.",
  newOrgYouth: "{name} returns to Rocket League with a youth project: it signs the young roster of {roster} ({region}).",
  newOrgOpportunist: "{name} joins Rocket League and signs {roster}, a roster without an org ({region}).",
  newOrgGiant: "{name} lands in {region} with a huge investment (${cash}K): it takes over {roster} and will rebuild with top players.",
  // Drames (section 7) : décès du dirigeant (cause dans la clé), retour de l'org, décès, maladie longue (career.dramas).
  ceoDeath_car: "{org}'s CEO died in a car accident. The new management pulls the org out of esports: the players carry on without an org as {orgless}.",
  ceoDeath_heart: "{org}'s CEO died of a heart attack. The new management pulls the org out of esports: the players carry on without an org as {orgless}.",
  ceoDeathUser_car: "Your CEO died in a car accident. The new management pulls the org out of esports: all your money is gone, the academy closes and you carry on as the manager of an orgless team. Win a Major or the Worlds and the org will come back, with you as CEO.",
  ceoDeathUser_heart: "Your CEO died of a heart attack. The new management pulls the org out of esports: all your money is gone, the academy closes and you carry on as the manager of an orgless team. Win a Major or the Worlds and the org will come back, with you as CEO.",
  ceoReturn: "After a big title without an org, {team}'s org returns to Rocket League with a small budget.",
  ceoReturnUser: "Your orgless team won a big title: the org returns to Rocket League and names you CEO again. Salaries and revenue are back, with an underdog's budget.",
  deathPlayer: "In memoriam: {name}, former pro (last club: {club}), has died at the age of {age}.",
  deathPlayerUser: "In memoriam: {name}, who played for your club, has died at the age of {age}.",
  deathCoach: "In memoriam: coach {name} has died at the age of {age}.",
  deathCoachUser: "In memoriam: {name}, a former coach of your club, has died at the age of {age}.",
  deathActiveCoach: "{team}'s coach {name} has died at the age of {age}. The team must find a new coach.",
  deathActiveCoachUser: "Your coach {name} has died at the age of {age}. Hire a new coach in the transfer window.",
  illness: "{name} has a long illness and will miss about {events} events.",
  illnessReturn: "{name} is back after a long illness, but has lost {loss} OVR.",
};

/**
 * Clé du texte d'un événement : variante « User » pour le club de l'utilisateur, variante « _cause » (décès du dirigeant),
 * sinon le texte général.
 */
export function clubEventKey(/** @type {{ kind: string, params?: Record<string, string | number> }} */ e) {
  const user = e.params?.user ? "User" : "";
  const cause = e.params?.cause ? `_${e.params.cause}` : "";
  return [`${e.kind}${user}${cause}`, `${e.kind}${cause}`, `${e.kind}${user}`, e.kind].find((k) => k in CLUB_EVENT_TEXT) ?? e.kind;
}

/** Arrivées de nouvelles structures : mises en avant dans les nouvelles des clubs. */
const isArrival = (e) => e.kind.startsWith("newOrg");

/**
 * Paramètres du texte d'un événement : team, nom actuel de l'équipe, puis ceux de l'événement. Un retrait d'org affiche
 * l'ancien nom (org) et le nom généré (orgless) ; les décès de dirigeant des anciennes sauvegardes n'ont ni l'un ni l'autre,
 * on les retrouve dans career.withdrawnOrgs.
 * @param {{ kind: string, teamId: string, params?: Record<string, string | number> }} e
 * @returns {Record<string, string | number>}
 */
export function clubEventParams(e) {
  const team = teamById(e.teamId)?.name ?? e.teamId;
  const params = { team, ...e.params };
  if (e.kind === "ceoDeath") {
    params.org ??= state.career?.withdrawnOrgs?.[e.teamId]?.name ?? team;
    params.orgless ??= team;
  }
  return params;
}

const clubEventText = (e) => t(CLUB_EVENT_TEXT[clubEventKey(e)] ?? "", clubEventParams(e));

// Événements financiers des clubs de l'intersaison, ceux de l'utilisateur en premier.
function clubNewsHTML(market) {
  if (market.window !== "postWorlds") return "";
  const events = state.career.history?.at(-1)?.clubEvents ?? [];
  if (!events.length) return "";
  const mine = events.filter((e) => e.teamId === market.userTeamId);
  const arrivals = events.filter(isArrival);
  const others = events.filter((e) => e.teamId !== market.userTeamId && !isArrival(e));
  return `${arrivals.map((e) => `<p class="summary-why new-org" role="status"><b>${t("New org on the scene")}</b> · ${esc(clubEventText(e))}</p>`).join("")}
    ${mine.map((e) => `<p class="summary-why" role="status">${esc(clubEventText(e))}</p>`).join("")}
    ${others.length ? `<details><summary>${t("Club news this off-season ({n})", { n: others.length })}</summary><ul>${others.map((e) => `<li>${esc(clubEventText(e))}</li>`).join("")}</ul></details>` : ""}`;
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
  const row = input?.closest("tr");
  if (!row) return;
  row.scrollIntoView({ block: "center" });
  row.classList.add("row-flash");
  input.focus({ preventScroll: true });
}

/** Recherche ciblée sur une personne (pseudo exact, toutes régions), puis sa ligne d'offre mise en vue. */
export function focusMarketOn(person) {
  Object.assign(search, { kind: person.role === "coach" ? "coach" : "player", query: person.name ?? "", region: "", position: "" });
  notice = "";
  renderMarket();
  focusRow(`[data-fee-for="${CSS.escape(person.id)}"]`);
}

/** Met en vue la prolongation de contrat d'un joueur de l'utilisateur. */
export const focusRenewal = (id) => focusRow(`[data-terms="salary"][data-for="${CSS.escape(id)}"]`);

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
  el.innerHTML = `<h2>${t(WINDOW_LABEL[market.window])}</h2>${debtBannerHTML(market)}${worldsHint}
    ${todo ? `<p class="hint">${t("Answer every offer, settle ending contracts and complete your roster before the next matches.")}</p>` : ""}
    ${notice ? `<p class="summary-why" role="status">${esc(tr(notice))}</p>` : ""}
    ${phasesHTML(market, todo)}
    ${retiredHTML(market)}${clubNewsHTML(market)}${aiTransfersHTML(market)}${exitRequestsHTML(market)}${renewalsHTML(market)}${offersHTML(market)}${candidatesHTML(market)}${coachesHTML(market)}${bidsHTML(market)}${targetsHTML(market)}${releaseHTML(team, market)}`;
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
  if (kind === "bid") return money(Math.max(0, Math.round(value)) + salaryLeftOf(id));
  if (kind === "counter" && bid) return money(bid.asking + salaryLeftOf(bid.playerId));
  if (kind === "contract" && bid) {
    const buyout = bid.fee + salaryLeftOf(bid.playerId);
    const salary = isOrg(user) ? Math.max(0, Math.round(value.salary)) : 0;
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
 * value : indemnité proposée (bid), conditions du contrat (contract) ou poste (position).
 */
export function initMarket(onAction) {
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
    renderMarket();
  };
  el.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-market]");
    if (!btn) return;
    const kind = btn.dataset.market;
    if (kind === "search") return applySearch();
    if (kind === "board") return openTransferBoard();
    if (kind === "retirements") return openRetirementBoard();
    btn.disabled = true;
    const id = btn.dataset.id;
    const field = (name) => el.querySelector(`[data-terms="${name}"][data-for="${CSS.escape(id)}"]`)?.value;
    const bench = el.querySelector(`[data-terms="bench"][data-for="${CSS.escape(id)}"]`)?.checked ?? false;
    const value =
      kind === "contract" || kind === "renew"
        ? { seasons: Number(field("seasons")), salary: Number(field("salary") ?? 0), position: field("position"), bench }
        : kind === "loan"
          ? el.querySelector(`[data-loan-host-for="${CSS.escape(id)}"]`)?.value ?? ""
          : Number(el.querySelector(`[data-fee-for="${CSS.escape(id)}"]`)?.value ?? 0);
    // Pas assez d'argent : pop-up rouge avec le montant qui manque, l'offre n'est pas envoyée.
    const short = moneyShortfall(kind, id, value);
    if (short) {
      btn.disabled = false;
      return showMoneyAlert(short);
    }
    notice = (await onAction(kind, id, value)) ?? "";
    renderMarket();
    // Phase 3 jouée : la pop-up « Qui va où ? » montre les réactions des IA.
    if (kind === "finish" && !notice) openTransferBoard();
  });
  // Changement de poste d'un joueur de l'utilisateur.
  el.addEventListener("change", async (e) => {
    // Les listes de la recherche (type, région, poste, tri) s'appliquent tout de suite.
    if (e.target.matches?.("select[data-search]")) return applySearch();
    const select = e.target.closest?.("select[data-position-for]");
    if (!select) return;
    notice = (await onAction("position", select.dataset.positionFor, select.value)) ?? "";
    renderMarket();
  });
  el.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.matches?.('[data-search="query"]')) el.querySelector('[data-market="search"]')?.click();
  });
}

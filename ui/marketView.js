// Panneau « Transfer window » de l'accueil : offres reçues, recrues, coach, et offres de l'utilisateur.
// Affichage seulement : les règles sont dans sim/transfers.js, les actions dans sim/career.js.
import { state, teamById } from "../core/state.js";
import { esc, formatMoney } from "../core/format.js";
import { t, tr } from "../core/i18n.js";
import { overall } from "../data/loader.js";
import { REGIONS } from "../data/constants.js";
import { POSITIONS, CONTRACT_TALKS, RELEASE } from "../data/playerRules.js";
import { pendingOffers, pendingRenewals, searchTargets, releaseCost, pitchChance } from "../sim/transfers.js";
import { coachSalary } from "../sim/coaches.js";
import { salaryFor } from "../data/players.js";
import { coachingOf } from "../sim/coach.js";
import { positionOf, assignedPosition, positionMalus } from "../sim/positions.js";
import { lineupIds } from "../sim/lineup.js";
import { windowIsOpen } from "../sim/career.js";
import { teamLinkHTML } from "./teamSheet.js";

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
const search = { region: "", query: "", kind: "player", position: "", sort: "ovr" };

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
    ? `<b>${esc(p.name)}</b> <span class="role">${t("Coach · {age} y.o. · Coaching {coaching} · Pot. {pot}", { age: p.age, coaching: Math.round(coachingOf(p)), pot: p.coachPotential ?? "-" })}</span>`
    : `<b>${esc(p.name)}</b> <span class="role">${t("{age} y.o. · {pos} man · OVR {ovr} · Pot. {pot}", { age: p.age, pos: t(POSITIONS.short[positionOf(p)]), ovr: Math.round(overall(p)), pot: p.potential })}</span>`;
const findPerson = (id) =>
  state.players[id] ?? state.career.prospects?.find((x) => x.id === id) ?? state.career.coachPool?.find((x) => x.id === id) ?? { name: id, stats: {} };
const positionSelect = (attr, id, selected) =>
  `<select ${attr}="${esc(id)}" aria-label="${t("Position")}" style="width:auto">${POSITIONS.list.map((pos) => `<option value="${pos}"${pos === selected ? " selected" : ""}>${t(POSITIONS.label[pos])}</option>`).join("")}</select>`;
const table = (head, rows) => `<div class="scroll"><table class="sheet"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
const button = (action, id, label, cls = "btn--secondary") =>
  `<button class="btn ${cls}" data-market="${action}" data-id="${esc(id)}">${label}</button>`;

function offersHTML(market) {
  if (!market.offers.length) return "";
  const rows = market.offers
    .map((o) => {
      const p = state.players[o.playerId] ?? { name: o.playerId, age: "-", potential: "-", stats: {} };
      const actions =
        o.status === "pending"
          ? `${button("accept", o.id, t("Accept"), "btn--primary")} ${button("refuse", o.id, t("Refuse"))}`
          : `<span class="role">${t(STATUS_LABEL[o.status])}</span>`;
      return `<tr><td>${o.status === "accepted" ? `<b>${esc(p.name)}</b>` : playerLine(p)}</td><td>${teamLinkHTML(o.toTeamId)}</td>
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
    .map((c) => `<tr><td><b>${esc(c.name)}</b> <span class="role">${t("{age} y.o.", { age: c.age })}${state.career.retired?.[c.id] ? ` · ${t("former pro")}` : ""}</span></td><td class="num">${Math.round(coachingOf(c))}</td>
      <td class="num">${c.coachPotential ?? "-"}</td><td class="num">${c.contract.salary}</td><td>${button("hire", c.id, t("Hire"))}</td></tr>`)
    .join("");
  return `<h3>${t("Your team has no coach")}</h3><p class="hint">${t("A coach adds to your team strength in every match, more in Majors and at Worlds. Coaching grows with age up to the coach's potential. You can also poach the coach of another org below.")}</p>` +
    table(`<th>${t("Coach")}</th><th class="num">${t("Coaching")}</th><th class="num">${t("Potential")}</th><th class="num">${t("Salary ($K)")}</th><th></th>`, rows);
}

// Ses propres joueurs : poste tenu dans l'équipe, et libération (coût affiché).
function releaseHTML(team, market) {
  const cost = (p) => releaseCost(p, market.window);
  const costText = (c) => (c.total ? formatMoney(c.total) : t("free"));
  const rows = team.playerIds
    .map((id) => state.players[id])
    .map((p) => `<tr><td>${playerLine(p)}</td><td>${positionSelect("data-position-for", p.id, assignedPosition(p))}</td>
      <td class="num">${p.contract.salary}</td><td class="num">${p.contract.seasonsLeft}</td>
      <td>${button("release", p.id, t("Release ({cost})", { cost: costText(cost(p)) }), "btn--danger")}</td></tr>`)
    .join("");
  const coach = team.coachId ? state.players[team.coachId] : null;
  const coachRow = coach
    ? `<tr><td>${playerLine(coach)}</td><td class="dim">${t("Coach")}</td><td class="num">${coach.contract.salary}</td><td class="num">${coach.contract.seasonsLeft}</td>
      <td>${button("releaseCoach", coach.id, t("Release ({cost})", { cost: costText(cost(coach)) }), "btn--danger")}</td></tr>`
    : "";
  return `<details><summary>${t("Your squad: positions and releases")}</summary>
    <p class="hint">${t("Cover the 3 positions with your starters: each missing one costs {missing} team rating. A player out of his preferred position plays {min} to {max} OVR lower, depending on how well his stats fit the new position.", { missing: POSITIONS.missingMalus, ...POSITIONS.outOfPosition })}
    ${t("Releasing costs the salary left this season plus {share} % of the following seasons; a contract ending this season is released for its salary only at mid-season or during the Worlds.", { share: Math.round(100 * RELEASE.severanceShare) })}</p>
    ${table(`<th>${t("Player")}</th><th>${t("Position")}</th><th class="num">${t("Salary ($K)")}</th><th class="num">${t("Seasons left")}</th><th></th>`, rows + coachRow)}</details>`;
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
          ${button("renew", p.id, t("Extend"), "btn--primary")} ${button("letGo", p.id, t("Let him go"))}
        </span></td></tr>`;
    })
    .join("");
  return `<h3>${t("Contracts ending: extend or let go")}</h3>
    <p class="hint">${t("These contracts have ended. Offer a new one (he answers like a recruit: signs, names his price, or leaves if he feels undervalued), or let him go for free.")}</p>` +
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
    ${button("contract", b.id, t("Offer contract"), "btn--primary")}</span>`;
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
      return `<tr><td>${b.status === "signed" ? `<b>${esc(p.name)}</b>` : playerLine(p)}</td><td>${b.fromTeamId ? teamLinkHTML(b.fromTeamId, { fallback: t("Free") }) : esc(t("Free"))}</td><td class="num">${b.fee}</td><td class="num">${b.asking}</td><td>${action}</td></tr>`;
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
      <input type="search" data-search="query" value="${esc(search.query)}" placeholder="${t("Name or team")}" style="width:auto">
      ${button("search", "", t("Search"))}
    </div>${openHint}` +
    table(`<th>${t(coaches ? "Coach" : "Player")}</th>${coaches ? "" : POSITIONS.list.map((pos) => `<th class="num${open.includes(pos) ? " pos-open" : ""}" title="${t(POSITIONS.label[pos])}">${t(POSITIONS.short[pos])}</th>`).join("")}<th>${t("Club")}</th><th class="num">${t("Asking fee ($K)")}</th><th class="num">${t("Salary left ($K)")}</th><th>${t("Your fee ($K)")}</th><th></th>`, rows || `<tr><td colspan="${coaches ? 6 : 9}" class="dim">${t("Nothing found.")}</td></tr>`);
}

// Départs à la retraite de l'équipe de l'utilisateur pendant la dernière intersaison.
function retiredHTML(market) {
  if (market.window !== "postWorlds") return "";
  const last = state.career.history?.at(-1);
  const gone = (last?.offseason?.retired ?? []).filter((id) => state.career.retired?.[id]?.teamName === teamById(market.userTeamId)?.name);
  if (!gone.length) return "";
  return `<p class="summary-why">${t("Retired this off-season:")} ${gone.map((id) => `<b>${esc(state.career.retired[id].name)}</b> (${state.career.retired[id].age})`).join(", ")}.</p>`;
}

// Raisons des mouvements des équipes IA (sim/recruiting.js, recruitNeed).
const MOVE_REASON = {
  weakLink: "Replaces a struggling starter",
  missedMajor: "Missed a Major",
  eliminated: "Knocked out before the playoffs",
  sponsor: "New sponsor",
  rebuild: "Rebuild after a huge sponsor",
};

// Transferts et changements de coach des équipes IA à l'ouverture de la fenêtre : d'abord ceux de la région de l'utilisateur.
function aiTransfersHTML(market) {
  const moves = market.aiTransfers ?? [];
  if (!moves.length) return "";
  const region = teamById(market.userTeamId)?.region;
  const row = (m) => {
    const p = state.players[m.playerId];
    const coach = m.kind === "coach";
    const from = coach ? t("New coach") : esc(teamById(m.fromTeamId)?.name ?? "");
    const fee = coach ? "" : m.total ? Math.round(m.total) : t("Free");
    const abroad = m.international ? t("International transfer ({from} → {to})", { from: teamById(m.fromTeamId)?.region ?? "", to: teamById(m.toTeamId)?.region ?? "" }) : "";
    const why = [MOVE_REASON[m.reason] ? t(MOVE_REASON[m.reason]) : "", abroad].filter(Boolean).join(" · ");
    return `<tr><td>${esc(p?.name ?? m.playerId)}</td><td class="num">${p && !coach ? Math.round(overall(p)) : ""}</td><td>${from}</td><td>${esc(teamById(m.toTeamId)?.name ?? "")}</td><td class="num">${fee}</td><td class="dim">${esc(why)}</td></tr>`;
  };
  const head = `<th>${t("Player")}</th><th class="num">OVR</th><th>${t("From")}</th><th>${t("To")}</th><th class="num">${t("Fee ($K)")}</th><th>${t("Why")}</th>`;
  const mine = moves.filter((m) => teamById(m.toTeamId)?.region === region || teamById(m.fromTeamId)?.region === region);
  return `<details><summary>${t("Other transfers this window ({total}, {mine} in {region})", { total: moves.length, mine: mine.length, region: esc(region ?? "") })}</summary>
    <p class="hint">${t("An org only moves when something goes wrong (a starter struggles, a Major is missed, a super team is knocked out early) or when money comes in. It buys from smaller teams, in its region or abroad (no visa needed, but a foreign player must be clearly better); players without an org leave for free.")}</p>
    ${table(head, [...mine, ...moves.filter((m) => !mine.includes(m))].map(row).join(""))}</details>`;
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
  pause: "{team} takes a year off: the org pulls out, the players play on without it and the org plans to come back.",
  comeback: "{team} is back after a year off, with a smaller budget.",
  newOrgYouth: "{name} returns to Rocket League with a youth project: it signs the young roster of {roster} ({region}).",
  newOrgOpportunist: "{name} joins Rocket League and signs {roster}, a roster without an org ({region}).",
  newOrgGiant: "{name} lands in {region} with a huge investment (${cash}K): it takes over {roster} and will rebuild with top players.",
};

/** Arrivées de nouvelles structures : mises en avant dans les nouvelles des clubs. */
const isArrival = (e) => e.kind.startsWith("newOrg");

const clubEventText = (e) => {
  const key = e.params?.user && CLUB_EVENT_TEXT[`${e.kind}User`] ? `${e.kind}User` : e.kind;
  return t(CLUB_EVENT_TEXT[key] ?? "", { team: teamById(e.teamId)?.name ?? e.teamId, ...e.params });
};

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
  el.innerHTML = `<h2>${t(WINDOW_LABEL[market.window])}</h2>${worldsHint}
    ${todo ? `<p class="hint">${t("Answer every offer, settle ending contracts and complete your roster before the next matches.")}</p>` : ""}
    ${notice ? `<p class="summary-why" role="status">${esc(tr(notice))}</p>` : ""}
    ${retiredHTML(market)}${clubNewsHTML(market)}${aiTransfersHTML(market)}${renewalsHTML(market)}${offersHTML(market)}${candidatesHTML(market)}${coachesHTML(market)}${bidsHTML(market)}${targetsHTML(market)}${releaseHTML(team, market)}`;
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
    notice = "";
    renderMarket();
  };
  el.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-market]");
    if (!btn) return;
    const kind = btn.dataset.market;
    if (kind === "search") return applySearch();
    btn.disabled = true;
    const id = btn.dataset.id;
    const field = (name) => el.querySelector(`[data-terms="${name}"][data-for="${CSS.escape(id)}"]`)?.value;
    const value =
      kind === "contract" || kind === "renew"
        ? { seasons: Number(field("seasons")), salary: Number(field("salary") ?? 0), position: field("position") }
        : Number(el.querySelector(`[data-fee-for="${CSS.escape(id)}"]`)?.value ?? 0);
    notice = (await onAction(kind, id, value)) ?? "";
    renderMarket();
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

import { state, teamById } from "../core/state.js";
import { playerName } from "../data/careerStore.js";
import { lineupIds, squadOf } from "../sim/lineup.js";
import { loanedOut } from "../sim/loans.js";
import { LOANS } from "../data/economy.js";
import { esc, ordinal, sortByPoints, topText, formatMoney } from "../core/format.js";
import { overall } from "../data/loader.js";
import { noteOf } from "../sim/stats.js";
import { coachingOf } from "../sim/coach.js";
import { titlesOf, awardsOf, awardCount, windowIsOpen } from "../sim/career.js";
import { assignedPosition, positionOf } from "../sim/positions.js";
import { POSITIONS } from "../data/playerRules.js";
import { t, tr } from "../core/i18n.js";
import { realMajorTitles, realWorldTitles, seasonYear } from "../data/honours.js";
import { injuryEventsLeft, isIll } from "../sim/injuries.js";
import { teamLinkHTML, ROLE_LABEL } from "./teamSheet.js";
import { playerNameHTML, playerNameByIdHTML } from "./flag.js";

// Worlds affichés : titres réels (données de référence) + titres gagnés dans cette carrière (sauvegarde).
export const worldTitlesOf = (p) => realWorldTitles(p.name) + titlesOf(p.id).worlds;
// Majors affichés : Majors réels jusqu'à 2026 (data/majorChampions.js) + Majors gagnés dans cette carrière.
export const majorTitlesOf = (p) => realMajorTitles(p.name) + titlesOf(p.id).majors;

// Paliers de note, communs à l'OVR et au potentiel : [seuil minimal, classe CSS], du plus haut au plus bas.
const RATING_TIERS = [
  [90, "ovr--elite"],
  [85, "ovr--gold"],
  [81, "ovr--blue"],
];
const OVR_LOW = 75;

const tierClass = (v) => RATING_TIERS.find(([min]) => v >= min)?.[1] ?? (v < OVR_LOW ? "ovr--low" : "");

// Note (OVR ou potentiel) dans une pastille colorée selon son palier.
function ratingHTML(value) {
  if (value == null || Number.isNaN(+value)) return `<span class="dim">-</span>`;
  const v = Math.round(value);
  const cls = tierClass(v);
  return `<span class="ovr${cls ? ` ${cls}` : ""}">${v}</span>`;
}
const ovrHTML = ratingHTML;

// Potentiel affiché : celui de coach pour un coach, sinon celui de joueur.
const potentialOf = (p) => (p.role === "coach" ? p.coachPotential : p.potential);

// Libellé "Top N" d'une équipe dans un classement (1er en premier). rank = 0 si absente.
export function placement(ranking, id) {
  const i = ranking.indexOf(id);
  if (i < 0) return { rank: 0, text: t("Not qualified") };
  return { rank: i + 1, text: topText(i + 1) };
}

// Pastille de place : vert pour une victoire, discrète si non qualifié.
function placeHTML(p) {
  const cls = p.rank === 1 ? " place--win" : p.rank === 0 ? " place--none" : "";
  return `<span class="place${cls}">${esc(p.text)}</span>`;
}

// Chiffres du bandeau du club (budget, masse salariale, mentalité de recrutement et objectif).
export function clubFiguresHTML(budget, salaries, ambition = null) {
  return `<div><dt>${t("Budget")}</dt><dd>${formatMoney(budget)}</dd></div>
    <div><dt>${t("Salary cost")}</dt><dd>${formatMoney(salaries)}<small>${t("per season")}</small></dd></div>` +
    (ambition ? `<div><dt>${t("Ambition")}</dt><dd>${esc(ambition.label)}<small>${esc(ambition.goal)}</small></dd></div>` : "");
}

// Explique en clair pourquoi l'équipe est ou n'est pas qualifiée pour les Worlds.
export function whyHTML(result, team) {
  const status = result.worlds.qualifiedVia[team.id];
  const regionTeams = sortByPoints(state.teams.filter((t) => t.region === team.region), result.totals);
  const rank = regionTeams.findIndex((t) => t.id === team.id) + 1;
  const quota = result.worlds.quota[team.region] ?? 0;
  const total = result.totals[team.id] ?? 0;

  if (status === "direct") {
    return `<p class="summary-why">${t("You have {total} season points. You are {rank} in {region}, which has {quota} Worlds qualifier(s). The 12 best qualifiers by season points go straight to the groups, so you qualify directly.", { total, rank: ordinal(rank), region: esc(team.region), quota })}</p>`;
  }
  if (status === "play_in") {
    return `<p class="summary-why">${t("You have {total} season points. You are {rank} in {region}. You are not among the 12 best qualifiers, so you play the Worlds play-in: 4 of the 8 play-in teams reach the groups.", { total, rank: ordinal(rank), region: esc(team.region) })}</p>`;
  }
  return `<p class="summary-why">${t("You have {total} season points and are {rank} in {region}. {region} has {quota} Worlds qualifier(s), and you did not earn one.", { total, rank: ordinal(rank), region: esc(team.region), quota })}</p>`;
}

export function summaryHTML(result, team) {
  const status = result.worlds.qualifiedVia[team.id];
  const worldsText =
    status === "direct" ? t("Qualified (direct)")
    : status === "play_in" ? t("Play-in")
    : t("Not qualified");

  const figures = `<dl class="summary-figures">
      <div><dt>${t("Season total points")}</dt><dd>${result.totals[team.id] ?? 0}</dd></div>
      <div><dt>${t("Worlds")}</dt><dd${status ? ` class="is-good"` : ""}>${worldsText}</dd></div>
      <div><dt>${t("{year} champion", { year: seasonYear(result.season) })}</dt><dd>${teamLinkHTML(result.champion)}</dd></div>
    </dl>`;

  // Feuille de résultats : une ligne par Major, puis les Worlds.
  const splitRows = result.splits
    .map((s) => {
      const pts = s.splitPoints[team.id] ?? 0;
      return `<tr><td>${esc(tr(s.major.name))}</td><td>${placeHTML(placement(s.major.ranking, team.id))}</td><td class="num">${pts}</td></tr>`;
    })
    .join("");
  const wRow = status
    ? `<tr><td>${t("World Championship")}</td><td>${placeHTML(placement(result.worlds.ranking, team.id))}</td><td class="num dim">-</td></tr>`
    : "";

  return `${figures}
    ${whyHTML(result, team)}
    <table class="sheet">
      <thead><tr><th>${t("Event")}</th><th>${t("Result")}</th><th class="num">${t("Split points")}</th></tr></thead>
      <tbody>${splitRows}${wRow}</tbody>
    </table>
    ${awardsHTML(result)}`;
}

// Badge d'un joueur blessé : nombre d'événements avant son retour (sim/injuries.js).
function injuryBadge(p) {
  const left = injuryEventsLeft(p);
  if (!left) return "";
  return ` <span class="injury" title="${t("Out for {n} more event(s)", { n: left })}">${isIll(p) ? t("Long illness") : t("Injured")} · ${left}</span>`;
}

// Bouton « Libérer » d'une ligne du Roster : actif seulement pendant une fenêtre de transferts (app.js ouvre la modale).
function releaseCell(id, coach) {
  const open = windowIsOpen();
  const attrs = open ? "" : ` disabled title="${t("Only during a transfer window.")}"`;
  return `<td><button class="btn--danger" data-release="${esc(id)}"${coach ? " data-coach" : ""}${attrs}>${t("Release")}</button></td>`;
}

// Rôle choisi dans l'effectif (sim/transfers.js setSquadRole) : automatique, titulaire, remplaçant ou réserve.
function squadRoleSelect(p) {
  const current = p.contract.role ?? "";
  const options = [["", "Auto"], ["starter", "Starter"], ["bench", "Bench"], ["reserve", "Reserve"]]
    .map(([v, l]) => `<option value="${v}"${v === current ? " selected" : ""}>${t(l)}</option>`).join("");
  const clause = p.contract.benchClause ? ` <span class="dim" title="${t("Signed with the bench clause: lower salary, plays when a starter is injured.")}">${t("bench clause")}</span>` : "";
  return `<select data-squad-role="${esc(p.id)}" aria-label="${t("Squad role of {name}", { name: esc(p.name) })}" style="width:auto">${options}</select>${clause}`;
}

// Joueurs de l'utilisateur prêtés ailleurs : où ils jouent, part du salaire payée par son club.
function loanedOutRows(team) {
  return loanedOut(state.players, team.id)
    .map((p) => `<tr class="dim"><td><b>${playerNameHTML(p)}</b></td><td><span class="role">${t("On loan at {team}", { team: esc(teamById(p.loan.toTeamId)?.name ?? p.loan.toTeamId) })}</span></td><td class="num">${p.age}</td><td class="num">${ovrHTML(overall(p))}</td><td class="num">${ratingHTML(p.potential)}</td><td class="num">${Math.round(p.stats.pressure)}</td><td class="num">${Math.round(p.stats.reactivity ?? 0)}</td><td class="num" title="${t("Your club pays {pct} % of his salary during the loan.", { pct: Math.round(100 * LOANS.ownerShare) })}">${Math.round(p.contract.salary * LOANS.ownerShare)}</td><td class="num">${p.contract.seasonsLeft}</td><td class="num">${worldTitlesOf(p)}</td><td class="num">${majorTitlesOf(p)}</td><td colspan="5" class="dim">${t("Back at the end of the season")}</td></tr>`)
    .join("");
}

export function rosterHTML(team, sp) {
  const starters = new Set(lineupIds(team, state.players));
  // Rôle prévu dans l'effectif (3 titulaires, 1 remplaçant, le reste en réserve) ; un blessé reste titulaire « prévu ».
  const squad = squadOf(team, state.players);
  const planned = (id) => (squad.starters.includes(id) ? "starter" : squad.bench.includes(id) ? "bench" : "reserve");
  const head = `<thead><tr><th>${t("Player")}</th><th>${t("Role")}</th><th class="num">${t("Age")}</th><th class="num">OVR</th><th class="num">${t("Pot.")}</th><th class="num">${t("Pressure")}</th><th class="num" title="${t("Reactivity: very high when young, drops from 23 and weighs 25% of OVR")}">${t("React.")}</th><th class="num">${t("Salary ($K)")}</th><th class="num">${t("Contract")}</th><th class="num" title="${t("Worlds won")}">Worlds</th><th class="num" title="${t("Majors won")}">Majors</th><th class="num">${t("Goals")}</th><th class="num">${t("Saves")}</th><th class="num">${t("Points")}</th><th class="num">${t("Note")}</th><th></th></tr></thead>`;
  const ids = [...team.playerIds, ...(team.coachId ? [team.coachId] : [])];
  // Le coach affiche sa note de coaching (impact sur la force de l'équipe, voir sim/coach.js).
  const coachLabel = (id) => (starters.has(id) ? t("Coach (plays)") : t("Coach · {value} coaching", { value: Math.round(coachingOf(state.players[id])) }));
  // Poste tenu (1st, 2nd, 3rd man) ; signalé s'il n'est pas le poste préféré du joueur.
  const posLabel = (p) => `${t(POSITIONS.short[assignedPosition(p)])}${assignedPosition(p) !== positionOf(p) ? ` ${t("(prefers {pos})", { pos: t(POSITIONS.short[positionOf(p)]) })}` : ""}`;
  const roleOf = (id) => (id === team.coachId ? coachLabel(id) : `${t(ROLE_LABEL[planned(id)])} · ${posLabel(state.players[id])}`);
  const rows = ids
    .map((id) => {
      const p = state.players[id];
      const s = sp[id];
      const role = roleOf(id);
      const roleCls = starters.has(id) ? " role--starter" : "";
      const choose = id === team.coachId ? "" : `<br>${squadRoleSelect(p)}`;
      return `<tr><td><b>${playerNameHTML(p)}</b>${injuryBadge(p)}</td><td><span class="role${roleCls}">${role}</span>${choose}</td><td class="num">${p.age}</td><td class="num">${id === team.coachId ? `<span class="dim">–</span>` : ovrHTML(overall(p))}</td><td class="num">${ratingHTML(id === team.coachId ? p.coachPotential : p.potential)}</td><td class="num">${Math.round(p.stats.pressure)}</td><td class="num">${Math.round(p.stats.reactivity ?? 0)}</td><td class="num">${p.contract.salary}</td><td class="num">${p.contract.seasonsLeft}</td><td class="num">${worldTitlesOf(p)}</td><td class="num">${majorTitlesOf(p)}</td><td class="num">${s?.goals ?? 0}</td><td class="num">${s?.saves ?? 0}</td><td class="num">${s?.points ?? 0}</td><td class="num">${noteOf(s)}</td>${releaseCell(id, id === team.coachId)}</tr>`;
    })
    .join("");
  return `${head}<tbody>${rows}${loanedOutRows(team)}</tbody>`;
}

export function leadersHTML(sp) {
  const rows = Object.entries(sp)
    .filter(([, s]) => s.games > 0)
    .map(([id, s]) => ({
      id,
      name: playerName(id),
      goals: s.goals,
      saves: s.saves,
      points: s.points,
      note: s.score / s.games,
    }));
  const block = (title, key, fmt) => {
    const top = [...rows].sort((a, b) => b[key] - a[key]).slice(0, 5);
    const lines = top
      .map((r, i) => `<tr><td class="rank">${i + 1}</td><td>${playerNameHTML(state.players[r.id] ?? { id: r.id, name: r.name })}</td><td class="num">${fmt(r)}</td></tr>`)
      .join("");
    return `<div><h3>${t(title)}</h3><table><tbody>${lines}</tbody></table></div>`;
  };
  return (
    block("Note", "note", (r) => r.note.toFixed(2)) +
    block("Points", "points", (r) => r.points) +
    block("Goals", "goals", (r) => r.goals) +
    block("Saves", "saves", (r) => r.saves)
  );
}

// ---------- Tableau de tous les joueurs, triable ----------

// Trophées individuels de la saison (sim/awards.js) : un par ligne, avec la note ou la stat qui l'a fait gagner.
export const AWARD_LABELS = {
  seasonMvp: { label: "Season MVP", unit: "note" },
  worldsMvp: { label: "Worlds MVP", unit: "note" },
  bestStriker: { label: "Best striker", unit: "goals" },
  bestPlaymaker: { label: "Best playmaker", unit: "assists" },
  bestDefender: { label: "Best defender", unit: "saves" },
  rookie: { label: "Rookie of the year", unit: "note" },
};
const awardValue = (a) => (AWARD_LABELS[a.kind].unit === "note" ? `${a.value.toFixed(2)} / 10` : t("{value} {unit} per game", { value: a.value.toFixed(2), unit: t(AWARD_LABELS[a.kind].unit) }));

function awardsHTML(result) {
  // Anciennes sauvegardes : seulement le MVP de saison.
  const awards = result.awards ?? (result.mvp ? [{ kind: "seasonMvp", playerId: result.mvp, value: (result.players[result.mvp]?.score ?? 0) / (result.players[result.mvp]?.games || 1) }] : []);
  if (!awards.length) return "";
  const teamOf = (id) => state.players[id]?.teamName ?? state.career.retired?.[id]?.teamName ?? "";
  const rows = awards
    .map((a) => `<tr><td>${t(AWARD_LABELS[a.kind].label)}</td><td><b>${playerNameByIdHTML(a.playerId)}</b> <span class="role">${teamLinkHTML(a.teamId || teamOf(a.playerId))}</span></td><td class="num">${awardValue(a)}</td></tr>`)
    .join("");
  return `<table class="sheet">
      <caption>${t("Season awards (Worlds players only)")}</caption>
      <thead><tr><th>${t("Award")}</th><th>${t("Player")}</th><th class="num">${t("Value")}</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}

// Infobulle des trophées d'un joueur : « Season MVP ×2, Best striker ×1 ».
const awardsTitle = (id) => Object.entries(awardsOf(id)).map(([k, n]) => `${t(AWARD_LABELS[k]?.label ?? k)} ×${n}`).join(", ");
const awardsCell = (id) => {
  const n = awardCount(id);
  return n ? `<td class="num" title="${esc(awardsTitle(id))}">${n}</td>` : `<td class="num dim">0</td>`;
};

// Colonnes triables : texte en ordre alphabétique d'abord, nombres du plus grand au plus petit d'abord.
// Un nouveau clic sur la même colonne inverse l'ordre.
const SORT_COLUMNS = {
  player: { label: "Player", firstDir: 1, value: (p) => p.name.toLowerCase() },
  team: { label: "Team", firstDir: 1, value: (p) => (p.teamName ?? "").toLowerCase() },
  region: { label: "Region", firstDir: 1, value: (p) => (p.region ?? "").toLowerCase() },
  age: { label: "Age", firstDir: 1, num: true, value: (p) => p.age },
  ovr: { label: "OVR", firstDir: -1, num: true, value: (p) => overall(p) },
  pot: { label: "Pot.", firstDir: -1, num: true, value: (p) => potentialOf(p) ?? 0 },
  worlds: { label: "Worlds won", firstDir: -1, num: true, value: (p) => worldTitlesOf(p) },
  majors: { label: "Majors won", firstDir: -1, num: true, value: (p) => majorTitlesOf(p) },
  awards: { label: "Awards", firstDir: -1, num: true, value: (p) => awardCount(p.id) },
  earnings: { label: "Earnings", firstDir: -1, num: true, value: (p) => p.careerEarnings ?? 0 },
  note: { label: "Note", firstDir: -1, num: true, value: (p, sp) => (sp[p.id]?.games ? sp[p.id].score / sp[p.id].games : -1) },
};
const playersSort = { key: "note", dir: -1 };

/** Clic sur un en-tête : trie par cette colonne, ou inverse l'ordre si elle est déjà active. */
export function initAllPlayersSort(/** @type {HTMLElement} */ table, /** @type {() => void} */ onChange) {
  table.addEventListener("click", (e) => {
    const key = e.target.closest?.("[data-sort]")?.dataset.sort;
    if (!key || !SORT_COLUMNS[key]) return;
    playersSort.dir = playersSort.key === key ? -playersSort.dir : SORT_COLUMNS[key].firstDir;
    playersSort.key = key;
    onChange();
  });
}

// Trié selon la colonne choisie (par défaut : note de saison, puis OVR). Les joueurs du club sont surlignés.
export function allPlayersHTML(sp, team) {
  const mine = new Set(team?.playerIds ?? []);
  const col = SORT_COLUMNS[playersSort.key];
  const cmp = (a, b) => {
    const [x, y] = [col.value(a, sp), col.value(b, sp)];
    return (typeof x === "string" ? x.localeCompare(y) : x - y) * playersSort.dir || overall(b) - overall(a);
  };
  // Joueurs actifs seulement : un coach (même ancien joueur ou coach-joueur) n'apparaît plus ici.
  const list = Object.values(state.players).filter((p) => p.role !== "coach").sort(cmp);
  const th = (key) => {
    const c = SORT_COLUMNS[key];
    const active = playersSort.key === key;
    const arrow = active ? (playersSort.dir === 1 ? " ▲" : " ▼") : "";
    const aria = active ? ` aria-sort="${playersSort.dir === 1 ? "ascending" : "descending"}"` : "";
    return `<th${c.num ? ` class="num"` : ""}${aria}><button type="button" data-sort="${key}" style="all:unset;cursor:pointer">${t(c.label)}${arrow}</button></th>`;
  };
  const head = `<thead><tr>${Object.keys(SORT_COLUMNS).map(th).join("")}</tr></thead>`;
  const rows = list
    .map((p) => `<tr${mine.has(p.id) ? ` class="mine"` : ""}><td>${playerNameHTML(p)}</td><td class="dim">${teamLinkHTML(p.teamId || p.teamName || "", { fallback: p.teamName ?? "" })}</td><td class="dim">${esc(p.region ?? "")}</td><td class="num">${p.age}</td><td class="num">${ovrHTML(overall(p))}</td><td class="num">${ratingHTML(potentialOf(p))}</td><td class="num">${worldTitlesOf(p)}</td><td class="num">${majorTitlesOf(p)}</td>${awardsCell(p.id)}<td class="num">${formatMoney(p.careerEarnings ?? 0)}</td><td class="num">${noteOf(sp[p.id])}</td></tr>`)
    .join("");
  return `${head}<tbody>${rows}</tbody>`;
}

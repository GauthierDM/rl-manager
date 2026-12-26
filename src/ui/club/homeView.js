import { eventRange, placeRange } from "../../domain/competition/placeRange.js";
import { state, teamById } from "../../app/state.js";
import { playerName } from "../../infra/persistence/careerStore.js";
import { esc, ordinal, sortByPoints, topText, formatMoney } from "../../shared/format.js";
import { REGIONS } from "../../domain/rules/constants.js";
import { POSITIONS } from "../../domain/rules/playerRules.js";
import { positionOf } from "../../domain/players/positions.js";
import { RESERVES } from "../../domain/rules/economy.js";
import { overall } from "../../infra/persistence/loader.js";
import { noteOf } from "../../domain/competition/match/stats.js";
import { seasonLeaders } from "../../domain/competition/match/leaders.js";
import { titlesOf, awardsOf, awardCount } from "../../app/career.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { realMajorTitles, realWorldTitles, seasonYear } from "../../domain/history/honours.js";
import { injuryEventsLeft, absenceLabel } from "../../domain/players/injuries.js";
import { teamLinkHTML } from "../components/teamLink.js";
import { potPill, potSort } from "../components/potential.js";
import { playerNameHTML, playerNameByIdHTML } from "../components/flag.js";
import { faceHTML } from "../components/face.js";
import { foldButton } from "../components/fit.js";
import { findPerson } from "../../domain/history/people.js";
import { rosterGroups } from "./teamSheet.js";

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

/** Classe de couleur d'une grande note, sans pastille (cartes, casiers). */
export const ovrTone = (v) => (v >= 90 ? " is-elite" : v >= 85 ? " is-gold" : v >= 81 ? " is-blue" : "");

// Note (OVR ou potentiel) dans une pastille colorée selon son palier.
export function ratingHTML(value) {
  if (value == null || Number.isNaN(+value)) return `<span class="dim">-</span>`;
  const v = Math.round(value);
  const cls = tierClass(v);
  return `<span class="ovr${cls ? ` ${cls}` : ""}">${v}</span>`;
}
const ovrHTML = ratingHTML;

// Potentiel affiché : celui de coach pour un coach, sinon celui de joueur.

// Place d'une équipe dans un tournoi (« Top 5-8 »). rank = 0 si absente.
function placement(kind, ranking, id) {
  const i = ranking.indexOf(id);
  if (i < 0) return { rank: 0, text: t("Not qualified") };
  return { rank: i + 1, text: topText(placeRange(kind, i + 1)) };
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
      ${result.reinvested ? `<div><dt title="${esc(t("At the end of the season, an org spends {pct} % of its cash above {amount} on facilities, staff and its other teams.", { pct: RESERVES.share * 100, amount: formatMoney(RESERVES.above) }))}">${t("Reinvested by the org")}</dt><dd>−${formatMoney(result.reinvested)}</dd></div>` : ""}
    </dl>`;

  // Feuille de résultats : une ligne par Major, puis les Worlds.
  const splitRows = result.splits
    .map((s) => {
      const pts = s.splitPoints[team.id] ?? 0;
      return `<tr><td>${esc(tr(s.major.name))}</td><td>${placeHTML(placement("major", s.major.ranking, team.id))}</td><td class="num">${pts}</td></tr>`;
    })
    .join("");
  const wRow = status
    ? `<tr><td>${t("World Championship")}</td><td>${placeHTML(placement("worlds", result.worlds.ranking, team.id))}</td><td class="num dim">-</td></tr>`
    : "";

  return `${figures}
    ${whyHTML(result, team)}
    <table class="sheet">
      <thead><tr><th>${t("Event")}</th><th>${t("Result")}</th><th class="num">${t("Split points")}</th></tr></thead>
      <tbody>${splitRows}${wRow}</tbody>
    </table>
    ${awardsHTML(result)}`;
}

/** Ordinateur : la saison en une affiche, ses tournois, puis les récompenses. */
export function seasonPosterHTML(result, team) {
  const rank = sortByPoints(state.teams.filter((x) => x.region === team.region), result.totals).findIndex((x) => x.id === team.id) + 1;
  const short = (e) => tr(e.name).replace(/ \(.*/, "");
  const events = result.splits.flatMap((s) => [...(s.opens ?? []).filter((o) => o.region === team.region).map((o) => [short(o), o.ranking.indexOf(team.id) + 1, "open", o]), [tr(s.major.name), s.major.ranking.indexOf(team.id) + 1, "major"]]);
  events.push([t("Worlds"), result.worlds.qualifiedVia[team.id] ? result.worlds.ranking.indexOf(team.id) + 1 : 0, "worlds"]);
  // Le trio de cette saison-là : ceux qui ont joué le plus de manches pour le club, même partis depuis.
  const played = Object.entries(result.players ?? {}).filter(([, s]) => s.teamIds?.includes(team.id)).sort((a, b) => b[1].games - a[1].games).slice(0, 3).map(([id]) => findPerson(id)?.person).filter(Boolean);
  const trio = played.length ? played : rosterGroups(team).starters.map((id) => state.players[id]).filter(Boolean);
  const awards = awardsList(result).map((a) => {
    const p = findPerson(a.playerId)?.person;
    return p ? `<article class="year-award"><span class="fx">${faceHTML(p, "xl")}</span><div><small>${t(AWARD_LABELS[a.kind].label)}</small><h3>${playerNameHTML(p)}</h3><small>${teamLinkHTML(a.teamId || p.teamId || "", { fallback: p.teamName ?? "" })}</small></div></article>` : "";
  }).join("");
  return `<div class="year"><section class="year-top"><div class="year-rank"><b>${ordinal(rank)}</b><div><h2>${t("in {region} with {n} points", { region: esc(team.region), n: result.totals[team.id] ?? 0 })}</h2><p>${t("{year} champion", { year: seasonYear(result.season) })} : ${teamLinkHTML(result.champion)}</p><p>${foldButton("year-details", t("Details"))} <button type="button" class="btn btn--quiet" data-rewind>${t("Watch the recap again")}</button></p></div></div>
      ${trio.map((p) => `<article><span class="fx">${faceHTML(p, "xl")}</span><footer><h3>${playerNameHTML(p)}</h3><b>${noteOf(result.players?.[p.id])}</b></footer></article>`).join("")}</section>
    <ol class="year-events">${events.map(([name, place, kind, event]) => `<li class="${place ? (place === 1 ? "is-won" : "") : "is-out"}"><b>${place ? topText(eventRange(kind, event, place)) : t("Absent")}</b>${esc(name)}</li>`).join("")}</ol>
    <section class="year-awards">${awards}</section></div>
    <dialog id="year-details" class="fold"><div class="fold-body"><button type="button" class="btn btn--quiet fold-close" data-fold-close>${t("Close")}</button>${summaryHTML(result, team)}</div></dialog>`;
}

// Badge d'un joueur blessé : nombre d'événements avant son retour (sim/injuries.js).
export function injuryBadge(p) {
  const left = injuryEventsLeft(p);
  if (!left) return "";
  return ` <span class="injury" title="${t("Out for {n} more event(s)", { n: left })}">${t(absenceLabel(p))} · ${left}</span>`;
}

// Panneau des leaders : classements de la saison en cours, joueurs en activité seulement (sim/leaders.js).
export function leadersHTML(sp) {
  const leaders = seasonLeaders(sp, state.players);
  const block = (title, rows, fmt) => {
    const lines = rows
      .map((r, i) => `<tr><td class="rank">${i + 1}</td><td>${playerNameHTML(state.players[r.id] ?? { id: r.id, name: playerName(r.id) })}</td><td class="num">${fmt(r)}</td></tr>`)
      .join("");
    return `<div><h3>${t(title)}</h3><table><tbody>${lines}</tbody></table></div>`;
  };
  return (
    block("Note", leaders.note, (r) => r.note.toFixed(2)) +
    block("Points", leaders.points, (r) => r.points) +
    block("Goals", leaders.goals, (r) => r.goals) +
    block("Saves", leaders.saves, (r) => r.saves)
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

/** Récompenses d'une saison ; anciennes sauvegardes : seulement le MVP. */
const awardsList = (result) => (result.awards ?? (result.mvp ? [{ kind: "seasonMvp", playerId: result.mvp, value: (result.players[result.mvp]?.score ?? 0) / (result.players[result.mvp]?.games || 1) }] : []));

function awardsHTML(result) {
  const awards = awardsList(result);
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
  pot: { label: "Pot.", firstDir: -1, num: true, value: (p) => potSort(p) },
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

/** Joueurs en activité, dans l'ordre choisi. Un coach, même ancien joueur, n'y est pas. */
function sortedPlayers(sp) {
  const col = SORT_COLUMNS[playersSort.key];
  return Object.values(state.players).filter((p) => p.role !== "coach").sort((a, b) => {
    const [x, y] = [col.value(a, sp), col.value(b, sp)];
    return (typeof x === "string" ? x.localeCompare(y) : x - y) * playersSort.dir || overall(b) - overall(a);
  });
}

// ---------- Ordinateur : tous les joueurs en deux tableaux par page ----------
const PER_PAGE = 28;
const wanted = { region: "", position: "", query: "", page: 0 };
const PC_COLUMNS = ["player", "team", "age", "ovr", "pot", "note"];

export function playersPageHTML(sp, team) {
  const mine = new Set(team?.playerIds ?? []);
  const query = wanted.query.trim().toLowerCase();
  const list = sortedPlayers(sp).filter((p) => (!wanted.region || p.region === wanted.region) && (!wanted.position || positionOf(p) === wanted.position) && (!query || `${p.name} ${p.teamName ?? ""}`.toLowerCase().includes(query)));
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  wanted.page = Math.max(0, Math.min(wanted.page, pages - 1));
  const from = wanted.page * PER_PAGE;
  const select = (name, label, options) => `<select data-players="${name}" aria-label="${label}">${options.map(([v, l]) => `<option value="${esc(v)}"${v === wanted[name] ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
  const head = `<thead><tr><th>#</th>${PC_COLUMNS.map((k) => { const c = SORT_COLUMNS[k], on = playersSort.key === k; return `<th${c.num ? ' class="num"' : ""}${on ? ` aria-sort="${playersSort.dir === 1 ? "ascending" : "descending"}"` : ""}><button type="button" data-sort="${k}">${t(c.label)}${on ? (playersSort.dir === 1 ? " ▲" : " ▼") : ""}</button></th>`; }).join("")}</tr></thead>`;
  const half = (start) => `<table>${head}<tbody>${list.slice(from + start, from + start + PER_PAGE / 2).map((p, i) => `<tr${mine.has(p.id) ? ' class="mine"' : ""}><td class="dim">${from + start + i + 1}</td><td>${playerNameHTML(p)}</td><td>${teamLinkHTML(p.teamId || p.teamName || "", { fallback: p.teamName ?? "" })}</td><td class="num">${p.age}</td><td class="num">${ovrHTML(overall(p))}</td><td class="num">${potPill(p)}</td><td class="num">${noteOf(sp[p.id])}</td></tr>`).join("")}</tbody></table>`;
  return `<div class="world-tools"><span>${t("{n} players", { n: list.length })}</span>${select("region", t("Region"), [["", t("All regions")], ...REGIONS.map((r) => [r, r])])}${select("position", t("Position"), [["", t("All positions")], ...POSITIONS.list.map((k) => [k, t(POSITIONS.label[k]).split(" · ")[0]])])}<input type="search" data-players="query" value="${esc(wanted.query)}" placeholder="${t("Name or team")}" aria-label="${t("Name or team")}"></div>
    <div class="world-list">${half(0)}${half(PER_PAGE / 2)}</div>${pagerHTML("players-page", wanted.page, pages)}`;
}

/** Pages d'une liste : première, dernière et voisines de la page affichée. */
export function pagerHTML(attr, page, pages) {
  if (pages < 2) return `<div class="world-pager"></div>`;
  const shown = [...new Set([0, page - 1, page, page + 1, pages - 1])].filter((i) => i >= 0 && i < pages);
  return `<div class="world-pager pager">${shown.map((i, k) => `${k && i > shown[k - 1] + 1 ? "<span>…</span>" : ""}<button type="button" data-${attr}="${i}" aria-pressed="${i === page}">${i + 1}</button>`).join("")}</div>`;
}

/** Filtres et pages de la liste ; le tri passe par initAllPlayersSort. */
export function initPlayersPage(/** @type {HTMLElement} */ el, /** @type {() => void} */ onChange) {
  const change = (name, value) => {
    wanted[name] = value;
    if (name !== "page") wanted.page = 0;
    onChange();
  };
  el.addEventListener("click", (e) => {
    const page = e.target.closest?.("[data-players-page]")?.dataset.playersPage;
    if (page != null) change("page", Number(page));
  });
  el.addEventListener("change", (e) => e.target.matches?.("select[data-players]") && change(e.target.dataset.players, e.target.value));
  el.addEventListener("input", (e) => {
    if (!e.target.matches?.("input[data-players]")) return;
    const at = e.target.selectionStart;
    change("query", e.target.value);
    const input = el.querySelector("input[data-players]");
    input?.focus();
    input?.setSelectionRange(at, at);
  });
}

// Trié selon la colonne choisie (par défaut : note de saison, puis OVR). Les joueurs du club sont surlignés.
export function allPlayersHTML(sp, team) {
  const mine = new Set(team?.playerIds ?? []);
  const list = sortedPlayers(sp);
  const th = (key) => {
    const c = SORT_COLUMNS[key];
    const active = playersSort.key === key;
    const arrow = active ? (playersSort.dir === 1 ? " ▲" : " ▼") : "";
    const aria = active ? ` aria-sort="${playersSort.dir === 1 ? "ascending" : "descending"}"` : "";
    return `<th${c.num ? ` class="num"` : ""}${aria}><button type="button" data-sort="${key}" style="all:unset;cursor:pointer">${t(c.label)}${arrow}</button></th>`;
  };
  const head = `<thead><tr>${Object.keys(SORT_COLUMNS).map(th).join("")}</tr></thead>`;
  const rows = list
    .map((p) => `<tr${mine.has(p.id) ? ` class="mine"` : ""}><td>${playerNameHTML(p)}</td><td class="dim">${teamLinkHTML(p.teamId || p.teamName || "", { fallback: p.teamName ?? "" })}</td><td class="dim">${esc(p.region ?? "")}</td><td class="num">${p.age}</td><td class="num">${ovrHTML(overall(p))}</td><td class="num">${potPill(p)}</td><td class="num">${worldTitlesOf(p)}</td><td class="num">${majorTitlesOf(p)}</td>${awardsCell(p.id)}<td class="num">${formatMoney(p.careerEarnings ?? 0)}</td><td class="num">${noteOf(sp[p.id])}</td></tr>`)
    .join("");
  return `${head}<tbody>${rows}</tbody>`;
}

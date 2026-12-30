// Panthéon, à côté de l'onglet du club : Joueurs, Palmarès et Frise (Gauthier, 27/12/2026 ; choisis parmi huit maquettes).
// Lecture seule : titres réels dans domain/history, titres de carrière dans la sauvegarde. Sur ordinateur, chaque vue tient dans l'écran.
import { placedNameHTML, placeText } from "../season/eventPlace.js";
import { state, teamById } from "../../app/state.js";
import { amateurPlayer } from "../../domain/competition/season/amateurs.js";
import { esc, rangeText } from "../../shared/format.js";
import { CUP_NAME } from "../../domain/rules/cupName.js";
import { EWC_NAME } from "../../domain/competition/season/seasonRunner.js";
import { eventRange } from "../../domain/competition/placeRange.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { championOrgs, majorsOf, regionalsOf, seasonYear, titlePoints, TITLE_POINTS } from "../../domain/history/honours.js";
import { playerTitles, timeline, trophies } from "../../domain/history/titles.js";
import { REAL_MAJOR_CHAMPIONS } from "../../domain/history/majorChampions.js";
import { REAL_EWC_CHAMPIONS } from "../../domain/history/ewcChampions.js";
import { clubsOf } from "../../domain/clubs/seasonClubs.js";
import { findPerson, findPersonByName } from "../../domain/history/people.js";
import { logoHTML, oldLogoHTML } from "../components/logo.js";
import { teamByName, teamLinkHTML } from "../components/teamLink.js";
import { personRefHTML, playerNameByIdHTML } from "../components/flag.js";
import { faceHTML } from "../components/face.js";
import { ewcTrophySvg } from "../components/ewcTrophy.js";
import { trophySvg } from "../components/cupTrophy.js";
import { bracketColors } from "../components/teamColor.js";
import { trophyTip } from "./trophyTip.js";
import { tipHTML } from "../components/tip.js";
import { optionHTML } from "../components/dropdown.js";

const nameOfTeam = (id) => teamById(id)?.name ?? id;
export const withReal = () => !state.career?.invented;
const live = () => state.career?.currentRun;

// ---------- Orgs ----------
/** Équipe connue par son id ou son nom d'org, y compris une équipe reprise par une nouvelle org. */
export const teamOf = (ref) => teamById(ref) ?? teamByName(ref) ?? state.formerTeams.find((x) => x.name === ref);

export function orgLogo(ref) {
  const team = teamOf(ref);
  return team ? logoHTML(team) : oldLogoHTML(String(ref));
}
const orgHTML = (ref, name) => `<span class="org">${orgLogo(ref)}<b>${teamLinkHTML(teamOf(ref) ?? name ?? ref)}</b></span>`;
const isMine = (ref) => teamOf(ref)?.id === state.career.userTeamId;

// ---------- Trophées ----------
const SHAPE = {
  worlds: '<path d="M13 5h22v13a11 11 0 0 1-22 0zM22 28h4v8h-4zM14 43h20l-4-7H18z"/><path class="ln" d="M13 9H5c0 9 3 12 10 13M35 9h8c0 9-3 12-10 13"/>',
  majors: '<path d="M24 3 39 11v12c0 9-7 14-15 18C16 37 9 32 9 23V11z"/><path class="cut" d="m24 11 3.3 7 7.7.9-5.7 5.200 1.600 7.600L24 27.9l-6.9 3.800 1.600-7.600-5.7-5.200 7.7-.9z"/>',
  opens: '<path class="rib" d="M13 3h8l5 13h-8zM35 3h-8l-5 13h8z"/><circle cx="24" cy="29" r="14"/><circle class="cut" cx="24" cy="29" r="7.5"/>',
};
/** L'Utopia Cup et l'Esports World Cup gardent leur trophée en couleurs ; pour 10 ou 100 titres, il est plus grand. */
export const cup = (kind, step = 1) => kind === "challengers" ? trophySvg(1.6, `cup is-${step}`) : kind === "ewc" ? ewcTrophySvg(1.6, `cup is-${step}`) : `<svg class="cup is-${step}" viewBox="0 0 48 48" aria-hidden="true">${SHAPE[kind]}</svg>`;
export const LABEL = { worlds: "Worlds", majors: "Majors", ewc: "EWC", opens: "Opens", challengers: CUP_NAME.short };
/** Trophées de n titres : un simple par titre, un d'une autre couleur pour 10, puis pour 100. */
const cups = (kind, n) => `<span class="cups" role="img" aria-label="${n} ${t(LABEL[kind])}">${trophies(n).flatMap((x) => Array.from({ length: x.count }, () => cup(kind, x.step))).join("")}</span>`;
const legend = () => `<p class="cup-legend">${[1, 10, 100].map((n) => `<span>${cup("worlds", n)}${t(n === 1 ? "1 title" : "{n} titles", { n })}</span>`).join("")}</p>`;

// ---------- État des vues, gardé tant que le jeu est ouvert ----------
export const view = { legendPage: 0, org: "all", orgPage: 0, orgSort: "", who: "all", playerPage: 0, season: "", from: null, coachPage: 0, trainedSort: "level", trainedPage: 0 };
export const pills = (attr, list, on) => `<div class="seg-pills">${list.map(([k, label]) => `<button type="button" data-hx="${attr}:${k}" aria-pressed="${k === on}">${label}</button>`).join("")}</div>`;
const ARROW = { [-1]: "m10 3-5 5 5 5", 1: "m6 3 5 5-5 5" };
const arrow = (attr, to, dir, off) => `<button type="button" class="hx-arrow" data-hx="${attr}:${to}"${off ? " disabled" : ""} aria-label="${t(dir < 0 ? "Previous" : "Next")}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="${ARROW[dir]}"/></svg></button>`;
/** first : lignes déjà montrées avant la première page (le podium). */
export const pager = (attr, page, size, total, first = 0) => (total <= size ? "" : `<span class="hx-pages">${arrow(attr, page - 1, -1, page === 0)}<b>${t("{from} to {to} of {total}", { from: first + page * size + 1, to: first + Math.min(total, (page + 1) * size), total: first + total })}</b>${arrow(attr, page + 1, 1, (page + 1) * size >= total)}</span>`);

// ---------- Palmarès : le podium des orgs ----------
const ORGS_PER_PAGE = 10;
function orgRows() {
  const list = championOrgs(state.career?.history, nameOfTeam, (s) => String(seasonYear(s)), live()?.run, view.org === "all" && withReal());
  const rows = list.map((o) => ({ org: o.org, worlds: o.worlds, majors: majorsOf(o), ewc: o.ewc, opens: regionalsOf(o), challengers: o.challengers, last: o.last, wins: o.wins, mine: isMine(o.org) }));
  // Classement aux points, ou sur la colonne demandée ; à égalité, l'ordre du palmarès reste (Worlds, puis Majors...).
  const by = view.orgSort || "points";
  return rows.map((o) => ({ ...o, points: titlePoints(o) })).sort((a, b) => b[by] - a[by]).map((o, i) => ({ ...o, rank: i + 1 }));
}
const figures = (o) => `<dl>${Object.keys(LABEL).map((k) => `<div><dt>${t(LABEL[k])}</dt><dd>${o[k]}</dd>${o[k] ? trophyTip(cups(k, o[k]), o.wins, k, "cups-tip") : ""}</div>`).join("")}</dl>`;

/** En-tête de colonne : trie toutes les orgs sur ce titre ; un second clic rend l'ordre du palmarès. */
const sortHTML = (k) => `<button type="button" data-hx="orgSort:${k}" aria-pressed="${view.orgSort === k}" title="${k === "opens" ? `${t("Regional titles (old regional championships and events, then Opens), real and career")}. ` : ""}${t("Sort by this title")}">${t(LABEL[k])}</button>`;

/** Bulle « comment sont comptés les points », à côté de la légende. */
const pointsHelp = () => tipHTML(`<i aria-hidden="true">i</i>${t("Points")}`, `<span class="tip-rows points-rows">${Object.keys(TITLE_POINTS).map((k) => `<span>${cup(k)}<b>${t(LABEL[k])}</b><i>${t("{n} pts", { n: TITLE_POINTS[k] })}</i></span>`).join("")}</span><small>${t("Points of an organization: the sum of its titles.")}</small>`, "points-help");

/** Outils et contenu de chaque vue : la barre du Panthéon affiche les outils à côté des onglets. */
export function honoursView() {
  const list = orgRows();
  const top = list.slice(0, 3), rest = list.slice(3);
  const pages = Math.max(1, Math.ceil(rest.length / ORGS_PER_PAGE));
  view.orgPage = Math.min(Math.max(0, view.orgPage), pages - 1);
  const colors = bracketColors(top.map((o) => teamOf(o.org)?.id ?? o.org), state.career.userTeamId);
  const steps = [1, 0, 2].filter((i) => top[i]).map((i) => {
    const o = top[i];
    return `<section class="step is-${i + 1}${o.mine ? " is-mine" : ""}" style="--c:${colors[teamOf(o.org)?.id ?? o.org]}">${orgLogo(o.org)}<h3>${teamLinkHTML(teamOf(o.org) ?? o.org)}</h3><div><em>${i + 1}</em><strong>${t("{n} pts", { n: o.points })}</strong>${figures(o)}<p>${t("Last title")} : ${esc(o.last)}</p></div></section>`;
  }).join("");
  const rows = rest.slice(view.orgPage * ORGS_PER_PAGE, (view.orgPage + 1) * ORGS_PER_PAGE)
    .map((o) => `<li class="${o.mine ? "is-mine" : ""}"><em>${o.rank}</em>${orgHTML(o.org)}<strong>${o.points}</strong>${Object.keys(LABEL).map((k) => trophyTip(`<b>${o[k]}</b>${cups(k, o[k])}`, o.wins, k, `won${o[k] ? "" : " is-none"}`)).join("")}<small>${esc(o.last)}</small></li>`).join("");
  const me = list.findIndex((o) => o.mine);
  const tools = `${legend()}${pointsHelp()}${me > 2 ? `<button type="button" class="btn btn--quiet" data-hx="orgPage:${Math.floor((me - 3) / ORGS_PER_PAGE)}">${t("Your org: #{n}", { n: me + 1 })}</button>` : ""}${withReal() ? pills("org", [["all", t("Since 2016")], ["career", t("Your career")]], view.org) : ""}${pager("orgPage", view.orgPage, ORGS_PER_PAGE, rest.length, top.length)}`;
  const html = list.length
    ? `<div class="honours${rest.length ? "" : " is-short"}"><div class="steps">${steps}</div>${rows ? `<section class="tile honours-list"><ol><li class="th"><em></em><span>${t("Organization")}</span><button type="button" data-hx="orgSort:" aria-pressed="${!view.orgSort}" title="${t("Ranking by points")}">${t("Points")}</button>${Object.keys(LABEL).map(sortHTML).join("")}<small>${t("Last title")}</small></li>${rows}</ol></section>` : ""}</div>`
    : `<p class="hint">${t("No tournament played yet. Start the season to fill this list.")}</p>`;
  return { tools, html };
}

// ---------- Joueurs les plus titrés ----------
export const LOCKERS = 5, PLAYERS_PER_PAGE = 15;
/** Personne d'une ligne : fiche du jeu, ou pseudo seul pour un champion réel absent du jeu. */
const personOf = (x) => (x.id ? findPerson(x.id)?.person : { id: `real-${x.name}`, name: x.name, age: 21 + state.career.season - x.last.season });
const faceOf = (x) => faceHTML(personOf(x), "xl", { team: teamOf(x.last.team) ?? undefined, yearsAgo: Math.max(0, state.career.season - x.last.season) });
const nameOf = (x) => (x.id ? playerNameByIdHTML(x.id) : personRefHTML({ id: null, name: x.name }));
/** Clubs de ses titres, le plus titré d'abord. Un titre réel donne un nom d'org, un titre de carrière un id : la même équipe compte une fois. */
function clubsHTML(x) {
  const by = {};
  for (const [ref, weight] of Object.entries(x.clubs)) {
    const key = teamOf(ref)?.id ?? ref;
    by[key] = (by[key] ?? 0) + weight;
  }
  return `<span class="clubs">${Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([ref]) => orgLogo(ref)).join("")}</span>`;
}

export function playersView() {
  const { career } = state;
  const all = playerTitles(career.history, live(), { withReal: withReal(), idOf: (name) => findPersonByName(name)?.person.id ?? null }).filter((x) => !x.id || findPerson(x.id));
  const here = view.who === "here" ? new Set(career.history.flatMap((h) => Object.entries(h.players ?? {}).filter(([, s]) => clubsOf(s).includes(career.userTeamId)).map(([id]) => id)).concat(teamById(career.userTeamId).playerIds)) : null;
  const list = here ? all.filter((x) => here.has(x.id)) : all;
  view.playerPage = Math.min(Math.max(0, view.playerPage), Math.max(0, Math.ceil(list.length / PLAYERS_PER_PAGE) - 1));
  const from = view.playerPage * PLAYERS_PER_PAGE, shown = list.slice(from, from + PLAYERS_PER_PAGE);
  const refOf = (x) => teamOf(x.last.team)?.id ?? x.last.team;
  const colors = bracketColors(shown.slice(0, LOCKERS).map(refOf), career.userTeamId);
  const lockers = shown.slice(0, LOCKERS).map((x, i) => `<li style="--c:${colors[refOf(x)]}"><em>${from + i + 1}</em>${faceOf(x)}<div><h3>${nameOf(x)}</h3>${clubsHTML(x)}<dl>${Object.keys(LABEL).map((k) => `<div>${trophyTip(cup(k), x.wins, k)}<dd>${x[k]}</dd><dt>${t(LABEL[k])}</dt></div>`).join("")}</dl></div></li>`).join("");
  const rows = shown.slice(LOCKERS).map((x, i) => `<li><em>${from + LOCKERS + i + 1}</em><span class="fx">${faceOf(x)}</span><b>${nameOf(x)}</b>${clubsHTML(x)}<span class="nums">${Object.keys(LABEL).map((k) => trophyTip(`<b>${x[k]}</b>${cup(k)}`, x.wins, k, "num-cup")).join("")}</span></li>`).join("");
  const tools = `${pills("who", [["all", t("All players")], ["here", t("Played for you")]], view.who)}${pager("playerPage", view.playerPage, PLAYERS_PER_PAGE, list.length)}`;
  const html = list.length
    ? `<ol class="stars">${lockers}</ol>${rows ? `<ol class="tile stars-list">${rows}</ol>` : ""}`
    : `<p class="hint">${t("No title yet. The first winners appear here after the first Open.")}</p>`;
  return { tools, html };
}

// ---------- Frise ----------
const COLUMNS = 43;
/** Tournois d'une saison de carrière (Opens de la région du club, Majors, Worlds), dans l'ordre joué. */
function eventsOf(run, team) {
  const events = [];
  for (const split of run.splits ?? []) {
    for (const o of split.opens ?? []) if (o.region === team.region && o.ranking?.length) events.push({ name: o.name.replace(/ \(.*/, ""), kind: "open", event: o });
    if (split.major?.ranking?.length) events.push({ name: split.major.name, kind: "major", event: split.major });
  }
  if (run.ewc?.ranking?.length) events.push({ name: EWC_NAME, kind: "ewc", event: run.ewc });
  if (run.challengers?.ranking?.length) events.push({ name: CUP_NAME.full, kind: "challengers", event: run.challengers });
  if (run.worlds?.ranking?.length) events.push({ name: "Worlds", kind: "worlds", event: run.worlds });
  return events.map((e) => ({ ...e, place: e.event.ranking.indexOf(team.id) + 1 }));
}
const tierOf = (n) => (!n ? "none" : n === 1 ? "first" : n === 2 ? "second" : n <= 4 ? "top4" : n <= 8 ? "top8" : "low");
const placeHTML = (e) => `<i class="place is-${tierOf(e.place)}">${e.place ? rangeText(eventRange(e.kind, e.event, e.place)) : t("absent")}</i>`;

/** Champions, finaliste et effectif d'une saison de la frise. */
function championOf(s) {
  if (s.real) return { ref: s.real.org, name: s.real.team, runnerUp: s.real.runnerUp, players: s.real.players.map((name) => ({ id: null, name })), coach: s.real.coach ? { id: null, name: s.real.coach } : null, extra: [] };
  const h = s.run, squad = h.championSquad, ref = (id) => ({ id, name: findPerson(id)?.person.name ?? amateurPlayer(id)?.name ?? t("Forgotten player") });
  return { ref: s.worlds, name: squad?.name ?? nameOfTeam(s.worlds), runnerUp: nameOfTeam(h.worlds?.ranking?.[1]) ?? "", players: (squad ? squad.starters : h.championRoster ?? teamOf(s.worlds)?.playerIds ?? []).map(ref), coach: squad?.coach ? ref(squad.coach) : null, extra: squad ? [...(squad.subbedIn ?? []), ...(squad.bench ?? [])].map(ref) : [] };
}

function seasonHTML(s, team) {
  const year = s.season ?? s.real.year - seasonYear(0);
  let left = `<p class="hint">${t("The World Championship of this season has not been played yet.")}</p>`;
  if (s.worlds) {
    const c = championOf(s), kit = teamOf(c.ref) ?? undefined;
    const linked = (ref) => (ref.id && !findPerson(ref.id) ? esc(ref.name) : personRefHTML(ref));
    const faces = c.players.slice(0, 3).map((ref) => {
      const amateur = amateurPlayer(ref.id); // sans fiche : un visage tiré de son nom
      const p = ref.id ? findPerson(ref.id)?.person ?? (amateur && { id: ref.id, name: amateur.name, age: 20 }) : findPersonByName(ref.name)?.person ?? { id: `real-${ref.name}`, name: ref.name, age: 21 + state.career.season - year };
      return `<span>${p ? faceHTML(p, "xl", { team: kit, yearsAgo: Math.max(0, state.career.season - year) }) : ""}</span>`;
    }).join("");
    const staff = [c.coach && `${t("Coach:")} ${linked(c.coach)}`, c.extra.length && `${t("Bench:")} ${c.extra.map(linked).join(", ")}`].filter(Boolean).join(" · ");
    const key = kit?.id ?? c.ref;
    left = `<div class="trio" style="--c:${bracketColors([key], state.career.userTeamId)[key]}">${faces}</div><h3>${t("{team}, world champion {year}", { team: esc(c.name), year: esc(s.name) })}</h3><p class="names">${c.players.map((ref) => `<span>${linked(ref)}</span>`).join("")}</p><p class="dim">${t("Final won against {team}.", { team: esc(c.runnerUp) })}${staff ? ` ${staff}` : ""}</p>`;
  }
  const rows = s.run
    ? eventsOf(s.run, team).map((e) => `<tr class="is-${e.kind}"><td>${placedNameHTML(e.name, s.season)}</td><td>${orgHTML(e.event.ranking[0], e.event.winnerName)}</td><td>${orgHTML(e.event.ranking[1])}</td><td>${placeHTML(e)}</td></tr>`)
    : [...REAL_MAJOR_CHAMPIONS.filter((m) => m.season === s.real.season).map((m) => [m.event, m.org, m.team, m.runnerUp]), ...REAL_EWC_CHAMPIONS.filter((e) => e.year === s.real.year).map((e) => [EWC_NAME, e.org, e.org, e.runnerUp]), [`Worlds · ${placeText({ city: s.real.location, arena: s.real.arena })}`, s.real.org, s.real.team, s.real.runnerUp]]
      .map(([event, org, name, second]) => `<tr><td>${esc(event)}</td><td>${orgHTML(org, name)}</td><td>${orgHTML(second)}</td><td></td></tr>`);
  return `<section class="tile line-champion">${left}</section><section class="tile"><h3>${t("Tournaments of {season}", { season: esc(s.name) })}</h3>${rows.length ? `<table><thead><tr><th>${t("Event")}</th><th>${t("Winner")}</th><th>${t("Runner-up")}</th><th>${s.run ? t("You") : ""}</th></tr></thead><tbody>${rows.join("")}</tbody></table>` : `<p class="hint">${t("No tournament played yet. Start the season to fill this list.")}</p>`}</section>`;
}

export function timelineView() {
  const { career } = state, team = teamById(career.userTeamId);
  const all = timeline(career.history, live()?.run, team.id, withReal());
  if (!all.length) return { tools: "", html: `<p class="hint">${t("No tournament played yet. Start the season to fill this list.")}</p>` };
  const chosen = all.find((s) => s.key === view.season) ?? all.findLast((s) => s.worlds) ?? all[all.length - 1];
  const last = Math.max(0, all.length - COLUMNS);
  const at = all.indexOf(chosen);
  if (view.from == null) view.from = at < last ? at : last;
  view.from = Math.min(Math.max(0, view.from), last);
  const shown = all.slice(view.from, view.from + COLUMNS), n = shown.length;
  const lines = Math.max(2, ...shown.map((s) => s.majors.length));
  const cell = (ref, cls = "") => `<i class="won-by${cls}${ref && isMine(ref) ? " is-mine" : ""}">${ref ? orgLogo(ref) : ""}</i>`;
  const cols = shown.map((s) => `<button type="button" class="line-col${s === chosen ? " is-on" : ""}${s.run ? "" : " is-real"}" data-hx="season:${esc(s.key)}" aria-pressed="${s === chosen}" aria-label="${esc(s.name)}${s.worlds ? `, ${esc(nameOfTeam(s.worlds))}` : ""}">${cell(s.worlds, " is-worlds")}${Array.from({ length: lines }, (_, i) => cell(s.majors[i])).join("")}<span></span><b>${esc(s.label)}</b></button>`).join("");
  // Place aux Worlds : échelle resserrée vers le bas, une place de podium compte plus que la 15e.
  const y = (p) => 8 + (Math.log(p || 22) / Math.log(22)) * 84;
  const dots = shown.map((s, i) => ({ s, x: ((i + 0.5) / n) * 100 })).filter(({ s }) => s.place != null);
  const place = (s) => (s.place ? eventRange("worlds", s.run.worlds, s.place)[0] : "");
  const career1 = shown.findIndex((s) => s.run);
  const tools = `<p class="line-key"><i></i>${t("Your titles")}</p><label class="line-go">${t("Go to")} <select data-hx-season>${[...all].reverse().map((s) => optionHTML(s.key, s.name, { detail: s.worlds ? nameOfTeam(s.worlds) : "", selected: s === chosen })).join("")}</select></label>${last ? `<span class="hx-pages">${arrow("from", view.from - 10, -1, view.from === 0)}${arrow("from", view.from + 10, 1, view.from === last)}</span>` : ""}`;
  return {
    tools,
    html: `<section class="tile line" style="--n:${n};--lines:${lines}"><div class="line-names"><span>Worlds</span>${Array.from({ length: lines }, (_, i) => `<span>Major ${i + 1}</span>`).join("")}<span>${t("You at Worlds")}</span></div>
      <div class="line-grid">${cols}<svg class="line-curve" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${dots.map(({ s, x }) => `${x.toFixed(2)},${y(s.place).toFixed(1)}`).join(" ")}"/></svg>
      <div class="line-dots" aria-hidden="true">${dots.map(({ s, x }) => `<i class="is-${tierOf(s.place)}" style="left:${x.toFixed(2)}%;top:${y(s.place).toFixed(1)}%">${place(s)}</i>`).join("")}</div>${career1 > 0 ? `<p style="left:${((career1 / n) * 100).toFixed(2)}%">${t("Your career starts")}</p>` : ""}</div></section>
      <div class="line-season">${seasonHTML(chosen, team)}</div>`,
  };
}

/** Filtres, pages et saison choisie. */
export function initHistory(/** @type {HTMLElement} */ el, /** @type {() => void} */ onChange) {
  const set = (key, value) => {
    if (key === "season") view.season = value;
    else if (key === "org") Object.assign(view, { org: value, orgPage: 0 });
    else if (key === "orgSort") Object.assign(view, { orgSort: view.orgSort === value ? "" : value, orgPage: 0 });
    else if (key === "who") Object.assign(view, { who: value, playerPage: 0 });
    else if (key === "trainedSort") Object.assign(view, { trainedSort: value, trainedPage: 0 });
    else view[key] = Number(value);
    onChange();
  };
  el.addEventListener("click", (e) => {
    const button = e.target.closest?.("[data-hx]");
    if (!button || button.disabled) return;
    const at = button.dataset.hx, cut = at.indexOf(":");
    set(at.slice(0, cut), at.slice(cut + 1));
    el.querySelector(`[data-hx="${CSS.escape(at)}"]`)?.focus();
  });
  el.addEventListener("change", (e) => {
    if (!e.target.matches?.("[data-hx-season]")) return;
    view.from = null;
    set("season", e.target.value);
  });
}

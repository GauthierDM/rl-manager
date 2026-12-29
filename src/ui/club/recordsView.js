// Onglet Panthéon : défi en cours, succès, légendes du club, records du club et rivalités.
// Règles : domain/career/challenges.js et domain/history/clubRecords.js.
import { $ } from "../../shared/dom.js";
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { ACHIEVEMENTS, SCENARIOS } from "../../domain/rules/careerRules.js";
import { hallOfFame } from "../../domain/history/clubLegends.js";
import { legendReason } from "./legendText.js";
import { clubRecords, topRivals } from "../../domain/history/clubRecords.js";
import { seasonYear } from "../../domain/history/honours.js";
import { playerNameByIdHTML } from "../components/flag.js";
import { teamLinkHTML } from "../components/teamLink.js";
import { logoHTML } from "../components/logo.js";
import { faceHTML } from "../components/face.js";
import { isTabbed, foldButton } from "../components/fit.js";
import { pagerHTML } from "./homeView.js";
import { findPerson } from "../../domain/history/people.js";
import { rosterGroups } from "./teamSheet.js";
import { honoursView, initHistory, pager, playersView, timelineView, view } from "./historyView.js";
import { coachesView } from "./coachesView.js";
import { trainedView } from "./trainedView.js";
import { clubTotalsHTML, initClubTotals } from "./clubTotals.js";
import { downloadSeasonCard, drawSeasonCard } from "../season/seasonCard.js";

const STATUS = { running: "In progress", won: "Won", lost: "Lost" };
const RECORD_LABEL = { note: "Best season rating", goals: "Most goals in a season", saves: "Most saves in a season" };
const TOTAL_LABEL = { games: "Games played", goals: "Goals", saves: "Saves" };

/** Défi en cours. */
function scenarioHTML() {
  const s = state.career.scenario;
  const rule = s && SCENARIOS[s.id];
  if (!rule) return "";
  return `<section class="panel scenario is-${s.status}"><p class="flow-kicker">${t("Challenge")} · ${t(STATUS[s.status])}</p><h2>${t(rule.label)}</h2><p>${t(rule.help)}</p>
    ${s.status === "running" ? `<p class="hint">${t("Deadline: end of the {year} season.", { year: seasonYear(s.endSeason) })}</p>` : ""}</section>`;
}

// ---------- Ordinateur : les légendes en fanions, sous le plafond de la salle ----------
const PENNANTS = 5;
const CUP = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M14 6h20v12a10 10 0 0 1-20 0zM22 28h4v8h-4zM15 42h18l-3-6H18z"/><path class="cup-ears" d="M14 10H6c0 8 3 11 9 12M34 10h8c0 8-3 11-9 12"/></svg>';

function hallHTML(career, team) {
  const legends = hallOfFame(career, team.id);
  const { season, total } = clubRecords(career, team.id);
  const pages = Math.max(1, Math.ceil(legends.length / PENNANTS));
  view.legendPage = Math.min(Math.max(0, view.legendPage), pages - 1);
  const flags = legends.slice(view.legendPage * PENNANTS, (view.legendPage + 1) * PENNANTS).map((l) => {
    const p = findPerson(l.id)?.person;
    return `<li><span class="fx">${p ? faceHTML(p, "xl") : ""}</span><div><h3>${playerNameByIdHTML(l.id)}</h3><small>${t("legend since {year}", { year: seasonYear(l.since) })}</small><p>${legendReason(l)}</p></div></li>`;
  });
  // Places restantes : ceux qui ont le plus joué pour le club, en retrait tant qu'ils ne sont pas des légendes.
  const games = Object.fromEntries((total.games ?? []).map((x) => [x.id, Math.round(x.value)]));
  const next = [...new Set([...Object.keys(games), ...rosterGroups(team).starters])].filter((id) => !legends.some((l) => l.id === id) && findPerson(id)?.person);
  for (const id of next.slice(0, PENNANTS - flags.length)) flags.push(`<li class="is-waiting"><span class="fx">${faceHTML(findPerson(id)?.person, "xl")}</span><div><h3>${playerNameByIdHTML(id)}</h3><small>${t("Not a legend yet")}</small><p>${games[id] ? t("{n} games for the club", { n: games[id] }) : t("First season at the club")}</p></div></li>`);
  while (flags.length < PENNANTS) flags.push(`<li class="is-free"><p>${t("Free place")}</p></li>`);
  const done = career.achievements ?? {};
  const cups = Object.entries(ACHIEVEMENTS).map(([k, a]) => `<li${done[k] ? ' class="is-won"' : ""} title="${esc(t(a.help))}">${CUP}<b>${t(a.label)}</b><small>${done[k] ? seasonYear(done[k]) : t(a.help)}</small></li>`).join("");
  const best = Object.entries(RECORD_LABEL).map(([k, label]) => {
    const r = season[k], p = r && findPerson(r.id)?.person;
    return `<section class="tile hall-record"><h3>${t(label)}</h3>${r ? `<b>${k === "note" ? r.value.toFixed(2) : r.value}</b><p>${p ? faceHTML(p) : ""}<span>${playerNameByIdHTML(r.id)}, ${seasonYear(r.season)}</span></p>` : `<p class="hint">${t("Your first records arrive at the end of the season.")}</p>`}</section>`;
  }).join("");
  const rivals = topRivals(career, 3).map((r) => `<li>${logoHTML(teamById(r.teamId))}<b>${teamLinkHTML(r.teamId)}</b><strong>${r.w}</strong><i><s style="width:${((100 * r.w) / (r.w + r.l)).toFixed(1)}%"></s></i><strong>${r.l}</strong></li>`).join("");
  const totals = clubTotalsHTML(career, team);
  const years = playedSeasons().length;
  const s = career.scenario, rule = s && SCENARIOS[s.id];
  return `<div class="hall"><div class="hall-roof"><h2 class="visually-hidden">${t("Club legends")}</h2><ul class="pennants">${flags.join("")}</ul></div>
      <div class="hall-row">${best}<section class="tile hall-rivals"><header><h3>${t("Rivalries")}</h3>${totals ? foldButton("hall-totals", t("Club totals")) : ""}</header>${rivals ? `<ul>${rivals}</ul>` : `<p class="hint">${t("Meet the same team three times to start a rivalry.")}</p>`}</section></div>
      <section class="tile hall-cups"><header><h3>${t("Achievements")}</h3><span>${Object.keys(done).length} / ${Object.keys(ACHIEVEMENTS).length}</span>${years ? `<button type="button" class="btn btn--quiet" data-season-cards>${t("Season cards ({n})", { n: years })}</button><button type="button" class="btn btn--quiet" data-rewind>${t("Watch the recap again")}</button>` : ""}${rule ? `<p>${t("Challenge")} : <b>${t(rule.label)}</b>, ${t(STATUS[s.status]).toLowerCase()}. ${t(rule.help)}</p>` : ""}</header><ul>${cups}</ul></section></div>
    ${totals ? `<dialog id="hall-totals" class="fold hall-totals"><div class="fold-body">${totals}</div></dialog>` : ""}`;
}

let album = null;
let albumPage = 0;
const CARDS = 4; // cartes par page : elles restent lisibles, sans défilement sur ordinateur
/** Toutes les saisons jouées, archivées comprises, la dernière d'abord. */
const playedSeasons = () => state.career.history.filter((h) => h.splits && teamById(h.userTeamId ?? state.career.userTeamId)).reverse();

/** Cartes de toutes les saisons jouées. Un clic télécharge l'image. */
function openAlbum() {
  album ??= document.body.appendChild(Object.assign(document.createElement("dialog"), { className: "fold album" }));
  albumPage = 0;
  drawAlbum();
  album.showModal();
}

function drawAlbum() {
  const all = playedSeasons(), seasons = all.slice(albumPage * CARDS, (albumPage + 1) * CARDS);
  album.innerHTML = `<div class="fold-body"><button type="button" class="btn btn--quiet fold-close" data-fold-close>${t("Close")}</button><h2>${t("Your season cards")} <span class="dim">${all.length}</span></h2><div class="album-cards">${seasons.map((h, i) => `<button type="button" data-card="${i}" aria-label="${t("Download the card of {year}", { year: seasonYear(h.season) })}"></button>`).join("")}</div>${pagerHTML("album-page", albumPage, Math.ceil(all.length / CARDS))}</div>`;
  album.onclick = (e) => {
    const page = e.target.closest?.("[data-album-page]")?.dataset.albumPage;
    if (page != null) {
      albumPage = Number(page);
      return drawAlbum();
    }
    const i = e.target.closest?.("[data-card]")?.dataset.card;
    if (i != null) downloadSeasonCard(seasons[Number(i)]);
  };
  const slots = [...album.querySelectorAll("[data-card]")]; // pris avant le dessin : une page tournée trop vite ne mélange rien
  seasons.forEach(async (h, i) => slots[i].replaceChildren(await drawSeasonCard(h)));
}

/** Au-delà de cinq légendes : flèches en haut à droite, comme dans les autres onglets. */
function legendPager(career, team) {
  const arrows = pager("legendPage", view.legendPage, PENNANTS, hallOfFame(career, team.id).length);
  return arrows && `<span>${t("Club legends")}</span>${arrows}`;
}

/** Onglets du Panthéon : le club, les joueurs titrés, ceux du manager, les coachs et les orgs, puis la frise. */
const VIEWS = { players: playersView, trained: trainedView, coaches: coachesView, honours: honoursView, timeline: timelineView };
let shown = "club";
function barHTML(tools) {
  const tabs = [["club", t("The club")], ["players", t("Players")], ["trained", t("Your players")], ["coaches", t("Coaches")], ["honours", t("Titles")], ["timeline", t("Timeline")]];
  return `<header class="pantheon-bar"><div class="seg-pills">${tabs.map(([k, label]) => `<button type="button" data-pantheon="${k}" aria-pressed="${k === shown}">${label}</button>`).join("")}</div><div class="pantheon-tools">${tools}</div></header>`;
}

/** Onglets du Panthéon et cartes de saison. */
export function initRecords() {
  initHistory($("records"), () => renderRecords());
  initClubTotals($("records"), () => teamById(state.career.userTeamId));
  $("records").addEventListener("click", (e) => {
    if (e.target.closest?.("[data-season-cards]")) return openAlbum();
    const tab = e.target.closest?.("[data-pantheon]")?.dataset.pantheon;
    if (tab) {
      shown = tab;
      renderRecords();
      return void $("records").querySelector(`[data-pantheon="${tab}"]`)?.focus();
    }
  });
}

export function renderRecords() {
  const { career } = state;
  const team = teamById(career.userTeamId);
  $("records").dataset.view = shown;
  if (VIEWS[shown]) {
    const { tools, html } = VIEWS[shown]();
    $("records").innerHTML = `${barHTML(tools)}${html}`;
    // Téléphone : la frise défile de côté, elle s'ouvre sur la saison choisie.
    const line = $("records").querySelector(".line"), on = line?.querySelector(".is-on");
    if (on) line.scrollLeft = on.offsetLeft - line.clientWidth / 2;
    // Et les coachs, sur leurs dernières saisons.
    const eras = $("records").querySelector(".eras");
    if (eras) eras.scrollLeft = eras.scrollWidth;
    return;
  }
  if (isTabbed()) return void ($("records").innerHTML = barHTML(legendPager(career, team)) + hallHTML(career, team));
  const done = career.achievements ?? {};
  const badges = Object.entries(ACHIEVEMENTS).map(([k, a]) => `<li class="badge${done[k] ? " is-done" : ""}"><b>${t(a.label)}</b><small>${t(a.help)}</small>${done[k] ? `<span>${seasonYear(done[k])}</span>` : ""}</li>`).join("");
  // Légendes désignées par le jeu : maillot accroché une fois à la retraite, et la raison en une phrase.
  const shirts = hallOfFame(career, team.id).map((l) => {
    const retired = career.retired?.[l.id];
    const worlds = l.worlds ? `${"★".repeat(l.worlds)} · ` : "";
    return `<li class="shirt${retired ? " is-hung" : ""}"><svg viewBox="0 0 64 56" aria-hidden="true"><path d="M20 4 4 14l7 13 7-4v29h28V23l7 4 7-13L44 4c-2 5-7 8-12 8S22 9 20 4z"/></svg><b>${playerNameByIdHTML(l.id)}</b><small>${worlds}${t("legend since {year}", { year: seasonYear(l.since) })}</small><p>${esc(legendReason(l))}</p>${retired ? `<small>${t("Shirt retired")}</small>` : ""}</li>`;
  }).join("");
  const { season, total } = clubRecords(career, team.id);
  const best = Object.entries(season).filter(([, r]) => r).map(([k, r]) => `<tr><th scope="row">${t(RECORD_LABEL[k])}</th><td>${playerNameByIdHTML(r.id)}</td><td class="num"><b>${k === "note" ? r.value.toFixed(2) : r.value}</b></td><td class="num dim">${seasonYear(r.season)}</td></tr>`).join("");
  const totals = Object.entries(total).filter(([, l]) => l.length).map(([k, l]) => `<div><h4>${t(TOTAL_LABEL[k])}</h4><ol class="life-list">${l.map((x) => `<li><span>${playerNameByIdHTML(x.id)}</span><b>${x.value}</b></li>`).join("")}</ol></div>`).join("");
  const rivals = topRivals(career).map((r) => `<li><span class="cell-team">${logoHTML(teamById(r.teamId))} ${teamLinkHTML(r.teamId)}</span><b>${r.w} – ${r.l}</b></li>`).join("");
  $("records").innerHTML = `${barHTML("")}${scenarioHTML()}
    <section class="panel"><h2>${t("Achievements")} <span class="dim">${Object.keys(done).length} / ${Object.keys(ACHIEVEMENTS).length}</span></h2><ul class="badges">${badges}</ul></section>
    <section class="panel"><h2>${t("Club legends")}</h2>${shirts ? `<ul class="shirts">${shirts}</ul>` : `<p class="hint">${t("The game names a club legend when a player has left his mark: many games, titles, a record season, loyalty. When he retires, his shirt hangs here.")}</p>`}</section>
    <section class="panel"><h2>${t("Club records")}</h2>${best ? `<table class="sheet"><tbody>${best}</tbody></table><div class="life-cards">${totals}</div>` : `<p class="hint">${t("Your first records arrive at the end of the season.")}</p>`}</section>
    <section class="panel"><h2>${t("Rivalries")}</h2>${rivals ? `<p class="hint">${t("Series won and lost against the teams you meet the most.")}</p><ul class="life-list">${rivals}</ul>` : `<p class="hint">${t("Meet the same team three times to start a rivalry.")}</p>`}</section>`;
}

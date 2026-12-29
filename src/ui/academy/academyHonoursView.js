// @ts-check
// Palmarès de l'académie (Gauthier, 28/12/2026, maquette « le mur ») : une ligne par année, ses trophées et le trio qui les a gagnés ;
// à droite, les records et les joueurs formés devenus pros. L'autre vue classe toutes les académies de la carrière.
// Affichage seulement : règles dans domain/academy/academyHonours.js.
import { liveRun } from "../../app/liveSeason.js";
import { state, teamById } from "../../app/state.js";
import { esc, ordinal } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { overall } from "../../infra/persistence/loader.js";
import { seasonYear } from "../../domain/history/honours.js";
import { playerTitles } from "../../domain/history/titles.js";
import { ACADEMY } from "../../domain/rules/economy.js";
import { academyFeats, bestAcademies, rlcsStarters, titlesElsewhere, trophyWall } from "../../domain/academy/academyHonours.js";
import { academyClubId, teamName } from "../../domain/academy/academy.js";
import { academyRecordsOf } from "../../domain/academy/academyRecap.js";
import { countTitles } from "../../domain/academy/academyRecords.js";
import { pagerHTML } from "../club/homeView.js";
import { academyCupSvg } from "../components/academyCup.js";
import { faceHTML } from "../components/face.js";
import { isTabbed } from "../components/fit.js";
import { playerNameHTML } from "../components/flag.js";
import { logoHTML } from "../components/logo.js";
import { teamLinkHTML, tierClass } from "../components/teamLink.js";

/** @typedef {import("../../domain/academy/academyHonours.js").WallYear} WallYear */
/** @typedef {import("../../domain/academy/academyRecords.js").AcademyRecord} AcademyRecord */

const YEARS_PER_PAGE = 4;
const RANKING_ROWS = 16;
const PROS_SHOWN = 4;
const CUP_SIZE = { worlds: 5.6, major: 4.5, open: 3.7 };
/** Une année à plus de trophées que ça : ils rapetissent pour tenir sur la ligne. */
const ROOMY_CUPS = 5;

/** Vue affichée : votre académie ou toutes. @type {"mine" | "all"} */
let scope = "mine";
let page = 0;

/** « Finaliste de l'Open », « 3e d'un Major »… : le meilleur résultat d'une année sans titre. */
export function placeText(/** @type {{ kind: string, place: number }} */ { kind, place }) {
  const event = t({ open: "Academy Open", major: "Academy Major", worlds: "Academy Worlds" }[kind] ?? kind);
  return place === 1 ? t("Winner, {event}", { event }) : place === 2 ? t("Runner-up, {event}", { event }) : t("{place} place, {event}", { place: ordinal(place), event });
}

/** Nom court d'un titre, sous son trophée. */
const titleName = (/** @type {import("../../domain/academy/academyRecords.js").AcademyTitle} */ x) => (x.kind === "worlds" ? t("Worlds title") : tr(x.title));

function yearRow(/** @type {WallYear} */ { season, titles, trio, best }, /** @type {any} */ team) {
  const scale = titles.length > ROOMY_CUPS ? ROOMY_CUPS / titles.length : 1;
  const cups = titles.map((x) => `<li>${academyCupSvg(x.kind, +(CUP_SIZE[x.kind] * scale).toFixed(2))}<span>${esc(titleName(x))}</span></li>`).join("");
  const faces = trio.map((p) => faceHTML(p, "xl", { team, yearsAgo: state.career.season - season })).join("");
  return `<li class="wall-year"><strong>${seasonYear(season)}</strong>${cups ? `<ul>${cups}</ul>` : `<p>${best ? t("{result}, no title that year", { result: placeText(best) }) : t("No title that year")}</p>`}<div class="wall-trio" role="img" aria-label="${esc(trio.map((p) => p.name).join(", "))}">${faces}</div></li>`;
}

function featsHTML(/** @type {AcademyRecord | undefined} */ rec) {
  const elsewhere = titlesElsewhere(academyRecordsOf(state.career), state.career.history, state.career.userTeamId);
  const { youngest, mostTitles, bestYear, streak, bestNote } = academyFeats(rec);
  const sales = (rec?.exits ?? []).filter((e) => e.kind === "sold" && e.fee).sort((a, b) => (b.fee ?? 0) - (a.fee ?? 0))[0];
  const rows = [
    youngest && [t("Youngest champion"), t("{name}, {age} y.o.", { name: youngest.name, age: youngest.age ?? 0 })],
    mostTitles && [t("Most titles"), `${mostTitles.name}, ${mostTitles.titles}`],
    streak && [t("Longest streak"), t("{n} wins, {year}", { n: streak.streak ?? 0, year: seasonYear(streak.season) })],
    bestNote && [t("Best note"), t("{name}, {note} in {year}", { name: bestNote.name, note: bestNote.note.toFixed(2), year: seasonYear(bestNote.season) })],
    bestYear && [t("Best season"), t(bestYear.titles.length > 1 ? "{year}, {n} titles" : "{year}, 1 title", { year: seasonYear(bestYear.season), n: bestYear.titles.length })],
    sales && [t("Biggest sale"), `${sales.name}, $${sales.fee}K`],
    elsewhere && [t("Won with your former clubs"), t(elsewhere > 1 ? "{n} titles" : "1 title", { n: elsewhere })],
  ].filter((x) => Array.isArray(x));
  return `<section><h3>${t("Records")}</h3>${rows.length ? `<dl class="wall-feats">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>` : `<p class="hint">${t("The first title opens the record book.")}</p>`}</section>`;
}

/** Joueurs promus ou vendus encore en activité, les meilleurs d'abord, avec leurs titres RLCS. */
function trainedHTML(/** @type {AcademyRecord | undefined} */ rec) {
  const ids = [...new Set([...(rec?.promoted ?? []), ...(rec?.exits ?? []).filter((e) => e.kind === "sold")].map((p) => p.id))];
  const pros = ids.map((id) => state.players[id]).filter(Boolean).sort((a, b) => overall(b) - overall(a)).slice(0, PROS_SHOWN);
  if (!pros.length) return `<section><h3>${t("Trained here, now pros")}</h3><p class="hint">${t("Nobody yet. Promote or sell a young player and he will show up here.")}</p></section>`;
  const titles = new Map(playerTitles(state.career.history ?? [], liveRun(), { withReal: false }).map((x) => [x.id, x.worlds + x.majors + x.opens]));
  const rows = pros.map((p) => {
    const team = state.teams.find((x) => x.playerIds.includes(p.id));
    const won = titles.get(p.id) ?? 0;
    const note = won ? t(won > 1 ? "{n} RLCS titles" : "1 RLCS title", { n: won }) : "";
    return `<li>${faceHTML(p)}<span><b>${playerNameHTML(p)}</b><small>${[team ? esc(team.name) : t("Free agent"), note].filter(Boolean).join(", ")}</small></span><strong class="${tierClass(Math.round(overall(p)))}">${Math.round(overall(p))}</strong></li>`;
  });
  return `<section><h3>${t("Trained here, now pros")}</h3><ul>${rows.join("")}</ul></section>`;
}

const scopePills = () => `<div class="seg-pills" role="group" aria-label="${esc(t("Trophy wall"))}">${[["mine", t("Your academy")], ["all", t("All academies")]].map(([key, label]) => `<button type="button" data-honours="${key}" aria-pressed="${key === scope}">${label}</button>`).join("")}</div>`;

function wallTitle(/** @type {{ worlds: number, total: number }} */ { worlds, total }) {
  if (!total) return t("The wall is waiting for its first trophy");
  const all = t(total > 1 ? "{n} titles" : "1 title", { n: total });
  return worlds ? t(worlds > 1 ? "{titles}, including {n} Worlds" : "{titles}, including a Worlds", { titles: all, n: worlds }) : all;
}

function mineHTML(/** @type {any} */ team, /** @type {AcademyRecord | undefined} */ rec, /** @type {string} */ alumni) {
  const years = trophyWall(rec);
  const pages = isTabbed() ? Math.ceil(years.length / YEARS_PER_PAGE) : 1;
  page = Math.min(page, Math.max(0, pages - 1));
  const shown = pages > 1 ? years.slice(page * YEARS_PER_PAGE, (page + 1) * YEARS_PER_PAGE) : years;
  const wall = shown.length ? `<ol class="wall">${shown.map((y) => yearRow(y, team)).join("")}</ol>` : `<p class="wall-empty">${t("Your academy has not finished a season yet. Every season gets its row here, with its trophies and the trio that won them.")}</p>`;
  return `<div class="race"><section class="race-main"><header><h2>${wallTitle(countTitles(rec?.titles ?? []))}</h2>${pages > 1 ? pagerHTML("honours-page", page, pages) : ""}${scopePills()}</header>${wall}</section>
    <aside class="race-side wall-side">${featsHTML(rec)}${trainedHTML(rec)}${alumni}</aside></div>`;
}

function allHTML(/** @type {string} */ mineId, /** @type {Record<string, AcademyRecord>} */ records) {
  const list = bestAcademies(records, rlcsStarters(state.career.history, liveRun()?.seasonStats));
  const at = list.findIndex((x) => x.teamId === mineId);
  const max = list[0]?.points ?? 1;
  // Votre académie reste visible, avec son vrai rang, même loin dans le classement.
  const shown = list.map((x, i) => ({ ...x, rank: i + 1 })).filter((x) => x.rank <= (at >= RANKING_ROWS ? RANKING_ROWS - 1 : RANKING_ROWS) || x.teamId === mineId);
  const rows = shown.map((x) => {
    const club = teamById(academyClubId(x.teamId));
    const cups = /** @type {const} */ (["worlds", "major", "open"]).filter((k) => x[k]).map((k) => `<span title="${esc(t({ worlds: "Academy Worlds", major: "Academy Major", open: "Academy Open" }[k]))}">${academyCupSvg(k, 1.3)}${x[k]}</span>`).join("");
    return `<li class="${x.teamId === mineId ? "is-mine" : ""}"><span>${x.rank}</span>${club ? logoHTML(club) : "<span></span>"}<b>${club?.id === x.teamId ? teamLinkHTML(club) : esc(teamName(x.teamId))}</b><div><i style="width:${((60 * x.points) / max).toFixed(1)}%"></i><em>${x.points}</em><span class="rank-cups">${cups}</span></div></li>`;
  }).join("");
  const { points, starterGames } = ACADEMY.ranking;
  const scale = [[t("Academy Worlds"), points.worlds], [t("Academy Major"), points.major], [t("Academy Open"), points.open], [t("Player trained, now an RLCS starter"), points.trained]];
  const mine = list[at];
  return `<div class="race"><section class="race-main"><header><h2>${t("The best academies")}</h2>${scopePills()}</header>${rows ? `<ol class="race-bars academy-ranking">${rows}</ol>` : `<p class="wall-empty">${t("No academy has scored yet. The first title of the circuit opens the ranking.")}</p>`}</section>
    <aside class="race-side wall-side"><section><h3>${esc(teamName(mineId))}</h3>${mine ? `<p class="race-rank">${at + 1}</p><p>${t("out of {n} academies with points", { n: list.length })}</p><p class="hint">${t(mine.trained > 1 ? "{n} players trained became RLCS starters" : "{n} player trained became an RLCS starter", { n: mine.trained })}</p>` : `<p class="hint">${t("No points yet.")}</p>`}</section>
      <section><h3>${t("How points are counted")}</h3><dl class="wall-feats">${scale.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl><p class="hint">${t("Since the start of the career. An RLCS starter has played {n} games in a season.", { n: starterGames })}</p></section></aside></div>`;
}

/** Vrai si l'onglet a quelque chose à montrer sans académie ouverte : un bilan passé, ou d'autres académies. */
export const hasHonours = () => Boolean(state.career && Object.keys(academyRecordsOf(state.career)).length);

/** Page « Palmarès ». academyId : l'académie du club ou son antenne ; alumni : bouton et fenêtre des anciens, fournis par academyView.js. */
export function honoursHTML(/** @type {any} */ team, /** @type {string} */ academyId, alumni = "") {
  const records = academyRecordsOf(state.career);
  return scope === "all" ? allHTML(academyId, records) : mineHTML(team, records[academyId], alumni);
}

/** Clic sur le choix de la vue ou une page du mur. @returns {boolean} vrai s'il faut redessiner */
export function onHonoursClick(/** @type {HTMLElement} */ target) {
  const next = target.closest("[data-honours]")?.getAttribute("data-honours");
  const nextPage = target.closest("[data-honours-page]")?.getAttribute("data-honours-page");
  if (next) scope = next === "all" ? "all" : "mine";
  if (nextPage) page = Number(nextPage);
  return Boolean(next || nextPage);
}


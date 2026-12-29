// @ts-check
// Carnet d'un jeune (Gauthier, 28/12/2026, maquette « le carnet ») : une page par saison à l'académie, avec sa progression,
// ses coéquipiers, son meilleur résultat, un moment et ses trophées. Affichage seulement (domain/academy/academyHonours.js notebookPages).
import { state, teamById } from "../../app/state.js";
import { academyClubId, academyTeamId, teamName } from "../../domain/academy/academy.js";
import { esc, formatMoney } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { overall } from "../../infra/persistence/loader.js";
import { seasonYear } from "../../domain/history/honours.js";
import { POSITIONS } from "../../domain/rules/playerRules.js";
import { positionOf } from "../../domain/players/positions.js";
import { notebookPages } from "../../domain/academy/academyHonours.js";
import { academyRecordsOf } from "../../domain/academy/academyRecap.js";
import { countTitles } from "../../domain/academy/academyRecords.js";
import { pagerHTML } from "../club/homeView.js";
import { academyCupSvg } from "../components/academyCup.js";
import { faceHTML } from "../components/face.js";
import { playerNameHTML } from "../components/flag.js";
import { tierClass } from "../components/teamLink.js";
import { placeText } from "./academyHonoursView.js";

/** @typedef {import("../../domain/academy/academyHonours.js").NotebookPage} NotebookPage */

const SEASONS_PER_PAGE = 4;
/** Page affichée, à partir de la plus récente ; remise à zéro à l'ouverture d'un carnet. */
let page = 0;
export const resetNotebook = () => void (page = 0);

/** Le moment de l'année : titre mondial, premier titre, prêt chez les pros, potentiel gagné, première saison. */
function momentText(/** @type {NotebookPage} */ { year, titles, firstTitle }, /** @type {boolean} */ first) {
  const worlds = titles.find((x) => x.kind === "worlds");
  if (year.mvps?.includes("worlds")) return t("Best player of the academy Worlds");
  const rival = (/** @type {any} */ x) => teamById(x.runnerUp ?? "")?.name ?? x.rival ?? "";
  if (worlds) return rival(worlds) ? t("World champion, against {team} in the final", { team: rival(worlds) }) : t("Academy world champion");
  if (year.loan) return t("On loan at {team}: {games} games, note {note}", { team: teamById(year.loan.teamId)?.name ?? year.loan.teamId, games: year.loan.games, note: year.loan.note?.toFixed(2) ?? "–" });
  if (firstTitle) return rival(firstTitle) ? t("His first title, against {team}", { team: rival(firstTitle) }) : t("His first title");
  if (year.mvps?.length) return t(year.mvps.length > 1 ? "Best player of {n} events" : "Best player of an event", { n: year.mvps.length });
  if (year.boosts) return t("+{n} potential thanks to the circuit", { n: year.boosts });
  return first ? t("His first season in the academy") : "";
}

function pageHTML(/** @type {NotebookPage} */ entry, /** @type {boolean} */ first, /** @type {boolean} */ now) {
  const { year, from, mates, titles, best } = entry;
  const club = teamById(academyClubId(year.teamId ?? ""));
  const elsewhere = year.teamId && year.teamId !== academyTeamId() ? `<p class="hint">${t("{team} academy", { team: esc(teamName(year.teamId)) })}</p>` : "";
  const played = year.opens.length + year.majors.length + (year.worlds ? 1 : 0);
  const { stats } = year;
  const level = year.ovr ? `<div class="note-bar" role="img" aria-label="${esc(t("From {from} to {to} OVR", { from, to: year.ovr }))}"><i style="width:${year.ovr}%"></i><u style="width:${Math.min(from, year.ovr)}%"></u></div><p class="note-level"><span>${t("{n} at the start of the season", { n: from })}</span><b>${year.ovr}</b></p>` : "";
  const faces = mates.map((p) => faceHTML(p, "m", { team: club, yearsAgo: state.career.season - year.season })).join("");
  const moment = momentText(entry, first);
  const count = countTitles(titles);
  const cups = /** @type {const} */ (["open", "major", "worlds"]).filter((kind) => count[kind]).map((kind) => `<li>${academyCupSvg(kind, 2.9)}<b>${count[kind] > 1 ? `×${count[kind]}` : ""}</b><small>${t({ open: "Open", major: "Major", worlds: "Worlds title" }[kind])}</small></li>`).join("");
  return `<section class="note-page${now ? " is-now" : ""}"><header><h3>${seasonYear(year.season)}</h3><span>${t("{age} y.o.", { age: year.age })}</span></header>${elsewhere}
    <div>${level}</div>
    <p>${played ? t(played > 1 ? "Starter, {n} events" : "Starter, 1 event", { n: played }) : t("On the bench")}${stats?.series ? `<small>${t("{won} wins in {n} series, {goals} goals, note {note}", { won: stats.won, n: stats.series, goals: stats.goals, note: (stats.score / (stats.games || 1)).toFixed(2) })}</small>` : ""}</p>
    ${faces ? `<p class="note-mates">${faces}<span>${esc(mates.map((p) => p.name).join(", "))}<small>${t("at his side")}</small></span></p>` : ""}
    ${best ? `<p class="note-best"><small>${t("Best result")}</small><b>${esc(placeText(best))}</b></p>` : ""}
    ${moment ? `<p>${esc(moment)}</p>` : ""}
    ${cups ? `<ul>${cups}</ul>` : `<p class="note-none">${t(now ? "No title yet" : "No title")}</p>`}</section>`;
}

/**
 * Page entière du carnet.
 * @param {any} kid jeune, ou ancien (alumnus : log et join)
 * @param {{ present: boolean, action?: string }} opts present : encore à l'académie ; action : bouton « Son avenir »
 */
export function notebookHTML(kid, { present, action = "" }) {
  const pages = notebookPages(kid.log ? { ...kid, academyLog: kid.log, academyJoin: kid.join } : kid, academyRecordsOf(state.career));
  const count = Math.ceil(pages.length / SEASONS_PER_PAGE);
  page = Math.min(page, Math.max(0, count - 1));
  const end = pages.length - page * SEASONS_PER_PAGE;
  const shown = pages.slice(Math.max(0, end - SEASONS_PER_PAGE), end);
  const join = kid.academyFirst ?? kid.academyJoin ?? kid.join;
  const level = kid.stats ? Math.round(overall(kid)) : kid.ovr;
  const about = [
    t("{age} y.o.", { age: kid.age }),
    kid.stats ? t(POSITIONS.label[positionOf(kid)]).split(" · ")[0] : "",
    join ? t("joined in {year} at {age}", { year: seasonYear(join.season), age: join.age }) : "",
    kid.contract?.salary ? t("{salary} per season", { salary: formatMoney(kid.contract.salary) }) : "",
  ].filter(Boolean).join(", ");
  const figure = (/** @type {number} */ n, /** @type {string} */ label) => `<p><b class="${tierClass(n)}">${n}</b><span>${label}</span></p>`;
  return `<article class="notebook"><header><span class="note-face">${faceHTML(kid, "xl")}</span><div><h2>${playerNameHTML(kid)}</h2><p>${about}</p></div>
      ${count > 1 ? pagerHTML("notebook-page", page, count) : ""}${figure(level, t(present ? "today" : "when he left"))}${figure(kid.potential, t("potential"))}
      <div class="note-acts">${action}<button type="button" class="btn btn--quiet" data-notebook-close>${t("Back")}</button></div></header>
    ${shown.length ? `<div class="note-pages">${shown.map((p) => pageHTML(p, p === pages[0], p.year.season === state.career.season)).join("")}</div>` : `<p class="wall-empty">${t("No academy circuit event played yet.")} ${t("His first season gets its page after the first event.")}</p>`}</article>`;
}

/** Le même carnet dans la fiche d'un pro passé par une académie (onglet « Formation ») : ses dernières saisons de jeune. */
export function notebookPagesHTML(/** @type {any} */ p) {
  const pages = notebookPages(p, academyRecordsOf(state.career));
  return `<div class="notebook notebook--sheet"><div class="note-pages">${pages.slice(-SEASONS_PER_PAGE).map((x) => pageHTML(x, x === pages[0], false)).join("")}</div></div>`;
}

/** @returns {boolean} vrai s'il faut redessiner */
export function onNotebookClick(/** @type {HTMLElement} */ target) {
  const next = target.closest("[data-notebook-page]")?.getAttribute("data-notebook-page");
  if (next) page = Number(next);
  return Boolean(next);
}

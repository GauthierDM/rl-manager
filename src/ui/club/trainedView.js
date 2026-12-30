// Panthéon, onglet Vos joueurs : les meilleurs joueurs passés sous les ordres du manager (Gauthier, 28/12/2026).
// Cinq grandes cartes, les suivants en liste. Lecture seule, calcul dans domain/history/trainedPlayers.js.
import { state, teamById } from "../../app/state.js";
import { t } from "../../shared/i18n/i18n.js";
import { findPerson } from "../../domain/history/people.js";
import { trainedPlayers } from "../../domain/history/trainedPlayers.js";
import { coachingOf } from "../../domain/clubs/coachInfluence.js";
import { ovrOf } from "../../domain/players/players.js";
import { faceHTML } from "../components/face.js";
import { playerNameByIdHTML } from "../components/flag.js";
import { bracketColors } from "../components/teamColor.js";
import { tierClass } from "../components/teamLink.js";
import { trophyTip } from "./trophyTip.js";
import { cup, LOCKERS, orgLogo, pager, pills, PLAYERS_PER_PAGE, teamOf, view } from "./historyView.js";

const CUPS = /** @type {const} */ (["worlds", "majors", "opens"]);
const signed = (n) => (n == null ? "–" : n > 0 ? `+${n}` : String(n));
const seasonsText = (n) => t(n === 1 ? "1 season" : "{n} seasons", { n });
const refOf = (x) => teamOf(x.clubs[0])?.id ?? x.clubs[0];
const faceOf = (x) => faceHTML(findPerson(x.id)?.person, "xl", { team: teamOf(x.clubs[0]) ?? undefined, yearsAgo: Math.max(0, state.career.season - x.last) });
const clubsHTML = (x) => `<span class="clubs">${x.clubs.slice(0, 3).map(orgLogo).join("")}</span>`;

/** Note de coaching d'un ancien joueur devenu coach (en poste, libre, d'académie ou retiré du métier), sinon null. */
function coachingNow(id) {
  const p = findPerson(id)?.person;
  return p?.role !== "coach" ? null : p.stats ? coachingOf(p) : p.coaching ?? null;
}
const levelTitle = (x) => t(x.coach ? "Coaching" : "Level");
const coachTag = (x) => (x.coach ? ` · ${t("Coach")}` : "");

/** Grande carte : son niveau et son club d'abord, puis ce qu'il a gagné avec le manager. */
function cardHTML(x, rank, color) {
  const won = CUPS.filter((k) => x[k]).map((k) => trophyTip(`${cup(k)}<b>${x[k]}</b>`, x.wins, k)).join("");
  return `<li class="${tierClass(x.level)}" style="--c:${color}"><i class="crest" aria-hidden="true">${orgLogo(x.clubs[0])}</i><em>${rank}</em><strong title="${levelTitle(x)}">${x.level || "–"}</strong>${faceOf(x)}
    <div><h3>${playerNameByIdHTML(x.id)}</h3>${clubsHTML(x)}<p class="life">${seasonsText(x.seasons)}${coachTag(x)}${x.growth ? `<b title="${t("Level gained since he joined you")}">${t("Level")} ${signed(x.growth)}</b>` : ""}</p><p class="won">${won}</p></div></li>`;
}

const rowHTML = (x, rank) => `<li><em>${rank}</em><span class="fx">${faceOf(x)}</span><b>${playerNameByIdHTML(x.id)}</b>${clubsHTML(x)}<small>${seasonsText(x.seasons)}${coachTag(x)}</small><span class="nums">${CUPS.map((k) => (x[k] ? trophyTip(`<b>${x[k]}</b>${cup(k)}`, x.wins, k, "num-cup") : "<i></i><i></i>")).join("")}</span><span class="up" title="${t("Level gained since he joined you")}">${signed(x.growth)}</span><strong class="${tierClass(x.level)}" title="${levelTitle(x)}">${x.level || "–"}</strong></li>`;

export function trainedView() {
  const { career } = state, mine = new Set(teamById(career.userTeamId).playerIds);
  const list = trainedPlayers(career, {
    levelNow: (id) => (mine.has(id) && state.players[id] ? ovrOf(state.players[id]) : null),
    coachingNow,
    trackOf: (id) => state.players[id]?.track ?? [],
  }, view.trainedSort).filter((x) => findPerson(x.id));
  if (!list.length) return { tools: "", html: `<p class="hint">${t("Your players appear here after their first match with you.")}</p>` };
  view.trainedPage = Math.min(Math.max(0, view.trainedPage), Math.ceil(list.length / PLAYERS_PER_PAGE) - 1);
  const from = view.trainedPage * PLAYERS_PER_PAGE, shown = list.slice(from, from + PLAYERS_PER_PAGE);
  const cards = shown.slice(0, LOCKERS), rows = shown.slice(LOCKERS);
  const colors = bracketColors(cards.map(refOf), career.userTeamId);
  const sorts = [["level", t("Level")], ["titles", t("Titles won")], ["growth", t("Progress")], ["seasons", t("Seasons")]];
  return {
    tools: `<span class="dim">${t("Sort by")}</span>${pills("trainedSort", sorts, view.trainedSort)}${pager("trainedPage", view.trainedPage, PLAYERS_PER_PAGE, list.length)}`,
    html: `<ol class="stars trained">${cards.map((x, i) => cardHTML(x, from + i + 1, colors[refOf(x)])).join("")}</ol>${rows.length ? `<ol class="tile stars-list trained-list">${rows.map((x, i) => rowHTML(x, from + LOCKERS + i + 1)).join("")}</ol>` : ""}`,
  };
}

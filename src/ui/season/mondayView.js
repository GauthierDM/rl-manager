// @ts-check
// Le lundi (Gauthier, 28/12/2026, maquette validée) : le résultat de l'équipe première à gauche, celui de l'académie à droite.
// Affiché à la fin d'un événement que l'académie a joué aussi ; le classement et le bracket restent à un bouton (seasonFlow.js).
import { state, teamById } from "../../app/state.js";
import { eventData, liveRun } from "../../app/liveSeason.js";
import { esc, ordinal, sortByPoints, topText } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { academyCircuit } from "../../domain/academy/academy.js";
import { rosterGroups } from "../club/teamSheet.js";
import { eventRange } from "../../domain/competition/placeRange.js";
import { worldsRace } from "../../domain/competition/season/qualification.js";
import { finalHTML } from "../academy/academySeasonView.js";
import { academyCupSvg } from "../components/academyCup.js";
import { faceHTML } from "../components/face.js";
import { playerNameHTML } from "../components/flag.js";
import { teamLinkHTML } from "../components/teamLink.js";

/** @typedef {import("../../domain/academy/academyCircuit.js").CircuitEvent} CircuitEvent */

const FINAL_ID = "monday-final";

/** Événement que l'académie du joueur a joué à cette étape, s'il y en a un. @returns {CircuitEvent | undefined} */
export const academyEventOf = (/** @type {{ stepId: string }} */ view) =>
  academyCircuit().events.find((/** @type {any} */ e) => (e.step ?? e.id) === view.stepId && e.ranking.includes(state.career.userTeamId) && e.lines);

/** Équipe première : dernier score, place, rang dans la région et notes de l'événement. */
function firstTeamHTML(/** @type {any} */ view, /** @type {any} */ team, /** @type {string} */ footer) {
  const last = view.series.at(-1), data = eventData(view);
  const at = data?.ranking?.indexOf(team.id) ?? -1;
  const place = at < 0 ? t("Absent from this event") : at === 0 ? t("Winner of {event}", { event: tr(view.title) }) : t("{place}, {event}", { place: topText(eventRange(view.kind, data, at + 1)), event: tr(view.title) });
  const own = last && (last.a === team.id ? [last.scoreA, last.scoreB] : [last.scoreB, last.scoreA]);
  const rival = last && teamById(last.a === team.id ? last.b : last.a);
  const head = own ? `<div class="monday-score"><b>${own[0]}-${own[1]}</b><p>${esc(place)}<span>${t(own[0] > own[1] ? "Last match won against {team}" : "Beaten by {team}", { team: rival ? teamLinkHTML(rival) : "?" })}</span></p></div>` : `<div class="monday-score"><p>${esc(place)}</p></div>`;
  const run = liveRun()?.run;
  const race = run && worldsRace(run, state.teams);
  const rank = race ? sortByPoints(race.teams.filter((/** @type {any} */ x) => x.region === team.region), race.points).findIndex((/** @type {any} */ x) => x.id === team.id) + 1 : 0;
  const notes = last ? rosterGroups(team).starters.map((id) => /** @type {any} */ (state.players[id])).filter((p) => p?.recent?.length).sort((a, b) => b.recent.at(-1) - a.recent.at(-1)) : [];
  const rows = [
    ...(rank ? [[`${ordinal(rank)}`, t("in {region}, on the season's points", { region: team.region })]] : []),
    ...notes.map((p, i) => [`${playerNameHTML(p)}, ${t("note {note}", { note: p.recent.at(-1).toFixed(2) })}`, i ? "" : t("best of the weekend")]),
  ].map(([a, b]) => `<li><b>${a}</b><span>${b}</span></li>`).join("");
  return `<article class="monday-first"><h3>${t("The first team")}</h3>${head}<ul>${rows}</ul><footer>${footer}</footer></article>`;
}

/** Titre du panneau de l'académie, selon sa place. */
function academyTitle(/** @type {CircuitEvent} */ e, /** @type {number} */ place) {
  if (place === 1) return t(e.kind === "worlds" ? "Meanwhile, the academy is world champion" : "Meanwhile, the academy wins");
  if (place === 2) return t("Meanwhile, the academy loses in the final");
  return t("Meanwhile, the academy finishes {place}", { place: ordinal(place) });
}

function academyHTML(/** @type {CircuitEvent} */ e, /** @type {any} */ team) {
  const mine = team.id, place = e.ranking.indexOf(mine) + 1;
  const academy = state.career.academy;
  const kids = Object.keys(e.lines ?? {}).map((id) => academy?.players.find((/** @type {any} */ p) => p.id === id) ?? state.players[id]).filter(Boolean);
  // Le meilleur jeune au milieu, plus grand.
  kids.sort((a, b) => (e.lines?.[b.id][4] ?? 0) - (e.lines?.[a.id][4] ?? 0));
  const best = kids[0], line = best && e.lines?.[best.id];
  const faces = [kids[1], best, kids[2]].filter(Boolean).map((p) => `<span class="fx${p === best ? " is-best" : ""}">${faceHTML(p, "xl", { team })}</span>`).join("");
  const last = (e.matches ?? []).filter((m) => m.a === mine || m.b === mine).at(-1);
  const [own, other, rivalId] = !last ? [0, 0, ""] : last.a === mine ? [last.scoreA, last.scoreB, last.b] : [last.scoreB, last.scoreA, last.a];
  const rival = esc(e.names[rivalId] ?? "");
  const score = `${own}-${other}`;
  const outcome = !last ? "" : t(last.round === "final" ? "{score} in the final against {team}." : own > other ? "{score} against {team} to finish." : "Out {score} against {team}.", { score, team: rival });
  const hero = !line ? "" : t(e.mvp?.id === best.id ? "{name} is the best player of the event, with {n} goals." : "{name} is the best of the three: note {note}, {n} goals.", { name: esc(best.name), n: line[1], note: line[4].toFixed(2) });
  const boosted = kids.filter((p) => e.boosted?.includes(p.id)).map((p) => esc(p.name)).join(", ");
  const final = academyCircuit().final, replay = final?.event === e.id ? final : null;
  return `<article class="monday-academy"><div class="monday-faces">${faces}</div><div><header><h3>${academyTitle(e, place)}</h3>${place === 1 ? academyCupSvg(e.kind, 4) : ""}</header>
      <p>${outcome} ${hero}</p>${boosted ? `<p class="hint">${t("1 more potential for {kids}.", { kids: boosted })}</p>` : ""}
      <div class="actions">${replay ? `<button type="button" class="btn btn--secondary" data-fold="${FINAL_ID}">${t("Review the final")}</button>` : ""}<button type="button" class="btn btn--quiet" data-act="academySeason">${t("See the academy season")}</button></div></div></article>${replay ? finalHTML(replay, e, FINAL_ID) : ""}`;
}

/** Titre de la page ; un texte par type d'événement, pour les articles en français. */
export const mondayTitle = (/** @type {{ kind: string, title: string }} */ { kind, title }) =>
  (kind === "worlds" ? t("Monday, after the Worlds") : kind === "major" ? t("Monday, after the Major: {event}", { event: tr(title) }) : t("Monday, after {event}", { event: tr(title) }));

/** @param {{ view: any, team: any, event: CircuitEvent, title: string, actions: string, next: string }} x title, actions, next : HTML déjà prêt */
export const mondayHTML = ({ view, team, event, title, actions, next }) =>
  `<div class="monday"><header><h2>${title}</h2>${actions}</header>${firstTeamHTML(view, team, next)}${academyHTML(event, team)}</div>`;

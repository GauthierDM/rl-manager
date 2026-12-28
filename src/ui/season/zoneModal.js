// @ts-check
// Pop-up « dans la zone » (Gauthier, 28/12/2026, maquette 3) : l'équipe de l'utilisateur est en état de grâce pour l'événement.
// Le tirage est celui de toutes les équipes (domain/competition/season/series.js, drawEventForm) : ici, on montre ce qu'il apporte.
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { liveRun, nextSeries } from "../../app/liveSeason.js";
import { lineupIds } from "../../domain/clubs/lineup.js";
import { zoneEffect } from "../../domain/competition/season/series.js";
import { faceHTML } from "../components/face.js";
import { logoHTML } from "../components/logo.js";
import { playSound } from "../components/sound.js";
import { placedNameHTML } from "./eventPlace.js";

/** @type {HTMLDialogElement | null} */
let dialog = null;
const ARROW = '<svg viewBox="0 0 48 24" aria-hidden="true"><path d="M2 12h40M32 3l10 9-10 9"/></svg>';

const gainHTML = (/** @type {string} */ value, /** @type {string} */ label, /** @type {string} */ detail) =>
  `<li><b>${value}</b>${label && ` ${label}`}<small>${detail}</small></li>`;

/** Contenu de la pop-up (exporté pour tests/competition/zone.test.js). */
export function zoneCardHTML(/** @type {any} */ team, /** @type {string} */ eventName, /** @type {number} */ boost) {
  const { before, after, gain, chance } = zoneEffect(team.rating, boost);
  return `<form method="dialog" class="zone-card">
    <header>${logoHTML(team)}<div><h2>${esc(t("{team} is in the zone", { team: team.name }))}</h2><p>${t("Your players play well above their level.")}</p></div></header>
    <div class="zone-jump">
      <div><span>${t("Usual rating")}</span><b>${before}</b></div>${ARROW}
      <div class="is-new"><span>${t("During {event}", { event: placedNameHTML(eventName) })}</span><b>${after}</b></div>
      <div class="zone-trio">${lineupIds(team, state.players).map((/** @type {string} */ id) => faceHTML(state.players[id], "xl")).join("")}</div>
    </div>
    <ul>${gainHTML(`+${gain}`, t("team rating"), t("In every game you play."))}
      ${gainHTML(t("{n}%", { n: chance }), t("chance to win a game"), t("Against a team of your level, instead of 50%."))}
      ${gainHTML(t("Whole event"), "", t("A defeat does not take you out of the zone."))}</ul>
    <button class="btn btn--primary" autofocus>${t("Continue")}</button>
  </form>`;
}

/** Une fois par événement (career.zoneSeen), avant le premier match affiché. */
export function showZone(/** @type {any} */ view) {
  const career = /** @type {any} */ (state.career);
  const key = `${career.season}:${view.stepId}`;
  const boost = liveRun()?.run.hotBoost?.[view.eventName]?.[career.userTeamId];
  if (nextSeries(view)?.id?.startsWith("tb")) return; // barrage : il se joue avant le tournoi, sans ce bonus
  if (!boost || career.zoneSeen === key || document.querySelector("dialog[open]")) return;
  career.zoneSeen = key;
  dialog ??= document.body.appendChild(Object.assign(document.createElement("dialog"), { className: "zone-dialog" }));
  dialog.innerHTML = zoneCardHTML(teamById(career.userTeamId), view.eventName, boost);
  dialog.showModal();
  playSound("title");
}

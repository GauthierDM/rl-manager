// Cérémonie : un Major ou les Worlds gagnés, dans le même décor que les adieux et les légendes (retirementModal.js). L'Utopia Cup et l'Esports World Cup ont leur écran (cupView.js, ewcView.js).
import { placedNameHTML } from "./eventPlace.js";
import { esc } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { seasonYear } from "../../domain/history/honours.js";
import { lineupIds } from "../../domain/clubs/lineup.js";
import { logoHTML } from "../components/logo.js";
import { playerNameByIdHTML } from "../components/flag.js";
import { spotlightHTML } from "../players/retirementModal.js";
import { playSound } from "../components/sound.js";
import { faceHTML } from "../components/face.js";
import { cupWinHTML } from "./cupView.js";
import { ewcWinHTML } from "./ewcView.js";

let dialog = null;
const CUP = '<svg viewBox="0 0 96 96" aria-hidden="true"><path d="M28 12h40v22c0 14-8 24-20 24S28 48 28 34z"/><path d="M28 18H14c0 16 6 24 16 25M68 18h14c0 16-6 24-16 25M48 58v14M32 84h32M38 72h20v12H38z" fill="none"/></svg>';

const CHAMPIONS_LABEL = { worlds: "World champions!", major: "Major champions!" };

/** Une fois par titre (career.titlesSeen). */
export function showTitle(view, winnerId) {
  const { career } = state;
  const key = `${career.season}:${view.stepId}`;
  if (winnerId !== career.userTeamId || !["major", "ewc", "worlds", "challengers"].includes(view.kind) || career.titlesSeen === key || document.querySelector("dialog[open]")) return;
  career.titlesSeen = key;
  const team = teamById(winnerId);
  dialog ??= document.body.appendChild(document.createElement("dialog"));
  if (view.kind === "challengers" || view.kind === "ewc") {
    dialog.className = view.kind === "ewc" ? "cup-win ewc-win" : "cup-win";
    dialog.innerHTML = (view.kind === "ewc" ? ewcWinHTML : cupWinHTML)(team, view.log);
    dialog.showModal();
    return playSound("title");
  }
  dialog.className = "retirement-dialog legend-dialog title-dialog";
  dialog.innerHTML = `${spotlightHTML()}<form method="dialog" class="rm-card is-legend"><p class="event-tag rm-tag"><span>${placedNameHTML(view.title)} ${seasonYear(career.season)}</span></p>
    <div class="title-cup rm-jersey">${CUP}</div><h2 class="rm-title">${t(CHAMPIONS_LABEL[view.kind])}</h2>
    <p class="rm-name">${logoHTML(team)} ${esc(team.name)}</p><div class="face-center">${lineupIds(team, state.players).map((id) => faceHTML(state.players[id], "m")).join("")}</div><p class="event-text">${lineupIds(team, state.players).map((id) => playerNameByIdHTML(id)).join(" · ")}</p>
    <div class="event-actions"><button class="btn btn--primary" autofocus>${t("Continue")}</button></div></form>`;
  dialog.showModal();
  playSound("title");
}

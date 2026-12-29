// Actions hors mercato : presse, tournois d'été, options de carrière, éditeur, entraînement, discussions, recruteurs.
import { state } from "./state.js";
import { isOrg } from "../domain/players/players.js";
import { snapshotWorld } from "../infra/persistence/careerStore.js";
import { closeOffCircuit, playOffCircuit } from "../domain/competition/offCircuit.js";
import { answerFifae, closeFifae, playFifaeRound, startFifae } from "../domain/competition/fifae.js";
import { answerOffer, closeNational, isContinental, isQualifying, playNationalRound, startNationalCup, substitute } from "../domain/competition/national.js";
import { managerReputation } from "../domain/clubs/reputation.js";
import { answerDilemma } from "../domain/career/dilemmas.js";
import { bookMoney, officeOf } from "../domain/clubs/clubOffice.js";
import { answerPressFreely, replyToMailFreely, replyToPostFreely } from "../domain/career/freeReplies.js";
import { startChallenge } from "../domain/career/challenges.js";
import { applyPack, inventEverything } from "../domain/career/customDatabase.js";
import { scoutPlayer, toggleWatch, tryOut } from "../domain/market/scouting.js";
import { setTraining, talkTo, teamLifeOf } from "../domain/clubs/teamLife.js";
import { liveWorld } from "./world.js";
import { windowIsOpen } from "./marketWindow.js";

/** Conférence de presse (domain/career/freeReplies.js) et tournois hors circuit (domain/competition/offCircuit.js). */
export const answerPressQuestion = (id, text) => answerPressFreely(state.career, id, text, { team: state.teams.find((t) => t.id === state.career.userTeamId), players: state.players })?.error ?? null;

/** Réponse sur les réseaux (domain/career/freeReplies.js). */
export const replyOnSocial = (id, text) => replyToPostFreely(state.career, id, text, { team: state.teams.find((t) => t.id === state.career.userTeamId), players: state.players })?.error ?? null;
/** Réponse à un joueur ou au conseil. */
export const replyToMessage = (id, text) => replyToMailFreely(state.career, id, text, { team: state.teams.find((t) => t.id === state.career.userTeamId), players: state.players })?.error ?? null;

export function playCup(id, picks) {
  if (state.career.currentRun) return "The season has started: this tournament is over.";
  const res = playOffCircuit(state.career, liveWorld(), id, picks);
  snapshotWorld(state.career);
  return "error" in res ? res.error : null;
}

export function closeCups() {
  closeFifae(state.career, liveWorld());
  closeNational(state.career, liveWorld());
  closeOffCircuit(state.career, liveWorld());
}

/** Sélectionneur national (domain/competition/national.js) : réponse à l'offre, liste, remplacement, tour suivant. */
export function nationalAction(kind, value) {
  const { career } = state;
  if (career.currentRun && !isQualifying(career) && !isContinental(career)) return "The season has started: this tournament is over.";
  if (kind === "nation") career.nation = value;
  const world = liveWorld();
  const res = kind === "f-accept" || kind === "f-refuse" ? answerFifae(career, world, managerReputation().total, kind === "f-accept")
    : kind === "f-start" ? startFifae(career, world, value)
    : kind === "f-round" ? playFifaeRound(career, world)
    : kind === "accept" || kind === "refuse" ? answerOffer(career, world, managerReputation().total, kind === "accept")
    : kind === "start" ? startNationalCup(career, world, value)
      : kind === "swap" ? substitute(career, world, value)
        : kind === "round" ? playNationalRound(career, world) : null;
  snapshotWorld(career);
  return res?.error ?? null;
}

/**
 * Options choisies à la création : difficulté, défi, base inventée. À appeler avant startCareer.
 * @param {{ difficulty?: string, scenario?: string | null, sacking?: boolean }} options
 */
export function setupCareer({ difficulty = "normal", scenario = null, sacking = true } = {}) {
  const { career } = state;
  career.settings = { difficulty, sacking };
  startChallenge(career, state.teams.find((t) => t.id === career.userTeamId), scenario);
}

export const inventDatabase = () => inventEverything(state.career);

/** Modifications de l'éditeur ou d'un fichier : { error } ou { teams, players }. */
export function changeDatabase(pack) {
  const res = applyPack(state.career, pack);
  snapshotWorld(state.career);
  return res;
}

// Vie de l'équipe (domain/clubs/teamLife.js) : entraînement, capitaine, discussions. À tout moment.
const ownPlayer = (id) => (state.teams.find((t) => t.id === state.career.userTeamId)?.playerIds.includes(id) ? state.players[id] : null);

export function changeTraining(playerId, change) {
  const p = ownPlayer(playerId);
  return p ? setTraining(p, change)?.error ?? null : "Only your own players can be trained.";
}

export function chooseCaptain(playerId) {
  if (playerId && !ownPlayer(playerId)) return "Only your own players can be captain.";
  teamLifeOf(state.career).captainId = playerId || null;
  return null;
}

/** Discussion : { error } ou { result, delta }. */
export function talkToPlayer(playerId, kind) {
  const p = ownPlayer(playerId);
  return p ? talkTo(state.career, p, kind) : { error: "This player is not in your team." };
}

// Recruteurs, joueurs suivis et essais (domain/market/scouting.js).
const anyone = (id) => state.players[id] ?? state.career.prospects?.find((p) => p.id === id) ?? null;

export function watchPlayer(id) {
  const p = anyone(id) ?? state.career.watchlist?.find((w) => w.id === id);
  if (p) toggleWatch(state.career, p);
  return null;
}

export const observePlayer = (id) => {
  const p = anyone(id);
  return p ? scoutPlayer(state.career, p)?.error ?? null : "Unknown player.";
};

/** Essai d'un joueur libre : { error } ou { note, trait }. */
export function trialPlayer(id) {
  if (!windowIsOpen()) return { error: "The transfer window is closed." };
  const p = anyone(id);
  return p ? tryOut(state.career, p, { org: isOrg(state.teams.find((t) => t.id === state.career.userTeamId)) }) : { error: "Unknown player." };
}

/** Choix entre deux tournois : l'issue, puis l'argent et les supporters du club. @returns {{ error: string } | string | null} */
export function chooseDilemma(/** @type {string} */ id, /** @type {string} */ choice) {
  const team = state.teams.find((t) => t.id === state.career.userTeamId);
  const error = answerDilemma(state.career, id, choice, { team, players: state.players });
  if (error) return error.error;
  const { outcome } = state.career.inbox.find((m) => m.id === id);
  if (outcome.cost) bookMoney(state.career, "salaries", -outcome.cost);
  if (outcome.fans && isOrg(team)) officeOf(state.career).fans = Math.min(100, officeOf(state.career).fans + outcome.fans);
  return null;
}

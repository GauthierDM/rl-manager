// @ts-check
// Vrais matchs du circuit académique (Gauthier, 28/12/2026) : chaque série passe par le moteur de match du jeu, avec buts, arrêts et notes.
// À chaque tournoi, une équipe joue un peu au-dessus ou au-dessous de son niveau (ACADEMY.circuit.formSd). Fonctions pures, rng injectable.
import { ACADEMY } from "../rules/economy.js";
import { normalDraw } from "../../shared/random.js";
import { simulateGame } from "../competition/match/matchEngine.js";
import { NOTE_LEVEL, NOTE_WEIGHTS, gameNote } from "../competition/match/stats.js";
import { winChance } from "../competition/season/series.js";
import { ovrOf } from "../players/players.js";

/** @typedef {import("../../shared/random.js").Rng} Rng */
/** @typedef {import("../competition/match/matchEngine.js").GameReport} GameReport */
/** @typedef {{ id: string, name: string, age: number, stats: Record<string, number> }} Starter */
/** @typedef {{ id: string, rating: number, starters: Starter[], amateur?: boolean }} CircuitTeam */
/** @typedef {{ id: string, name: string, teamId: string, series: number, won: number, games: number, goals: number, saves: number, mvps: number, score: number }} EventLine totaux d'un joueur sur l'événement ; score : somme des notes */

/** Une passe décisive dans la note : même poids que chez les pros (match/gameRecorder.js). */
const ASSIST_WEIGHT = 0.6;

/** Ajoute une manche aux lignes des joueurs. Le niveau de l'adversaire est jugé par rapport au plateau de l'événement, pas à celui des pros. */
function addGame(/** @type {Record<string, EventLine>} */ lines, /** @type {GameReport} */ report, /** @type {CircuitTeam[]} */ sides, /** @type {number} */ fieldLevel) {
  const ids = Object.keys(report.lines);
  const raw = Object.fromEntries(ids.map((id) => {
    const l = report.lines[id];
    return [id, NOTE_WEIGHTS.goal * l.goals + NOTE_WEIGHTS.save * l.saves + ASSIST_WEIGHT * l.assists + NOTE_WEIGHTS.point * l.score];
  }));
  const average = ids.reduce((s, id) => s + raw[id], 0) / ids.length || 1;
  for (const id of ids) {
    const side = report.rosters[0].includes(id) ? 0 : 1;
    const line = lines[id], mvp = id === report.mvpId;
    line.games++;
    line.goals += report.lines[id].goals;
    line.saves += report.lines[id].saves;
    if (mvp) line.mvps++;
    line.score += gameNote({ perf: raw[id] / average, won: (side === 0) === report.aWins, mvp, oppRating: NOTE_LEVEL.ref + sides[1 - side].rating - fieldLevel });
  }
}

/**
 * Prépare un événement : forme de chaque équipe, puis de quoi jouer ses séries.
 * @param {CircuitTeam[]} field
 * @param {Rng} rng
 */
export function eventPlayer(field, rng) {
  const byId = Object.fromEntries(field.map((x) => [x.id, x]));
  const level = Object.fromEntries(field.map((x) => [x.id, x.rating + normalDraw(rng) * ACADEMY.circuit.formSd]));
  const fieldLevel = field.reduce((s, x) => s + x.rating, 0) / (field.length || 1);
  /** @type {Record<string, EventLine>} */
  const lines = {};
  for (const team of field) for (const p of team.starters) lines[p.id] = { id: p.id, name: p.name, teamId: team.id, series: 0, won: 0, games: 0, goals: 0, saves: 0, mvps: 0, score: 0 };
  /** Manches de la dernière série jouée : celles de la finale, une fois l'événement fini. @type {GameReport[]} */
  let last = [];

  const playSeries = (/** @type {string} */ aId, /** @type {string} */ bId, /** @type {number} */ bestOf) => {
    const a = byId[aId], b = byId[bId], need = Math.ceil(bestOf / 2);
    let scoreA = 0, scoreB = 0;
    last = [];
    while (scoreA < need && scoreB < need) {
      const aWins = rng() < winChance(level[aId], level[bId]);
      if (aWins) scoreA++;
      else scoreB++;
      if (a.amateur && b.amateur) continue; // personne ne lit les stats de deux équipes amateurs
      const engine = (/** @type {CircuitTeam} */ x) => ({ id: x.id, players: x.starters.map((p) => ({ id: p.id, name: p.name, stats: p.stats, r: ovrOf(p) })) });
      const report = simulateGame({ teams: [engine(a), engine(b)], aWins, avgA: level[aId], avgB: level[bId], level: "academie" }, rng);
      addGame(lines, report, [a, b], fieldLevel);
      last.push(report);
    }
    const winnerId = scoreA > scoreB ? aId : bId;
    for (const team of [a, b]) for (const p of team.starters) {
      lines[p.id].series++;
      if (team.id === winnerId) lines[p.id].won++;
    }
    return { winnerId, scoreA, scoreB };
  };
  return { playSeries, lines, lastSeries: () => last };
}

/** Note moyenne d'un joueur, null s'il n'a pas joué de manche comptée. */
export const lineNote = (/** @type {{ games: number, score: number } | null | undefined} */ line) => (line?.games ? line.score / line.games : null);

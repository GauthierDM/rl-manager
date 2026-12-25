// @ts-check
// Adaptateur entre la saison et le moteur de match : construit les équipes du moteur à partir de state,
// simule la manche et enregistre les stats de saison (même format que sim/stats.js).
import { state } from "../../../app/state.js";
import { NOTE_WEIGHTS, NOTE_LEVEL, gameNote } from "./stats.js";
import { simulateGame } from "./matchEngine.js";
import { noteClub } from "../../clubs/seasonClubs.js";
import { amateurPlayer } from "../season/amateurs.js";

/** Joueur du jeu, ou joueur d'une équipe amateur des qualifs ouvertes (sans fiche ni stats de saison). */
const personOf = (/** @type {string} */ id) => state.players[id] ?? amateurPlayer(id);

/** Poids de la passe décisive dans la note (le reste vient de sim/stats.js). */
const ASSIST_WEIGHT = 0.6;

/**
 * @typedef {{ avg: number, ratings: { id: string, r: number }[] | null }} TeamRate
 * @typedef {{ a: { id: string, rating?: number }, b: { id: string, rating?: number }, aWins: boolean, ra: TeamRate, rb: TeamRate, demolisher?: string | null }} GameInput
 */

/** @returns {import("./matchEngine.js").EngineTeam} */
const engineTeam = (/** @type {{ id: string }} */ team, /** @type {TeamRate} */ rate) => {
  const ids = (rate.ratings ?? []).map(({ id }) => id);
  return {
    id: team.id,
    players: (rate.ratings ?? []).map(({ id, r }) => ({ id, name: personOf(id).name, stats: personOf(id).stats, r })),
    // Équipe amateur des qualifs ouvertes (joueurs sans fiche) : un peu moins de démos que les pros.
    level: ids.length && ids.every((id) => !state.players[id]) ? "amateur" : "pro",
  };
};

/**
 * Fabrique le callback onGame de la saison.
 * withBall(game) dit si la trajectoire du ballon doit être calculée (seulement pour les matchs regardés).
 * @param {{ withBall?: (game: GameInput) => boolean }} [options]
 */
export function makeGameRecorder({ withBall = () => false } = {}) {
  return (/** @type {GameInput} */ game) => {
    const report = simulateGame({
      teams: [engineTeam(game.a, game.ra), engineTeam(game.b, game.rb)],
      aWins: game.aWins,
      avgA: game.ra.avg,
      avgB: game.rb.avg,
      withBall: withBall(game),
      demolisher: game.demolisher ?? null,
    });
    const form = [...(game.ra.ratings ?? []), ...(game.rb.ratings ?? [])];
    recordReport(report, [game.a.rating, game.b.rating], form, [game.a.id, game.b.id]);
    // Match suivi par l'utilisateur : de quoi recompter la manche si la suite de l'événement est rejouée (app/liveSeason.js).
    return withBall(game) ? { ...report, form, ratings: [game.a.rating, game.b.rating] } : report;
  };
}

/** Recompte une manche déjà vue, avec les valeurs du moment où elle a été jouée. */
export const rerecord = (/** @type {any} */ report, /** @type {{ id: string }} */ a, /** @type {{ id: string }} */ b) => recordReport(report, report.ratings, report.form, [a.id, b.id]);

/**
 * Ajoute une manche aux stats de saison. La note (0-10) vient de gameNote (sim/stats.js) : performance
 * relative aux 6 joueurs, victoire ou défaite, MVP et niveau de l'équipe adverse.
 * @param {import("./matchEngine.js").GameReport} report
 * @param {(number | undefined)[]} [teamRatings] rating des équipes A et B (niveau de l'adversaire)
 * @param {{ id: string, r: number }[]} [form] note de manche de chaque joueur (sim/rating.js), pour l'impact
 * @param {(string | undefined)[]} [teamIds] id des équipes A et B (club de la saison, sim/seasonClubs.js)
 */
export function recordReport(report, teamRatings = [], form = [], teamIds = []) {
  const ids = Object.keys(report.lines);
  const raw = Object.fromEntries(
    ids.map((id) => {
      const l = report.lines[id];
      return [id, NOTE_WEIGHTS.goal * l.goals + NOTE_WEIGHTS.save * l.saves + ASSIST_WEIGHT * l.assists + NOTE_WEIGHTS.point * l.score];
    })
  );
  const avgRaw = ids.reduce((s, id) => s + raw[id], 0) / ids.length || 1;
  const formOf = Object.fromEntries(form.map((x) => [x.id, x.r]));
  const avgForm = form.length ? form.reduce((s, x) => s + x.r, 0) / form.length : 0;

  for (const id of ids) {
    if (!state.players[id] && amateurPlayer(id)) continue; // joueur amateur : pas de stats de saison
    const l = report.lines[id];
    const s = (state.seasonStats[id] ??= { games: 0, goals: 0, saves: 0, points: 0, mvps: 0, score: 0 });
    const isMvp = id === report.mvpId;
    const side = report.rosters[0].includes(id) ? 0 : 1;
    const won = (side === 0) === report.aWins;
    noteClub(s, teamIds[side]);
    const note = gameNote({ perf: raw[id] / avgRaw, won, mvp: isMvp, oppRating: teamRatings[1 - side] ?? NOTE_LEVEL.ref, impact: id in formOf ? formOf[id] - avgForm : 0 });
    s.games++;
    s.goals += l.goals;
    s.saves += l.saves;
    s.assists = (s.assists ?? 0) + l.assists;
    s.points += l.score;
    if (isMvp) s.mvps++;
    s.score += note;
  }
}

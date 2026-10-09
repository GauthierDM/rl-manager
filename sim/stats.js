import { state } from "../core/state.js";
import { pickWeighted } from "./rating.js";

// Note par manche (0 à 10) : voir la règle décrite dans app.js d'origine.
export const NOTE_WEIGHTS = { goal: 1.0, save: 0.8, point: 0.002 };
export const NOTE_BASE = 6;
export const NOTE_SPREAD = 6;
export const MVP_BONUS = 1.5;

// Enregistre les buts, arrêts et notes de chaque joueur pour une manche jouée.
// Appelé par rlcs.js après chaque manche. Le vainqueur est décidé par rlcs.js.
export function recordGame({ a, b, aWins, ra, rb }) {
  const winner = aWins ? a : b;
  const loser = aWins ? b : a;
  const winnerRatings = aWins ? ra.ratings : rb.ratings;

  const game = {};
  const bump = (id, key) => {
    (game[id] ??= { goals: 0, saves: 0 })[key]++;
  };

  const gw = 3 + Math.floor(Math.random() * 4);
  const gl = Math.floor(Math.random() * gw);
  for (let i = 0; i < gw; i++) bump(pickWeighted(winner.playerIds, (id) => state.players[id].stats.attack), "goals");
  for (let i = 0; i < gl; i++) bump(pickWeighted(loser.playerIds, (id) => state.players[id].stats.attack), "goals");

  for (const team of [a, b]) {
    const n = 1 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      bump(pickWeighted(team.playerIds, (id) => state.players[id].stats.goalkeeping + state.players[id].stats.defense), "saves");
    }
  }

  // MVP de la manche : meilleure note de l'équipe gagnante.
  const mvpId = winnerRatings.reduce((best, x) => (x.r > best.r ? x : best)).id;

  // Première passe : performance brute de chaque joueur.
  const ids = [...a.playerIds, ...b.playerIds];
  const raw = {};
  for (const id of ids) {
    const g = game[id] ?? { goals: 0, saves: 0 };
    const points = g.goals * 100 + g.saves * 50;
    raw[id] = NOTE_WEIGHTS.goal * g.goals + NOTE_WEIGHTS.save * g.saves + NOTE_WEIGHTS.point * points;
  }
  const avgRaw = ids.reduce((s, id) => s + raw[id], 0) / ids.length || 1;

  // Seconde passe : note de la manche et totaux de saison.
  const seasonStats = state.seasonStats;
  for (const id of ids) {
    const s = (seasonStats[id] ??= { games: 0, goals: 0, saves: 0, points: 0, mvps: 0, score: 0 });
    const g = game[id] ?? { goals: 0, saves: 0 };
    const points = g.goals * 100 + g.saves * 50;
    const isMvp = id === mvpId;
    const perf = raw[id] / avgRaw;
    const note = Math.min(10, Math.max(0, NOTE_BASE + NOTE_SPREAD * (perf - 1) + (isMvp ? MVP_BONUS : 0)));

    s.games++;
    s.goals += g.goals;
    s.saves += g.saves;
    s.points += points;
    if (isMvp) s.mvps++;
    s.score += note;
  }
}

// Note de saison = moyenne des notes par manche, arrondie à 2 décimales.
export const noteOf = (s) => (s?.games ? (s.score / s.games).toFixed(2) : "-");
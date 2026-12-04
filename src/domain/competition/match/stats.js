import { state } from "../../../app/state.js";
import { pickWeighted } from "../../clubs/rating.js";
import { noteClub } from "../../clubs/seasonClubs.js";
import { amateurPlayer } from "../season/amateurs.js";

/** Stats d'un joueur du jeu, ou d'un joueur d'une équipe amateur des qualifs ouvertes. */
const statsOf = (/** @type {string} */ id) => (state.players[id] ?? amateurPlayer(id)).stats;

// Note par manche (0 à 10), calculée par gameNote ci-dessous.
export const NOTE_WEIGHTS = { goal: 1.0, save: 0.8, point: 0.002 };
export const NOTE_BASE = 6.7;
/** Poids de la performance relative (stats du joueur / moyenne des 6 joueurs de la manche). */
export const NOTE_SPREAD = 2.2;
export const MVP_BONUS = 0.4;
/** Victoire ou défaite de la manche. */
export const RESULT_BONUS = 0.45;
/**
 * Niveau de l'adversaire : +level par point de rating d'équipe au-dessus de ref (moyenne mondiale ≈ 74),
 * borné à ±max. Dominer une petite équipe de MENA ou de SSA rapporte moins que dominer un cador d'EU.
 */
export const NOTE_LEVEL = { ref: 74, level: 0.035, max: 0.45 };
/** Impact : +weight par point de note de manche (OVR + forme, sim/rating.js) au-dessus de la moyenne des 6 joueurs, borné à ±max. */
export const NOTE_IMPACT = { weight: 0.1, max: 1 };
/** Au-delà de high (et en dessous de low), chaque point de note n'en vaut plus que soften : 8,5+ reste rare. */
export const NOTE_SOFT = { high: 7.5, low: 4.5, soften: 0.35 };

/**
 * Note d'un joueur pour une manche.
 * perf = sa performance brute / moyenne des 6 joueurs (1 = dans la moyenne) ; won, mvp ; oppRating = rating de l'équipe adverse ;
 * impact = sa note de manche moins la moyenne des 6 (0 si inconnue).
 */
export function gameNote({ perf, won, mvp, oppRating, impact = 0 }) {
  const imp = Math.max(-NOTE_IMPACT.max, Math.min(NOTE_IMPACT.max, impact * NOTE_IMPACT.weight));
  const level = Math.max(-NOTE_LEVEL.max, Math.min(NOTE_LEVEL.max, (oppRating - NOTE_LEVEL.ref) * NOTE_LEVEL.level));
  let n = NOTE_BASE + NOTE_SPREAD * (perf - 1) + (won ? RESULT_BONUS : -RESULT_BONUS) + (mvp ? MVP_BONUS : 0) + level + imp;
  if (n > NOTE_SOFT.high) n = NOTE_SOFT.high + (n - NOTE_SOFT.high) * NOTE_SOFT.soften;
  if (n < NOTE_SOFT.low) n = NOTE_SOFT.low - (NOTE_SOFT.low - n) * NOTE_SOFT.soften;
  return Math.min(10, Math.max(0, n));
}

// Enregistre les buts, arrêts et notes de chaque joueur pour une manche jouée.
// Appelé par rlcs.js après chaque manche. Le vainqueur est décidé par rlcs.js.
export function recordGame({ a, b, aWins, ra, rb }) {
  const winner = aWins ? a : b;
  const loser = aWins ? b : a;
  const winnerRatings = aWins ? ra.ratings : rb.ratings;
  // Seuls les titulaires de la manche (ceux qui ont une note) marquent et arrêtent.
  const onField = new Map([[a, ra.ratings.map((x) => x.id)], [b, rb.ratings.map((x) => x.id)]]);

  const game = {};
  const bump = (id, key) => {
    (game[id] ??= { goals: 0, saves: 0 })[key]++;
  };

  const gw = 3 + Math.floor(Math.random() * 4);
  const gl = Math.floor(Math.random() * gw);
  for (let i = 0; i < gw; i++) bump(pickWeighted(onField.get(winner), (id) => statsOf(id).attack), "goals");
  for (let i = 0; i < gl; i++) bump(pickWeighted(onField.get(loser), (id) => statsOf(id).attack), "goals");

  for (const team of [a, b]) {
    const n = 1 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      bump(pickWeighted(onField.get(team), (id) => statsOf(id).goalkeeping + statsOf(id).defense), "saves");
    }
  }

  // MVP de la manche : meilleure note de l'équipe gagnante.
  const mvpId = winnerRatings.reduce((best, x) => (x.r > best.r ? x : best)).id;

  // Première passe : performance brute de chaque joueur.
  const ids = [...onField.get(a), ...onField.get(b)];
  const raw = {};
  for (const id of ids) {
    const g = game[id] ?? { goals: 0, saves: 0 };
    const points = g.goals * 100 + g.saves * 50;
    raw[id] = NOTE_WEIGHTS.goal * g.goals + NOTE_WEIGHTS.save * g.saves + NOTE_WEIGHTS.point * points;
  }
  const avgRaw = ids.reduce((s, id) => s + raw[id], 0) / ids.length || 1;
  const form = Object.fromEntries([...ra.ratings, ...rb.ratings].map((x) => [x.id, x.r]));
  const avgForm = ids.reduce((s, id) => s + form[id], 0) / ids.length;

  // Seconde passe : note de la manche et totaux de saison.
  const seasonStats = state.seasonStats;
  for (const id of ids) {
    if (!state.players[id] && amateurPlayer(id)) continue; // joueur amateur : pas de stats de saison
    const s = (seasonStats[id] ??= { games: 0, goals: 0, saves: 0, points: 0, mvps: 0, score: 0 });
    const g = game[id] ?? { goals: 0, saves: 0 };
    const points = g.goals * 100 + g.saves * 50;
    const isMvp = id === mvpId;
    const won = onField.get(winner).includes(id);
    const note = gameNote({ perf: raw[id] / avgRaw, won, mvp: isMvp, oppRating: (won ? loser : winner).rating ?? NOTE_LEVEL.ref, impact: form[id] - avgForm });

    noteClub(s, (onField.get(a).includes(id) ? a : b).id);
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

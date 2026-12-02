// @ts-check
// Panneau des leaders : classement de la saison en cours, limité aux joueurs encore en activité.
// Un joueur retiré, libéré ou passé coach n'y apparaît plus (il n'est plus dans un club de state.players).

/**
 * @typedef {{ games: number, goals: number, saves: number, points: number, score: number }} StatLine
 * @typedef {{ id: string, games: number, goals: number, saves: number, points: number, note: number }} LeaderRow
 * @typedef {{ note: LeaderRow[], points: LeaderRow[], goals: LeaderRow[], saves: LeaderRow[] }} Leaders
 */

export const LEADERS = Object.freeze({
  size: 5,
  // Note : il faut avoir joué au moins cette part des manches du joueur le plus utilisé,
  // pour qu'un remplaçant à une seule bonne manche ne passe pas devant les titulaires.
  noteMinShare: 0.5,
});

/** Joueur encore en activité : dans un club, pas coach. */
const isActive = (/** @type {any} */ p) => Boolean(p?.teamId) && p.role !== "coach";

/**
 * Classements de la saison à partir de ses stats.
 * @param {Record<string, StatLine>} seasonStats stats de la saison en cours, par id de joueur
 * @param {Record<string, any>} players joueurs du monde (state.players)
 * @returns {Leaders}
 */
export function seasonLeaders(seasonStats, players) {
  /** @type {LeaderRow[]} */
  const rows = Object.entries(seasonStats)
    .filter(([id, s]) => s.games > 0 && isActive(players[id]))
    .map(([id, s]) => ({ id, games: s.games, goals: s.goals, saves: s.saves, points: s.points, note: s.score / s.games }));
  const maxGames = Math.max(0, ...rows.map((r) => r.games));
  const top = (/** @type {LeaderRow[]} */ list, /** @type {keyof LeaderRow} */ key) =>
    [...list].sort((a, b) => Number(b[key]) - Number(a[key])).slice(0, LEADERS.size);
  return {
    note: top(rows.filter((r) => r.games >= maxGames * LEADERS.noteMinShare), "note"),
    points: top(rows, "points"),
    goals: top(rows, "goals"),
    saves: top(rows, "saves"),
  };
}

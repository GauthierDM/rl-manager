// @ts-check
// Classement par note : manches à avoir jouées pour y figurer devant les autres.

/** Part des manches du joueur le plus utilisé, pour qu'un remplaçant à une seule bonne manche ne passe pas devant les titulaires. */
export const NOTE_MIN_SHARE = 0.5;

/** @param {Record<string, { games: number }>} seasonStats stats de la saison, par id de joueur */
export const minGamesForNote = (seasonStats) => Math.max(0, ...Object.values(seasonStats).map((s) => s.games)) * NOTE_MIN_SHARE;

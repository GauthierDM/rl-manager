// @ts-check
// Club(s) de chaque joueur par saison, rangés dans ses stats de saison (career.history[].players[id].teamIds).
// Enregistré à chaque manche jouée (sim/stats.js, match/gameRecorder.js), donc conservé par l'archivage
// (data/historyArchive.js garde les stats des joueurs telles quelles).
// Les saisons jouées avant le 01/12/2026 n'ont pas cette info : backfillSeasonClubs la reconstitue au mieux.

/** @typedef {{ teamIds?: string[], clubGuess?: boolean }} SeasonClubs */

/**
 * Note le club pour lequel le joueur vient de jouer une manche (ajouté seulement s'il change : transfert, prêt).
 * @param {SeasonClubs} stats
 * @param {string | undefined} teamId
 */
export function noteClub(stats, teamId) {
  if (!teamId) return;
  const ids = (stats.teamIds ??= []);
  if (ids.at(-1) !== teamId) ids.push(teamId);
}

/**
 * Clubs d'une saison, dans l'ordre (le plus souvent un seul).
 * @param {SeasonClubs | undefined} stats
 * @returns {string[]}
 */
export const clubsOf = (stats) => stats?.teamIds ?? [];

/**
 * Sauvegardes d'avant le 01/12/2026 : reconstitue le club des saisons passées, de la plus récente à la plus ancienne.
 * Sûr : trophées individuels (award.teamId) et effectif champion du monde.
 * Estimé (clubGuess, affiché comme tel) : le club de la saison suivante, sinon le club actuel (ou le dernier club d'un retraité).
 * Idempotent : une saison qui a déjà ses clubs n'est pas touchée.
 * @param {any[] | undefined} history
 * @param {(playerId: string) => string | null} currentClubOf club actuel ou dernier club connu
 * @returns {boolean} vrai si au moins un joueur a reçu un club
 */
export function backfillSeasonClubs(history, currentClubOf) {
  if (!history?.length) return false;
  /** @type {Map<string, string>} club connu dans la saison la plus proche après celle traitée */
  const later = new Map();
  let changed = false;
  for (let i = history.length - 1; i >= 0; i--) {
    const season = history[i];
    const players = /** @type {Record<string, SeasonClubs>} */ (season.players ?? {});
    /** @type {Map<string, string>} */
    const sure = new Map();
    for (const a of season.awards ?? []) if (a.playerId && a.teamId) sure.set(a.playerId, a.teamId);
    const roster = [...(season.championRoster ?? []), ...(season.championSquad?.starters ?? []), ...(season.championSquad?.subbedIn ?? [])];
    for (const id of roster) if (season.champion) sure.set(id, season.champion);

    for (const [id, stats] of Object.entries(players)) {
      if (!stats.teamIds?.length) {
        const known = sure.get(id);
        const guess = known ?? later.get(id) ?? currentClubOf(id);
        if (guess) {
          stats.teamIds = [guess];
          if (!known) stats.clubGuess = true;
          changed = true;
        }
      }
      // Pour la saison d'avant : le premier club de celle-ci (le joueur y était en début de saison).
      const first = clubsOf(stats)[0];
      if (first) later.set(id, first);
    }
  }
  return changed;
}

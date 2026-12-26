// @ts-check
// Club(s) de chaque joueur par saison, rangés dans ses stats de saison (career.history[].players[id].teamIds).
// Enregistré à chaque manche jouée (sim/stats.js, match/gameRecorder.js), donc conservé par l'archivage
// (data/historyArchive.js garde les stats des joueurs telles quelles).
// Les saisons jouées avant le 01/12/2026 n'ont pas cette info : backfillSeasonClubs la reconstitue au mieux.

/**
 * marks : une ligne par changement de club, avec les totaux de la saison à ce moment-là. La part de chaque club s'en déduit (clubStats).
 * @typedef {{ games: number, goals: number, saves: number, assists: number, score: number }} Part
 * @typedef {{ teamIds?: string[], clubGuess?: boolean, marks?: Part[] }} SeasonClubs
 */
const PART = /** @type {const} */ (["games", "goals", "saves", "assists", "score"]);
const partOf = (/** @type {any} */ stats) => /** @type {Part} */ (Object.fromEntries(PART.map((k) => [k, stats?.[k] ?? 0])));

/**
 * Note le club pour lequel le joueur joue une manche, avant de la compter (ajouté seulement s'il change : transfert, prêt).
 * @param {SeasonClubs} stats
 * @param {string | undefined} teamId
 */
export function noteClub(stats, teamId) {
  if (!teamId) return;
  const ids = (stats.teamIds ??= []);
  if (ids.at(-1) === teamId) return;
  if (ids.length) (stats.marks ??= []).push(partOf(stats));
  ids.push(teamId);
}

/**
 * Clubs d'une saison, dans l'ordre (le plus souvent un seul).
 * @param {SeasonClubs | undefined} stats
 * @returns {string[]}
 */
export const clubsOf = (stats) => stats?.teamIds ?? [];

/**
 * Ce qu'un joueur a fait dans une saison pour un club donné, sans ses matchs ailleurs. null s'il n'y a pas joué.
 * Saison à plusieurs clubs d'avant le 26/12/2026, sans marks : le total est réparti à parts égales.
 * @param {any} stats
 * @param {string} teamId
 * @returns {Part | null}
 */
export function clubStats(stats, teamId) {
  const clubs = clubsOf(stats);
  if (!clubs.includes(teamId)) return null;
  const all = partOf(stats);
  if (clubs.length === 1) return all;
  const known = stats.marks?.length === clubs.length - 1;
  const sum = partOf(null);
  clubs.forEach((id, i) => {
    if (id !== teamId) return;
    const from = i ? stats.marks?.[i - 1] : null;
    const to = stats.marks?.[i] ?? all;
    for (const k of PART) sum[k] += known ? to[k] - (from?.[k] ?? 0) : all[k] / clubs.length;
  });
  return sum;
}

/** Manches jouées par une équipe dans des tournois sauvegardés, quel que soit leur format. */
function gamesIn(/** @type {any} */ node, /** @type {string} */ teamId) {
  if (!node || typeof node !== "object") return 0;
  // Match compact des qualifs : [..., équipe A, équipe B, score A, score B].
  if (Array.isArray(node) && typeof node.at(-1) === "number" && typeof node.at(-3) === "string") return node.slice(-4, -2).includes(teamId) ? node.at(-1) + node.at(-2) : 0;
  if (typeof node.scoreA === "number") return [node.teamA ?? node.a, node.teamB ?? node.b].includes(teamId) ? node.scoreA + node.scoreB : 0;
  return /** @type {any[]} */ (Object.values(node)).reduce((n, x) => n + gamesIn(x, teamId), 0);
}

/**
 * Transferts de mi-saison d'avant le 26/12/2026 : estime la part de chaque club d'après les manches jouées par les deux équipes,
 * tant que la saison garde le détail de ses matchs. Une saison archivée reste répartie à parts égales. Idempotent.
 * @param {{ splits?: any[], kickoff?: any, worlds?: any, worldsPrep?: any, archived?: boolean } | null | undefined} season saison de career.history, ou saison en cours
 * @param {Record<string, any> | undefined} players stats de cette saison
 */
export function estimateClubParts(season, players) {
  if (!season?.splits || season.archived) return;
  const [first, second] = season.splits;
  for (const s of Object.values(players ?? {})) {
    const clubs = clubsOf(s);
    if (clubs.length !== 2 || s.marks) continue;
    // Les qualifs ne sont détaillées que dans la région de l'utilisateur : sans elles, le compte d'un club est incomplet.
    const seen = (/** @type {any} */ split, /** @type {string} */ id) => gamesIn((split?.opens ?? []).map((/** @type {any} */ o) => o.qualifier), id) > 0;
    const [here, there] = [seen(first, clubs[0]), seen(second, clubs[1])];
    if (!here && !there) continue;
    const before = here ? gamesIn([first, season.kickoff], clubs[0]) : 0;
    const after = there ? gamesIn([second, season.worlds ?? season.worldsPrep], clubs[1]) : 0;
    const share = here && there ? before / (before + after) : here ? Math.min(1, before / s.games) : Math.max(0, 1 - after / s.games);
    s.marks = [/** @type {Part} */ (Object.fromEntries(PART.map((k) => [k, k === "score" ? s.score * share : Math.round((s[k] ?? 0) * share)])))];
  }
}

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

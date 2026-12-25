// @ts-check
// Trophées individuels de fin de saison (docs/design.md, section 1), sur le modèle des « player accolades » RLCS :
// remis après les Worlds, seulement aux joueurs qualifiés pour les Worlds.
// MVP de la saison = meilleure note moyenne ; les autres trophées se jouent à leur stat par manche,
// la note départageant les égalités. MVP des Worlds = meilleure note des Worlds dans l'équipe championne.
import { AWARDS } from "../rules/playerRules.js";

/**
 * @typedef {{ games: number, goals: number, saves: number, assists?: number, points: number, mvps: number, score: number }} StatLine
 * @typedef {"seasonMvp" | "worldsMvp" | "bestStriker" | "bestPlaymaker" | "bestDefender" | "rookie"} AwardKind
 * @typedef {{ kind: AwardKind, playerId: string, teamId: string, value: number }} Award value : note ou stat par manche
 * @typedef {{ id: string, teamId: string, proYears?: number }} Candidate
 */

/** Ordre d'affichage. */
export const AWARD_KINDS = /** @type {AwardKind[]} */ (["seasonMvp", "worldsMvp", "bestStriker", "bestPlaymaker", "bestDefender", "rookie"]);

const note = (/** @type {StatLine} */ s) => s.score / s.games;
const perGame = (/** @type {keyof StatLine} */ key) => (/** @type {StatLine} */ s) => (Number(s[key]) || 0) / s.games;

/** Stat qui départage chaque trophée de saison (la note sert de second critère). */
const SEASON_CRITERIA = /** @type {const} */ ([
  ["seasonMvp", note],
  ["bestStriker", perGame("goals")],
  ["bestPlaymaker", perGame("assists")],
  ["bestDefender", perGame("saves")],
]);

/** Stats des Worlds seuls : saison complète moins l'instantané pris juste avant les Worlds. */
export function worldsStats(/** @type {Record<string, StatLine>} */ season, /** @type {Record<string, StatLine>} */ before) {
  /** @type {Record<string, StatLine>} */
  const out = {};
  for (const [id, s] of Object.entries(season)) {
    const b = before[id];
    const games = s.games - (b?.games ?? 0);
    if (games <= 0) continue;
    out[id] = {
      games,
      goals: s.goals - (b?.goals ?? 0),
      saves: s.saves - (b?.saves ?? 0),
      assists: (s.assists ?? 0) - (b?.assists ?? 0),
      points: s.points - (b?.points ?? 0),
      mvps: s.mvps - (b?.mvps ?? 0),
      score: s.score - (b?.score ?? 0),
    };
  }
  return out;
}

/**
 * Meilleur candidat selon value (puis la note). null si personne n'a de valeur positive.
 * @param {Candidate[]} candidates
 * @param {Record<string, StatLine>} stats
 * @param {(s: StatLine) => number} value
 * @param {number} minGames
 * @returns {{ c: Candidate, v: number } | null}
 */
function best(candidates, stats, value, minGames) {
  const ranked = candidates
    .filter((c) => (stats[c.id]?.games ?? 0) >= minGames)
    .map((c) => ({ c, v: value(stats[c.id]), n: note(stats[c.id]) }))
    .filter((x) => x.v > 0)
    .sort((a, b) => b.v - a.v || b.n - a.n);
  return ranked[0] ?? null;
}

/**
 * Trophées de la saison.
 * @param {{
 *   candidates: Candidate[],
 *   seasonStats: Record<string, StatLine>,
 *   worldsStats: Record<string, StatLine> | null,
 *   championId: string,
 * }} input candidates : joueurs des équipes qualifiées pour les Worlds ;
 *   worldsStats : stats des Worlds seuls (null : inconnus, MVP des Worlds = note de saison)
 * @returns {Award[]}
 */
export function computeAwards({ candidates, seasonStats, worldsStats: worlds, championId }) {
  /** @type {Award[]} */
  const awards = [];
  const give = (/** @type {AwardKind} */ kind, /** @type {{ c: Candidate, v: number } | null} */ win) => {
    if (win) awards.push({ kind, playerId: win.c.id, teamId: win.c.teamId, value: Math.round(win.v * 100) / 100 });
  };
  for (const [kind, value] of SEASON_CRITERIA) give(kind, best(candidates, seasonStats, value, AWARDS.minGames));
  const champions = candidates.filter((c) => c.teamId === championId);
  give("worldsMvp", worlds ? best(champions, worlds, note, 1) : best(champions, seasonStats, note, 1));
  give("rookie", best(candidates.filter((c) => (c.proYears ?? 0) <= 0), seasonStats, note, AWARDS.minGames));
  return AWARD_KINDS.flatMap((k) => awards.filter((a) => a.kind === k));
}

// @ts-check
// Choix de l'utilisateur pendant une série : style de jeu, consignes, temps mort, changement de joueur, tout tenter.
// Pur : reçoit les joueurs et les manches déjà jouées, renvoie des points de note d'équipe (rules/matchRules.js).
import { PLAY_STYLES, STYLE_KEYS, TACTICS } from "../../rules/matchRules.js";

/** @typedef {import("../../rules/matchRules.js").StyleKey} StyleKey */
/** @typedef {{ id: string, name?: string, stats: Record<string, number> }} StyledPlayer */
/** @typedef {{ style: StyleKey, kickoff?: string | null, lastMan?: string | null, demolisher?: string | null }} Tactics réglages gardés d'un match à l'autre */
/**
 * @typedef {{ kind: "calm" | "motivate" | "style", beforeGame: number, playerId?: string, coach?: boolean }} Timeout
 * @typedef {{
 *   tactics: Tactics, styleFrom: { game: number, style: StyleKey, coach?: boolean }[], timeout: Timeout | null,
 *   subs: { beforeGame: number, outId: string, inId: string, coach?: boolean }[], allInGame: number | null, allInByCoach?: boolean
 * }} SeriesPlan décisions de l'utilisateur pour une série ; styleFrom : changements de style, par manche ; coach : choix du coach (domain/clubs/headCoach.js)
 * @typedef {{ aWins: boolean }} PlayedGame
 */

/** @returns {Tactics} */
export const defaultTactics = () => ({ style: "balanced", kickoff: null, lastMan: null, demolisher: null });

/** @returns {SeriesPlan} */
export const newPlan = (/** @type {Tactics} */ tactics) => ({ tactics: { ...tactics }, styleFrom: [], timeout: null, subs: [], allInGame: null });

const clamp = (/** @type {number} */ v, /** @type {number} */ max) => Math.max(-max, Math.min(max, v));
const mean = (/** @type {number[]} */ list) => list.reduce((s, x) => s + x, 0) / Math.max(1, list.length);
const FIELD_STATS = [...new Set(Object.values(PLAY_STYLES).flatMap((s) => s.stats))];
const teamStat = (/** @type {StyledPlayer[]} */ players, /** @type {string[]} */ stats) => mean(players.flatMap((p) => stats.map((k) => p.stats[k] ?? 0)));

/** Le trio est-il fait pour ce style ? Points de note, entre −fitMax et +fitMax (0 pour l'équilibré). */
export function styleFit(/** @type {StyleKey} */ style, /** @type {StyledPlayer[]} */ players) {
  const { stats } = PLAY_STYLES[style] ?? PLAY_STYLES.balanced;
  if (!stats.length || !players.length) return 0;
  const others = FIELD_STATS.filter((k) => !stats.includes(k));
  return clamp((teamStat(players, stats) - teamStat(players, others)) / TACTICS.fitPer, TACTICS.fitMax);
}

/** Style qui va le mieux à un trio : le style favori d'une équipe IA. */
export const favouriteStyle = (/** @type {StyledPlayer[]} */ players) =>
  STYLE_KEYS.filter((k) => k !== "balanced").sort((a, b) => styleFit(b, players) - styleFit(a, players))[0];

/** Style joué par l'adversaire dans une série : son favori le plus souvent. */
export function opponentStyle(/** @type {StyledPlayer[]} */ players, /** @type {() => number} */ rng) {
  const favourite = favouriteStyle(players);
  if (rng() < TACTICS.favouriteChance) return favourite;
  const others = STYLE_KEYS.filter((k) => k !== favourite);
  return others[Math.floor(rng() * others.length)];
}

/** Avantage du style a sur le style b. */
export const styleEdge = (/** @type {StyleKey} */ a, /** @type {StyleKey} */ b) =>
  PLAY_STYLES[a].beats === b ? TACTICS.edge : PLAY_STYLES[b].beats === a ? -TACTICS.edge : 0;

/** Style de l'utilisateur à une manche (0 = la première), changements en cours de série compris. */
export const styleAt = (/** @type {SeriesPlan} */ plan, /** @type {number} */ game) =>
  plan.styleFrom.filter((s) => s.game <= game).at(-1)?.style ?? plan.tactics.style;

/** Consignes : le bon joueur au bon endroit rapporte, le mauvais coûte, aucune consigne ne change rien. */
export function rolesBonus(/** @type {Tactics} */ tactics, /** @type {StyledPlayer[]} */ players) {
  const role = (/** @type {string | null | undefined} */ id, /** @type {string[]} */ stats) => {
    const p = players.find((x) => x.id === id);
    return p ? clamp((teamStat([p], stats) - teamStat(players, stats)) / TACTICS.rolePer, TACTICS.roleMax) : 0;
  };
  return role(tactics.kickoff, ["gameSpeed", "mechanics"]) + role(tactics.lastMan, ["defense", "goalkeeping"]);
}

/** Élan d'une équipe avant une manche : elle vient d'en gagner une ou plusieurs de suite. */
export function momentum(/** @type {PlayedGame[]} */ games, /** @type {0 | 1} */ side) {
  let streak = 0;
  for (let i = games.length - 1; i >= 0 && games[i].aWins === (side === 0); i--) streak++;
  const M = TACTICS.momentum;
  return streak ? Math.min(M.max, M.win + M.streak * (streak - 1)) : 0;
}

/** Trio aligné à une manche, changements compris. */
export const lineupAt = (/** @type {string[]} */ lineup, /** @type {SeriesPlan} */ plan, /** @type {number} */ game) =>
  plan.subs.filter((s) => s.beforeGame <= game).reduce((ids, s) => ids.map((id) => (id === s.outId ? s.inId : id)), lineup);

/**
 * Points de note des deux équipes pour une manche de l'utilisateur.
 * @param {{
 *   plan: SeriesPlan, side: 0 | 1, games: PlayedGame[], mine: StyledPlayer[], theirs: StyledPlayer[], theirStyle: StyleKey, rng: () => number
 * }} ctx side : côté de l'utilisateur ; games : manches déjà jouées de la série
 * @returns {{ mine: number, theirs: number, motivated: string | null }}
 */
export function gameBonus({ plan, side, games, mine, theirs, theirStyle, rng }) {
  const game = games.length;
  const style = styleAt(plan, game);
  const edge = styleEdge(style, theirStyle);
  const { timeout } = plan;
  const calmed = timeout?.kind === "calm" && timeout.beforeGame === game;
  const motivated = timeout?.kind === "motivate" && game >= timeout.beforeGame && game < timeout.beforeGame + TACTICS.timeout.motivateGames ? timeout.playerId ?? null : null;
  const other = /** @type {0 | 1} */ (1 - side);
  // Tirage fait à chaque manche pour garder la même suite de hasard, que l'utilisateur tente ou non.
  const gamble = rng() < 0.5 ? TACTICS.allIn : -TACTICS.allIn;
  return {
    mine: edge + styleFit(style, mine) + rolesBonus(plan.tactics, mine) + momentum(games, side)
      + (calmed ? TACTICS.timeout.calm : 0) - TACTICS.subCost * plan.subs.filter((s) => s.beforeGame <= game).length + (plan.allInGame === game ? gamble : 0),
    theirs: styleFit(theirStyle, theirs) + (calmed ? 0 : momentum(games, other)),
    motivated: motivated && mine.some((p) => p.id === motivated) ? motivated : null,
  };
}

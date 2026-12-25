// @ts-check
// Coaching confié au coach (docs/design.md, section 23) : plan de jeu, consignes, temps morts, changements et entraînement.
// Pur : ses choix viennent de sa note de coaching (il voit juste plus ou moins souvent) et de son tempérament.
// État : career.coachJobs (ce que l'utilisateur lui confie : tactiques, banc, entraînement, chacun à part) ; ses choix en match vivent dans le plan de la série, marqués `coach`.
import { HEAD_COACH, TRAINING_STATS } from "../rules/teamLifeRules.js";
import { STYLE_KEYS, TACTICS } from "../rules/matchRules.js";
import { STAT_WEIGHTS } from "../rules/constants.js";
import { styleAt, styleEdge, styleFit } from "../competition/match/tactics.js";
import { ovrOf } from "../players/players.js";
import { traitOf } from "../players/personality.js";
import { coachingOf } from "./coachInfluence.js";
import { fatigueOf, setTraining } from "./teamLife.js";

/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {import("../rules/matchRules.js").StyleKey} StyleKey */
/** @typedef {import("../competition/match/tactics.js").StyledPlayer} StyledPlayer */
/** @typedef {import("../competition/match/tactics.js").SeriesPlan} SeriesPlan */
/** @typedef {keyof typeof HEAD_COACH.tempers} Temper */
/** @typedef {{ game: number, type: "style" | "sub" | "calm" | "motivate" | "allIn", style?: StyleKey, playerId?: string, outId?: string, inId?: string }} CoachCall */

const pick = (/** @type {any[]} */ list, /** @type {() => number} */ rng) => list[Math.floor(rng() * list.length)];
const mean = (/** @type {StyledPlayer} */ p, /** @type {string[]} */ stats) => stats.reduce((s, k) => s + (p.stats[k] ?? 0), 0) / stats.length;
const bestAt = (/** @type {StyledPlayer[]} */ list, /** @type {string[]} */ stats) => [...list].sort((a, b) => mean(b, stats) - mean(a, stats))[0];

/**
 * Ce qui se confie : tactics (style, consignes, tout tenter), bench (temps morts, changements de joueur), training (entraînement).
 * @typedef {"tactics" | "bench" | "training"} CoachJob
 */
export const COACH_JOBS = /** @type {CoachJob[]} */ (["tactics", "bench", "training"]);

/** Le coach si ce travail lui est confié, sinon null (réglage éteint, ou équipe sans coach). */
export const coachDoing = (/** @type {CoachJob} */ job, /** @type {any} */ career, /** @type {{ coachId?: string | null } | undefined} */ team, /** @type {Record<string, Player>} */ players) =>
  (career?.coachJobs?.[job] && team?.coachId && players[team.coachId]) || null;

/** Tempérament du coach, d'après sa personnalité. */
export const temperOf = (/** @type {Player} */ coach) => HEAD_COACH.temperByTrait[traitOf(coach)];

/** Chance qu'un de ses choix soit le bon. */
export const goodCallChance = (/** @type {Player} */ coach) => {
  const Q = HEAD_COACH.goodCall;
  return Math.max(Q.min, Math.min(Q.max, (coachingOf(coach) - Q.from) / Q.per));
};

/** Style le plus rentable contre celui de l'adversaire. */
const bestStyle = (/** @type {StyledPlayer[]} */ trio, /** @type {StyleKey} */ theirs) =>
  [...STYLE_KEYS].sort((a, b) => styleEdge(b, theirs) + styleFit(b, trio) - styleEdge(a, theirs) - styleFit(a, trio))[0];

/**
 * Plan de jeu du coach avant une série.
 * @param {Player} coach
 * @param {{ trio: StyledPlayer[], theirStyle: StyleKey, rng: () => number }} ctx theirStyle : ce qu'on sait du style adverse
 */
export function coachTactics(coach, { trio, theirStyle, rng }) {
  const temper = HEAD_COACH.tempers[temperOf(coach)];
  const right = () => rng() < goodCallChance(coach);
  const role = (/** @type {StyledPlayer[]} */ list, /** @type {string[]} */ stats) => (right() ? bestAt(list, stats) : pick(list, rng))?.id ?? null;
  const lastMan = role(trio, ["defense", "goalkeeping"]);
  const others = trio.filter((p) => p.id !== lastMan); // celui qui garde le but ne part pas au coup d'envoi
  return {
    style: right() ? bestStyle(trio, theirStyle) : /** @type {StyleKey} */ (temper.style),
    kickoff: role(others, ["gameSpeed", "mechanics"]),
    lastMan,
    demolisher: temper.demos ? bestAt(others, ["gameSpeed", "attack"])?.id ?? null : null,
  };
}

/** Annule les choix du coach à partir d'une manche : elle n'a pas été vue, il la rejoue ou l'utilisateur reprend la main. */
export function undoCoachFrom(/** @type {SeriesPlan} */ plan, /** @type {number} */ game) {
  plan.styleFrom = plan.styleFrom.filter((x) => !x.coach || x.game < game);
  plan.subs = plan.subs.filter((x) => !x.coach || x.beforeGame < game);
  if (plan.timeout?.coach && plan.timeout.beforeGame >= game) plan.timeout = null;
  if (plan.allInByCoach && (plan.allInGame ?? 0) >= game) {
    plan.allInGame = null;
    delete plan.allInByCoach;
  }
}

/**
 * Choix du coach avant une manche, écrits dans le plan. Même graine, mêmes manches : mêmes choix.
 * @param {Player} coach
 * @param {SeriesPlan} plan
 * @param {{
 *   games: { aWins: boolean }[], side: 0 | 1, bestOf: number, big: boolean, trio: StyledPlayer[], bench: StyledPlayer[],
 *   level: (p: any) => number, theirStyle: StyleKey, gap: () => number, rng: () => number, jobs: { tactics: boolean, bench: boolean }
 * }} ctx games : manches jouées ; big : Major ou Worlds ; level : niveau du moment, fatigue comprise ; gap : notre note moins la leur
 */
export function coachBeforeGame(coach, plan, { games, side, bestOf, big, trio, bench, level, theirStyle, gap, rng, jobs }) {
  const game = games.length;
  if (!game) return;
  const temper = HEAD_COACH.tempers[temperOf(coach)];
  const right = () => rng() < goodCallChance(coach);
  const lost = games.filter((g) => g.aWins !== (side === 0)).length;
  let streak = 0;
  for (let i = game - 1; i >= 0 && games[i].aWins !== (side === 0); i--) streak++;
  const eliminated = Math.ceil(bestOf / 2) - 1 === lost;

  if (jobs.tactics && streak && right()) {
    const style = bestStyle(trio, theirStyle);
    const now = styleAt(plan, game);
    const worth = (/** @type {StyleKey} */ s) => styleEdge(s, theirStyle) + styleFit(s, trio);
    if (style !== now && worth(style) - worth(now) >= HEAD_COACH.styleGain) plan.styleFrom.push({ game, style, coach: true });
  }
  // Deux manches perdues : temps mort, toujours. Un bon coach n'attend pas quand la série va lui échapper.
  if (jobs.bench && !plan.timeout && (streak >= 2 || (streak && eliminated && right()))) {
    plan.timeout = temper.motivates
      ? { kind: "motivate", beforeGame: game, playerId: [...trio].sort((a, b) => level(b) - level(a))[0].id, coach: true }
      : { kind: "calm", beforeGame: game, coach: true };
  }
  if (jobs.bench && streak >= 2 && bench.length && !plan.subs.length) {
    const out = [...trio].sort((a, b) => level(a) - level(b))[0];
    const inn = [...bench].sort((a, b) => level(b) - level(a))[0];
    const gain = (level(inn) - level(out)) / trio.length - TACTICS.subCost;
    // Le bon coach change quand ça rapporte ; l'impatient qui se trompe change pour changer.
    if (right() ? gain > 0 : temper.impatient && gain > -HEAD_COACH.panicSubLoss) plan.subs.push({ beforeGame: game, outId: out.id, inId: inn.id, coach: true });
  }
  if (jobs.tactics && big && game === bestOf - 1 && plan.allInGame === null && gap() < temper.allInGap) {
    plan.allInGame = game;
    plan.allInByCoach = true;
  }
}

/** Choix du coach dans une série, dans l'ordre des manches (affichage). @returns {CoachCall[]} */
export function coachCalls(/** @type {SeriesPlan} */ plan) {
  /** @type {CoachCall[]} */
  const calls = [
    ...plan.styleFrom.filter((x) => x.coach).map((x) => ({ game: x.game, type: /** @type {const} */ ("style"), style: x.style })),
    ...(plan.timeout?.coach ? [{ game: plan.timeout.beforeGame, type: /** @type {"calm" | "motivate"} */ (plan.timeout.kind), playerId: plan.timeout.playerId }] : []),
    ...plan.subs.filter((x) => x.coach).map((x) => ({ game: x.beforeGame, type: /** @type {const} */ ("sub"), outId: x.outId, inId: x.inId })),
    ...(plan.allInByCoach && plan.allInGame !== null ? [{ game: plan.allInGame, type: /** @type {const} */ ("allIn") }] : []),
  ];
  return calls.sort((a, b) => a.game - b.game);
}

/** Programme d'entraînement de chaque joueur : repos des fatigués, travail de la stat qui rapporte le plus. */
export function coachTraining(/** @type {Player} */ coach, /** @type {Player[]} */ squad, /** @type {() => number} */ rng = Math.random) {
  const temper = HEAD_COACH.tempers[temperOf(coach)];
  for (const p of squad) {
    const fatigue = fatigueOf(p);
    const sees = rng() < goodCallChance(coach);
    const full = ovrOf(p) >= p.potential; // au plafond : seule la pression progresse encore
    const usual = temper.hardBelow > HEAD_COACH.hardWorker ? "hard" : "normal";
    const load = fatigue >= HEAD_COACH.alwaysRest ? "rest" : !sees ? usual : fatigue >= temper.restAbove ? "rest" : fatigue < temper.hardBelow && !full ? "hard" : "normal";
    // Stat qui compte le plus et où il reste le plus à gagner.
    const worth = (/** @type {string} */ k) => (/** @type {Record<string, number>} */ (STAT_WEIGHTS)[k] ?? 0) * (100 - (p.stats[k] ?? 0));
    const focus = full ? "pressure" : sees ? [...TRAINING_STATS].sort((a, b) => worth(b) - worth(a))[0] : pick(TRAINING_STATS, rng);
    setTraining(p, { load, focus });
  }
}

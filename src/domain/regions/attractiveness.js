// @ts-check
// Attractivité des régions (docs/design.md, section 24 ; APPEAL, rules/regionRules.js) : une star ne part pas dans une région
// nettement moins attractive que la sienne, sauf sa région d'origine. L'argent compense un petit écart (regionPremium), jamais un grand.
// État : career.regionAppeal, recalculé à chaque intersaison.
import { APPEAL, GOLDEN_RETIREMENT } from "../rules/regionRules.js";
import { state } from "../../app/state.js";
import { isOrg, ovrOf } from "../players/players.js";
import { hashId } from "../players/nationality.js";
import { regionResults } from "../competition/season/regionReview.js";
import { refusesAbroad } from "./goldenAges.js";

/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {"yes" | "money" | "farewell" | "no" | "golden"} MoveAnswer farewell : seulement pour une retraite dorée ; golden : génération dorée */

/**
 * Attractivité de chaque région : chaque saison, racine de la part de ses résultats face à la meilleure région, puis moyenne.
 * @param {{ majorPoints?: Record<string, number>, worlds?: { ranking?: string[] } }[]} history toutes les saisons, la dernière à la fin
 * @param {Record<string, string>} regionOf anciennes équipes comprises
 * @returns {Record<string, number>}
 */
export function computeAppeal(history, regionOf) {
  const regions = Object.keys(APPEAL.start);
  const seasons = history.slice(-APPEAL.seasons).map((season) => {
    const results = regionResults([season], regionOf, regions);
    const best = Math.max(...Object.values(results));
    return best > 0 ? Object.fromEntries(regions.map((r) => [r, 100 * Math.sqrt(results[r] / best)])) : APPEAL.start;
  });
  while (seasons.length < APPEAL.seasons) seasons.push(APPEAL.start);
  return Object.fromEntries(regions.map((r) => [r, Math.round(seasons.reduce((s, x) => s + x[r], 0) / seasons.length)]));
}

/** Attractivité d'une région en ce moment. */
export const appealOf = (/** @type {string} */ region, career = state.career) => career?.regionAppeal?.[region] ?? APPEAL.start[region] ?? 0;

/** Région où il joue ; libre, sa région d'origine. */
const homeOf = (/** @type {Player} */ p) => (p.teamId ? state.teams.find((t) => t.id === p.teamId)?.region : null) ?? p.region;

/** Une retraite dorée est-elle encore possible cette saison, pour ce joueur ? */
const canFarewell = (/** @type {Player} */ p, /** @type {any} */ career) =>
  career.goldenRetirement?.season !== career.season && p.age >= GOLDEN_RETIREMENT.minAge && ovrOf(p) >= GOLDEN_RETIREMENT.minOvr;

/**
 * Réponse d'un joueur à un club de cette région.
 * @param {Player} p
 * @param {string} region région du club
 * @param {string} [from] région qu'il quitte (par défaut : celle de son club, sinon la sienne)
 * @returns {MoveAnswer}
 */
export function moveAnswer(p, region, from = homeOf(p)) {
  const { career } = state;
  if (!career || p.role === "coach") return "yes";
  if (refusesAbroad(p, region, career.season)) return "golden";
  if (region === from || region === p.region || ovrOf(p) < APPEAL.minOvr) return "yes";
  const gap = appealOf(from) - appealOf(region);
  if (gap <= 0) return "yes";
  const refuses = ovrOf(p) >= APPEAL.star.minOvr && (hashId(`${p.id}-${region}-${career.season}`) % 1000) / 1000 < gap * APPEAL.star.refusePerPoint;
  if (gap <= APPEAL.moneyGap && !refuses) return "money";
  return canFarewell(p, career) ? "farewell" : "no";
}

/**
 * Surcoût de salaire d'un joueur qui joue hors de sa région d'origine, dans une région moins attractive : 0,5 pour 50 % de plus. Même
 * règle pour tous les clubs et toutes les régions, à la signature et au renouvellement. Les coachs n'en demandent pas.
 */
export function regionPremium(/** @type {Player} */ p, /** @type {string} */ region) {
  if (!state.career || p.role === "coach" || p.region === region) return 0;
  return Math.min(APPEAL.premium.max, Math.max(0, appealOf(p.region) - appealOf(region)) * APPEAL.premium.perPoint);
}

/** Un club IA peut-il le recruter normalement ? Les retraites dorées sont tirées à part. */
export const acceptsRegion = (/** @type {Player} */ p, /** @type {string} */ region, from = homeOf(p)) => ["yes", "money"].includes(moveAnswer(p, region, from));

/** Vrai si ce joueur ne viendrait chez ce club que pour une retraite dorée : une saison, deux fois le salaire du marché. */
export const wantsFarewell = (/** @type {Player} */ p, /** @type {{ org?: boolean, region: string }} */ team) => isOrg(team) && moveAnswer(p, team.region) === "farewell";

/** Refus affiché à l'utilisateur, ou null. */
export function regionRefusal(/** @type {Player} */ p, /** @type {{ org?: boolean, region: string }} */ team) {
  const answer = moveAnswer(p, team.region);
  if (answer === "golden") return `${p.name} is part of a golden generation: he does not want to leave ${p.region} for now.`;
  if (answer === "no" || (answer === "farewell" && !isOrg(team))) return `${p.name} refuses to leave ${homeOf(p)} for ${team.region}: your region does not attract him enough, whatever the salary.`;
  return null;
}

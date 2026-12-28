// Bilan des régions (Gauthier, 27/12/2026) : toutes les REGION_REVIEW.every saisons, les slots de Major et le quota Worlds
// repartent de zéro. Une place par région ; les autres se partagent selon les résultats internationaux des dernières saisons
// (points de championnat aux Majors + points des Worlds), en moyenne par équipe de la région qui a marqué, saison par saison :
// une région qui n'envoie qu'une équipe n'est pas désavantagée. Chaque part est mise au carré.
// Pur : aucun accès à l'état du jeu, tout est passé en paramètre.
import { REGION_REVIEW } from "./config.js";
import { shareSlots } from "./slots.js";
import { amateurTeam } from "./amateurs.js";

/** Parts (somme 1) d'un dictionnaire de valeurs positives ; parts égales si tout est nul. */
export const toShares = (values) => {
  const regions = Object.keys(values);
  const sum = regions.reduce((s, r) => s + Math.max(0, values[r]), 0);
  return Object.fromEntries(regions.map((r) => [r, sum > 0 ? Math.max(0, values[r]) / sum : 1 / regions.length]));
};

/** Région d'une équipe, amateurs compris (elles peuvent jouer un Major et les Worlds). */
export const regionIn = (/** @type {Record<string, string>} */ regionOf, /** @type {string} */ id) => regionOf[id] ?? amateurTeam(id)?.region ?? "";

/**
 * Total des résultats internationaux par région : points de championnat aux Majors + points des Worlds (REGION_REVIEW.worldsPoints).
 * Sert au prix des académies (domain/academy/academyPricing.js) et à l'attractivité, pas au partage des places.
 * @param {{ majorPoints?: Record<string, number>, worlds?: { ranking?: string[] } }[]} history saisons prises en compte
 * @param {Record<string, string>} regionOf région de chaque équipe
 * @param {string[]} regions
 * @returns {Record<string, number>}
 */
export function regionResults(history, regionOf, regions) {
  const results = Object.fromEntries(regions.map((r) => [r, 0]));
  for (const season of history) {
    for (const [id, pts] of Object.entries(season.majorPoints ?? {})) if (regionIn(regionOf, id) in results) results[regionIn(regionOf, id)] += pts;
    (season.worlds?.ranking ?? []).forEach((id, i) => {
      if (regionIn(regionOf, id) in results) results[regionIn(regionOf, id)] += REGION_REVIEW.worldsPoints[i] ?? 0;
    });
  }
  return results;
}

/**
 * Niveau des rosters par région (prix des académies) : moyenne des REGION_REVIEW.topTeams meilleures équipes (avgTop), et son poids (level),
 * divisé par 2 tous les levelHalving points sous la meilleure région.
 * @param {{ region: string, rating: number }[]} teams
 * @param {string[]} regions
 */
export function regionLevels(teams, regions) {
  const cfg = REGION_REVIEW;
  /** @type {Record<string, number>} */
  const avgTop = {};
  for (const r of regions) {
    const top = teams.filter((t) => t.region === r).map((t) => t.rating).sort((a, b) => b - a).slice(0, cfg.topTeams);
    avgTop[r] = top.length ? top.reduce((s, x) => s + x, 0) / top.length : 0;
  }
  const best = Math.max(...regions.map((r) => avgTop[r]));
  const level = Object.fromEntries(regions.map((r) => [r, avgTop[r] ? 2 ** ((avgTop[r] - best) / cfg.levelHalving) : 0]));
  return { avgTop, level };
}

/** Vrai si la saison qui vient de se terminer déclenche un bilan. */
export const isReviewSeason = (season) => season > 0 && season % REGION_REVIEW.every === 0;

/**
 * Points moyens par équipe et par saison de chaque région : chaque saison, total de la région / nombre de ses équipes qui ont marqué.
 * @param {{ majorPoints?: Record<string, number>, worlds?: { ranking?: string[] } }[]} history saisons du bilan
 * @param {Record<string, string>} regionOf région de chaque équipe, anciennes comprises
 * @param {string[]} regions
 * @returns {Record<string, number>}
 */
export function pointsPerTeam(history, regionOf, regions) {
  const sums = Object.fromEntries(regions.map((r) => [r, 0]));
  for (const season of history) {
    /** @type {Record<string, number>} */
    const points = { ...season.majorPoints };
    (season.worlds?.ranking ?? []).forEach((id, i) => (points[id] = (points[id] ?? 0) + (REGION_REVIEW.worldsPoints[i] ?? 0)));
    for (const r of regions) {
      const scored = Object.keys(points).filter((id) => regionIn(regionOf, id) === r && points[id] > 0);
      if (scored.length) sums[r] += scored.reduce((s, id) => s + points[id], 0) / scored.length;
    }
  }
  return Object.fromEntries(regions.map((r) => [r, sums[r] / Math.max(1, history.length)]));
}

/**
 * @param {{
 *   history: { majorPoints?: Record<string, number>, worlds?: { ranking?: string[] } }[],
 *   current: { major: Record<string, number>, worlds: Record<string, number> },
 *   regionOfTeam: Record<string, string>,
 * }} input history : saisons du bilan ; current : places avant le bilan (leur total ne change pas) ; regionOfTeam : anciennes équipes comprises
 */
export function computeRegionReview({ history, current, regionOfTeam }) {
  const regions = Object.keys(current.major);
  const perTeam = pointsPerTeam(history, regionOfTeam, regions);
  const power = toShares(Object.fromEntries(regions.map((r) => [r, perTeam[r] ** REGION_REVIEW.shareExponent])));
  const share = (/** @type {Record<string, number>} */ now) => shareSlots(regions.reduce((s, r) => s + (now[r] ?? 0), 0), power);
  return {
    regions: Object.fromEntries(regions.map((r) => [r, { perTeam: Math.round(perTeam[r] * 10) / 10, power: Math.round(power[r] * 1000) / 10 }])), // power en %
    before: { major: { ...current.major }, worlds: { ...current.worlds } },
    after: { major: share(current.major), worlds: share(current.worlds) },
  };
}

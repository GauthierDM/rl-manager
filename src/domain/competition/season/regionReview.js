// Bilan des régions (Gauthier, 27/12/2026, chaque place méritée par une équipe depuis le 28/12/2026) : toutes les
// REGION_REVIEW.every saisons, les slots de Major et le quota Worlds repartent de zéro. Une place par région ; les autres vont une par
// une à la région dont la prochaine équipe a marqué le plus (points des Majors, des Worlds et de la Coupe Challengers) : la 3e place
// dépend de la 3e équipe. Une seule équipe énorme ne suffit donc pas à remplir une région.
// Pur : aucun accès à l'état du jeu, tout est passé en paramètre.
import { CHALLENGERS, REGION_REVIEW } from "./config.js";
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
 * Valeur de chaque place d'une région : la n-ième vaut la moyenne des points de sa n-ième équipe, sur les saisons où elle a marqué.
 * Vue moins de REGION_REVIEW.minSeasons saisons, cette équipe n'a rien prouvé : la place vaut la précédente × unprovenFactor.
 * @param {{ majorPoints?: Record<string, number>, worlds?: { ranking?: string[] }, challengers?: { ranking?: string[] } | null }[]} history saisons du bilan
 * @param {Record<string, string>} regionOf région de chaque équipe, anciennes comprises
 * @param {string[]} regions
 * @returns {Record<string, number[]>} REGION_REVIEW.maxSlots valeurs par région, celle de la 1re place d'abord
 */
function placeValues(history, regionOf, regions) {
  const { minSeasons, unprovenFactor, maxSlots } = REGION_REVIEW;
  const seasons = history.map((season) => {
    /** @type {Record<string, number>} */
    const points = { ...season.majorPoints };
    (season.worlds?.ranking ?? []).forEach((id, i) => (points[id] = (points[id] ?? 0) + (REGION_REVIEW.worldsPoints[i] ?? 0)));
    (season.challengers?.ranking ?? []).forEach((id, i) => (points[id] = (points[id] ?? 0) + (CHALLENGERS.points[i] ?? 0)));
    return Object.entries(points).filter(([, pts]) => pts > 0).sort((a, b) => b[1] - a[1]);
  });
  return Object.fromEntries(regions.map((r) => {
    const ranked = seasons.map((season) => season.filter(([id]) => regionIn(regionOf, id) === r).map(([, pts]) => pts));
    /** @type {number[]} */
    const values = [];
    for (let n = 0; n < maxSlots; n++) {
      const seen = ranked.filter((pts) => n < pts.length).map((pts) => pts[n]);
      const mean = seen.length ? seen.reduce((a, b) => a + b, 0) / seen.length : 0;
      values.push(n === 0 || seen.length >= minSeasons ? mean : values[n - 1] * unprovenFactor);
    }
    return [r, values];
  }));
}

/**
 * Partage `total` places : minSlots par région, puis une par une à la plus grande valeur suivante, sans dépasser maxSlots.
 * Égalité : la région qui a le moins de places, puis l'ordre alphabétique.
 * @param {number} total
 * @param {Record<string, number[]>} values
 */
function sharePlaces(total, values) {
  const { minSlots, maxSlots } = REGION_REVIEW;
  const regions = Object.keys(values);
  const places = Object.fromEntries(regions.map((r) => [r, minSlots]));
  for (let left = total - regions.length * minSlots; left > 0; left--) {
    const [next] = regions.filter((r) => places[r] < maxSlots)
      .sort((a, b) => values[b][places[b]] - values[a][places[a]] || places[a] - places[b] || a.localeCompare(b));
    if (!next) break;
    places[next]++;
  }
  return places;
}

/**
 * @param {{
 *   history: { majorPoints?: Record<string, number>, worlds?: { ranking?: string[] }, challengers?: { ranking?: string[] } | null }[],
 *   current: { major: Record<string, number>, worlds: Record<string, number> },
 *   regionOfTeam: Record<string, string>,
 * }} input history : saisons du bilan ; current : places avant le bilan (leur total ne change pas) ; regionOfTeam : anciennes équipes comprises
 */
export function computeRegionReview({ history, current, regionOfTeam }) {
  const regions = Object.keys(current.major);
  const values = placeValues(history, regionOfTeam, regions);
  const share = (/** @type {Record<string, number>} */ now) => sharePlaces(regions.reduce((s, r) => s + (now[r] ?? 0), 0), values);
  const major = share(current.major);
  const round = (/** @type {number | undefined} */ x) => (x === undefined ? null : Math.round(x * 10) / 10);
  return {
    // Points de l'équipe qui gagne le dernier slot de Major de la région, et de la suivante (null : maximum atteint).
    regions: Object.fromEntries(regions.map((r) => [r, { last: round(values[r][major[r] - 1]), next: round(values[r][major[r]]) }])),
    before: { major: { ...current.major }, worlds: { ...current.worlds } },
    after: { major, worlds: share(current.worlds) },
  };
}

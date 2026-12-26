// Règles de qualification : pures, sans effet de bord, donc faciles à tester.

import { LCQ_COUNT, LCQ_REGIONS } from "./config.js";

/** Points de Major cumulés par région. */
const majorPointsByRegion = (majorPts, byRegion) =>
  Object.fromEntries(Object.entries(byRegion).map(([r, teams]) => [r, teams.reduce((s, t) => s + (majorPts[t.id] ?? 0), 0)]));

/**
 * Régions qui organisent un LCQ : les LCQ_COUNT meilleures aux points de Major de la saison
 * (à égalité, ordre de LCQ_REGIONS puis nom). eligible(région) écarte une région sans équipe non qualifiée.
 */
export function lcqRegions(majorPts, byRegion, eligible = () => true) {
  const pts = majorPointsByRegion(majorPts, byRegion);
  const tie = (r) => (LCQ_REGIONS.includes(r) ? LCQ_REGIONS.indexOf(r) : LCQ_REGIONS.length);
  return Object.keys(byRegion)
    .filter(eligible)
    .sort((a, b) => pts[b] - pts[a] || tie(a) - tie(b) || a.localeCompare(b))
    .slice(0, LCQ_COUNT);
}

// Région dont les équipes ont accumulé le plus de points aux Majors.
export function bestRegionAtMajors(majorPts, byRegion) {
  let best = null;
  let bestPts = -1;
  for (const [region, teams] of Object.entries(byRegion)) {
    const pts = teams.reduce((s, t) => s + (majorPts[t.id] ?? 0), 0);
    if (pts > bestPts) {
      best = region;
      bestPts = pts;
    }
  }
  return best;
}

// Top N de chaque région selon les points du split (départage : points de la saison, puis note).
export function qualifyForMajor(byRegion, splitPoints, slots, totals = {}) {
  const field = [];
  for (const [region, teams] of Object.entries(byRegion)) {
    const n = slots[region] ?? 0;
    const sorted = [...teams].sort(
      (a, b) => (splitPoints[b.id] ?? 0) - (splitPoints[a.id] ?? 0) || (totals[b.id] ?? 0) - (totals[a.id] ?? 0) || b.rating - a.rating
    );
    field.push(...sorted.slice(0, n));
  }
  return field;
}

// Qualifiés régionaux Worlds : top N de chaque région selon les points de saison.
export function regionalWorldsQualifiers(byRegion, quota, totals) {
  const byTotals = (a, b) => totals[b.id] - totals[a.id] || b.rating - a.rating;
  const qualifiers = [];
  for (const region of Object.keys(byRegion)) {
    const sorted = [...byRegion[region]].sort(byTotals);
    qualifiers.push(...sorted.slice(0, quota[region] ?? 0));
  }
  return qualifiers;
}
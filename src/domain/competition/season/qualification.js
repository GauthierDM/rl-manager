// Règles de qualification : pures, sans effet de bord, donc faciles à tester.

import { LCQ_COUNT, LCQ_REGIONS } from "./config.js";
import { splitTie } from "./tiebreak.js";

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

/** Région qui a la place bonus aux Worlds : celle qui a gagné le Kick-Off, sinon la meilleure aux Majors déjà joués (null avant). */
export function worldsBonusRegion(run, byRegion) {
  if (run.kickoff) return run.kickoff.region;
  return Object.values(run.majorPoints ?? {}).some((p) => p > 0) ? bestRegionAtMajors(run.majorPoints, byRegion) : null;
}

/** Équipe qualifiée d'office au Major 1 par sa victoire au Kick-Off, dans une région donnée. */
export const kickoffTeam = (run, split, region) => (split === 1 && run.kickoff?.region === region ? run.kickoff.teamId : null);

/** Ids des équipes qualifiées pour l'instant, dans une liste rangée aux points. first : gagnante du Kick-Off, qui a déjà sa place. */
export function qualifyingZone(list, n, first = null) {
  const others = list.filter((x) => x.id !== first).slice(0, first ? n - 1 : n);
  return new Set([...(first ? [first] : []), ...others.map((x) => x.id)]);
}

/** Sans barrage : la meilleure tête de série passe. */
const firstBySeed = (_region, tied, spots) => tied.slice(0, spots).map((t) => t.id);

/** Ids des n qualifiés. tiebreak(région, équipes à égalité, places) rend les ids de celles qui passent (tiebreak.js). */
function pick(region, sorted, points, n, tiebreak) {
  const { safe, tied, spots } = splitTie(sorted, points, n);
  return new Set([...safe.map((t) => t.id), ...(tied.length ? tiebreak(region, tied, spots) : [])]);
}

// Top N de chaque région selon les points du split (départage : points de la saison, puis note).
export function qualifyForMajor(byRegion, splitPoints, slots, totals = {}, auto = (_region) => null, tiebreak = firstBySeed) {
  const field = [];
  for (const [region, teams] of Object.entries(byRegion)) {
    const n = slots[region] ?? 0;
    const sorted = [...teams].sort(
      (a, b) => (splitPoints[b.id] ?? 0) - (splitPoints[a.id] ?? 0) || (totals[b.id] ?? 0) - (totals[a.id] ?? 0) || b.rating - a.rating
    );
    const first = auto(region);
    const others = pick(region, sorted.filter((t) => t.id !== first), (t) => splitPoints[t.id] ?? 0, first ? n - 1 : n, tiebreak);
    field.push(...sorted.filter((t) => t.id === first || others.has(t.id)));
  }
  return field;
}

// Qualifiés régionaux Worlds : top N de chaque région selon les points de saison.
export function regionalWorldsQualifiers(byRegion, quota, totals, tiebreak = firstBySeed) {
  const byTotals = (a, b) => totals[b.id] - totals[a.id] || b.rating - a.rating;
  const qualifiers = [];
  for (const region of Object.keys(byRegion)) {
    const sorted = [...byRegion[region]].sort(byTotals);
    const zone = pick(region, sorted, (t) => totals[t.id], quota[region] ?? 0, tiebreak);
    qualifiers.push(...sorted.filter((t) => zone.has(t.id)));
  }
  return qualifiers;
}
// Règles de qualification : pures, sans effet de bord, donc faciles à tester.

import { LCQ_COUNT, LCQ_REGIONS } from "./config.js";
import { splitTie } from "./tiebreak.js";
import { amateurTeam, isAmateurId } from "./amateurs.js";

/** Points de Major cumulés par région, équipes amateurs comprises. */
function majorPointsByRegion(majorPts, byRegion) {
  const sums = Object.fromEntries(Object.entries(byRegion).map(([r, teams]) => [r, teams.reduce((s, t) => s + (majorPts[t.id] ?? 0), 0)]));
  for (const [id, pts] of Object.entries(majorPts)) {
    const region = amateurTeam(id)?.region;
    if (region && region in sums) sums[region] += pts;
  }
  return sums;
}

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
  for (const [region, pts] of Object.entries(majorPointsByRegion(majorPts, byRegion))) {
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

/**
 * Équipe qualifiée d'office au Major 1 par sa victoire au Kick-Off, dans une région donnée.
 * Kick-Off gagné par une équipe amateur avant le 28/12/2026 : teamId est vide, le classement la donne.
 */
export const kickoffTeam = (run, split, region) => (split === 1 && run.kickoff?.region === region ? run.kickoff.teamId ?? run.kickoff.ranking?.[0] ?? null : null);

/** Points de la saison d'une équipe. run.totals ne compte pas les équipes amateurs : leurs points se lisent dans les tournois. */
export const seasonPoints = (run, id) =>
  run.totals[id] ?? run.splits.reduce((sum, s) => sum + s.opens.reduce((n, o) => n + (o.points?.[id] ?? 0), 0) + (s.major?.points?.[id] ?? 0), 0);

/**
 * Course au Major d'un split : les pros, et les équipes amateurs qui ont marqué à un de ses Opens (Gauthier, 28/12/2026).
 * Leurs points sont relus dans les Opens joués : une saison commencée avant cette règle les retrouve.
 * Major joué avant cette règle : les pros seulement, comme il s'est joué.
 * @returns {{ teams: any[], points: Record<string, number> }}
 */
export function majorRace(run, split, teams) {
  const points = { ...split.splitPoints };
  if (split.major && !split.major.openToAmateurs) return { teams, points };
  const adopted = new Set(teams.map((t) => t.fromAmateur).filter(Boolean)); // reprise par l'utilisateur : déjà dans teams
  const amateurs = new Map();
  for (const open of split.opens) {
    for (const [id, pts] of Object.entries(open.points ?? {})) {
      const team = isAmateurId(id) && !adopted.has(id) ? amateurTeam(id) : null;
      if (!team) continue;
      points[id] = (points[id] ?? 0) + pts;
      amateurs.set(id, { ...team, rating: run.amateurs?.[id] ?? team.rating });
    }
  }
  return { teams: [...teams, ...amateurs.values()], points };
}

/**
 * Course aux Worlds : les pros, et les équipes amateurs qui ont marqué dans la saison (Gauthier, 28/12/2026 ; le règlement RLCS
 * ne demande pas d'org). LCQ joué avant cette règle : les pros seulement, comme il s'est joué.
 * @returns {{ teams: any[], points: Record<string, number> }}
 */
export function worldsRace(run, teams) {
  const points = { ...run.totals };
  const entry = run.worldsPrep ?? run.worlds; // la saison terminée ne garde que run.worlds
  if (entry && !entry.openToAmateurs) return { teams, points };
  const amateurs = new Map();
  for (const split of run.splits) {
    for (const team of majorRace(run, { ...split, major: null }, teams).teams) if (team.amateur) amateurs.set(team.id, team);
  }
  for (const id of amateurs.keys()) points[id] = seasonPoints(run, id);
  return { teams: [...teams, ...amateurs.values()], points };
}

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
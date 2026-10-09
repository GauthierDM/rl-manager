// Règles de qualification : pures, sans effet de bord, donc faciles à tester.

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

// Top N de chaque région selon les points du split (départage au rating).
export function qualifyForMajor(byRegion, splitPoints, slots) {
  const field = [];
  for (const [region, teams] of Object.entries(byRegion)) {
    const n = slots[region] ?? 0;
    const sorted = [...teams].sort(
      (a, b) => (splitPoints[b.id] ?? 0) - (splitPoints[a.id] ?? 0) || b.rating - a.rating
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
// Bilan des régions (cahier des charges, point 16) : toutes les REGION_REVIEW.every saisons, la puissance de
// chaque région est recalculée et les slots de Major et le quota Worlds sont redistribués en conséquence.
// Trois critères, chacun converti en part de la puissance mondiale (somme 1) :
// - résultats internationaux : points de championnat aux Majors + points des Worlds, sur les saisons du bilan ;
// - niveau des rosters : moyenne des meilleures équipes de la région ;
// - investissements : revenus de structure des orgs de la région (une grosse org qui arrive pèse ici).
// Pur : aucun accès à l'état du jeu, tout est passé en paramètre.
import { REGION_REVIEW } from "./config.js";
import { reallocateSlots } from "./slots.js";

/** Parts (somme 1) d'un dictionnaire de valeurs positives ; parts égales si tout est nul. */
const toShares = (values) => {
  const regions = Object.keys(values);
  const sum = regions.reduce((s, r) => s + Math.max(0, values[r]), 0);
  return Object.fromEntries(regions.map((r) => [r, sum > 0 ? Math.max(0, values[r]) / sum : 1 / regions.length]));
};

/** Vrai si la saison qui vient de se terminer déclenche un bilan. */
export const isReviewSeason = (season) => season > 0 && season % REGION_REVIEW.every === 0;

/**
 * @param {{
 *   teams: { id: string, region: string, rating: number }[],
 *   history: { majorPoints?: Record<string, number>, worlds?: { ranking?: string[] } }[],
 *   revenueOf: (team: any) => number,
 *   current: { major: Record<string, number>, worlds: Record<string, number> },
 *   regionOfTeam?: Record<string, string>,
 * }} input history : saisons du bilan ; regionOfTeam : région de chaque équipe (par défaut celle de teams)
 */
export function computeRegionReview({ teams, history, revenueOf, current, regionOfTeam }) {
  const cfg = REGION_REVIEW;
  const regions = Object.keys(current.major);
  const regionOf = regionOfTeam ?? Object.fromEntries(teams.map((t) => [t.id, t.region]));
  const zero = () => Object.fromEntries(regions.map((r) => [r, 0]));

  // Résultats internationaux.
  const results = zero();
  for (const season of history) {
    for (const [id, pts] of Object.entries(season.majorPoints ?? {})) if (regionOf[id] in results) results[regionOf[id]] += pts;
    (season.worlds?.ranking ?? []).forEach((id, i) => {
      if (regionOf[id] in results) results[regionOf[id]] += cfg.worldsPoints[i] ?? 0;
    });
  }

  // Niveau des rosters : moyenne des meilleures équipes ; le poids est divisé par 2 tous les levelHalving points d'écart.
  const avgTop = zero();
  for (const r of regions) {
    const top = teams.filter((t) => t.region === r).map((t) => t.rating).sort((a, b) => b - a).slice(0, cfg.topTeams);
    avgTop[r] = top.length ? top.reduce((s, x) => s + x, 0) / top.length : 0;
  }
  const best = Math.max(...regions.map((r) => avgTop[r]));
  const level = Object.fromEntries(regions.map((r) => [r, avgTop[r] ? 2 ** ((avgTop[r] - best) / cfg.levelHalving) : 0]));

  // Investissements.
  const investment = zero();
  for (const t of teams) if (t.region in investment) investment[t.region] += revenueOf(t);

  const shares = { results: toShares(results), level: toShares(level), investment: toShares(investment) };
  const w = cfg.weights;
  const power = Object.fromEntries(
    regions.map((r) => [r, w.results * shares.results[r] + w.level * shares.level[r] + w.investment * shares.investment[r]])
  );
  const limits = { min: cfg.minSlots, max: cfg.maxSlots, maxStep: cfg.maxStep };
  return {
    regions: Object.fromEntries(
      regions.map((r) => [r, {
        results: Math.round(results[r]),
        level: Math.round(avgTop[r] * 10) / 10,
        investment: Math.round(investment[r]),
        power: Math.round(power[r] * 1000) / 10, // en %
      }])
    ),
    before: { major: { ...current.major }, worlds: { ...current.worlds } },
    after: { major: reallocateSlots(current.major, power, limits), worlds: reallocateSlots(current.worlds, power, limits) },
  };
}

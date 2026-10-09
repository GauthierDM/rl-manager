import { LcqRegional, WorldsStage } from "../tournament/engine.js";
import {
  PRESSURE,
  WORLDS_BONUS_SLOTS,
  WORLDS_DIRECT,
  PLAY_IN_SIZE,
  LCQ_REGIONS,
  LCQ_ENTRANTS,
} from "./config.js";
import { resolveSlots, resolveWorldsQuota } from "./slots.js";
import { qualifyForMajor, bestRegionAtMajors, regionalWorldsQualifiers } from "./qualification.js";
import { makeSeriesResolver } from "./series.js";
import { simulateOpen, simulateMajor } from "./tournaments.js";

// Saison complète. options : { season, rate, onGame } (rate et onGame sont optionnels).
export function simulateSeason(teams, { season = 1, rate, onGame } = {}) {
  const teamById = Object.fromEntries(teams.map((t) => [t.id, t]));
  const resolverFor = (pressure) => makeSeriesResolver(teamById, pressure, rate, onGame);

  const byRegion = {};
  for (const t of teams) (byRegion[t.region] ??= []).push(t);
  const regions = Object.keys(byRegion);
  const slots = resolveSlots(regions);
  const totals = Object.fromEntries(teams.map((t) => [t.id, 0]));
  const majorPts = Object.fromEntries(teams.map((t) => [t.id, 0]));
  const byTotals = (a, b) => totals[b.id] - totals[a.id] || b.rating - a.rating;
  const splits = [];

  for (const split of [1, 2]) {
    const splitPoints = Object.fromEntries(teams.map((t) => [t.id, 0]));
    const opens = [];

    // 3 Opens par région et par split.
    for (const region of regions) {
      for (let k = 1; k <= 3; k++) {
        const n = (split - 1) * 3 + k;
        const name = `Open ${n} (${region})`;
        const res = simulateOpen(byRegion[region], resolverFor(PRESSURE.open), name);
        opens.push({ name, split, region, ...res });
        for (const [id, pts] of Object.entries(res.points)) {
          splitPoints[id] += pts;
          totals[id] += pts;
        }
      }
    }

    // Major du split : seuls les points de ce split comptent pour la qualification.
    const qualified = qualifyForMajor(byRegion, splitPoints, slots);
    const major = simulateMajor(qualified, resolverFor(PRESSURE.major));
    for (const [id, pts] of Object.entries(major.points)) {
      totals[id] += pts;
      majorPts[id] += pts;
    }

    splits.push({
      split,
      splitPoints,
      opens,
      major: { name: `Major ${split}`, field: qualified.map((t) => t.id), ...major },
    });
  }

  // Qualifiés régionaux : quota par région + slot bonus pour la meilleure région aux Majors.
  const quota = resolveWorldsQuota(regions);
  const bonusRegion = bestRegionAtMajors(majorPts, byRegion);
  if (bonusRegion) quota[bonusRegion] = (quota[bonusRegion] ?? 0) + WORLDS_BONUS_SLOTS;

  const qualifiers = regionalWorldsQualifiers(byRegion, quota, totals);
  const qualifiedIds = new Set(qualifiers.map((t) => t.id));

  // Seeds 1 à 12 : groupes directs. Le reste des qualifiés va au play-in.
  const orderedQualifiers = [...qualifiers].sort(byTotals);
  const worldsDirect = orderedQualifiers.slice(0, WORLDS_DIRECT);
  const qualifiersToPlayIn = orderedQualifiers.slice(WORLDS_DIRECT);

  // LCQ régional : les 8 meilleurs non-qualifiés de chaque région majeure, un vainqueur par région.
  const lcqEntrantIds = new Set();
  const lcqWinners = [];
  const lcq = [];
  for (const region of LCQ_REGIONS) {
    const pool = (byRegion[region] ?? [])
      .filter((t) => !qualifiedIds.has(t.id))
      .sort(byTotals)
      .slice(0, LCQ_ENTRANTS);
    if (pool.length < LCQ_ENTRANTS) continue; // région absente ou trop petite : pas de LCQ
    const data = new LcqRegional(region, pool.map((t) => t.id)).play(resolverFor(PRESSURE.lcq)).toData();
    lcq.push(data);
    lcqWinners.push(teamById[data.winnerId]);
    for (const t of pool) lcqEntrantIds.add(t.id);
  }

  // Places restantes du play-in : meilleurs non-qualifiés hors LCQ, par points.
  const freeSpots = Math.max(0, PLAY_IN_SIZE - qualifiersToPlayIn.length - lcqWinners.length);
  const fillers = teams
    .filter((t) => !qualifiedIds.has(t.id) && !lcqEntrantIds.has(t.id))
    .sort(byTotals)
    .slice(0, freeSpots);

  const playInPool = [...qualifiersToPlayIn, ...lcqWinners, ...fillers].sort(byTotals);

  const qualifiedVia = {};
  for (const t of worldsDirect) qualifiedVia[t.id] = "direct";
  for (const t of playInPool) qualifiedVia[t.id] = "play_in";

  const stage = new WorldsStage(
    "World Championship",
    worldsDirect.map((t) => t.id),
    playInPool.map((t) => t.id)
  )
    .play(resolverFor(PRESSURE.worlds))
    .toData();

  return {
    season,
    slots,
    splits,
    totals,
    majorPoints: majorPts,
    worlds: {
      quota,
      bonusRegion,
      direct: worldsDirect.map((t) => t.id),
      playIn: playInPool.map((t) => t.id),
      lcqWinners: lcqWinners.map((t) => t.id),
      lcq,
      qualifiedVia,
      field: [...worldsDirect, ...playInPool].map((t) => t.id),
      ranking: stage.ranking,
      stage,
    },
  };
}
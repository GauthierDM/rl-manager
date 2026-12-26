// Saison découpée en étapes jouables une par une.
// L'état (run) ne contient que des données sérialisables : il est sauvegardé entre deux étapes.
import { LcqRegional, WorldsStage } from "../tournament/engine.js";
import { PRESSURE, WORLDS_BONUS_SLOTS, WORLDS_DIRECT, PLAY_IN_SIZE, LCQ_ENTRANTS } from "./config.js";
import { resolveSlots, resolveWorldsQuota } from "./slots.js";
import { qualifyForMajor, bestRegionAtMajors, regionalWorldsQualifiers, lcqRegions } from "./qualification.js";
import { makeSeriesResolver, drawEventForm } from "./series.js";
import { simulateOpen, simulateMajor } from "./tournaments.js";
import { drawAmateurRatings, amateursOf, amateurRate } from "./amateurs.js";

// Ordre de la saison. "window" = fenêtre de transferts entre les deux splits (rien n'y est simulé).
export const SEASON_STEPS = [
  { id: "open1", kind: "open", split: 1, open: 1, title: "Open 1" },
  { id: "open2", kind: "open", split: 1, open: 2, title: "Open 2" },
  { id: "open3", kind: "open", split: 1, open: 3, title: "Open 3" },
  { id: "major1", kind: "major", split: 1, title: "Major 1" },
  { id: "window", kind: "window", split: 1, title: "Transfer window" },
  { id: "open4", kind: "open", split: 2, open: 4, title: "Open 4" },
  { id: "open5", kind: "open", split: 2, open: 5, title: "Open 5" },
  { id: "open6", kind: "open", split: 2, open: 6, title: "Open 6" },
  { id: "major2", kind: "major", split: 2, title: "Major 2" },
  { id: "lcq", kind: "lcq", split: 2, title: "Last Chance Qualifier" },
  { id: "worlds", kind: "worlds", split: 2, title: "World Championship" },
];

export const openName = (n, region) => `Open ${n} (${region})`;
export const majorName = (split) => `Major ${split}`;
export const lcqName = (region) => `LCQ ${region}`;
export const WORLDS_NAME = "World Championship";

const groupByRegion = (teams) => {
  const byRegion = {};
  for (const t of teams) (byRegion[t.region] ??= []).push(t);
  return byRegion;
};
const zeros = (teams) => Object.fromEntries(teams.map((t) => [t.id, 0]));

// regionSlots : répartition issue du dernier bilan des régions ({ major, worlds }), sinon celle de config.js.
export function createSeasonRun(teams, season = 1, regionSlots = null) {
  const regions = Object.keys(groupByRegion(teams));
  return {
    season,
    stepIndex: 0,
    regions,
    slots: resolveSlots(regions, regionSlots?.major),
    worldsQuota: resolveWorldsQuota(regions, regionSlots?.worlds),
    totals: zeros(teams),
    majorPoints: zeros(teams),
    splits: [1, 2].map((split) => ({ split, splitPoints: zeros(teams), opens: [], major: null })),
    worldsPrep: null,
    worlds: null,
  };
}

export const currentStep = (run) => SEASON_STEPS[run.stepIndex] ?? null;
export const isRunFinished = (run) => run.stepIndex >= SEASON_STEPS.length;

/**
 * Joue l'étape suivante et avance le curseur.
 * options : { rate, onGame, onSeries, direct } ; direct : séries suivies par l'utilisateur (series.js) ; onSeries reçoit en plus eventName (ex. "Open 2 (EU)").
 * directOpen : Open commencé avant le 26/12/2026, rejoué avec ses playoffs à élimination directe.
 * Renvoie l'étape jouée.
 */
export function playNextStep(run, teams, { rate, onGame, onSeries, direct, directOpen } = {}) {
  const step = currentStep(run);
  if (!step) throw new Error("Season is already finished");
  // Qualifs ouvertes : équipes amateurs de la saison (tirées au premier Open, aussi pour une saison commencée avant).
  if (step.kind === "open") run.amateurs ??= drawAmateurRatings(teams, run.regions);
  // Équipe amateur reprise par l'utilisateur (clubs/amateurClub.js) : elle joue elle-même, plus son fantôme.
  const adopted = new Set(teams.map((t) => t.fromAmateur).filter(Boolean));
  const amateurs = run.amateurs ? run.regions.flatMap((r) => amateursOf(r, run.amateurs)).filter((a) => !adopted.has(a.id)) : [];
  const teamById = Object.fromEntries([...teams, ...amateurs].map((t) => [t.id, t]));
  const rateAny = rate && ((t, pressure) => (t.amateur ? amateurRate(t) : rate(t, pressure)));
  // field : équipes de l'événement, pour tirer leur forme (exploits rares, drawEventForm). Les équipes
  // en état de grâce sont notées dans run.hot (nom de l'événement -> ids) pour l'affichage.
  const resolver = (pressure, eventName, field) => {
    const form = drawEventForm(field);
    if (Object.keys(form).length) (run.hot ??= {})[eventName] = Object.keys(form);
    return makeSeriesResolver(teamById, pressure, rateAny, onGame, onSeries && ((s) => onSeries({ ...s, eventName })), form, direct && ((s) => direct({ ...s, eventName, pressure })));
  };
  const ctx = { run, teams, teamById, byRegion: groupByRegion(teams), amateurs: groupByRegion(amateurs), resolver, directOpen };

  if (step.kind === "open") playOpen(ctx, step);
  else if (step.kind === "major") playMajor(ctx, step);
  else if (step.kind === "lcq") playLcq(ctx);
  else if (step.kind === "worlds") playWorlds(ctx);
  run.stepIndex++;
  return step;
}

// Un Open par région, joués en même temps.
// Qualifs ouvertes : les 16 pros et les 48 amateurs de la région ; détail des matchs des qualifs seulement
// pour la région suivie (run.detailRegion, celle de l'utilisateur), pour garder la sauvegarde légère.
// Une équipe amateur qualifiée prend des points d'Open mais ne va jamais en Major (seules les pros y vont).
function playOpen({ run, byRegion, amateurs, resolver, directOpen }, step) {
  const split = run.splits[step.split - 1];
  for (const region of run.regions) {
    const name = openName(step.open, region);
    const entrants = [...byRegion[region], ...(amateurs[region] ?? [])];
    const detail = !run.detailRegion || run.detailRegion === region;
    const res = simulateOpen(entrants, resolver(PRESSURE.open, name, entrants), name, { detail, direct: directOpen });
    split.opens.push({ name, split: step.split, region, ...res });
    for (const [id, pts] of Object.entries(res.points)) {
      if (!(id in split.splitPoints)) continue; // équipe amateur
      split.splitPoints[id] += pts;
      run.totals[id] += pts;
    }
  }
}

// Major du split : seuls les points de ce split comptent pour la qualification.
function playMajor({ run, byRegion, resolver }, step) {
  const split = run.splits[step.split - 1];
  const name = majorName(step.split);
  const qualified = qualifyForMajor(byRegion, split.splitPoints, run.slots);
  const major = simulateMajor(qualified, resolver(PRESSURE.major, name, qualified));
  for (const [id, pts] of Object.entries(major.points)) {
    run.totals[id] += pts;
    run.majorPoints[id] += pts;
  }
  split.major = { name, field: qualified.map((t) => t.id), ...major };
}

/** Qualifiés aux points (quota + slot bonus) et participants de chaque LCQ, une fois les deux Majors joués. */
function worldsEntry(run, byRegion) {
  const byTotals = (a, b) => run.totals[b.id] - run.totals[a.id] || b.rating - a.rating;
  const quota = { ...(run.worldsQuota ?? resolveWorldsQuota(run.regions)) };
  const bonusRegion = bestRegionAtMajors(run.majorPoints, byRegion);
  if (bonusRegion) quota[bonusRegion] = (quota[bonusRegion] ?? 0) + WORLDS_BONUS_SLOTS;

  const qualifiers = [...regionalWorldsQualifiers(byRegion, quota, run.totals)].sort(byTotals);
  const qualifiedIds = new Set(qualifiers.map((t) => t.id));
  // Règle officielle : un LCQ dans chacune des 4 régions les plus performantes de la saison.
  const poolOf = (region) => (byRegion[region] ?? []).filter((t) => !qualifiedIds.has(t.id)).sort(byTotals).slice(0, LCQ_ENTRANTS);
  const pools = lcqRegions(run.majorPoints, byRegion, (r) => poolOf(r).length >= LCQ_ENTRANTS).map((region) => ({ region, pool: poolOf(region) }));
  return { quota, bonusRegion, qualifiers, qualifiedIds, pools };
}

/**
 * Équipes qui ne peuvent plus aller aux Worlds : null avant la fin du Major 2 (tout reste ouvert), puis celles qui ne sont
 * ni qualifiées ni au LCQ, puis toutes les absentes des Worlds.
 * @returns {string[] | null}
 */
export function outOfWorlds(run, teams) {
  if (!run?.splits?.every((s) => s.major)) return null;
  let alive;
  if (run.worlds) alive = run.worlds.field;
  else if (run.worldsPrep) alive = [...run.worldsPrep.qualifiedIds, ...run.worldsPrep.lcqWinners];
  else {
    const entry = worldsEntry(run, groupByRegion(teams));
    alive = [...entry.qualifiedIds, ...entry.pools.flatMap((x) => x.pool.map((t) => t.id))];
  }
  const still = new Set(alive);
  return teams.filter((t) => !still.has(t.id)).map((t) => t.id);
}

// LCQ régionaux des 8 meilleurs non-qualifiés.
function playLcq({ run, byRegion, resolver }) {
  const { quota, bonusRegion, qualifiers, qualifiedIds, pools } = worldsEntry(run, byRegion);
  const lcqEntrants = [];
  const lcqWinners = [];
  const lcq = [];
  for (const { region, pool } of pools) {
    const data = new LcqRegional(region, pool.map((t) => t.id)).play(resolver(PRESSURE.lcq, lcqName(region), pool)).toData();
    lcq.push(data);
    lcqWinners.push(data.winnerId);
    lcqEntrants.push(...pool.map((t) => t.id));
  }

  run.worldsPrep = {
    quota,
    bonusRegion,
    direct: qualifiers.slice(0, WORLDS_DIRECT).map((t) => t.id),
    qualifiersToPlayIn: qualifiers.slice(WORLDS_DIRECT).map((t) => t.id),
    qualifiedIds: [...qualifiedIds],
    lcqEntrants,
    lcqWinners,
    lcq,
  };
}

// Worlds : seeds 1 à 12 en groupes directs, play-in de 8 (qualifiés restants, vainqueurs LCQ, repêchés).
function playWorlds({ run, teams, teamById, resolver }) {
  const prep = run.worldsPrep;
  const byTotals = (a, b) => run.totals[b.id] - run.totals[a.id] || b.rating - a.rating;
  const taken = new Set([...prep.qualifiedIds, ...prep.lcqEntrants]);
  const toPlayIn = [...prep.qualifiersToPlayIn, ...prep.lcqWinners].map((id) => teamById[id]);
  const freeSpots = Math.max(0, PLAY_IN_SIZE - toPlayIn.length);
  const fillers = teams.filter((t) => !taken.has(t.id)).sort(byTotals).slice(0, freeSpots);
  const playInPool = [...toPlayIn, ...fillers].sort(byTotals).map((t) => t.id);

  const qualifiedVia = {};
  for (const id of prep.direct) qualifiedVia[id] = "direct";
  for (const id of playInPool) qualifiedVia[id] = "play_in";

  const regionOf = Object.fromEntries(teams.map((t) => [t.id, t.region]));
  const field = [...prep.direct, ...playInPool].map((id) => teamById[id]);
  const stage = new WorldsStage(WORLDS_NAME, prep.direct, playInPool, regionOf).play(resolver(PRESSURE.worlds, WORLDS_NAME, field)).toData();
  run.worlds = {
    quota: prep.quota,
    bonusRegion: prep.bonusRegion,
    direct: prep.direct,
    playIn: playInPool,
    lcqWinners: prep.lcqWinners,
    lcq: prep.lcq,
    qualifiedVia,
    field: [...prep.direct, ...playInPool],
    ranking: stage.ranking,
    stage,
  };
}

// Résultat de saison complet, au format attendu par applySeason et la visionneuse.
export function seasonResult(run) {
  if (!isRunFinished(run)) throw new Error("Season is not finished");
  return {
    season: run.season,
    slots: run.slots,
    splits: run.splits,
    totals: run.totals,
    majorPoints: run.majorPoints,
    worlds: run.worlds,
    hot: run.hot ?? {},
  };
}

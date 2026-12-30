// Saison découpée en étapes jouables une par une.
// L'état (run) ne contient que des données sérialisables : il est sauvegardé entre deux étapes.
import { CUP_NAME } from "../../rules/cupName.js";
import { ChallengersStage, EwcStage, KickoffStage, WorldsStage } from "../tournament/engine.js";
import { challengersField } from "./challengers.js";
import { ewcEntry } from "./ewc.js";
import { CHALLENGERS, PRESSURE, WORLDS_BONUS_SLOTS, WORLDS_DIRECT, PLAY_IN_SIZE, KICKOFF_REGIONS, KICKOFF_TEAMS } from "./config.js";
import { resolveSlots, resolveWorldsQuota, withoutKickoffSlot } from "./slots.js";
import { qualifyForMajor, worldsBonusRegion, kickoffTeam, majorRace, worldsRace, seasonPoints, regionalWorldsQualifiers, lcqRegions } from "./qualification.js";
import { playTiebreak } from "./tiebreak.js";
import { leagueTies } from "./partnerLeague.js";
import { PROMOTION_PRESSURE } from "./config.js";
import { isOrg } from "../../players/players.js";
import { BO } from "../tournament/core.js";
import { makeSeriesResolver, drawEventForm } from "./series.js";
import { simulateOpen, simulateMajor, simulateLcq } from "./tournaments.js";
import { QUALIFIER_SIZE, PROTECTED_SEEDS } from "../tournament/formats/qualifier.js";
import { firstSlots, seedBySlot, slotsAfter } from "./regionSlots.js";
import { drawAmateurRatings, amateursOf, amateurIds, amateurRate } from "./amateurs.js";

// Ordre de la saison. "window" = fenêtre de transferts entre les deux splits (rien n'y est simulé).
export const SEASON_STEPS = [
  { id: "open1", kind: "open", split: 1, open: 1, title: "Open 1" },
  { id: "kickoff", kind: "kickoff", split: 1, title: "Kick-Off" },
  { id: "open2", kind: "open", split: 1, open: 2, title: "Open 2" },
  { id: "open3", kind: "open", split: 1, open: 3, title: "Open 3" },
  { id: "major1", kind: "major", split: 1, title: "Major 1" },
  { id: "window", kind: "window", split: 1, title: "Transfer window" },
  { id: "open4", kind: "open", split: 2, open: 4, title: "Open 4" },
  { id: "open5", kind: "open", split: 2, open: 5, title: "Open 5" },
  { id: "open6", kind: "open", split: 2, open: 6, title: "Open 6" },
  { id: "major2", kind: "major", split: 2, title: "Major 2" },
  { id: "ewc", kind: "ewc", split: 2, title: "Esports World Cup" },
  { id: "lcq", kind: "lcq", split: 2, title: "Last Chance Qualifier" },
  { id: "challengers", kind: "challengers", split: 2, title: CUP_NAME.full },
  { id: "worlds", kind: "worlds", split: 2, title: "World Championship" },
  // Barrages de la ligue (partnerLeague.js) : sautés si aucun club sans licence ne dépasse un partenaire en danger.
  { id: "promotion", kind: "promotion", split: 2, title: "Relegation play-offs" },
];

export const openName = (n, region) => `Open ${n} (${region})`;
export const majorName = (split) => `Major ${split}`;
export const KICKOFF_NAME = "Kick-Off";
export const lcqName = (region) => `LCQ ${region}`;
export const WORLDS_NAME = "World Championship";
export const EWC_NAME = "Esports World Cup";
export const CHALLENGERS_NAME = CUP_NAME.full;
export const PROMOTION_NAME = "Relegation play-offs";

const groupByRegion = (teams) => {
  const byRegion = {};
  for (const t of teams) (byRegion[t.region] ??= []).push(t);
  return byRegion;
};
const zeros = (teams) => Object.fromEntries(teams.map((t) => [t.id, 0]));

// regionSlots : répartition issue du dernier bilan des régions ({ major, worlds }), sinon celle de config.js.
// slotSeeds : scores des slots de région après les derniers Worlds (regionSlots.js), sinon l'ordre du règlement.
// ewcHolder : vainqueur de l'Esports World Cup précédente, invité d'office.
export function createSeasonRun(teams, season = 1, regionSlots = null, slotSeeds = null, ewcHolder = null) {
  const regions = Object.keys(groupByRegion(teams));
  const slots = resolveSlots(regions, regionSlots?.major);
  return {
    calendar: CALENDAR,
    kickoff: null,
    season,
    stepIndex: 0,
    regions,
    slots: hasKickoff(regions) ? withoutKickoffSlot(slots) : slots,
    worldsQuota: resolveWorldsQuota(regions, regionSlots?.worlds),
    slotSeeds,
    ewcHolder,
    totals: zeros(teams),
    majorPoints: zeros(teams),
    splits: [1, 2].map((split) => ({ split, splitPoints: zeros(teams), opens: [], major: null })),
    ewc: null,
    worldsPrep: null,
    challengers: null,
    worlds: null,
    promotion: null,
  };
}

/** Version du calendrier : 2 depuis que le Kick-Off suit l'Open 1 (26/12/2026), 3 avec l'Utopia Cup avant les Worlds (28/12/2026), 4 avec l'Esports World Cup avant le LCQ (29/12/2026). */
const CALENDAR = 4;
/** Étape des Worlds avant l'arrivée de l'Utopia Cup. */
const OLD_WORLDS_STEP = 11;
/** Étape du LCQ avant l'arrivée de l'Esports World Cup. */
const OLD_LCQ_STEP = 10;
const hasKickoff = (regions) => KICKOFF_REGIONS.every((r) => regions.includes(r));

/**
 * Saison sauvegardée avant l'arrivée du Kick-Off : il se joue si l'Open 2 n'a pas commencé, sinon il est sauté.
 * Avant l'Utopia Cup : elle se joue si les Worlds n'ont pas commencé, sinon elle attend la saison suivante.
 * De même pour l'Esports World Cup avec le LCQ. Chaque décalage ne vaut que pour les versions d'avant : les étapes se lisent dans l'ordre.
 */
export function upgradeCalendar(currentRun) {
  const run = currentRun?.run;
  if (!run || run.calendar === CALENDAR) return;
  const old = run.calendar ?? 1;
  run.calendar = CALENDAR;
  const later = () => {
    run.stepIndex++;
    if (currentRun.pending) currentRun.pending.before.stepIndex++;
  };
  if (old < 2) {
    run.kickoff = null;
    if (run.stepIndex > 1) later();
    else if (hasKickoff(run.regions)) run.slots = withoutKickoffSlot(run.slots);
  }
  run.challengers ??= null;
  if (old < 3 && run.stepIndex > OLD_WORLDS_STEP) later();
  run.ewc ??= null;
  if (run.stepIndex > OLD_LCQ_STEP) later();
}

/**
 * Saison sauvegardée avant la ligue des partenaires (29/12/2026) : ses barrages se jouent si les Worlds n'ont pas commencé,
 * sinon la ligue attend la saison suivante. À appeler après upgradeCalendar : les autres étapes sont alors à leur place.
 */
export function addPromotionStep(currentRun) {
  const run = currentRun?.run;
  if (!run || run.promotion !== undefined) return;
  run.promotion = null;
  if (currentStep(run)?.kind !== "promotion") return;
  run.stepIndex++;
  run.skipPromotion = true; // même si l'utilisateur, encore dans ses Worlds, les fait rejouer par un choix
}

export const currentStep = (run) => SEASON_STEPS[run.stepIndex] ?? null;
export const isRunFinished = (run) => run.stepIndex >= SEASON_STEPS.length;

/**
 * Joue l'étape suivante et avance le curseur.
 * options : { rate, onGame, onSeries, direct } ; direct : séries suivies par l'utilisateur (series.js) ; onSeries reçoit en plus eventName (ex. "Open 2 (EU)").
 * Renvoie l'étape jouée.
 */
export function playNextStep(run, teams, { rate, onGame, onSeries, direct } = {}) {
  const step = currentStep(run);
  if (!step) throw new Error("Season is already finished");
  // Qualifs ouvertes : équipes amateurs de la saison (tirées au premier Open, aussi pour une saison commencée avant).
  // Une saison commencée avec 48 amateurs par région reçoit les 8 autres.
  if (step.kind === "open" && run.regions.some((r) => amateurIds(r).some((id) => !(id in (run.amateurs ?? {}))))) {
    run.amateurs = { ...drawAmateurRatings(teams, run.regions), ...run.amateurs };
  }
  // Équipe amateur reprise par l'utilisateur (clubs/amateurClub.js) : elle joue elle-même, plus son fantôme.
  const adopted = new Set(teams.map((t) => t.fromAmateur).filter(Boolean));
  const amateurs = run.amateurs ? run.regions.flatMap((r) => amateursOf(r, run.amateurs)).filter((a) => !adopted.has(a.id)) : [];
  const teamById = Object.fromEntries([...teams, ...amateurs].map((t) => [t.id, t]));
  const rateAny = rate && ((t, pressure) => (t.amateur ? amateurRate(t) : rate(t, pressure)));
  // field : équipes de l'événement, pour tirer leur forme (exploits rares, drawEventForm). Les équipes
  // en état de grâce sont notées dans run.hot (nom de l'événement -> ids) pour l'affichage, et leur bonus dans run.hotBoost.
  const resolver = (pressure, eventName, field) => {
    const form = drawEventForm(field);
    if (Object.keys(form).length) {
      (run.hot ??= {})[eventName] = Object.keys(form);
      (run.hotBoost ??= {})[eventName] = form;
    }
    return makeSeriesResolver(teamById, pressure, rateAny, onGame, onSeries && ((s) => onSeries({ ...s, eventName })), form, direct && ((s) => direct({ ...s, eventName, pressure })));
  };
  const ctx = { run, teams, everyone: Object.values(teamById), teamById, byRegion: groupByRegion(teams), amateurs: groupByRegion(amateurs), resolver };

  if (step.kind === "open") playOpen(ctx, step);
  else if (step.kind === "kickoff") playKickoff(ctx);
  else if (step.kind === "major") playMajor(ctx, step);
  else if (step.kind === "ewc") playEwc(ctx);
  else if (step.kind === "lcq") playLcq(ctx);
  else if (step.kind === "challengers") playChallengers(ctx);
  else if (step.kind === "worlds") playWorlds(ctx);
  else if (step.kind === "promotion") playPromotion(ctx);
  run.stepIndex++;
  if (currentStep(run)?.kind === "promotion" && !promotionTies(run, teams).length) run.stepIndex++;
  return step;
}

/** Points d'Open d'une équipe, amateurs compris (run.totals ne les compte pas). */
const openPointsOf = (split, id) => split.opens.reduce((sum, o) => sum + (o.points[id] ?? 0), 0);

/**
 * Ordre des têtes de série (2.3.1 à 2.3.4, 2.3.7) : points, puis note de l'équipe (le règlement finit par le classement en ranked).
 * Open 1 : la note. Opens 2, 3, 5, 6 : points du split, puis de la saison. Open 4 : points de la saison.
 * LCQ : 66 % des points du split 1 et tous ceux du split 2.
 */
function seedOpen(run, teams, { split, open, lcq = false }) {
  const [s1, s2] = run.splits;
  const season = (t) => seasonPoints(run, t.id);
  const majorOf = (s, t) => s.major?.points?.[t.id] ?? 0;
  const first = (t) => {
    if (lcq) return 0.66 * (openPointsOf(s1, t.id) + majorOf(s1, t)) + openPointsOf(s2, t.id) + majorOf(s2, t);
    return open === 4 ? season(t) : openPointsOf(run.splits[split - 1], t.id);
  };
  const key = new Map(teams.map((t) => [t.id, [first(t), season(t), t.rating]]));
  return [...teams].sort((a, b) => {
    const [x, y] = [key.get(a.id), key.get(b.id)];
    return y[0] - x[0] || y[1] - x[1] || y[2] - x[2];
  });
}

// Un Open par région, joués en même temps.
// Qualifs ouvertes : les 16 pros et les amateurs de la région, 64 équipes aux Opens 1 et 4, 72 aux autres (8 exemptées) ;
// détail des matchs des qualifs seulement pour la région suivie (run.detailRegion, celle de l'utilisateur), pour garder la sauvegarde légère.
// Les points d'une équipe amateur restent dans l'Open (majorRace les y lit) : splitPoints et totals n'ont que les pros.
function playOpen({ run, byRegion, amateurs, resolver }, step) {
  const split = run.splits[step.split - 1];
  const size = QUALIFIER_SIZE + ([1, 4].includes(step.open) ? 0 : PROTECTED_SEEDS);
  for (const region of run.regions) {
    const name = openName(step.open, region);
    const entrants = seedOpen(run, [...byRegion[region], ...(amateurs[region] ?? [])].slice(0, size), step);
    const detail = !run.detailRegion || run.detailRegion === region;
    const res = simulateOpen(entrants, resolver(PRESSURE.open, name, entrants), name, { detail, split: step.split });
    split.opens.push({ name, split: step.split, region, ...res });
    for (const [id, pts] of Object.entries(res.points)) {
      if (!(id in split.splitPoints)) continue; // équipe amateur
      split.splitPoints[id] += pts;
      run.totals[id] += pts;
    }
  }
}

// Kick-Off : EU contre NA. La région gagnante a un slot de plus, son équipe va au Major 1.
function playKickoff({ run, teamById, resolver }) {
  if (!hasKickoff(run.regions)) return;
  const [eu, na] = KICKOFF_REGIONS.map((region) => run.splits[0].opens.find((o) => o.region === region).ranking.slice(0, KICKOFF_TEAMS));
  const field = [...eu, ...na].map((id) => teamById[id]);
  const stage = new KickoffStage(eu, na).play(resolver(PRESSURE.kickoff, KICKOFF_NAME, field));
  const winner = teamById[stage.ranking[0]];
  run.kickoff = { region: winner.region, teamId: winner.id, ranking: stage.ranking, matches: stage.bracket.matches };
  run.slots = { ...run.slots, [winner.region]: run.slots[winner.region] + 1 };
}

const regionsOf = (teams) => Object.fromEntries(teams.map((t) => [t.id, t.region]));

/** Scores des slots de région après les Majors déjà joués de la saison. teams : amateurs compris. */
function currentSlots(run, teams) {
  return run.splits.reduce((slots, s) => (s.major?.ranking ? slotsAfter(slots, s.major.ranking, regionsOf(teams)) : slots), run.slotSeeds ?? firstSlots(run.kickoff?.region));
}

/**
 * Barrages d'une étape (tiebreak.js), gardés dans `list`. Ceux de la région suivie portent le nom de l'événement de l'étape :
 * l'utilisateur les joue en direct avant le tournoi.
 */
const tiebreaker = (run, resolver, eventName, list) => (region, tied, spots) => {
  const name = !run.detailRegion || run.detailRegion === region ? eventName(region) : `Tie-break ${region}`;
  const res = playTiebreak(region, tied, spots, resolver(PRESSURE.tiebreak, name, []));
  list.push(res);
  return res.through;
};

// Major du split : seuls les points de ce split comptent pour la qualification, et pour le rang dans la région (2.3.5.1, 2.3.6.1).
function playMajor({ run, teams, everyone, resolver }, step) {
  const split = run.splits[step.split - 1];
  const name = majorName(step.split);
  split.tiebreaks = [];
  const race = majorRace(run, split, teams);
  const totals = Object.fromEntries(race.teams.map((t) => [t.id, seasonPoints(run, t.id)]));
  const field = qualifyForMajor(groupByRegion(race.teams), race.points, run.slots, totals, (region) => kickoffTeam(run, step.split, region), tiebreaker(run, resolver, () => name, split.tiebreaks));
  const qualified = seedBySlot(field, currentSlots(run, everyone));
  const major = simulateMajor(qualified, resolver(PRESSURE.major, name, qualified), step.split);
  for (const [id, pts] of Object.entries(major.points)) {
    if (id in run.totals) run.totals[id] += pts;
    run.majorPoints[id] = (run.majorPoints[id] ?? 0) + pts;
  }
  split.major = { name, openToAmateurs: true, field: qualified.map((t) => t.id), ...major };
}

/**
 * Qualifiés aux points (quota + slot bonus, équipes amateurs comprises) et équipes pro de chaque LCQ, une fois les deux Majors joués.
 * tiebreak : joue les barrages.
 */
function worldsEntry(run, teams, tiebreak) {
  const byRegion = groupByRegion(teams);
  const race = worldsRace(run, teams);
  const byTotals = (a, b) => race.points[b.id] - race.points[a.id] || b.rating - a.rating;
  const quota = { ...(run.worldsQuota ?? resolveWorldsQuota(run.regions)) };
  const bonusRegion = worldsBonusRegion(run, byRegion);
  if (bonusRegion) quota[bonusRegion] = (quota[bonusRegion] ?? 0) + WORLDS_BONUS_SLOTS;

  const qualifiers = [...regionalWorldsQualifiers(groupByRegion(race.teams), quota, race.points, tiebreak)].sort(byTotals);
  const qualifiedIds = new Set(qualifiers.map((t) => t.id));
  // Règle officielle : un LCQ dans chacune des 4 régions les plus performantes de la saison.
  const poolOf = (region) => (byRegion[region] ?? []).filter((t) => !qualifiedIds.has(t.id)).sort(byTotals);
  const pools = lcqRegions(run.majorPoints, byRegion, (r) => poolOf(r).length > 0).map((region) => ({ region, pool: poolOf(region) }));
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
    // Barrages pas encore joués : toutes les équipes à égalité sont encore en course.
    const entry = worldsEntry(run, teams, (_region, tied) => tied.map((t) => t.id));
    alive = [...entry.qualifiedIds, ...entry.pools.flatMap((x) => x.pool.map((t) => t.id))];
  }
  const still = new Set(alive);
  return teams.filter((t) => !still.has(t.id)).map((t) => t.id);
}

/** Équipes déjà qualifiées aux Worlds, à lire avant le LCQ. */
export function worldsTeamIds(run, teams) {
  if (!run?.splits?.every((s) => s.major)) return [];
  return [...worldsEntry(run, teams, (_region, tied) => tied.map((t) => t.id)).qualifiedIds];
}

// LCQ régionaux : les équipes pro et amateurs de la région pas encore qualifiées, 64 au total.
function playLcq({ run, teams, everyone, amateurs, resolver }) {
  const tiebreaks = [];
  const { quota, bonusRegion, qualifiers, qualifiedIds, pools } = worldsEntry(run, teams, tiebreaker(run, resolver, lcqName, tiebreaks));
  const lcqEntrants = [];
  const lcqWinners = [];
  const lcq = [];
  for (const { region, pool } of pools) {
    const name = lcqName(region);
    const entrants = seedOpen(run, [...pool, ...(amateurs[region] ?? []).filter((t) => !qualifiedIds.has(t.id))].slice(0, QUALIFIER_SIZE), { lcq: true });
    const detail = !run.detailRegion || run.detailRegion === region;
    const data = simulateLcq(region, entrants, resolver(PRESSURE.lcq, name, entrants), name, { detail });
    lcq.push(data);
    lcqWinners.push(data.winnerId);
    lcqEntrants.push(...pool.map((t) => t.id));
  }

  // Têtes de série 1 à 12 en groupes, 13 à 16 au play-in (2.3.8).
  const seeds = seedBySlot(qualifiers, currentSlots(run, everyone)).map((t) => t.id);
  run.worldsPrep = {
    openToAmateurs: true,
    tiebreaks,
    quota,
    bonusRegion,
    direct: seeds.slice(0, WORLDS_DIRECT),
    qualifiersToPlayIn: seeds.slice(WORLDS_DIRECT),
    qualifiedIds: [...qualifiedIds],
    lcqEntrants,
    lcqWinners,
    lcq,
  };
}

// Esports World Cup : tournoi à part, sans points pour les Worlds ni pour le bilan des régions.
function playEwc({ run, teams, teamById, resolver }) {
  const entry = ewcEntry(run, teams);
  if (!entry) return; // pas assez d'équipes (tests avec quelques régions)
  const [invited, lcq] = [entry.invited, entry.lcq].map((list) => list.map((t) => t.id));
  const stage = new EwcStage(EWC_NAME, invited, lcq).play(resolver(PRESSURE.ewc, EWC_NAME, [...invited, ...lcq].map((id) => teamById[id])));
  run.ewc = { name: EWC_NAME, field: stage.field, lcq, holder: entry.holder, ranking: stage.ranking, stage: stage.toData() };
}

// Utopia Cup : les équipes non qualifiées aux Worlds (challengers.js). Ses points ne comptent que pour le bilan des régions.
function playChallengers({ run, teams, everyone, teamById, resolver }) {
  const places = challengersField(run, teams);
  if (!places.length) return; // pas assez d'équipes (tests avec quelques régions)
  const field = places.map((x) => teamById[x.team.id]);
  const stage = new ChallengersStage(CHALLENGERS_NAME, field.map((t) => t.id), regionsOf(everyone)).play(resolver(PRESSURE.challengers, CHALLENGERS_NAME, field));
  run.challengers = {
    name: CHALLENGERS_NAME,
    byPoints: true, // places aux points ; absent : liste faite avec l'ancienne règle (liveSeason.js)
    field: field.map((t) => t.id),
    invited: places.filter((x) => x.invited).map((x) => x.team.id),
    ranking: stage.ranking,
    points: Object.fromEntries(stage.ranking.map((id, i) => [id, CHALLENGERS.points[i] ?? 0])),
    stage: stage.toData(),
  };
}

// Worlds : seeds 1 à 12 en groupes directs, play-in de 8 (qualifiés restants, vainqueurs LCQ, repêchés).
function playWorlds({ run, teams, everyone, teamById, resolver }) {
  const prep = run.worldsPrep;
  const byTotals = (a, b) => run.totals[b.id] - run.totals[a.id] || b.rating - a.rating;
  const taken = new Set([...prep.qualifiedIds, ...prep.lcqEntrants]);
  const toPlayIn = [...prep.qualifiersToPlayIn, ...prep.lcqWinners].map((id) => teamById[id]);
  const freeSpots = Math.max(0, PLAY_IN_SIZE - toPlayIn.length);
  const fillers = teams.filter((t) => !taken.has(t.id)).sort(byTotals).slice(0, freeSpots);
  // Seeds 13 à 16, puis les vainqueurs de LCQ (région la plus forte d'abord).
  const playInPool = [...toPlayIn, ...fillers].map((t) => t.id);

  const qualifiedVia = {};
  for (const id of prep.direct) qualifiedVia[id] = "direct";
  for (const id of playInPool) qualifiedVia[id] = "play_in";

  const regionOf = regionsOf(everyone);
  const field = [...prep.direct, ...playInPool].map((id) => teamById[id]);
  const stage = new WorldsStage(WORLDS_NAME, prep.direct, playInPool, regionOf).play(resolver(PRESSURE.worlds, WORLDS_NAME, field)).toData();
  run.worlds = {
    openToAmateurs: prep.openToAmateurs,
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
  run.slotsAfter = slotsAfter(currentSlots(run, everyone), stage.ranking, regionOf);
}

/** Barrages à jouer. run.partners : licences de la saison (app/league.js) ; sans elles, pas de barrage. run.skipPromotion : voir addPromotionStep. */
const promotionTies = (run, teams) => (run.skipPromotion ? [] : leagueTies(run, teams.filter(isOrg), run.partners ?? []));

// Barrages de la ligue : un BO7 par licence menacée, après les Worlds. Le vainqueur a la licence la saison suivante.
function playPromotion({ run, teams, resolver }) {
  const play = resolver(PROMOTION_PRESSURE, PROMOTION_NAME, []);
  const ties = promotionTies(run, teams).map((tie, i) => ({ ...tie, ...play(tie.partner, tie.challenger, BO.playoffs, { id: `rel${i + 1}`, label: "Relegation play-off", round: 1 }) }));
  run.promotion = { name: PROMOTION_NAME, field: ties.flatMap((x) => [x.partner, x.challenger]), ties };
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
    ewc: run.ewc ?? null,
    promotion: run.promotion ?? null,
    challengers: run.challengers ?? null,
    kickoff: run.kickoff ?? null,
    slotSeeds: run.slotsAfter ?? null,
    hot: run.hot ?? {},
  };
}

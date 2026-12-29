// @ts-check
// Circuit FIFAe (Gauthier, 29/12/2026 ; docs/design.md, section 21) : chaque saison, le Continental Championship juste
// avant les Worlds (8 pays par région, double élimination), puis la FIFAe World Cup à 16 à l'intersaison (décembre).
// État : career.fifae = { season, nation, status, objective, ready, picks, place, q, cup }. place 17 : pas qualifié.
import { FIFAE } from "../rules/officeRules.js";
import { nationPlayer } from "./nationFillers.js";
import { nationPool, squadSize, settled, isContinental, cupSeasonOf } from "./national.js";
import { NATION_REGIONS, nationTeams, playKnockout, playQualification, regionOf, trioRating } from "./nationsCup.js";

export { isContinental };
export const fifaeOf = (/** @type {any} */ career) => (career.fifae?.season === cupSeasonOf(career) ? career.fifae : null);
/** Au Continental (début septembre), les joueurs des équipes qui vont aux Worlds restent au club. */
export const continentalBusy = (/** @type {any} */ career) => {
  const prep = isContinental(career) ? career.currentRun.run.worldsPrep : null;
  return prep ? [...prep.qualifiedIds, ...prep.lcqWinners] : [];
};

export function openContinental(/** @type {any} */ world, /** @type {number} */ season, /** @type {string[]} */ busy = []) {
  const teams = nationTeams(world);
  const ratings = Object.fromEntries(nationTeams(world, busy).map((t) => [t.key, t.rating]));
  const regions = Object.fromEntries(Object.keys(NATION_REGIONS).map((r) => [r, { seeds: teams.filter((t) => regionOf(t.key) === r).slice(0, 8).map((t) => t.key), matches: [] }]));
  return /** @type {import("./nationsCup.js").Qualification} */ ({ season, ratings, busy, direct: [], regions, places: FIFAE.places, step: 0, field: null });
}

export function fifaeOffer(/** @type {any} */ career, /** @type {any} */ world, /** @type {number} */ reputation) {
  const nation = career.nation;
  if (!nation || !isContinental(career) || fifaeOf(career) || reputation < FIFAE.reputation) return null;
  const teams = nationTeams(world);
  if (!teams.filter((t) => regionOf(t.key) === regionOf(nation)).slice(0, 8).some((t) => t.key === nation)) return null;
  const rank = teams.findIndex((t) => t.key === nation);
  return { nation, objective: FIFAE.tiers.find((x) => rank < x.upTo)?.objective ?? 16 };
}

export function answerFifae(/** @type {any} */ career, /** @type {any} */ world, /** @type {number} */ reputation, /** @type {boolean} */ accept) {
  const offer = fifaeOffer(career, world, reputation);
  if (!offer) return { error: "This offer is no longer open." };
  const season = cupSeasonOf(career);
  career.fifae = { season, nation: offer.nation, status: accept ? "accepted" : "declined", objective: offer.objective, ready: false, picks: [], place: 0, q: accept ? openContinental(world, season, continentalBusy(career)) : null, cup: null };
  return null;
}

// Tableau à 16 : têtes de série placées pour ne se croiser que le plus tard possible.
const DRAW = [0, 15, 7, 8, 3, 12, 4, 11, 1, 14, 6, 9, 2, 13, 5, 10];

/** Liste validée : pour le Continental, ou pour la World Cup (tous les joueurs sont alors libres). */
export function startFifae(/** @type {any} */ career, /** @type {any} */ world, /** @type {string[]} */ picks) {
  const run = fifaeOf(career);
  if (run?.status !== "accepted" || run.place || run.cup) return { error: "This tournament is over." };
  const continental = isContinental(career);
  if (!continental && (career.currentRun || !run.q.field)) return { error: "This tournament is over." };
  const busy = continentalBusy(career);
  const pool = new Set(nationPool(world, run.nation, busy).map((p) => p.id));
  if (picks.length !== squadSize(world, run.nation, busy) || new Set(picks).size !== picks.length || picks.some((x) => !pool.has(x))) return { error: "Choose your squad first." };
  Object.assign(run, { picks: [...picks], ready: true });
  const rating = trioRating(run.nation, picks.map((x) => nationPlayer(world.players, x)));
  if (continental) {
    run.q.ratings[run.nation] = rating;
    return null;
  }
  const field = nationTeams(world).filter((t) => run.q.field.includes(t.key))
    .map((t) => (t.key === run.nation ? { ...t, playerIds: picks.slice(0, 3), rating, coached: true } : t)).sort((a, b) => b.rating - a.rating);
  run.cup = { entries: field, matches: [], ranking: [], alive: DRAW.map((i) => i) };
  return null;
}

/** Note la place, pour la réputation (career.fifaeRecord). */
function end(/** @type {any} */ career, /** @type {any} */ run, /** @type {number} */ place) {
  run.place = place;
  (career.fifaeRecord ??= []).push({ season: run.season, nation: run.nation, place, objective: run.objective });
}

/** Joue la suite : un tour du Continental, ou un tour du tableau de la World Cup. */
export function playFifaeRound(/** @type {any} */ career, /** @type {any} */ world, rng = Math.random) {
  const run = fifaeOf(career);
  if (!run?.ready || run.place) return { error: "This tournament is over." };
  if (isContinental(career)) {
    if (run.q.field) return { error: "This tournament is over." };
    playQualification(run.q, rng);
    while (!run.q.field && settled(run.q, run.nation)) playQualification(run.q, rng);
    if (run.q.field && !run.q.field.includes(run.nation)) end(career, run, 17);
    return null;
  }
  const cup = run.cup;
  if (!cup?.alive) return { error: "This tournament is over." };
  playKnockout(cup, rng);
  if (cup.alive) return null;
  end(career, run, cup.ranking.findIndex((/** @type {number} */ i) => cup.entries[i].coached) + 1);
  const user = world.teams.find((/** @type {any} */ t) => t.id === career.userTeamId);
  for (const id of run.picks) if (user.playerIds.includes(id)) world.players[id].fatigue = Math.min(100, (world.players[id].fatigue ?? 0) + FIFAE.fatigue);
  return null;
}

/** Avant les Worlds : le Continental se termine avec la dernière liste, ou sans le manager. */
export function closeContinental(/** @type {any} */ career, rng = Math.random) {
  const run = fifaeOf(career);
  if (!run?.q || run.q.field) return;
  while (!run.q.field) playQualification(run.q, rng);
  if (!run.q.field.includes(run.nation)) end(career, run, 17);
}

/** Début de saison : la World Cup commencée se termine. */
export function closeFifae(/** @type {any} */ career, /** @type {any} */ world, rng = Math.random) {
  while (fifaeOf(career)?.cup?.alive && !career.currentRun) if (playFifaeRound(career, world, rng)) return;
}

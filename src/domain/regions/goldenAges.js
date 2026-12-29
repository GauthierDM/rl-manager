// @ts-check
// Âges d'or par pays (docs/design.md, section 24 ; réglages GOLDEN et SPARKS, rules/regionRules.js) : un déclic, 2 à 3 ans
// d'attente, 5 ans d'âge d'or, puis la retombée. La vague est portée par une génération de jeunes du pays, née au déclic :
// elle progresse vite, signe chez les clubs riches de sa région et refuse l'étranger. Les autres joueurs ne changent pas.
// État : career.goldenAges ({ waves, nextAt, stars }) et career.sparks. Le hasard, le monde et la carrière sont passés en paramètre.
import { GOLDEN, HOST, INVENTED_CAUSES, SPARKS, COUNTRY_STRENGTH } from "../rules/regionRules.js";
import { ROSTER, POSITIONS, MAX_RATING } from "../rules/playerRules.js";
import { LOANS } from "../rules/economy.js";
import { randInt, pickByWeight } from "../../shared/random.js";
import { isOrg, newContract, ovrOf, shiftOvr } from "../players/players.js";
import { createGoldenYouth } from "../players/regens.js";
import { nationalityOf, teamNationality } from "../players/nationality.js";
import { clearMood } from "../players/morale.js";
import { lineupIds, teamRating } from "../clubs/lineup.js";
import { clubRevenue } from "../clubs/clubs.js";
import { activeSparks, addSpark, countriesOf, countryStrength, regionBase, regionOfCountry } from "./countries.js";

/** @typedef {import("../market/offseason.js").World} World */
/** @typedef {import("../market/offseason.js").Team} Team */
/** @typedef {import("../../shared/random.js").Rng} Rng */
/** @typedef {import("../economy/clubEvents.js").ClubEvent} ClubEvent */
/** @typedef {import("./countries.js").SparkKind} SparkKind */
/** @typedef {import("../players/players.js").Player & { golden?: { wave: string, rank: number, until: number } }} GoldenPlayer rank : 0 à 8, trois par club ; until : première saison après l'âge d'or */
/**
 * @typedef {{ id: string, region: string, country: string, cause: { kind: SparkKind, params: Record<string, string | number> },
 *   spark: number, start: number, end: number, playerIds: string[], clubs: string[] }} Wave
 *   spark : saison du déclic ; start : première saison de l'âge d'or ; end : première saison après
 */

/** Génération encore dans son attente ou son âge d'or : elle refuse l'étranger, et les clubs IA ne se la disputent pas. */
export const isGolden = (/** @type {any} */ p, /** @type {number} */ season) => Boolean(p?.golden) && season < p.golden.until;

/** Il reste dans sa région jusqu'à la fin de l'âge d'or. */
export const refusesAbroad = (/** @type {any} */ p, /** @type {string} */ region, /** @type {number} */ season) => isGolden(p, season) && region !== p.region;

/** Vagues en cours (déclic compris) cette saison. */
export const runningWaves = (/** @type {any} */ career, season = career.season) =>
  /** @type {Wave[]} */ (career.goldenAges?.waves ?? []).filter((w) => season >= w.spark && season < w.end);

/** OVR visé par un joueur de la génération pour cette saison. */
export function goldenTarget(/** @type {Wave} */ wave, /** @type {number} */ rank, /** @type {number} */ season) {
  const gap = GOLDEN.clubGap[Math.floor(rank / GOLDEN.perClub)] - GOLDEN.trioSpread[rank % GOLDEN.perClub];
  const year = season - wave.start;
  if (year >= 0) return GOLDEN.curve[Math.min(year, GOLDEN.curve.length - 1)] - gap;
  // Attente : du niveau de naissance au niveau de la première année, en ligne droite.
  const born = GOLDEN.birthOvr[0], done = (season - wave.spark) / (wave.start - wave.spark);
  return born + (GOLDEN.curve[0] - gap - born) * done;
}

/**
 * Chance de chaque région de lancer la prochaine vague : socle × attente × frein des régions qui gagnent déjà. La région de la
 * dernière vague est exclue. Aucune région n'a d'aide à part.
 * @param {any} career
 * @param {string[]} regions
 * @param {number} season
 * @param {string[]} champions régions des derniers champions du monde, le plus récent en dernier
 * @returns {Record<string, number>}
 */
export function regionChances(career, regions, season, champions) {
  const waves = /** @type {Wave[]} */ (career.goldenAges?.waves ?? []);
  const sparks = activeSparks(career, season);
  return Object.fromEntries(regions.map((r) => {
    if (waves.at(-1)?.region === r) return [r, 0];
    const since = season - (waves.findLast((w) => w.region === r)?.spark ?? career.goldenAges?.since ?? season);
    const titles = champions.slice(-GOLDEN.dominant.seasons).filter((c) => c === r).length;
    return [r, regionBase(r, career, sparks) * (1 + since / GOLDEN.waitSeasons) * (titles >= GOLDEN.dominant.titles ? GOLDEN.dominant.factor : 1)];
  }));
}

/** Chance de chaque pays de la région : sa force, déclics compris. Jamais le pays de la vague précédente de la région, ni un tout petit pays sans déclic. */
export function countryChances(/** @type {any} */ career, /** @type {string} */ region, /** @type {number} */ season) {
  const sparks = activeSparks(career, season);
  const last = /** @type {Wave[]} */ (career.goldenAges?.waves ?? []).findLast((w) => w.region === region)?.country;
  return Object.fromEntries(countriesOf(region, career)
    .filter((c) => c !== last && (c in COUNTRY_STRENGTH || sparks.some((s) => s.country === c)))
    .map((c) => [c, countryStrength(c, sparks)]));
}

/** Cause d'une vague : le plus fort déclic réel du pays, sinon un streamer ou une célébrité inventés. */
function causeOf(/** @type {any} */ career, /** @type {string} */ country, /** @type {number} */ season, /** @type {Rng} */ rng) {
  const real = activeSparks(career, season).filter((s) => s.country === country).sort((a, b) => b.points - a.points || b.season - a.season)[0];
  if (real) return { kind: real.kind, params: { ...real.params } };
  const kind = /** @type {"streamer" | "celebrity"} */ (rng() < 0.5 ? "streamer" : "celebrity");
  const used = new Set((career.goldenAges?.waves ?? []).map((/** @type {Wave} */ w) => w.cause.params.name));
  const names = INVENTED_CAUSES[kind].filter((n) => !used.has(n));
  const pool = names.length ? names : INVENTED_CAUSES[kind];
  return { kind, params: { name: pool[Math.floor(rng() * pool.length)] } };
}

/** Fait naître la génération : joueurs libres de la région, visibles au mercato. */
function createWave(/** @type {World} */ world, /** @type {any} */ career, /** @type {{ region: string, country: string, season: number }} */ { region, country, season }, /** @type {Rng} */ rng) {
  const id = `gold-${season}`;
  const start = season + randInt(rng, GOLDEN.wait[0], GOLDEN.wait[1]);
  /** @type {Wave} */
  const wave = { id, region, country, cause: causeOf(career, country, season, rng), spark: season, start, end: start + GOLDEN.length, playerIds: [], clubs: [] };
  for (let rank = 0; rank < GOLDEN.clubs * GOLDEN.perClub; rank++) {
    const p = /** @type {GoldenPlayer} */ (createGoldenYouth(rng, {
      id: `${id}-${rank + 1}`, region, country, age: randInt(rng, GOLDEN.ages[0], GOLDEN.ages[1]), ovr: randInt(rng, GOLDEN.birthOvr[0], GOLDEN.birthOvr[1]),
      potential: Math.min(MAX_RATING, Math.round(Math.max(...GOLDEN.curve.map((_, y) => goldenTarget(wave, rank, start + y)))) + 1),
    }));
    p.position = POSITIONS.list[rank % GOLDEN.perClub];
    p.golden = { wave: id, rank, until: wave.end };
    world.prospects.push(p);
    wave.playerIds.push(p.id);
  }
  career.goldenAges.waves.push(wave);
  return wave;
}

/** Amène chaque joueur de la génération à son niveau de la saison qui vient, puis le fait baisser après l'âge d'or. */
function growGeneration(/** @type {World} */ world, /** @type {any} */ career, /** @type {number} */ season) {
  const everyone = [...Object.values(world.players), ...world.prospects, ...(career.academy?.players ?? []), ...(career.outpost?.players ?? [])];
  for (const p of /** @type {GoldenPlayer[]} */ (everyone)) {
    const wave = p.golden && /** @type {Wave[]} */ (career.goldenAges.waves).find((w) => w.id === p.golden?.wave);
    if (!p.golden || !wave || p.role === "coach") continue;
    if (season < wave.end) {
      if (season === wave.spark) continue; // il vient de naître
      const target = goldenTarget(wave, p.golden.rank, season);
      // Passé le sommet, son potentiel baisse avec son niveau : il ne remonte plus.
      if (season > wave.start && target < goldenTarget(wave, p.golden.rank, season - 1)) p.potential = Math.min(p.potential, Math.ceil(target) + 1);
      moveTo(p, Math.max(ovrOf(p) - GOLDEN.fade.loss, Math.min(p.potential, Math.max(ovrOf(p), Math.min(target, ovrOf(p) + GOLDEN.maxGain)))));
      p.potential = Math.max(p.potential, Math.ceil(ovrOf(p)));
    } else if (season < wave.end + GOLDEN.fade.seasons) {
      moveTo(p, ovrOf(p) - GOLDEN.fade.loss);
      p.potential = Math.ceil(ovrOf(p));
    } else delete p.golden;
  }
}

/** Règle l'OVR (une stat bloquée à 99 ou à 1 reporte le reste sur les autres). */
function moveTo(/** @type {GoldenPlayer} */ p, /** @type {number} */ ovr) {
  for (let i = 0; i < 4 && Math.abs(ovr - ovrOf(p)) > 0.05; i++) shiftOvr(p, ovr - ovrOf(p));
}

/** Clubs qui portent la vague : les moins forts des GOLDEN.richest orgs les plus riches de la région (argent en caisse et revenus), jamais celle de l'utilisateur ni un club qui porte déjà une autre vague ; à défaut d'orgs, les meilleures équipes. */
const waveClubs = (/** @type {World} */ world, /** @type {any} */ career, /** @type {Wave} */ wave, /** @type {number} */ season) => {
  const wealth = (/** @type {Team} */ t) => (isOrg(t) ? 1e6 + (career.budgets[t.id] ?? 0) + clubRevenue(t) : t.rating);
  const busy = new Set(runningWaves(career, season).filter((w) => w !== wave).flatMap((w) => w.clubs));
  return world.teams.filter((t) => t.region === wave.region && t.id !== career.userTeamId && !busy.has(t.id))
    .sort((a, b) => wealth(b) - wealth(a)).slice(0, GOLDEN.richest)
    .sort((a, b) => teamRating(a, world.players) - teamRating(b, world.players)).slice(0, GOLDEN.clubs);
};

/** Les joueurs encore libres de la génération signent chez les clubs de la vague, qui libèrent leurs joueurs en trop. */
function signGeneration(/** @type {World} */ world, /** @type {any} */ career, /** @type {Wave} */ wave, /** @type {Rng} */ rng) {
  const known = wave.clubs.map((id) => world.teams.find((t) => t.id === id)).filter((t) => t && isOrg(t) && t.id !== career.userTeamId);
  const clubs = /** @type {Team[]} */ ([...known, ...waveClubs(world, career, wave, career.season + 1).filter((t) => !known.includes(t))].slice(0, GOLDEN.clubs));
  wave.clubs = clubs.map((t) => t.id);
  const free = /** @type {GoldenPlayer[]} */ (world.prospects.filter((p) => /** @type {GoldenPlayer} */ (p).golden?.wave === wave.id))
    .sort((a, b) => (a.golden?.rank ?? 0) - (b.golden?.rank ?? 0));
  const goldenIn = (/** @type {Team} */ t) => t.playerIds.filter((id) => /** @type {GoldenPlayer} */ (world.players[id])?.golden?.wave === wave.id).length;
  for (const p of free) {
    const own = clubs[Math.floor((p.golden?.rank ?? 0) / GOLDEN.perClub)];
    const club = own && goldenIn(own) < GOLDEN.perClub ? own : clubs.find((t) => goldenIn(t) < GOLDEN.perClub);
    if (!club) continue;
    world.prospects = world.prospects.filter((x) => x !== p);
    world.players[p.id] = p;
    p.teamId = club.id;
    p.teamName = club.name;
    p.contract = { ...newContract(rng, p, club.id, isOrg(club)), seasonsLeft: 3, position: p.position };
    clearMood(p);
    club.playerIds.push(p.id);
  }
  for (const club of clubs) {
    makeRoom(world, club, career.season + 1); // une vague finie ne protège plus ses joueurs
    club.rating = teamRating(club, world.players);
  }
}

/** Effectif trop grand : les plus faibles partent libres, jamais ceux de la génération ni un joueur prêté. */
function makeRoom(/** @type {World} */ world, /** @type {Team} */ club, /** @type {number} */ season) {
  const max = (club.coachId ? ROSTER.starters : ROSTER.size) + (isOrg(club) ? LOANS.aiReserveMax : 0);
  while (club.playerIds.length > max) {
    const starters = new Set(lineupIds(club, world.players));
    const out = club.playerIds.map((id) => world.players[id]).filter((p) => !isGolden(p, season) && !(/** @type {any} */ (p).loan))
      .sort((a, b) => Number(starters.has(a.id)) - Number(starters.has(b.id)) || ovrOf(a) - ovrOf(b))[0];
    if (!out) return;
    club.playerIds = club.playerIds.filter((id) => id !== out.id);
    delete world.players[out.id];
    delete /** @type {any} */ (out).preContract;
    world.prospects.push({ ...out, teamId: null, teamName: "", contract: { teamId: null, salary: 0, seasonsLeft: 0 } });
  }
}

/** Déclics réels de la saison : pays des champions du monde, et stars étrangères arrivées dans un club depuis un an. */
function realSparks(/** @type {World} */ world, /** @type {any} */ career, /** @type {{ season: number, championIds: string[] }} */ { season, championIds }) {
  /** @type {Set<string>} */
  const countries = new Set();
  for (const id of championIds) {
    const p = world.players[id] ?? world.prospects.find((x) => x.id === id) ?? /** @type {any} */ (world.retired[id]);
    const country = p && p.role !== "coach" ? nationalityOf({ ...p, id }) : null;
    if (!country || countries.has(country)) continue;
    countries.add(country);
    addSpark(career, { season, country, kind: "title", params: { player: p.name } });
  }
  const stars = world.teams.flatMap((team) => team.playerIds.map((id) => ({ team, p: world.players[id] })))
    .filter(({ team, p }) => p && p.role !== "coach" && p.region !== team.region && ovrOf(p) >= SPARKS.starOvr);
  const before = career.goldenAges.stars;
  for (const { team, p } of stars) {
    const country = teamNationality(team, world.players);
    if (before && !before.includes(`${p.id}@${team.id}`) && country && regionOfCountry(country, career) === team.region) addSpark(career, { season, country, kind: "star", params: { player: p.name, club: team.name } });
  }
  career.goldenAges.stars = stars.map(({ team, p }) => `${p.id}@${team.id}`);
}

/** Part des nouveaux joueurs de chaque région qui viennent d'un pays donné (career.nationalityPull, lu par players/regens.js). */
export function refreshNationalityPull(/** @type {any} */ career, /** @type {number} */ season) {
  /** @type {Record<string, [string, number][]>} */
  const pull = {};
  const add = (/** @type {string} */ region, /** @type {string} */ country, /** @type {number} */ share) => (pull[region] ??= []).push([country, share]);
  for (const w of runningWaves(career, season)) add(w.region, w.country, GOLDEN.regenShare);
  for (const s of activeSparks(career, season).filter((x) => x.kind === "major")) {
    const region = regionOfCountry(s.country, career);
    if (region) add(region, s.country, (HOST.regenShare * s.points) / SPARKS.points.major);
  }
  for (const [region, list] of Object.entries(career.extraNationalities ?? {})) for (const [country, share] of list) add(region, country, share);
  career.nationalityPull = pull;
}

/**
 * Intersaison : déclics de la saison, progression de la génération, signatures, début et fin des âges d'or, nouvelle vague.
 * À appeler une fois la saison rangée dans l'historique, avant career.season++.
 * @param {World} world
 * @param {any} career
 * @param {{ championIds: string[], championRegions: string[] }} ctx championRegions : régions des derniers champions, le plus récent en dernier
 * @param {Rng} [rng]
 * @returns {ClubEvent[]}
 */
export function goldenOffseason(world, career, { championIds, championRegions }, rng = Math.random) {
  const season = career.season + 1;
  const ages = (career.goldenAges ??= { waves: [], since: career.season, nextAt: season + randInt(rng, 0, 1), stars: null });
  realSparks(world, career, { season, championIds });
  growGeneration(world, career, season);
  /** @type {ClubEvent[]} */
  const events = [];
  const about = (/** @type {Wave} */ w) => ({ country: w.country, region: w.region });
  for (const wave of /** @type {Wave[]} */ (ages.waves)) {
    if (season >= wave.start && season < wave.end) signGeneration(world, career, wave, rng);
    if (season === wave.start) events.push({ teamId: wave.clubs[0] ?? "", kind: "goldenStart", params: { ...about(wave), clubs: wave.clubs.map((id) => world.teams.find((t) => t.id === id)?.name ?? id).join(", ") } });
    if (season === wave.end) events.push({ teamId: wave.clubs[0] ?? "", kind: "goldenEnd", params: about(wave) });
  }
  if (season >= ages.nextAt) {
    const regions = [...new Set(world.teams.map((t) => t.region))];
    const byRegion = regionChances(career, regions, season, championRegions);
    const region = pickByWeight(rng, regions.filter((r) => byRegion[r] > 0), (r) => byRegion[r]);
    const byCountry = countryChances(career, region, season);
    const country = pickByWeight(rng, Object.keys(byCountry), (c) => byCountry[c]);
    const wave = createWave(world, career, { region, country, season }, rng);
    ages.nextAt = season + randInt(rng, GOLDEN.gap[0], GOLDEN.gap[1]);
    events.push({ teamId: "", kind: `golden_${wave.cause.kind}`, params: { ...about(wave), ...wave.cause.params } });
  }
  refreshNationalityPull(career, season);
  return events;
}

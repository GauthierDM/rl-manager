// @ts-check
// Intersaison : progression, boost Worlds, potentiel, retraites, régens, contrats.
// Ordre fixe, documenté dans docs/design.md (section 1).
import { ovrOf, newContract, regionLevel, isOrg } from "../players/players.js";
import { WORLDS_BOOST, POTENTIAL_TOP, PRO_MIN_AGE, PROSPECT_MAX_AGE, PROSPECT_READY_GAP, RETIRED_TO_COACH } from "../rules/playerRules.js";
import { teamRating, rosterTarget, squadOf } from "../clubs/lineup.js";
import { progressPlayer, raiseOvr, raisePotential, seasonNote } from "../players/progression.js";
import { retirementChance } from "../players/retirementChance.js";
import { coachingOf } from "../clubs/coachInfluence.js";
import { progressCoach, coachingCareerChance, coachFromRetired, ageCoachPool, coachPay, coachRetirementChance, mentalRank } from "../clubs/coaches.js";
import { createNormalRegen, createCrack, crackAppears, createReplacement, createRankedPool, isContestedPepite, waitsForWave } from "../players/regens.js";
import { RANKED_POOL } from "../rules/playerRules.js";
import { styleKeyOf, recruitValue } from "./recruiting.js";
import { markFirstClub } from "../players/personality.js";
import { isGolden } from "../regions/goldenAges.js";
import { regionPremium } from "../regions/attractiveness.js";
import { isFarewell } from "../regions/goldenRetirement.js";

/** @typedef {import("../players/players.js").Player} Player */
/**
 * @typedef {{ id: string, name: string, region: string, org?: boolean, playerIds: string[], coachId?: string | null, rating: number,
 *   budget?: number, logo?: string, withdrawn?: boolean, formerTeamId?: string }} Team budget : trésorerie de départ (loader.js)
 */
/**
 * @typedef {{
 *   name: string, age: number, teamName: string, teamId?: string | null, region: string, season: number, role?: string,
 *   ovr?: number, mental?: number, pressure?: number, coachRetired?: boolean, diploma?: boolean, proYears?: number, nationality?: string, coaching?: number
 * }} RetiredEntry age : âge la saison du départ (season) ;
 *   proYears : saisons pro au moment du départ ; coaching : note de coaching d'un coach qui arrête (récap des retraites)
 * @typedef {{
 *   players: Record<string, Player>,
 *   teams: Team[],
 *   prospects: Player[],
 *   retired: Record<string, RetiredEntry>,
 *   coachPool?: Player[],
 * }} World coachPool : coachs sans équipe (anciens joueurs, coachs libérés)
 * @typedef {{
 *   retired: string[], potentialUps: string[], champions: string[], finalists: string[],
 *   newcomers: { id: string, teamId: string, fromProspects: boolean }[], cracks: string[], regens: number,
 *   newCoaches: string[], retiredCoaches: string[], retiredFreeCoaches: string[]
 * }} OffseasonReport newCoaches : retraités devenus coachs ; retiredCoaches : coachs en poste qui arrêtent ;
 *   retiredFreeCoaches : coachs sans club qui arrêtent
 */

/**
 * @param {World} world
 * @param {{
 *   season: number, seasonStats: Record<string, { games: number, score: number }>, worldsRanking: string[],
 *   protectedTeamIds?: string[], inSeasonShare?: number, budgets?: Record<string, number>
 * }} season protectedTeamIds : équipes jamais complétées automatiquement (celle de l'utilisateur) ;
 *   inSeasonShare : part de la progression déjà appliquée pendant la saison (Opens, Majors) ;
 *   budgets : les orgs les plus riches choisissent leurs recrues en premier
 * @param {import("../../shared/random.js").Rng} [rng]
 * @returns {OffseasonReport}
 */
export function runOffseason(world, { season, seasonStats, worldsRanking, protectedTeamIds = [], inSeasonShare = 0, budgets = {} }, rng = Math.random) {
  /** @type {OffseasonReport} */
  const report = { retired: [], potentialUps: [], champions: [], finalists: [], newcomers: [], cracks: [], regens: 0, newCoaches: [], retiredCoaches: [], retiredFreeCoaches: [] };
  const placeOf = Object.fromEntries(worldsRanking.map((id, i) => [id, i + 1]));
  const rostered = world.teams.flatMap((t) => t.playerIds.map((id) => ({ team: t, p: world.players[id] })));
  // Réserve : elle n'a pas joué, le résultat de l'équipe aux Worlds ne compte pas pour elle (ni le boost Worlds).
  const reserve = new Set(world.teams.flatMap((t) => squadOf(t, world.players).reserve));
  const placeFor = (/** @type {Team} */ team, /** @type {Player} */ p) => (reserve.has(p.id) ? null : placeOf[team.id] ?? null);
  let generated = 0;
  const nextId = () => `gen-${season}-${++generated}`;

  // 1. Progression selon l'âge, les résultats et le coach (stat par stat). La part déjà gagnée
  //    pendant la saison est déduite ; le résultat de l'équipe aux Worlds compte en entier ici.
  const share = Math.max(0, 1 - inSeasonShare);
  for (const { team, p } of rostered) {
    p.lastOvr = ovrOf(p);
    const coaching = team.coachId ? coachingOf(world.players[team.coachId]) : null;
    progressPlayer(p, { note: seasonNote(seasonStats[p.id]), worldsPlace: placeFor(team, p), coaching, share }, rng);
  }

  // 1 bis. Coachs : progression avec l'âge et les résultats, retraite possible à partir de 50 ans.
  for (const team of world.teams) {
    const coach = team.coachId ? world.players[team.coachId] : null;
    if (!coach) continue;
    progressCoach(coach, placeOf[team.id] ?? null);
    if (rng() < coachRetirementChance(coach.age)) {
      world.retired[coach.id] = {
        ...world.retired[coach.id], name: coach.name, age: coach.age, teamName: team.name, teamId: team.id, region: team.region, season,
        role: "coach", coachRetired: true, proYears: coach.proYears, nationality: coach.nationality, coaching: Math.round(coachingOf(coach)),
      };
      delete world.players[coach.id];
      team.coachId = null;
      report.retiredCoaches.push(coach.id);
    }
  }
  report.retiredFreeCoaches = ageCoachPool(world, rng, season);

  // 2. Boost Worlds : champion +1 OVR, finaliste +1 potentiel.
  const [championId, finalistId] = worldsRanking;
  for (const { team, p } of rostered) {
    if (reserve.has(p.id)) continue;
    if (team.id === championId && raiseOvr(p, WORLDS_BOOST.championOvr) > 0) report.champions.push(p.id);
    if (team.id === finalistId && raisePotential(p)) report.finalists.push(p.id);
  }

  // 3. +1 potentiel pour les meilleures notes de la saison.
  const top = rostered
    .map(({ p }) => ({ p, note: seasonNote(seasonStats[p.id], POTENTIAL_TOP.minGames) }))
    .filter((x) => x.note != null)
    .sort((a, b) => (b.note ?? 0) - (a.note ?? 0))
    .slice(0, POTENTIAL_TOP.count);
  for (const { p } of top) if (raisePotential(p)) report.potentialUps.push(p.id);

  // 4. Retraites (l'âge utilisé est celui de la saison qui vient de se jouer).
  const mentals = rostered.filter(({ p }) => p.age >= RETIRED_TO_COACH.peerAge).map(({ p }) => p.stats.mental);
  for (const { team, p } of rostered) {
    const ctx = {
      note: seasonNote(seasonStats[p.id]),
      worldsPlace: placeOf[team.id] ?? null,
      ovrDrop: (p.lastOvr ?? ovrOf(p)) - ovrOf(p),
    };
    // Une génération dorée ne s'arrête pas au milieu de son âge d'or ; une retraite dorée se termine après sa saison (regions/).
    if (!isFarewell(p) && (isGolden(p, season + 1) || rng() >= retirementChance(p, ctx))) continue;
    world.retired[p.id] = {
      name: p.name, age: p.age, teamName: team.name, teamId: team.id, region: team.region, season,
      ovr: Math.round(ovrOf(p)), proYears: p.proYears, nationality: p.nationality, mental: p.stats.mental, pressure: p.stats.pressure,
    };
    team.playerIds = team.playerIds.filter((id) => id !== p.id);
    delete world.players[p.id];
    report.retired.push(p.id);
    // Reconversion : une légende devient presque toujours coach, les autres plus rarement.
    const rank = mentalRank(p, mentals);
    if (rng() < coachingCareerChance(p, rank)) {
      (world.coachPool ??= []).push(coachFromRetired(rng, { ...p, age: p.age + 1 }, rank));
      report.newCoaches.push(p.id);
    }
  }

  // 5. Vieillissement et contrats (renouvellement automatique en attendant le mercato).
  const teamById = Object.fromEntries(world.teams.map((t) => [t.id, t]));
  for (const p of Object.values(world.players)) {
    delete p.lastOvr;
    p.age++;
    p.proYears++;
    if (--p.contract.seasonsLeft > 0) continue;
    // Équipe de l'utilisateur : pas de renouvellement automatique, il négocie dans la fenêtre d'après-Worlds.
    // (Les prêts sont terminés avant l'intersaison : p.teamId est bien le club du contrat.)
    if (protectedTeamIds.includes(p.teamId ?? "")) {
      p.contract.seasonsLeft = 0;
      continue;
    }
    const paid = isOrg(teamById[p.teamId ?? ""]);
    if (p.role === "coach") p.contract = { teamId: p.teamId, salary: paid ? coachPay(p) : 0, seasonsLeft: 2 };
    else {
      const contract = newContract(rng, p, p.teamId, paid);
      // Loin de sa région, dans une région moins attractive : il redemande son surcoût.
      p.contract = { ...contract, salary: Math.round(contract.salary * (1 + regionPremium(p, teamById[p.teamId ?? ""]?.region ?? p.region))), position: p.contract.position };
    }
  }

  // 6. Prospects : ils progressent, les trop âgés non signés abandonnent.
  for (const p of world.prospects) {
    progressPlayer(p, { note: null, worldsPlace: null }, rng);
    p.age++;
  }
  world.prospects = world.prospects.filter((p) => {
    if (p.age <= PROSPECT_MAX_AGE) return true;
    // Ancien pro resté sans club : sa fiche est gardée, sinon le palmarès perdrait son nom.
    if (p.proYears > 0) world.retired[p.id] ??= { name: p.name, age: p.age, teamName: "", teamId: null, region: p.region, season, ovr: Math.round(ovrOf(p)), proYears: p.proYears, nationality: p.nationality };
    return false;
  });

  // 7. Nouveaux régens : autant que de retraités, répartis selon la région des partants,
  //    plus un crack possible par région.
  for (const id of report.retired) {
    world.prospects.push(createNormalRegen(rng, nextId(), world.retired[id].region));
    report.regens++;
  }
  for (const region of new Set(world.teams.map((t) => t.region))) {
    if (!crackAppears(rng, region)) continue;
    const crack = createCrack(rng, nextId(), region);
    world.prospects.push(crack);
    report.cracks.push(crack.id);
  }
  // Nouveaux joueurs de ranked (dont, rarement, une pépite).
  const ranked = createRankedPool(rng, [...new Set(world.teams.map((t) => t.region))], RANKED_POOL.perRegion, nextId);
  world.prospects.push(...ranked);
  report.cracks.push(...ranked.filter((p) => p.pepite).map((p) => p.id));

  // 8. Rosters incomplets (3 titulaires + 1 remplaçant, ou 3 + le coach) :
  //    meilleur prospect prêt de la région (13 ans minimum, choisi sur l'OVR), sinon un joueur généré.
  //    L'équipe de l'utilisateur est exclue : il choisit lui-même ses recrues (sim/transfers.js).
  //    Les orgs les plus riches passent en premier et prennent les meilleurs prospects.
  const byBudget = [...world.teams].sort((a, b) => (budgets[b.id] ?? 0) - (budgets[a.id] ?? 0));
  for (const team of byBudget) {
    if (!protectedTeamIds.includes(team.id)) report.newcomers.push(...fillRoster(world, team, nextId, rng));
    team.rating = teamRating(team, world.players);
  }

  return report;
}

/**
 * Complète un roster IA (3 titulaires + 1 remplaçant, ou 3 + le coach) :
 * meilleur prospect prêt de la région (13 ans minimum, choisi sur l'OVR, ou sur le potentiel pour un projet jeune),
 * sinon un joueur généré.
 * @param {World} world
 * @param {Team} team
 * @param {() => string} nextId
 * @param {import("../../shared/random.js").Rng} rng
 * @returns {{ id: string, teamId: string, fromProspects: boolean }[]}
 */
export function fillRoster(world, team, nextId, rng) {
  const newcomers = [];
  const key = styleKeyOf(team);
  while (team.playerIds.length < rosterTarget(team)) {
    // Pépite de ranked : disputée par les amateurs et les académies (academy/pepiteContest.js), jamais prise ici.
    const ready = world.prospects
      .filter((p) => p.region === team.region && p.age >= PRO_MIN_AGE && ovrOf(p) >= regionLevel(team.region) - PROSPECT_READY_GAP && !isContestedPepite(p) && !waitsForWave(p))
      .sort((a, b) => recruitValue(b, key) - recruitValue(a, key) || ovrOf(b) - ovrOf(a))[0];
    const p = ready ?? createReplacement(rng, nextId(), team.region);
    if (ready) world.prospects = world.prospects.filter((x) => x !== ready);
    p.teamId = team.id;
    p.teamName = team.name;
    p.contract = newContract(rng, p, team.id, isOrg(team));
    if (ready) markFirstClub(p, team.id, rng); // un jeune lancé par son club peut lui rester fidèle
    world.players[p.id] = p;
    team.playerIds.push(p.id);
    newcomers.push({ id: p.id, teamId: team.id, fromProspects: Boolean(ready) });
  }
  team.rating = teamRating(team, world.players);
  return newcomers;
}

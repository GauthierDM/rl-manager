// @ts-check
// Académies des orgs IA (cahier des charges, section 5) : les orgs les plus riches en fondent une, signent
// les meilleurs prospects de leur région (concurrence pour l'utilisateur), les forment et promeuvent les jeunes prêts.
// 02/12/2026 : promotions plus fréquentes (titulaire, réserve, dernière chance avant 19 ans) ; un projet jeune
// fonde son académie avec des seuils plus bas.
// Rangées dans career.aiAcademies[teamId]. Fonctions pures sur le monde : rng injectable. Réglages : ACADEMY.ai.
import { ACADEMY, LOANS, REGION_BOOST } from "../rules/economy.js";
import { foundingCostIn, upkeepIn } from "./academyPricing.js";
import { PRO_MIN_AGE, PROSPECT_READY_GAP, PERSONALITY, REGEN_NORMAL, REGEN_CRACK, ROSTER } from "../rules/playerRules.js";
import { isInjured } from "../players/injuries.js";
import { ovrOf, isOrg, newContract, regionLevel } from "../players/players.js";
import { coachingOf } from "../clubs/coachInfluence.js";
import { markFirstClub, academyLoyalRoll } from "../players/personality.js";
import { homegrownDemand } from "./homegrownPay.js";
import { rosterTarget, teamRating } from "../clubs/lineup.js";
import { styleKeyOf } from "../market/recruiting.js";
import {
  academyCostOf, academyRunningCost, trainAcademy, asFreeProspect, academyContract, hireAcademyCoachFrom, freeAcademyCoach,
  academyCoachChoices, injuredStartersWithoutCover, callUp, markJoined, isGraduate, fitsAcademy, addAlumnus,
} from "./academyShared.js";

/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {import("./academyShared.js").Academy} Academy */
/** @typedef {import("../market/offseason.js").World} World */
/** @typedef {import("../market/offseason.js").Team} Team */
/** @typedef {import("../../shared/random.js").Rng} Rng */
/** @typedef {import("./academyPricing.js").AcademyPrices} AcademyPrices */

/** Âge le plus bas d'un prospect repéré (régen normal ou crack). */
const YOUNGEST = Math.min(REGEN_NORMAL.age, REGEN_CRACK.ages[0]);

/** Prospects qu'une académie peut signer : de sa région, entre l'âge de repérage et la dernière année d'académie. */
export const signableProspects = (/** @type {Player[]} */ prospects, /** @type {string} */ region) =>
  prospects.filter((p) => p.region === region && p.role !== "coach" && p.age >= YOUNGEST && p.age < ACADEMY.maxAge && fitsAcademy(p));

/**
 * Académie IA rivale pour un prospect : la plus riche de sa région qui a encore de la place.
 * @param {Player} p
 * @param {Record<string, Academy>} academies
 * @param {Record<string, number>} budgets
 * @returns {{ teamId: string, treasury: number } | null}
 */
export function rivalAcademyFor(p, academies, budgets) {
  const rivals = Object.entries(academies)
    .filter(([, a]) => a.region === p.region && a.players.length < ACADEMY.ai.maxPlayers)
    .map(([teamId]) => ({ teamId, treasury: budgets[teamId] ?? 0 }))
    .sort((a, b) => b.treasury - a.treasury);
  return rivals[0] ?? null;
}

/** Contrat d'attente d'un jeune dans une académie IA : rien chez une équipe sans org, qui n'a pas d'argent. */
export const aiKidSalary = (/** @type {Team | undefined} */ team) => (isOrg(team) ? ACADEMY.salary : 0);

/** Signe un prospect dans une académie IA. */
export function aiSignProspect(/** @type {World} */ world, /** @type {Academy} */ academy, /** @type {Player} */ p, salary = ACADEMY.salary, season = academy.founded) {
  world.prospects = world.prospects.filter((x) => x.id !== p.id);
  p.contract = academyContract(salary);
  markJoined(p, season, salary);
  academy.players.push(p);
}

/** Coach libre qu'une académie IA de cette région engagerait : le moins cher des proposés. */
export const aiCoachPick = (/** @type {{ coachPool?: Player[] }} */ world, /** @type {string | undefined} */ region) =>
  academyCoachChoices((world.coachPool ?? []).filter((c) => c.region === region)).at(-1);

/** Donne un coach d'académie (coach libre) à une académie qui n'en a pas. */
function staffAcademy(/** @type {World} */ world, /** @type {Academy} */ academy) {
  if (academy.coach) return;
  const pick = aiCoachPick(world, academy.region);
  if (pick) hireAcademyCoachFrom(world, academy, pick);
}

/** Ouvre une académie d'org IA dans sa région, avec un coach libre s'il y en a un. */
export function openAcademy(/** @type {World} */ world, /** @type {Record<string, Academy>} */ academies, /** @type {Team} */ team, /** @type {number} */ season) {
  academies[team.id] = { founded: season, region: team.region, players: [], coach: null, left: [] };
  staffAcademy(world, academies[team.id]);
}

/** Ferme une académie : les jeunes redeviennent des prospects, le coach un coach libre. */
function closeAcademy(/** @type {World} */ world, /** @type {Record<string, Academy>} */ academies, /** @type {string} */ teamId) {
  const academy = academies[teamId];
  world.prospects.push(...academy.players.map(asFreeProspect));
  freeAcademyCoach(world, academy);
  delete academies[teamId];
}

/** Jeune prêt à passer pro : 13 ans minimum, au niveau de la région (moins PROSPECT_READY_GAP). */
const isReady = (/** @type {Player} */ p, /** @type {Team} */ team) =>
  p.age >= PRO_MIN_AGE && ovrOf(p) >= regionLevel(team.region) - PROSPECT_READY_GAP;

/**
 * Place d'un jeune promu dans l'équipe, ou null s'il n'y en a pas :
 * - il manque un joueur → il entre ;
 * - il dépasse le moins bon joueur de promoteMargin → il le remplace (ce joueur est libéré) ;
 * - sinon en réserve (rosterTarget + LOANS.aiReserveMax) s'il est à reserveGap du moins bon joueur,
 *   ou si c'est sa dernière chance (18 ans : à 19 ans, il quitterait l'académie libre).
 * @returns {{ release: string | null } | null}
 */
function promotionSlot(/** @type {World} */ world, /** @type {Team} */ team, /** @type {Player} */ kid, lastChance = false) {
  const size = team.playerIds.length;
  if (size < rosterTarget(team)) return { release: null };
  const weakest = [...team.playerIds].sort((a, b) => ovrOf(world.players[a]) - ovrOf(world.players[b]))[0];
  const out = world.players[weakest];
  if (!out) return { release: null };
  if (ovrOf(kid) >= ovrOf(out) + ACADEMY.ai.promoteMargin) return { release: weakest };
  const reserveRoom = size < rosterTarget(team) + LOANS.aiReserveMax;
  if (reserveRoom && (lastChance || ovrOf(kid) >= ovrOf(out) - ACADEMY.ai.reserveGap)) return { release: null };
  return null;
}

/** Fait passer pro un jeune de l'académie (libère au besoin le joueur qu'il remplace). */
function promoteKid(/** @type {World} */ world, /** @type {Team} */ team, /** @type {Academy} */ academy, /** @type {Player} */ kid, /** @type {string | null} */ release, /** @type {Rng} */ rng) {
  if (release) {
    const out = world.players[release];
    team.playerIds = team.playerIds.filter((id) => id !== release);
    delete world.players[release];
    world.prospects.push(asFreeProspect(out));
  }
  academy.players = academy.players.filter((p) => p !== kid);
  kid.teamId = team.id;
  kid.teamName = team.name;
  // Formé en académie : prétentions alignées sur les finances du club et sa mentalité (homegrownPay.js).
  kid.contract = { ...newContract(rng, kid, team.id, true, team.region), salary: homegrownDemand(kid, team).salary };
  markFirstClub(kid, team.id, () => academyLoyalRoll(kid), PERSONALITY.academyLoyalChance, true); // formé au club : souvent fidèle
  world.players[kid.id] = kid;
  team.playerIds.push(kid.id);
  team.rating = teamRating(team, world.players);
}

/**
 * Promeut les jeunes prêts, du meilleur au moins bon, au plus `max` (ACADEMY.ai.promotionsPerSeason).
 * lastChance : seuls les jeunes de 18 ans, qui quitteraient l'académie à la prochaine saison.
 * @returns {string[]} ids des jeunes promus
 */
export function promoteReady(/** @type {World} */ world, /** @type {Team} */ team, /** @type {Academy} */ academy, /** @type {Rng} */ rng, { max = ACADEMY.ai.promotionsPerSeason, lastChance = false } = {}) {
  const ids = [];
  const kids = academy.players
    .filter((p) => isReady(p, team) && (!lastChance || p.age >= ACADEMY.maxAge))
    .sort((a, b) => ovrOf(b) - ovrOf(a));
  for (const kid of kids) {
    if (ids.length >= max) break;
    const slot = promotionSlot(world, team, kid, lastChance);
    if (!slot) continue;
    promoteKid(world, team, academy, kid, slot.release, rng);
    ids.push(kid.id);
  }
  return ids;
}

/**
 * Jeunes qui ont atteint ACADEMY.graduateOvr : ils quittent l'académie. Promus s'il y a une place (réserve comprise),
 * sinon ils partent libres (les équipes IA peuvent les signer au mercato).
 * @returns {string[]} ids des jeunes promus
 */
function graduate(/** @type {World} */ world, /** @type {Team} */ team, /** @type {Academy} */ academy, /** @type {number} */ season, /** @type {Rng} */ rng) {
  const ids = [];
  for (const kid of academy.players.filter(isGraduate).sort((a, b) => ovrOf(b) - ovrOf(a))) {
    const slot = promotionSlot(world, team, kid, true);
    if (slot) {
      promoteKid(world, team, academy, kid, slot.release, rng);
      ids.push(kid.id);
      continue;
    }
    academy.players = academy.players.filter((p) => p !== kid);
    addAlumnus(academy, kid, season, "released");
    world.prospects.push(asFreeProspect(kid));
  }
  return ids;
}

/**
 * Seuils de fondation : un projet jeune (Karmine Corp…) fonde son académie avec moins d'argent.
 * Dans une région faible, les seuils baissent comme le prix de fondation (ACADEMY.regionPricing).
 * Dans une région championne (boosted, REGION_BOOST), avoir de quoi la payer suffit.
 */
const foundingRules = (/** @type {Team} */ team, /** @type {AcademyPrices | undefined} */ prices, boosted = false) => {
  const base = styleKeyOf(team) === "youthProject" ? { ...ACADEMY.ai, ...ACADEMY.ai.youthProject } : ACADEMY.ai;
  const factor = prices?.[team.region]?.founding ?? 1;
  if (boosted) return { ...base, minRevenue: 0, minTreasury: foundingCostIn(team.region, prices) + REGION_BOOST.spare * upkeepIn(team.region, prices), foundChance: REGION_BOOST.foundChance };
  return { ...base, minRevenue: base.minRevenue * factor, minTreasury: base.minTreasury * factor };
};

/**
 * Académie d'une petite équipe payée par un autre club (fundedAcademies.js) : le parrainage s'arrête si ce club n'a plus d'org
 * ou finit dans le rouge. Tant qu'il dure, une équipe sans org garde son académie.
 */
function checkSponsor(/** @type {Academy} */ academy, /** @type {Team | undefined} */ payer, /** @type {Record<string, number>} */ budgets) {
  if (academy.sponsor && !(payer && isOrg(payer) && (budgets[payer.id] ?? 0) >= 0)) delete academy.sponsor;
}

/**
 * Intersaison des académies IA (après celle des rosters) : fermeture si l'org disparaît ou n'a plus d'argent,
 * coût de la saison, entraînement, promotion, fondation de nouvelles académies, recrutement des prospects.
 * @param {World} world
 * @param {Record<string, Academy>} academies career.aiAcademies (modifié)
 * @param {Record<string, number>} budgets
 * @param {{ season: number, userTeamId: string, revenueOf: (team: Team) => number, prices?: AcademyPrices, boosted?: string[] }} ctx
 *   prices : facteurs de prix par région (academyPricing.js) ; absents = prix de base ; boosted : régions en plein élan (economy/regionBoost.js)
 * @param {Rng} [rng]
 */
export function aiAcademiesOffseason(world, academies, budgets, { season, userTeamId, revenueOf, prices, boosted = [] }, rng = Math.random) {
  const report = { founded: /** @type {string[]} */ ([]), closed: /** @type {string[]} */ ([]), promoted: /** @type {string[]} */ ([]), signed: /** @type {string[]} */ ([]) };
  const teamById = Object.fromEntries(world.teams.map((t) => [t.id, t]));

  for (const teamId of Object.keys(academies)) {
    const team = teamById[teamId];
    const academy = academies[teamId];
    checkSponsor(academy, teamById[academy.sponsor ?? ""], budgets);
    const canKeep = team && (isOrg(team) ? (budgets[teamId] ?? 0) >= ACADEMY.ai.closeBelow : Boolean(academy.sponsor));
    if (!canKeep || teamId === userTeamId) {
      closeAcademy(world, academies, teamId);
      report.closed.push(teamId);
      continue;
    }
    if (isOrg(team)) {
      const upkeep = upkeepIn(academy.region ?? team.region, prices);
      budgets[teamId] -= academyCostOf(academy, upkeep) - (academy.sponsorPaid === season ? academyRunningCost(academy, upkeep) : 0);
    } else for (const p of academy.players) p.contract = academyContract(0); // sans org : pas d'argent, donc pas de salaire
    // Dernière chance avant l'entraînement : à 19 ans, un jeune de 18 ans prêt partirait libre.
    const lastChance = promoteReady(world, team, academy, rng, { lastChance: true });
    const fallback = team.coachId ? coachingOf(world.players[team.coachId]) : null;
    world.prospects.push(...trainAcademy(academy, fallback, season, rng).map(asFreeProspect));
    staffAcademy(world, academy);
    const promoted = promoteReady(world, team, academy, rng, { max: ACADEMY.ai.promotionsPerSeason - lastChance.length });
    report.promoted.push(...lastChance, ...promoted, ...graduate(world, team, academy, season, rng));
  }

  for (const team of world.teams) {
    if (academies[team.id] || team.id === userTeamId || !isOrg(team)) continue;
    const rules = foundingRules(team, prices, boosted.includes(team.region));
    const rich = revenueOf(team) >= rules.minRevenue && (budgets[team.id] ?? 0) >= rules.minTreasury;
    if (!rich || rng() >= rules.foundChance) continue;
    budgets[team.id] -= foundingCostIn(team.region, prices);
    openAcademy(world, academies, team, season);
    report.founded.push(team.id);
  }

  // Recrutement : les académies les plus riches choisissent d'abord, au plus signsPerSeason jeunes chacune.
  const byBudget = Object.keys(academies).sort((a, b) => (budgets[b] ?? 0) - (budgets[a] ?? 0));
  for (const teamId of byBudget) {
    const academy = academies[teamId];
    for (let n = 0; n < ACADEMY.ai.signsPerSeason && academy.players.length < ACADEMY.ai.maxPlayers; n++) {
      // Pépites de ranked : disputées en fin de fenêtre (pepiteContest.js), l'utilisateur a sa chance avant.
      const pick = signableProspects(world.prospects, /** @type {string} */ (academy.region))
        .filter((p) => !p.pepite)
        .sort((a, b) => b.potential - a.potential || ovrOf(b) - ovrOf(a))[0];
      if (!pick) break;
      aiSignProspect(world, academy, pick, aiKidSalary(teamById[teamId]), season);
      report.signed.push(pick.id);
    }
  }
  return report;
}

/**
 * Pendant la saison : une équipe IA qui n'a plus 3 joueurs valides appelle son meilleur jeune d'académie
 * pour chaque titulaire blessé (promotion d'urgence, sim/academyShared.js).
 * @param {World} world
 * @param {Record<string, Academy>} academies
 * @returns {string[]} ids des jeunes appelés
 */
export function aiCallUps(world, academies) {
  const called = [];
  for (const team of world.teams) {
    const academy = academies[team.id];
    if (!academy) continue;
    while (academy.players.length && injuredStartersWithoutCover(team, world.players).length) {
      const healthy = team.playerIds.filter((id) => !isInjured(world.players[id])).length;
      if (healthy >= ROSTER.starters) break;
      const best = [...academy.players].sort((a, b) => ovrOf(b) - ovrOf(a))[0];
      if (callUp(world, team, academy, best.id).error) break;
      called.push(best.id);
    }
  }
  return called;
}

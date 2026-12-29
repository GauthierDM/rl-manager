// @ts-check
// Académies des orgs IA (cahier des charges, section 5) : les orgs qui en ont les moyens en fondent une, signent
// les meilleurs prospects de leur région (concurrence pour l'utilisateur), les forment et promeuvent les jeunes prêts.
// 02/12/2026 : promotions plus fréquentes (titulaire, réserve, dernière chance avant 19 ans).
// Rangées dans career.aiAcademies[teamId]. Fonctions pures sur le monde : rng injectable. Réglages : ACADEMY.ai.
import { ACADEMY, LOANS } from "../rules/economy.js";
import { ACADEMY_STARTERS } from "./academyCircuit.js";
import { foundingCostIn, upkeepIn } from "./academyPricing.js";
import { PRO_MIN_AGE, PROSPECT_READY_GAP, PERSONALITY, REGEN_NORMAL, REGEN_CRACK, ROSTER } from "../rules/playerRules.js";
import { isInjured } from "../players/injuries.js";
import { ovrOf, isOrg, newContract, regionLevel } from "../players/players.js";
import { coachingOf } from "../clubs/coachInfluence.js";
import { markFirstClub, academyLoyalRoll } from "../players/personality.js";
import { homegrownDemand } from "./homegrownPay.js";
import { rosterTarget, teamRating } from "../clubs/lineup.js";
import { payrollOf } from "../market/loans.js";
import { coachPay } from "../clubs/coaches.js";
import { createTrainee } from "./coachTraining.js";
import {
  academyCostOf, academyRunningCost, trainAcademy, asFreeProspect, academyContract, hireAcademyCoachFrom, freeAcademyCoach, releaseGraduate,
  academyCoachChoices, injuredStartersWithoutCover, callUp, markJoined, isGraduate, keepSalaryOf, mustLeave, fitsAcademy, addAlumnus,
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

/** Aspirant libre qu'une académie IA de cette région engagerait : le meilleur. */
export const aiCoachPick = (/** @type {{ coachPool?: Player[] }} */ world, /** @type {string | undefined} */ region) =>
  academyCoachChoices((world.coachPool ?? []).filter((c) => c.region === region))[0];

/** Donne un coach d'académie (coach libre) à une académie qui n'en a pas. */
export function staffAcademy(/** @type {World} */ world, /** @type {Academy} */ academy) {
  if (academy.coach) return;
  hireAcademyCoachFrom(world, academy, aiCoachPick(world, academy.region) ?? createTrainee(world, /** @type {string} */ (academy.region), Math.random));
}

/** Ouvre une académie d'org IA dans sa région, avec un coach libre s'il y en a un. */
export function openAcademy(/** @type {World} */ world, /** @type {Record<string, Academy>} */ academies, /** @type {Team} */ team, /** @type {number} */ season) {
  academies[team.id] = { founded: season, region: team.region, players: [], coach: null, left: [] };
  staffAcademy(world, academies[team.id]);
}

/** @typedef {{ teamId: string, p: Player, kind: import("./academyRecords.js").ExitKind }} KidExit Jeune parti sans être promu (bilan) */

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
 * Jeunes forts (ACADEMY.graduateOvr) : gardés si le club peut payer leur salaire (ACADEMY.keepSalaries), même règle que l'utilisateur.
 * Sinon, ou s'ils doivent partir : promus s'il y a une place (réserve comprise), ou libres (les équipes IA peuvent les signer au mercato).
 * @param {number} purse argent disponible
 * @returns {{ promoted: string[], released: Player[] }}
 */
function graduate(/** @type {World} */ world, /** @type {Team} */ team, /** @type {Academy} */ academy, /** @type {number} */ season, /** @type {Rng} */ rng, purse = 0) {
  const promoted = [], released = [];
  for (const kid of academy.players.filter(isGraduate).sort((a, b) => ovrOf(b) - ovrOf(a))) {
    const salary = keepSalaryOf(kid);
    if (!mustLeave(kid) && purse >= salary) {
      kid.contract = academyContract(Math.max(kid.contract.salary, salary));
      purse -= salary;
      continue;
    }
    const slot = promotionSlot(world, team, kid, true);
    if (slot) {
      promoteKid(world, team, academy, kid, slot.release, rng);
      promoted.push(kid.id);
      continue;
    }
    academy.players = academy.players.filter((p) => p !== kid);
    addAlumnus(academy, kid, season, "released");
    released.push(kid);
    world.prospects.push(asFreeProspect(kid));
  }
  return { promoted, released };
}

/** Ce qu'une org peut mettre de plus dans son académie sans finir la saison prochaine sous sa réserve ; rien pour une équipe sans org. */
const sparePurse = (/** @type {World} */ world, /** @type {Team} */ team, /** @type {Academy} */ academy, /** @type {number} */ budget, /** @type {number} */ income) =>
  isOrg(team) ? budget + Math.min(0, income - payrollOf(world.players, team) - academyCostOf(academy)) - ACADEMY.ai.reserve : 0;

/** Revenus sur lesquels une org peut compter : structure, et une part de ses gains sportifs de la saison passée. */
const incomeOf = (/** @type {Team} */ team, /** @type {(team: Team) => number} */ revenueOf, /** @type {Record<string, number>} */ sportIncome) => revenueOf(team) + ACADEMY.ai.sportShare * (sportIncome[team.id] ?? 0);

/**
 * Une org a-t-elle les moyens d'ouvrir son académie (ACADEMY.ai) : fondation, réserve de sécurité, et sustainSeasons saisons de
 * fonctionnement avec ses revenus (incomeOf), salaires de l'équipe payés ? reopening : elle avait dû la fermer.
 */
function canAfford(/** @type {World} */ world, /** @type {Team} */ team, /** @type {number} */ budget, /** @type {number} */ income, /** @type {AcademyPrices | undefined} */ prices, reopening = false) {
  const A = ACADEMY.ai;
  const coach = aiCoachPick(world, team.region);
  const yearly = upkeepIn(team.region, prices) + (coach ? coachPay(coach) : 0) + (ACADEMY.salary * (A.signsPerSeason + A.maxPlayers)) / 2; // elle se remplit peu à peu
  const result = income - payrollOf(world.players, team) - yearly;
  const reserve = A.reserve * (prices?.[team.region]?.founding ?? 1) * (reopening ? A.reopen.reserveFactor : 1);
  return budget - foundingCostIn(team.region, prices) - reserve + A.sustainSeasons * Math.min(0, result) >= 0;
}

/**
 * Ouvre l'académie de chaque org IA qui en a les moyens et n'en a pas : à l'intersaison, et au début de la carrière.
 * @param {World} world
 * @param {Record<string, Academy>} academies
 * @param {Record<string, number>} budgets
 * @param {{ season: number, userTeamId: string, revenueOf: (team: Team) => number, prices?: AcademyPrices, closures?: Record<string, number>, sportIncome?: Record<string, number> }} ctx
 * @returns {{ founded: string[], reopened: string[] }} reopened : aussi dans founded
 */
export function foundAiAcademies(world, academies, budgets, { season, userTeamId, revenueOf, prices, closures = {}, sportIncome = {} }) {
  const report = { founded: /** @type {string[]} */ ([]), reopened: /** @type {string[]} */ ([]) };
  for (const team of world.teams) {
    if (academies[team.id] || team.id === userTeamId || !isOrg(team)) continue;
    const closed = closures[team.id];
    if (closed != null && season - closed < ACADEMY.ai.reopen.wait) continue;
    if (!canAfford(world, team, budgets[team.id] ?? 0, incomeOf(team, revenueOf, sportIncome), prices, closed != null)) continue;
    budgets[team.id] -= foundingCostIn(team.region, prices);
    openAcademy(world, academies, team, season);
    report.founded.push(team.id);
    if (closed != null) report.reopened.push(team.id);
    delete closures[team.id];
  }
  return report;
}

/** Vrai si cette org IA met de côté pour rouvrir son académie : elle achète moins (market/aiMarket.js). */
export const savesForAcademy = (/** @type {any} */ career, /** @type {string} */ teamId) => career?.academyClosures?.[teamId] != null && !career.aiAcademies?.[teamId];

/**
 * Académie d'une petite équipe payée par un autre club (fundedAcademies.js) : le parrainage s'arrête si ce club n'a plus d'org
 * ou finit dans le rouge. Tant qu'il dure, une équipe sans org garde son académie.
 */
function checkSponsor(/** @type {Academy} */ academy, /** @type {Team | undefined} */ payer, /** @type {Record<string, number>} */ budgets) {
  if (academy.sponsor && !(payer && isOrg(payer) && (budgets[payer.id] ?? 0) >= 0)) delete academy.sponsor;
}

/** Coût d'une saison de l'académie IA d'un club, aux prix du moment ; 0 sans académie, ou si un autre club la paie. */
export function aiAcademyCost(/** @type {any} */ career, /** @type {Team} */ team) {
  const academy = career?.aiAcademies?.[team.id];
  return academy && !academy.sponsor ? academyCostOf(academy, upkeepIn(academy.region ?? team.region, career.academyPrices?.factors)) : 0;
}

/**
 * Intersaison des académies IA (après celle des rosters) : fermeture si l'org disparaît ou n'a plus d'argent,
 * coût de la saison, entraînement, promotion, fondation de nouvelles académies, recrutement des prospects.
 * @param {World} world
 * @param {Record<string, Academy>} academies career.aiAcademies (modifié)
 * @param {Record<string, number>} budgets
 * @param {{ season: number, userTeamId: string, revenueOf: (team: Team) => number, prices?: AcademyPrices, closures?: Record<string, number>, sportIncome?: Record<string, number> }} ctx
 *   prices : facteurs de prix par région (academyPricing.js) ; absents = prix de base ; closures : saison où chaque org a dû fermer son
 *   académie (career.academyClosures, modifié) ; sportIncome : gains sportifs de la saison (career.sportIncome)
 * @param {Rng} [rng]
 */
export function aiAcademiesOffseason(world, academies, budgets, { season, userTeamId, revenueOf, prices, closures = {}, sportIncome = {} }, rng = Math.random) {
  const report = { founded: /** @type {string[]} */ ([]), reopened: /** @type {string[]} */ ([]), closed: /** @type {string[]} */ ([]), forced: /** @type {string[]} */ ([]), promoted: /** @type {string[]} */ ([]), signed: /** @type {string[]} */ ([]), exits: /** @type {KidExit[]} */ ([]), diplomas: /** @type {{ teamId: string, coach: any }[]} */ ([]) };
  const noteExits = (/** @type {string} */ teamId, /** @type {Player[]} */ kids, /** @type {KidExit["kind"]} */ kind) => void report.exits.push(...kids.map((p) => ({ teamId, p, kind })));
  const teamById = Object.fromEntries(world.teams.map((t) => [t.id, t]));

  for (const teamId of Object.keys(academies)) {
    const team = teamById[teamId];
    const academy = academies[teamId];
    checkSponsor(academy, teamById[academy.sponsor ?? ""], budgets);
    const canKeep = team && (isOrg(team) ? academy.sponsor || (budgets[teamId] ?? 0) + Math.min(0, incomeOf(team, revenueOf, sportIncome) - payrollOf(world.players, team) - academyCostOf(academy, upkeepIn(academy.region ?? team.region, prices))) >= 0 : Boolean(academy.sponsor));
    if (!canKeep || teamId === userTeamId) {
      noteExits(teamId, academy.players, "closed");
      closeAcademy(world, academies, teamId);
      report.closed.push(teamId);
      if (team && isOrg(team) && teamId !== userTeamId) {
        report.forced.push(teamId);
        closures[teamId] = season;
      }
      continue;
    }
    if (isOrg(team)) {
      const upkeep = upkeepIn(academy.region ?? team.region, prices);
      budgets[teamId] -= academyCostOf(academy, upkeep) - (academy.sponsorPaid === season ? academyRunningCost(academy, upkeep) : 0);
    } else for (const p of academy.players) p.contract = academyContract(0); // sans org : pas d'argent, donc pas de salaire
    // Dernière chance avant l'entraînement : à 19 ans, un jeune de 18 ans prêt partirait libre.
    const lastChance = promoteReady(world, team, academy, rng, { lastChance: true });
    const fallback = team.coachId ? coachingOf(world.players[team.coachId]) : null;
    const aged = trainAcademy(academy, fallback, season, rng);
    noteExits(teamId, aged, "aged");
    world.prospects.push(...aged.map(asFreeProspect));
    const diploma = releaseGraduate(world, academy);
    if (diploma) report.diplomas.push({ teamId, coach: diploma });
    staffAcademy(world, academy);
    const promoted = promoteReady(world, team, academy, rng, { max: ACADEMY.ai.promotionsPerSeason - lastChance.length });
    const grads = graduate(world, team, academy, season, rng, sparePurse(world, team, academy, budgets[teamId] ?? 0, incomeOf(team, revenueOf, sportIncome)));
    noteExits(teamId, grads.released, "released");
    report.promoted.push(...lastChance, ...promoted, ...grads.promoted);
  }

  Object.assign(report, foundAiAcademies(world, academies, budgets, { season, userTeamId, revenueOf, prices, closures, sportIncome }));

  // Recrutement : les académies les plus riches choisissent d'abord, au plus signsPerSeason jeunes chacune, ou assez pour en avoir 3.
  const byBudget = Object.keys(academies).sort((a, b) => (budgets[b] ?? 0) - (budgets[a] ?? 0));
  for (const teamId of byBudget) {
    const academy = academies[teamId];
    const needed = ACADEMY_STARTERS - academy.players.length; // il faut 3 jeunes pour jouer le circuit
    for (let n = 0; n < Math.max(ACADEMY.ai.signsPerSeason, needed) && academy.players.length < ACADEMY.ai.maxPlayers; n++) {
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

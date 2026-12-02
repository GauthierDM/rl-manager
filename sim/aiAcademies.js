// @ts-check
// Académies des orgs IA (cahier des charges, section 5) : les orgs les plus riches en fondent une, signent
// les meilleurs prospects de leur région (concurrence pour l'utilisateur), les forment et promeuvent les jeunes prêts.
// Rangées dans career.aiAcademies[teamId]. Fonctions pures sur le monde : rng injectable. Réglages : ACADEMY.ai.
import { ACADEMY } from "../data/economy.js";
import { PRO_MIN_AGE, PROSPECT_READY_GAP, PERSONALITY, REGEN_NORMAL, REGEN_CRACK, ROSTER } from "../data/playerRules.js";
import { isInjured } from "./injuries.js";
import { ovrOf, isOrg, newContract, regionLevel } from "../data/players.js";
import { coachingOf } from "./coach.js";
import { markFirstClub } from "./personality.js";
import { rosterTarget, teamRating } from "./lineup.js";
import {
  academyCostOf, trainAcademy, asFreeProspect, academyContract, hireAcademyCoachFrom, freeAcademyCoach,
  academyCoachChoices, injuredStartersWithoutCover, callUp, markJoined,
} from "./academyShared.js";

/** @typedef {import("../data/players.js").Player} Player */
/** @typedef {import("./academyShared.js").Academy} Academy */
/** @typedef {import("./offseason.js").World} World */
/** @typedef {import("./offseason.js").Team} Team */
/** @typedef {import("../core/random.js").Rng} Rng */

/** Âge le plus bas d'un prospect repéré (régen normal ou crack). */
const YOUNGEST = Math.min(REGEN_NORMAL.age, REGEN_CRACK.ages[0]);

/** Prospects qu'une académie peut signer : de sa région, entre l'âge de repérage et la dernière année d'académie. */
export const signableProspects = (/** @type {Player[]} */ prospects, /** @type {string} */ region) =>
  prospects.filter((p) => p.region === region && p.role !== "coach" && p.age >= YOUNGEST && p.age < ACADEMY.maxAge);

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

/** Signe un prospect dans une académie IA. */
export function aiSignProspect(/** @type {World} */ world, /** @type {Academy} */ academy, /** @type {Player} */ p, salary = ACADEMY.salary, season = academy.founded) {
  world.prospects = world.prospects.filter((x) => x.id !== p.id);
  p.contract = academyContract(salary);
  markJoined(p, season, salary);
  academy.players.push(p);
}

/** Donne un coach d'académie (coach libre) à une académie qui n'en a pas : le moins cher des proposés. */
function staffAcademy(/** @type {World} */ world, /** @type {Academy} */ academy) {
  if (academy.coach) return;
  const pick = academyCoachChoices((world.coachPool ?? []).filter((c) => c.region === academy.region)).at(-1);
  if (pick) hireAcademyCoachFrom(world, academy, pick);
}

/** Ferme une académie : les jeunes redeviennent des prospects, le coach un coach libre. */
function closeAcademy(/** @type {World} */ world, /** @type {Record<string, Academy>} */ academies, /** @type {string} */ teamId) {
  const academy = academies[teamId];
  world.prospects.push(...academy.players.map(asFreeProspect));
  freeAcademyCoach(world, academy);
  delete academies[teamId];
}

/**
 * Promeut au plus un jeune prêt (13 ans minimum, au niveau de la région) : s'il manque un joueur, ou s'il dépasse
 * le moins bon joueur du roster de promoteMargin (ce joueur est libéré, il redevient un prospect).
 * @returns {string | null} id du jeune promu
 */
function promoteReady(/** @type {World} */ world, /** @type {Team} */ team, /** @type {Academy} */ academy, /** @type {Rng} */ rng) {
  const kid = academy.players
    .filter((p) => p.age >= PRO_MIN_AGE && ovrOf(p) >= regionLevel(team.region) - PROSPECT_READY_GAP)
    .sort((a, b) => ovrOf(b) - ovrOf(a))[0];
  if (!kid) return null;
  if (team.playerIds.length >= rosterTarget(team)) {
    const weakest = [...team.playerIds].sort((a, b) => ovrOf(world.players[a]) - ovrOf(world.players[b]))[0];
    const out = world.players[weakest];
    if (!out || ovrOf(kid) < ovrOf(out) + ACADEMY.ai.promoteMargin) return null;
    team.playerIds = team.playerIds.filter((id) => id !== weakest);
    delete world.players[weakest];
    world.prospects.push(asFreeProspect(out));
  }
  academy.players = academy.players.filter((p) => p !== kid);
  kid.teamId = team.id;
  kid.teamName = team.name;
  kid.contract = newContract(rng, kid, team.id, true);
  markFirstClub(kid, team.id, rng, PERSONALITY.academyLoyalChance, true); // formé au club : souvent fidèle
  world.players[kid.id] = kid;
  team.playerIds.push(kid.id);
  team.rating = teamRating(team, world.players);
  return kid.id;
}

/**
 * Intersaison des académies IA (après celle des rosters) : fermeture si l'org disparaît ou n'a plus d'argent,
 * coût de la saison, entraînement, promotion, fondation de nouvelles académies, recrutement des prospects.
 * @param {World} world
 * @param {Record<string, Academy>} academies career.aiAcademies (modifié)
 * @param {Record<string, number>} budgets
 * @param {{ season: number, userTeamId: string, revenueOf: (team: Team) => number }} ctx
 * @param {Rng} [rng]
 */
export function aiAcademiesOffseason(world, academies, budgets, { season, userTeamId, revenueOf }, rng = Math.random) {
  const report = { founded: /** @type {string[]} */ ([]), closed: /** @type {string[]} */ ([]), promoted: /** @type {string[]} */ ([]), signed: /** @type {string[]} */ ([]) };
  const teamById = Object.fromEntries(world.teams.map((t) => [t.id, t]));

  for (const teamId of Object.keys(academies)) {
    const team = teamById[teamId];
    if (!team || !isOrg(team) || teamId === userTeamId || (budgets[teamId] ?? 0) < ACADEMY.ai.closeBelow) {
      closeAcademy(world, academies, teamId);
      report.closed.push(teamId);
      continue;
    }
    const academy = academies[teamId];
    budgets[teamId] -= academyCostOf(academy);
    const fallback = team.coachId ? coachingOf(world.players[team.coachId]) : null;
    world.prospects.push(...trainAcademy(academy, fallback, season, rng).map(asFreeProspect));
    staffAcademy(world, academy);
    const promoted = promoteReady(world, team, academy, rng);
    if (promoted) report.promoted.push(promoted);
  }

  for (const team of world.teams) {
    if (academies[team.id] || team.id === userTeamId || !isOrg(team)) continue;
    const rich = revenueOf(team) >= ACADEMY.ai.minRevenue && (budgets[team.id] ?? 0) >= ACADEMY.ai.minTreasury;
    if (!rich || rng() >= ACADEMY.ai.foundChance) continue;
    budgets[team.id] -= ACADEMY.foundingCost;
    academies[team.id] = { founded: season, region: team.region, players: [], coach: null, left: [] };
    staffAcademy(world, academies[team.id]);
    report.founded.push(team.id);
  }

  // Recrutement : les académies les plus riches choisissent d'abord, au plus signsPerSeason jeunes chacune.
  const byBudget = Object.keys(academies).sort((a, b) => (budgets[b] ?? 0) - (budgets[a] ?? 0));
  for (const teamId of byBudget) {
    const academy = academies[teamId];
    for (let n = 0; n < ACADEMY.ai.signsPerSeason && academy.players.length < ACADEMY.ai.maxPlayers; n++) {
      const pick = signableProspects(world.prospects, /** @type {string} */ (academy.region))
        .sort((a, b) => b.potential - a.potential || ovrOf(b) - ovrOf(a))[0];
      if (!pick) break;
      aiSignProspect(world, academy, pick, ACADEMY.salary, season);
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

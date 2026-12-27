// @ts-check
// Pépites de ranked disputées (Gauthier 04/12/2026) : « les amateurs et les académies se battent pour les pépites de
// ranked ». Une pépite libre n'est jamais prise directement par une org IA (mercato, rosters à compléter) : pendant la
// fenêtre, l'utilisateur peut la signer dans son équipe amateur (My Team en ranked, org retirée) ou l'attirer dans son
// académie (enchère contre l'académie IA la plus riche). En fin de fenêtre, chaque pépite encore libre choisit entre
// les académies IA de sa région qui ont de la place et les équipes amateurs IA (sans org) de sa région où elle serait
// titulaire : une académie pèse PEPITE_CONTEST.academyWeight, une équipe amateur amateurWeight.
import { PEPITE_CONTEST } from "../rules/playerRules.js";
import { ACADEMY } from "../rules/economy.js";
import { ovrOf, isOrg } from "../players/players.js";
import { isContestedPepite } from "../players/regens.js";
import { squadOf, teamRating } from "../clubs/lineup.js";
import { aiKidSalary, aiSignProspect } from "./aiAcademies.js";
import { releaseSurplus } from "../market/transferWindow.js";
import { pickByWeight } from "../../shared/random.js";

/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {import("./academyShared.js").Academy} Academy */
/** @typedef {import("../market/offseason.js").World} World */
/** @typedef {import("../market/offseason.js").Team} Team */
/**
 * @typedef {{ kind: "player", playerId: string, fromTeamId: null, toTeamId: string, fee: 0, total: 0, reason: "pepiteAcademy" | "pepiteAmateur" }} PepiteMove
 *   reason pepiteAcademy : signée dans l'académie de l'org toTeamId ; pepiteAmateur : signée dans l'équipe amateur toTeamId
 */

/** Équipe amateur IA (sans org) où la pépite serait titulaire. */
const wantsHer = (/** @type {World} */ world, /** @type {Team} */ team, /** @type {Player} */ p) => {
  const starters = squadOf(team, world.players).starters;
  return starters.length < 3 || ovrOf(p) > Math.min(...starters.map((id) => ovrOf(world.players[id])));
};

/**
 * Fin de fenêtre : chaque pépite de ranked encore libre signe dans une académie IA ou une équipe amateur IA de sa région.
 * @param {World} world
 * @param {Record<string, Academy>} academies académies IA (career.aiAcademies)
 * @param {{ season: number, userTeamId: string }} ctx
 * @param {() => number} [rng]
 * @returns {PepiteMove[]}
 */
export function contestPepites(world, academies, { season, userTeamId }, rng = Math.random) {
  /** @type {PepiteMove[]} */
  const moves = [];
  for (const p of world.prospects.filter(isContestedPepite)) {
    const schools = Object.entries(academies)
      .filter(([id, a]) => id !== userTeamId && a.region === p.region && a.players.length < ACADEMY.ai.maxPlayers)
      .map(([id, academy]) => ({ id, academy, team: null, weight: PEPITE_CONTEST.academyWeight }));
    const amateurs = world.teams
      .filter((t) => t.id !== userTeamId && t.region === p.region && !isOrg(t) && wantsHer(world, t, p))
      .map((t) => ({ id: t.id, academy: null, team: t, weight: PEPITE_CONTEST.amateurWeight }));
    const options = [...schools, ...amateurs];
    if (!options.length) continue;
    const winner = pickByWeight(rng, options, (o) => o.weight);
    if (winner.academy) {
      aiSignProspect(world, winner.academy, p, aiKidSalary(world.teams.find((t) => t.id === winner.id)), season);
      moves.push({ kind: "player", playerId: p.id, fromTeamId: null, toTeamId: winner.id, fee: 0, total: 0, reason: "pepiteAcademy" });
      continue;
    }
    const team = /** @type {Team} */ (winner.team);
    world.prospects = world.prospects.filter((x) => x.id !== p.id);
    p.teamId = team.id;
    p.teamName = team.name;
    p.contract = { teamId: team.id, salary: 0, seasonsLeft: PEPITE_CONTEST.amateurSeasons };
    world.players[p.id] = p;
    team.playerIds.push(p.id);
    releaseSurplus(world, team);
    team.rating = teamRating(team, world.players);
    moves.push({ kind: "player", playerId: p.id, fromTeamId: null, toTeamId: team.id, fee: 0, total: 0, reason: "pepiteAmateur" });
  }
  return moves;
}

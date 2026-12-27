// @ts-check
// Le manager change de club (docs/design.md, section 16) : offres d'autres orgs à l'intersaison, selon sa réputation,
// et nouveau poste obligatoire s'il est remercié. État : career.jobOffers, career.fired, career.jobs (parcours).
import { OFFICE } from "../rules/officeRules.js";
import { isOrg, newContract } from "../players/players.js";
import { coachSalary } from "./coaches.js";
import { coachingOf } from "./coachInfluence.js";
import { teamRating } from "./lineup.js";
import { fillRoster } from "../market/offseason.js";
import { releaseSurplus } from "../market/transferWindow.js";
import { isRankedTeam } from "./myTeam.js";

/** @typedef {import("../market/offseason.js").World} World */
/** @typedef {import("../market/offseason.js").Team} Team */

/**
 * Orgs prêtes à engager le manager : les meilleures que sa réputation permet, sinon les plus modestes.
 * @param {any} career
 * @param {World} world
 * @param {number} reputation 0 à 100
 * @param {{ fired?: boolean, rng?: () => number }} [options] fired : remercié, il reçoit toujours des offres, plus modestes
 * @returns {string[]} ids des équipes
 */
export function drawJobOffers(career, world, reputation, { fired = false, rng = Math.random } = {}) {
  const J = OFFICE.jobs;
  const user = world.teams.find((t) => t.id === career.userTeamId);
  if (!user || !isOrg(user) || isRankedTeam(user.id) || (!fired && rng() >= J.chance)) return [];
  const reach = J.baseRating + reputation * J.ratingPerReputation - (fired ? 4 : 0);
  const orgs = world.teams.filter((t) => t.id !== user.id && isOrg(t) && !(/** @type {any} */ (t).withdrawn))
    .map((team) => ({ team, rating: teamRating(team, world.players) }))
    .sort((a, b) => b.rating - a.rating);
  const open = orgs.filter((x) => x.rating <= reach).slice(0, 12);
  const pool = open.length ? open : orgs.slice(-6);
  const count = fired ? 3 : J.perSeason;
  /** @type {string[]} */
  const picked = [];
  while (picked.length < count && pool.length) picked.push(pool.splice(Math.floor(rng() * pool.length), 1)[0].team.id);
  // Remercié avec trop peu de clubs à sa portée : les plus modestes des autres complètent.
  if (fired) picked.push(...orgs.map((x) => x.team.id).filter((id) => !picked.includes(id)).reverse().slice(0, count - picked.length));
  return picked;
}

/**
 * Prend les commandes d'un autre club. L'ancien passe à l'IA avec son académie ; celle du nouveau club, s'il en a une,
 * devient la sienne. La fenêtre de transferts doit ensuite être rouverte pour le nouveau club (app/career.js).
 * @param {any} career
 * @param {World} world
 * @param {string} teamId
 * @param {() => number} [rng]
 * @returns {{ error: string } | null}
 */
export function takeJob(career, world, teamId, rng = Math.random) {
  if (!career.jobOffers?.includes(teamId)) return { error: "This club no longer offers you the job." };
  const former = world.teams.find((t) => t.id === career.userTeamId);
  const team = world.teams.find((t) => t.id === teamId);
  if (!former || !team || !isOrg(team)) return { error: "This club no longer offers you the job." };

  // L'IA reprend l'ancien club : contrats finis prolongés, rôles rendus automatiques, effectif ramené à la norme.
  for (const id of [...former.playerIds, former.coachId].filter(Boolean)) {
    const p = /** @type {any} */ (world.players[id ?? ""]);
    if (!p) continue;
    if (p.contract.seasonsLeft <= 0) {
      p.contract = p.role === "coach"
        ? { teamId: former.id, salary: coachSalary(coachingOf(p)), seasonsLeft: 2 }
        : { ...newContract(rng, p, former.id, isOrg(former)), position: p.contract.position };
    }
    delete p.contract.role;
    delete p.contract.benchClause;
    delete p.exitDecision;
    delete p.loanListed;
    delete p.fatigue;
    delete p.training;
  }
  releaseSurplus(world, former);
  let seq = 0;
  fillRoster(world, former, () => `job-${career.season}-${++seq}`, rng);

  const academies = (career.aiAcademies ??= {});
  const taken = academies[team.id] ?? null;
  delete academies[team.id];
  if (taken) delete taken.sponsor; // l'utilisateur paie lui-même son académie
  if (career.academy) academies[former.id] = career.academy;
  career.academy = taken;

  (career.jobs ??= []).push({ teamId: former.id, until: career.season - 1, fired: Boolean(career.fired) });
  career.userTeamId = team.id;
  career.jobOffers = [];
  delete career.fired;
  delete career.office;
  delete career.teamLife;
  for (const b of career.bonuses ?? []) if (b.status === "pending") b.status = "expired";
  return null;
}

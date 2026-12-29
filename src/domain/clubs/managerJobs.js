// @ts-check
// Le manager change de club (docs/design.md, section 16) : offres d'autres orgs à l'intersaison, selon sa réputation,
// et nouveau poste obligatoire s'il est remercié. État : career.jobOffers, career.fired, career.jobs (parcours).
import { OFFICE } from "../rules/officeRules.js";
import { isOrg, newContract } from "../players/players.js";
import { coachPay } from "./coaches.js";
import { coachingOf } from "./coachInfluence.js";
import { dissolveAcademy } from "../academy/academyShared.js";
import { closeRichOutpost } from "../academy/richOutposts.js";
import { teamRating } from "./lineup.js";
import { fillRoster } from "../market/offseason.js";
import { releaseSurplus } from "../market/transferWindow.js";
import { goAmateur, isRankedTeam } from "./myTeam.js";
import { managedClub } from "./reputation.js";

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

/** Titres mondiaux gagnés avec le club actuel. */
export function worldTitlesHere(/** @type {any} */ career) {
  const clubOf = managedClub(career);
  return (career.history ?? []).filter((/** @type {any} */ h) => h.champion === career.userTeamId && clubOf(h) === career.userTeamId).length;
}

/**
 * Trop longtemps au sommet : petites équipes de plusieurs régions qui écrivent au manager, à l'intersaison (career.restart).
 * Des équipes sans org surtout, et une org en difficulté (le bas de sa région).
 * @param {any} career
 * @param {World} world
 * @param {() => number} [rng]
 * @returns {string[]} ids des équipes, celles de sa région d'abord ; vide si ce n'est pas le moment
 */
export function drawRestartOffers(career, world, rng = Math.random) {
  const R = OFFICE.restart;
  const user = world.teams.find((t) => t.id === career.userTeamId);
  if (!user || !isOrg(user) || career.fired || worldTitlesHere(career) < R.titles) return [];
  if (career.restart && career.season - career.restart.season < R.every) return [];
  const pick = (/** @type {any[]} */ list) => list.splice(Math.floor(rng() * list.length), 1)[0];
  const others = world.teams.filter((t) => t.id !== user.id && !(/** @type {any} */ (t).withdrawn) && t.playerIds.length >= 3);
  const away = [...new Set(others.map((t) => t.region))].filter((r) => r !== user.region);
  const regions = [...Array(R.home).fill(user.region), ...Array.from({ length: Math.min(R.away, away.length) }, () => pick(away))];
  const slots = regions.map((_, i) => i), struggling = new Set(Array.from({ length: R.struggling }, () => pick(slots)));
  /** @type {string[]} */
  const picked = [];
  regions.forEach((region, i) => {
    const here = others.filter((t) => t.region === region && !picked.includes(t.id));
    const orgs = here.filter(isOrg).sort((a, b) => teamRating(a, world.players) - teamRating(b, world.players)).slice(0, 3), free = here.filter((t) => !isOrg(t));
    const [first, second] = struggling.has(i) ? [orgs, free] : [free, orgs];
    const team = pick(first.length ? first : second);
    if (team) picked.push(team.id);
  });
  return picked;
}

/** Équipes qui écrivent au manager, tant que la saison n'a pas commencé. */
export const restartOffers = (/** @type {any} */ career) => /** @type {string[]} */ (career?.restart?.season === career?.season && career?.market?.window === "postWorlds" ? career.restart.teamIds : []);

/**
 * Prend les commandes d'un autre club. L'ancien passe à l'IA avec son académie ; celle du nouveau club, s'il en a une,
 * devient la sienne. Une équipe sans org reste amateur jusqu'à son passage pro (proPath.js). La fenêtre de transferts doit ensuite être rouverte pour le nouveau club (app/career.js).
 * @param {any} career
 * @param {World} world
 * @param {string} teamId
 * @param {() => number} [rng]
 * @returns {{ error: string } | null}
 */
export function takeJob(career, world, teamId, rng = Math.random) {
  if (!career.jobOffers?.includes(teamId) && !restartOffers(career).includes(teamId)) return { error: "This club no longer offers you the job." };
  const former = world.teams.find((t) => t.id === career.userTeamId);
  const team = world.teams.find((t) => t.id === teamId);
  if (!former || !team) return { error: "This club no longer offers you the job." };

  // L'IA reprend l'ancien club : contrats finis prolongés, rôles rendus automatiques, effectif ramené à la norme.
  for (const id of [...former.playerIds, former.coachId].filter(Boolean)) {
    const p = /** @type {any} */ (world.players[id ?? ""]);
    if (!p) continue;
    if (p.contract.seasonsLeft <= 0) {
      p.contract = p.role === "coach"
        ? { teamId: former.id, salary: coachPay(p), seasonsLeft: 2 }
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
  dissolveAcademy(world, career.outpost); // l'antenne tenait au manager : elle ferme avec son départ
  career.outpost = null;
  closeRichOutpost(world, career.richOutposts ?? {}, team.id); // celle du club repris aussi : elle n'était pas à lui

  (career.jobs ??= []).push({ teamId: former.id, until: career.season - 1, fired: Boolean(career.fired) });
  career.userTeamId = team.id;
  career.jobOffers = [];
  if (career.restart) career.restart.teamIds = [];
  delete career.fired;
  delete career.office;
  delete career.teamLife;
  for (const b of career.bonuses ?? []) if (b.status === "pending") b.status = "expired";
  if (!isOrg(team)) goAmateur(/** @type {any} */ (world), team, career.season, "restart");
  return null;
}

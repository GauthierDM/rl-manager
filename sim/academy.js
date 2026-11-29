// @ts-check
// Équipe académique de l'utilisateur (cahier des charges, point 13), rangée dans career.academy.
// Les jeunes de l'académie ne jouent pas les RLCS : ils s'entraînent à l'intersaison et peuvent monter
// dans le roster pendant une fenêtre de transferts. Règles et montants : ACADEMY (data/economy.js).
import { state } from "../core/state.js";
import { ACADEMY } from "../data/economy.js";
import { PRO_MIN_AGE } from "../data/playerRules.js";
import { ovrOf, newContract, isOrg, regionLevel, statsForOvr } from "../data/players.js";
import { randInt } from "../core/random.js";
import { createReplacement, drawNormalPotential } from "./regens.js";
import { progressPlayer, raiseOvr } from "./progression.js";
import { coachingOf } from "./coach.js";
import { rosterTarget, teamRating } from "./lineup.js";

/** @typedef {import("../data/players.js").Player} Player */
/**
 * @typedef {{
 *   founded: number, players: Player[], left?: { name: string, season: number }[],
 *   trialists?: { key: string, players: Player[] }
 * }} Academy trialists : jeunes du ranked repérés pour la fenêtre en cours (key = saison-fenêtre).
 */

/** Académie de la carrière, ou null si elle n'est pas fondée. */
export const academyOf = () => /** @type {Academy | null} */ (state.career?.academy ?? null);

const userTeam = () => state.teams.find((t) => t.id === state.career?.userTeamId);
const budgetOf = () => state.career?.budgets?.[state.career.userTeamId] ?? 0;

/** Vrai si l'utilisateur peut fonder son académie (org, trésorerie au seuil, pas encore fondée). */
export const canFoundAcademy = () => Boolean(state.career) && !academyOf() && isOrg(userTeam()) && budgetOf() >= ACADEMY.unlockTreasury;

/** Coût annuel de l'académie : fonctionnement et salaires des jeunes. */
export const academyCost = () => {
  const academy = academyOf();
  return academy ? ACADEMY.upkeep + academy.players.length * ACADEMY.salary : 0;
};

/** Fonde l'académie. Renvoie { error } si ce n'est pas possible. */
export function foundAcademy() {
  if (academyOf()) return { error: "The academy already exists." };
  if (!isOrg(userTeam())) return { error: "A team without an org cannot found an academy." };
  if (budgetOf() < ACADEMY.unlockTreasury) return { error: `The academy needs a treasury of ${ACADEMY.unlockTreasury}K.` };
  const career = /** @type {any} */ (state.career);
  career.budgets[career.userTeamId] -= ACADEMY.foundingCost;
  career.academy = { founded: career.season, players: [], left: [] };
  return {};
}

/**
 * Jeunes de la région proposés au recrutement : prospects non signés en âge de jouer, les plus gros potentiels d'abord,
 * complétés par des joueurs du ranked repérés par l'académie (gardés jusqu'à la fenêtre suivante).
 */
export function academyScouting(rng = Math.random) {
  const team = userTeam();
  const academy = academyOf();
  if (!academy || !team) return [];
  const prospects = (state.career.prospects ?? [])
    .filter((p) => p.region === team.region && p.role !== "coach" && p.age >= PRO_MIN_AGE && p.age < ACADEMY.maxAge)
    .sort((a, b) => b.potential - a.potential || ovrOf(b) - ovrOf(a))
    .slice(0, ACADEMY.scoutChoices);
  const key = `${state.career.season}-${state.career.market?.window ?? ""}`;
  if (academy.trialists?.key !== key) {
    const T = ACADEMY.trialists;
    const level = regionLevel(team.region);
    academy.trialists = {
      key,
      players: Array.from({ length: ACADEMY.scoutChoices }, (_, i) => {
        const p = createReplacement(rng, `acad-${key}-${i}`, team.region);
        const ovr = level + randInt(rng, T.ovrGap[0], T.ovrGap[1]);
        p.age = randInt(rng, T.ages[0], T.ages[1]);
        p.stats = statsForOvr(rng, ovr);
        p.potential = Math.min(99, Math.max(drawNormalPotential(rng), ovr + T.minGrowth));
        return p;
      }),
    };
  }
  return [...prospects, ...academy.trialists.players]
    .sort((a, b) => b.potential - a.potential || ovrOf(b) - ovrOf(a))
    .slice(0, ACADEMY.scoutChoices);
}

/** Signe un prospect de la région à l'académie. */
export function signToAcademy(/** @type {string} */ id) {
  const academy = academyOf();
  if (!academy) return { error: "Found the academy first." };
  if (academy.players.length >= ACADEMY.maxPlayers) return { error: "The academy is full." };
  const p = academyScouting().find((x) => x.id === id);
  if (!p) return { error: "This player is no longer available." };
  state.career.prospects = (state.career.prospects ?? []).filter((x) => x.id !== id);
  if (academy.trialists) academy.trialists.players = academy.trialists.players.filter((x) => x.id !== id);
  p.contract = { teamId: null, salary: ACADEMY.salary, seasonsLeft: 0 };
  academy.players.push(p);
  return {};
}

/** Libère un jeune de l'académie : il redevient un prospect libre. */
export function releaseFromAcademy(/** @type {string} */ id) {
  const academy = academyOf();
  const p = academy?.players.find((x) => x.id === id);
  if (!academy || !p) return { error: "Unknown academy player." };
  academy.players = academy.players.filter((x) => x !== p);
  p.contract = { teamId: null, salary: 0, seasonsLeft: 0 };
  (state.career.prospects ??= []).push(p);
  return {};
}

/** Monte un jeune de l'académie dans le roster principal (contrat pro au barème de son OVR). */
export function promoteFromAcademy(/** @type {string} */ id, rng = Math.random) {
  const academy = academyOf();
  const team = userTeam();
  const p = academy?.players.find((x) => x.id === id);
  if (!academy || !team || !p) return { error: "Unknown academy player." };
  if (team.playerIds.length >= rosterTarget(team)) return { error: "Your roster is full: release a player first." };
  academy.players = academy.players.filter((x) => x !== p);
  p.teamId = team.id;
  p.teamName = team.name;
  p.contract = newContract(rng, p, team.id, true);
  state.players[p.id] = p;
  team.playerIds.push(p.id);
  team.rating = teamRating(team, state.players);
  return {};
}

/**
 * Intersaison : les jeunes s'entraînent (progression des prospects, coach de l'équipe première, bonus d'entraînement)
 * et vieillissent ; ceux qui dépassent l'âge limite quittent l'académie. Renvoie les noms des partants.
 */
export function academyOffseason(rng = Math.random) {
  const academy = academyOf();
  const team = userTeam();
  if (!academy || !team) return [];
  const coaching = team.coachId ? coachingOf(state.players[team.coachId]) : null;
  for (const p of academy.players) {
    progressPlayer(p, { note: null, worldsPlace: null, coaching }, rng);
    raiseOvr(p, ACADEMY.trainingBonus);
    p.age++;
  }
  const leaving = academy.players.filter((p) => p.age > ACADEMY.maxAge);
  academy.players = academy.players.filter((p) => p.age <= ACADEMY.maxAge);
  (academy.left ??= []).push(...leaving.map((p) => ({ name: p.name, season: state.career.season })));
  return leaving.map((p) => p.name);
}

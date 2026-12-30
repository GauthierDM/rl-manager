// @ts-check
// Nom et logo que reprend une équipe quand l'org arrivée en cours de carrière la quitte (Gauthier, 30/12/2026) : ceux
// d'avant cette org. La Radosin Corp devient alors la Kaydop Corp (WITHDRAWAL.rebrand), dont elle porte déjà le logo.
// Une équipe au nom pour rire (« 1 », « you not a champ. you a clown. ») en prend un autre, plus drôle (TROLL_NAMES).
import { state } from "../../app/state.js";
import { WITHDRAWAL } from "../rules/economy.js";
import { keepsItsName, TROLL_NAMES } from "../rules/orgNames.js";
import { hashId } from "../players/nationality.js";
import { seededRng } from "../../shared/random.js";

/**
 * Nom pour rire encore libre : un style au hasard, puis un nom de ce style (de l'autre s'il n'en reste pas).
 * Le hasard vient de la saison et de l'effectif : une partie rouverte sans être enregistrée redonne le même nom.
 */
function trollName(/** @type {string} */ id, /** @type {string} */ wornBy) {
  const used = new Set([...state.teams, ...state.formerTeams].filter((t) => t.id !== wornBy).map((t) => t.name));
  const roster = state.teams.find((t) => t.id === wornBy)?.playerIds ?? [];
  const rng = seededRng(hashId([id, state.career?.season, ...roster].join("|")));
  const { jokes, noobs } = TROLL_NAMES;
  for (const style of rng() < 0.5 ? [jokes, noobs] : [noobs, jokes]) {
    const free = style.filter((name) => !used.has(name));
    if (free.length) return free[Math.floor(rng() * free.length)];
  }
  return null;
}

/**
 * Nom que prend une équipe laissée par une org : le sien si c'est un vrai nom de club ou un nom choisi en cours de carrière.
 * @param {string} id
 * @param {string} name
 * @param {boolean} [chosen] nom donné pendant la carrière (éditeur, base inventée, nom pour rire déjà pris)
 * @param {string} [wornBy] équipe en jeu qui portera ce nom (l'org partie garde son id)
 */
export function nameAfterOrg(id, name, chosen = Boolean(/** @type {any} */ (state.career)?.teamNames?.[id]), wornBy = id) {
  const rebrand = /** @type {Record<string, string>} */ (WITHDRAWAL.rebrand)[name];
  return rebrand ?? (chosen || keepsItsName(name) ? name : trollName(id, wornBy) ?? name);
}

/**
 * Identité d'avant l'org qui se retire ; null si l'équipe n'en a pas (org présente depuis le début, ou elle-même
 * venue d'une org retirée) : elle joue alors sous un nom provisoire (clubEvents.js, orglessName).
 * @param {any} team
 * @returns {{ name: string, logo: string } | null}
 */
export function formerIdentity(team) {
  const career = /** @type {any} */ (state.career);
  let root = team;
  for (let old; (old = state.formerTeams.find((t) => t.id === root.formerTeamId)); ) root = old;
  const left = career?.clubs?.[root.id]?.withdrawal;
  const before = root === team ? left?.name ?? team.name : career?.teamNames?.[root.id] ?? root.name;
  if (root === team ? !(before in WITHDRAWAL.rebrand) : left) return null;
  return { name: nameAfterOrg(root.id, before, undefined, team.id), logo: root.logo ?? root.id };
}

/**
 * Reconnaît un nom provisoire : pseudo d'un joueur connu de la partie + WITHDRAWAL.suffix (« Lefty Esport »).
 * @param {{ name?: string }[]} people
 */
export function provisionalNames(people) {
  const pseudos = new Set(people.map((p) => p?.name));
  return (/** @type {string} */ name) => {
    const end = name.lastIndexOf(` ${WITHDRAWAL.suffix}`);
    return end > 0 && pseudos.has(name.slice(0, end));
  };
}

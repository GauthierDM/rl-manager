// @ts-check
// Nom et logo que reprend une équipe quand l'org arrivée en cours de carrière la quitte (Gauthier, 30/12/2026) : ceux
// d'avant cette org. La Radosin Corp devient alors la Kaydop Corp (WITHDRAWAL.rebrand), dont elle porte déjà le logo.
import { state } from "../../app/state.js";
import { WITHDRAWAL } from "../rules/economy.js";

/** Nom que prend une équipe laissée par une org : le sien, sauf pour la Radosin Corp. */
export const nameAfterOrg = (/** @type {string} */ name) => /** @type {Record<string, string>} */ (WITHDRAWAL.rebrand)[name] ?? name;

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
  const name = nameAfterOrg(before);
  if (root === team ? name === before : left) return null;
  return { name, logo: root.logo ?? root.id };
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

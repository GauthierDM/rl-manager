// @ts-check
// Prime par titre dans les contrats de l'utilisateur (Gauthier 08/12/2026 : « ajouter des primes aux joueurs dans leurs
// contrats [...] pour modifier le curseur de signature », à la place des primes de performance de l'onglet Roster).
// Fixée à la signature (recrue, prolongation, joueur de ranked), versée automatiquement à chaque titre de l'équipe
// (Utopia Cup, Open, Major, Esports World Cup, Worlds) aux titulaires et au remplaçant qui en ont une. Réglages : CONTRACT_BONUS (rules/economy.js).
import { CONTRACT_BONUS } from "../rules/economy.js";

/** @typedef {import("../players/players.js").Player} Player */

/** Prime par titre propre ($K, entier positif ou 0). */
export const cleanTitleBonus = (/** @type {unknown} */ value) => Math.max(0, Math.round(Number(value) || 0));

/** Prime par titre inscrite au contrat d'un joueur ($K), 0 sans prime. */
export const titleBonusOf = (/** @type {Player | null | undefined} */ p) => cleanTitleBonus(/** @type {any} */ (p?.contract)?.titleBonus);

/**
 * Salaire qu'il demande quand le contrat a une prime par titre : sa prétention moins la prime pondérée (salaryWeight),
 * d'au plus maxShare de sa prétention (une prime ne remplace pas un salaire).
 * @param {number} demand prétention salariale sans prime
 * @param {number} [titleBonus]
 */
export const salaryDemandWithBonus = (demand, titleBonus = 0) =>
  Math.round(demand - Math.min(demand * CONTRACT_BONUS.maxShare, cleanTitleBonus(titleBonus) * CONTRACT_BONUS.salaryWeight));

/** Contrat avec ou sans prime (pas de champ vide). */
export const withTitleBonus = (/** @type {any} */ contract, /** @type {number} */ titleBonus) => {
  const { titleBonus: _old, ...rest } = contract;
  const bonus = cleanTitleBonus(titleBonus);
  return /** @type {import("../players/players.js").Contract} */ (bonus ? { ...rest, titleBonus: bonus } : rest);
};

/**
 * Titre gagné par l'équipe : verse à chaque membre récompensé sa prime × coefficient de l'événement, prise sur la caisse.
 * @param {"challengers" | "open" | "major" | "ewc" | "worlds"} kind
 * @param {string[]} memberIds membres récompensés (titulaires, remplaçant)
 * @param {Record<string, Player>} players
 * @param {Record<string, number>} budgets
 * @param {string} teamId
 * @returns {number} total versé ($K)
 */
export function payTitleBonuses(kind, memberIds, players, budgets, teamId) {
  let total = 0;
  for (const id of memberIds) {
    const p = /** @type {any} */ (players[id]);
    const amount = titleBonusOf(p) * (CONTRACT_BONUS[kind] ?? 0);
    if (!amount) continue;
    p.careerEarnings = (p.careerEarnings ?? 0) + amount;
    total += amount;
  }
  budgets[teamId] = (budgets[teamId] ?? 0) - total;
  return total;
}

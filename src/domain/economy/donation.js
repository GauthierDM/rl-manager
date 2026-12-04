// @ts-check
// Don à un roster sans org (Gauthier 04/12/2026) : une équipe qui recrute un joueur d'un roster non pro ne lui doit rien,
// mais peut lui verser une indemnité. Côté IA, c'est une roulette : le plus souvent 0 ; la chance d'un don monte avec
// l'OVR du joueur, et le montant n'a pas de plafond (tirage exponentiel autour d'un montant moyen lié à son salaire).
import { AMATEUR_DONATION } from "../rules/economy.js";
import { ovrOf, salaryFor } from "../players/players.js";

/** Chance qu'une IA fasse un don pour ce joueur. */
export function donationChance(/** @type {{ stats: any }} */ p) {
  const D = AMATEUR_DONATION;
  return Math.min(D.maxChance, Math.max(D.minChance, D.minChance + (ovrOf(/** @type {any} */ (p)) - D.fromOvr) * D.chancePerOvr));
}

/**
 * Don tiré à la roulette par une IA ($K, entier), 0 le plus souvent. Sans plafond, mais jamais plus que la caisse de l'acheteur.
 * @param {any} p joueur recruté
 * @param {number} buyerBudget caisse de l'acheteur
 * @param {() => number} rng
 */
export function rollDonation(p, buyerBudget, rng) {
  if (rng() >= donationChance(p)) return 0;
  const mean = salaryFor(ovrOf(p), p.region) * AMATEUR_DONATION.meanSalaryShare;
  const amount = Math.round(-Math.log(1 - rng()) * mean);
  return Math.max(0, Math.min(amount, Math.floor(buyerBudget)));
}

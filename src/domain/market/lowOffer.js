// @ts-check
// Offre de contrat sous la prétention du joueur (Gauthier 04/12/2026) : il peut quand même l'accepter.
// La chance baisse avec la bassesse de l'offre et n'est jamais montrée à l'utilisateur. S'il n'accepte pas,
// la suite est inchangée : contre-offre (zone orange) ou fin des discussions (zone rouge).
import { CONTRACT_TALKS } from "../rules/playerRules.js";

/** @typedef {import("../../shared/random.js").Rng} Rng */

/**
 * Chance qu'il accepte une offre sous sa demande : nulle au plancher, au plus maxChance juste sous sa demande,
 * en courbe (une offre basse passe très rarement).
 * @param {number} offer
 * @param {number} demand
 */
export function lowOfferAcceptChance(offer, demand) {
  if (demand <= 0 || offer >= demand) return 1;
  const { floor, maxChance, curve } = CONTRACT_TALKS.lowOffer;
  const closeness = (offer / demand - floor) / (1 - floor);
  return closeness <= 0 ? 0 : maxChance * closeness ** curve;
}

/** Il signe à ce salaire : au moins sa demande, ou un tirage réussi sous sa demande. */
export const acceptsOffer = (/** @type {number} */ offer, /** @type {number} */ demand, /** @type {Rng} */ rng) =>
  offer >= demand || rng() < lowOfferAcceptChance(offer, demand);

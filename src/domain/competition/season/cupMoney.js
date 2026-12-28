// @ts-check
// Argent partagé à parts égales de la Coupe Challengers (Gauthier, 28/12/2026 ; réglages CUP_MONEY, rules/economy.js) : droits télé chaque
// année, et certaines éditions un ou deux gros sponsors, annoncés à l'intersaison d'avant. Les gains sportifs sont à part (EVENT_PRIZES).
// État : career.cupSponsor, l'édition sponsorisée. Le hasard est passé en paramètre.
import { CUP_MONEY } from "../../rules/economy.js";
import { randInt } from "../../../shared/random.js";
import { shuffle } from "../tournament/core.js";

/** @typedef {{ season: number, brands: string[], amount: number }} CupSponsor amount : $K par équipe */

/**
 * Tire le sponsor de l'édition d'une saison.
 * @param {any} career
 * @param {number} season
 * @param {import("../../../shared/random.js").Rng} [rng]
 * @returns {import("../../economy/clubEvents.js").ClubEvent[]} l'annonce, s'il y en a un
 */
export function drawCupSponsor(career, season, rng = Math.random) {
  delete career.cupSponsor;
  if (rng() >= CUP_MONEY.sponsor.chance) return [];
  const brands = shuffle(career.invented ? CUP_MONEY.sponsor.inventedBrands : CUP_MONEY.sponsor.brands, rng).slice(0, rng() < CUP_MONEY.sponsor.twoBrands ? 2 : 1);
  const amount = randInt(rng, CUP_MONEY.sponsor.amount[0], CUP_MONEY.sponsor.amount[1]);
  career.cupSponsor = { season, brands, amount };
  return [{ teamId: "", kind: "cupSponsor", params: { brands: brands.join(" & "), season, amount, tv: CUP_MONEY.tv, total: CUP_MONEY.tv + amount } }];
}

/** Sponsor de l'édition d'une saison, ou null. @returns {CupSponsor | null} */
export const cupSponsorOf = (/** @type {any} */ career, /** @type {number} */ season) => (career?.cupSponsor?.season === season ? career.cupSponsor : null);

/** Montant fixe touché par chacune des équipes de l'édition ($K). */
export const cupShare = (/** @type {any} */ career, /** @type {number} */ season) => CUP_MONEY.tv + (cupSponsorOf(career, season)?.amount ?? 0);

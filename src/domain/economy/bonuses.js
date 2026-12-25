// @ts-check
// Anciennes primes de performance, retirées le 08/12/2026 (Gauthier) : la prime par titre des contrats les remplace
// (market/contractBonus.js). Ce fichier efface encore le moral et la fidélité des primes versées dans les anciennes sauvegardes.
import { state } from "../../app/state.js";

/** Nouvelle saison : les primes oubliées expirent après une saison, la fidélité et le moral passés s'effacent. */
export function expireBonuses(/** @type {number} */ season) {
  for (const b of /** @type {any[]} */ (state.career?.bonuses ?? [])) if (b.status === "pending" && b.season < season - 1) b.status = "expired";
  for (const p of /** @type {any[]} */ (Object.values(state.players))) if (p.loyalty && p.loyalty.until < season) delete p.loyalty;
  for (const club of /** @type {any[]} */ (Object.values(state.career?.clubs ?? {}))) {
    if (club.moraleBoosts) club.moraleBoosts = club.moraleBoosts.filter((/** @type {any} */ b) => b.season >= season);
  }
}

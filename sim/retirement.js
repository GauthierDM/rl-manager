// @ts-check
// Probabilité de retraite (docs/design.md, section 1).
import { ovrOf, regionLevel } from "../data/players.js";
import { RETIREMENT } from "../data/playerRules.js";

/**
 * @param {import("../data/players.js").Player} p
 * @param {{ note: number | null, worldsPlace: number | null, ovrDrop: number }} ctx
 */
export function retirementChance(p, ctx) {
  let chance = RETIREMENT.byAge.find((r) => p.age <= r.maxAge)?.chance ?? RETIREMENT.max;
  if (ctx.ovrDrop >= RETIREMENT.ovrDropThreshold) chance += RETIREMENT.ovrDropPenalty;
  if (ovrOf(p) < regionLevel(p.region) - RETIREMENT.lowOvrGap) chance += RETIREMENT.lowOvrPenalty;
  const goodResults = (ctx.worldsPlace != null && ctx.worldsPlace <= 4) || (ctx.note ?? 0) >= RETIREMENT.goodNote;
  if (goodResults && p.age <= RETIREMENT.goodResultMaxAge) chance *= RETIREMENT.goodResultFactor;
  return Math.min(RETIREMENT.max, Math.max(RETIREMENT.min, chance));
}

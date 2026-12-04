// @ts-check
// Prétentions salariales d'un joueur formé dans l'académie de son club (Gauthier 04/12/2026) : elles s'alignent sur
// les finances du club et dépendent de sa mentalité (réglages HOMEGROWN_PAY dans rules/economy.js).
// Avant : un jeune de SSA de haut niveau promu chez lui demandait 130 K par saison, quand le même niveau en touche
// 400 à 500 ailleurs ; désormais l'ambitieux financier exige le prix du marché, le fidèle accepte moins.
import { HOMEGROWN_PAY } from "../rules/economy.js";
import { ovrOf, salaryFor, proSalaryFor, isOrg } from "../players/players.js";
import { homegrownTraitOf } from "../players/personality.js";
import { clubRevenue } from "../clubs/clubs.js";

/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {import("../market/offseason.js").Team} Team */

/** Facteur des finances du club sur le prix du marché (interpolation linéaire sur HOMEGROWN_PAY.wealthCurve). */
export function wealthFactor(/** @type {number} */ revenue) {
  const curve = HOMEGROWN_PAY.wealthCurve;
  if (revenue <= curve[0].revenue) return curve[0].factor;
  for (let i = 1; i < curve.length; i++) {
    const a = curve[i - 1];
    const b = curve[i];
    if (revenue <= b.revenue) return a.factor + ((b.factor - a.factor) * (revenue - a.revenue)) / (b.revenue - a.revenue);
  }
  return curve[curve.length - 1].factor;
}

/**
 * Le joueur est-il formé dans l'académie de ce club ? Passé par une académie (academyJoin) et pas formé ailleurs :
 * un jeune pro venu d'un autre club garde ce club comme club formateur.
 */
export function isHomegrownAt(/** @type {Player} */ p, /** @type {Team | null | undefined} */ team) {
  const home = /** @type {any} */ (p).homeClubId;
  return Boolean(team && /** @type {any} */ (p).academyJoin && (!home || home === team.id));
}

/**
 * Base de salaire d'un joueur formé au club, sans facteur de négociation : prix du marché × finances du club,
 * au moins le barème de sa région ou de celle du club. L'ambitieux financier ne descend jamais sous le prix du marché.
 * @param {Player} p
 * @param {Team} team
 */
export function homegrownBaseSalary(p, team) {
  if (!isOrg(team)) return 0;
  const market = salaryFor(ovrOf(p), HOMEGROWN_PAY.marketRegion);
  const aligned = Math.max(proSalaryFor(p, team.region), market * wealthFactor(clubRevenue(team)));
  return Math.round(homegrownTraitOf(p) === "money" ? Math.max(market, aligned) : aligned);
}

/**
 * Prétentions salariales d'un jeune de l'académie pour son premier contrat pro dans son club (promotion) :
 * la base alignée sur les finances, multipliée par le facteur de sa mentalité.
 * @param {Player} p
 * @param {Team} team
 * @returns {{ salary: number, trait: import("../players/personality.js").Trait, market: number }}
 */
export function homegrownDemand(p, team) {
  const trait = homegrownTraitOf(p);
  const market = salaryFor(ovrOf(p), HOMEGROWN_PAY.marketRegion);
  const salary = Math.round(homegrownBaseSalary(p, team) * (HOMEGROWN_PAY.traitFactor[trait] ?? 1));
  return { salary, trait, market };
}

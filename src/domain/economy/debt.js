// @ts-check
// Mode dette (docs/design.md, section 4 « Mode dette ») : règles pures, sans état.
// Un club dans le rouge brade ses joueurs, subit les offres de l'IA et ne peut plus prolonger que ses jeunes.
import { DEBT } from "../rules/economy.js";

/** @typedef {"none" | "debt" | "deep"} DebtLevel */

/** Niveau de dette d'un budget ($K). */
export const debtLevel = (/** @type {number} */ budget) =>
  /** @type {DebtLevel} */ (budget < DEBT.deepBelow ? "deep" : budget < DEBT.below ? "debt" : "none");

/** Niveau de dette d'une équipe (une équipe sans budget connu n'est pas en dette). */
export const teamDebtLevel = (/** @type {Record<string, number> | null | undefined} */ budgets, /** @type {string} */ teamId) =>
  debtLevel(budgets?.[teamId] ?? 0);

/** Vrai si l'équipe est dans le rouge. */
export const isInDebt = (/** @type {Record<string, number> | null | undefined} */ budgets, /** @type {string} */ teamId) =>
  teamDebtLevel(budgets, teamId) !== "none";

/** Facteur appliqué à l'indemnité d'un joueur vendu par un club en dette (1 hors dette). */
export const fireSaleFactor = (/** @type {DebtLevel} */ level) => (level === "none" ? 1 : DEBT.fireSale[level]);

/** Raison pour laquelle le conseil refuse de prolonger ce joueur, ou null. */
export function debtRenewalBlocker(/** @type {DebtLevel} */ level, /** @type {{ age: number, role?: string }} */ p) {
  if (level === "none") return null;
  if (p.role === "coach") return "Your club is in debt: the board will not extend the coach. Let him go.";
  if (p.age > DEBT.youthAge) return `Your club is in debt: the board only extends young players (${DEBT.youthAge} or under). Let him go, or sell to get back in the black.`;
  return null;
}

/** Raison pour laquelle l'utilisateur ne peut pas refuser une offre, ou null. */
export const debtRefusalBlocker = (/** @type {DebtLevel} */ level) =>
  level !== "none" && !DEBT.canRefuse ? "Your club is in debt: the board forces you to sell. You cannot refuse offers until the budget is back above zero." : null;

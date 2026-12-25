// @ts-check
// Montages d'offre (docs/design.md, section 18) : échange de joueur, paiement en deux fois, prime sur résultat, pourcentage
// à la revente, clause de départ, agents, projection du budget. Dettes et primes promises : career.dues.
import { DEALS, AGENTS } from "../rules/dealRules.js";
import { transferFee } from "./marketShared.js";

/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {{ split?: boolean, sellOn?: boolean, bonus?: number, swapId?: string | null }} Deal montage d'une offre d'achat */
/** @typedef {{ toTeamId: string, amount: number, season: number, kind: "split" | "bonus", name: string }} Due somme à verser en fin de saison ; bonus : seulement si le club a joué les Worlds */
/** @typedef {Player & { sellOn?: { teamId: string, share: number } }} SoldPlayer */

/** Agent du joueur : son caractère, toujours le même. */
export function agentOf(/** @type {{ id: string }} */ p) {
  let h = 5381;
  for (const c of `${p.id}:agent`) h = (Math.imul(h, 33) ^ c.charCodeAt(0)) >>> 0;
  return Object.keys(AGENTS)[h % 4];
}
export const agentDemand = (/** @type {{ id: string }} */ p) => AGENTS[agentOf(p)].demand;

/** Valeur du joueur donné en échange, aux yeux du vendeur. */
export const swapValue = (/** @type {Player | undefined} */ p) => (p ? Math.round(transferFee(p) * DEALS.swapValue) : 0);

/** Prix demandé avec ce montage : plus haut si payé en deux fois, plus bas avec un pourcentage à la revente. */
export const askingWith = (/** @type {number} */ fee, /** @type {Deal | null | undefined} */ deal) =>
  Math.round(fee * (deal?.split ? DEALS.split.markup : 1) * (deal?.sellOn ? 1 - DEALS.sellOn.discount : 1));

/** Ce que l'offre vaut pour le vendeur : argent, joueur échangé, prime (comptée en partie). */
export const offerValue = (/** @type {number} */ fee, /** @type {Deal | null | undefined} */ deal, /** @type {Player | undefined} */ swap) =>
  fee + swapValue(swap) + Math.round((deal?.bonus ?? 0) * DEALS.bonusTrust);

/** Argent à sortir tout de suite. */
export const upfront = (/** @type {number} */ total, /** @type {Deal | null | undefined} */ deal) => (deal?.split ? Math.round(total * DEALS.split.now) : total);

/** Note les sommes à verser en fin de saison. */
export function recordDues(/** @type {any} */ career, /** @type {string} */ toTeamId, /** @type {string} */ name, /** @type {number} */ total, /** @type {Deal | null | undefined} */ deal) {
  const dues = (career.dues ??= []);
  if (deal?.split) dues.push({ toTeamId, name, season: career.season, kind: "split", amount: total - upfront(total, deal) });
  if (deal?.bonus) dues.push({ toTeamId, name, season: career.season, kind: "bonus", amount: deal.bonus });
}

/**
 * Fin de saison : secondes moitiés versées, primes versées si le club a joué les Worlds.
 * @returns {number} total payé
 */
export function settleDues(/** @type {any} */ career, /** @type {boolean} */ playedWorlds) {
  let paid = 0;
  for (const due of /** @type {Due[]} */ (career.dues ?? [])) {
    if (due.kind === "bonus" && !playedWorlds) continue;
    career.budgets[career.userTeamId] -= due.amount;
    career.budgets[due.toTeamId] = (career.budgets[due.toTeamId] ?? 0) + due.amount;
    paid += due.amount;
  }
  career.dues = [];
  return paid;
}

/** Revente : l'ancien club touche sa part de l'indemnité. À appeler à chaque transfert payant. */
export function paySellOn(/** @type {Player} */ p, /** @type {number} */ fee, /** @type {string} */ sellerId, /** @type {Record<string, number>} */ budgets) {
  const clause = /** @type {SoldPlayer} */ (p).sellOn;
  delete /** @type {SoldPlayer} */ (p).sellOn;
  if (!clause || clause.teamId === sellerId || !(clause.teamId in budgets) || fee <= 0) return 0;
  const part = Math.round(fee * clause.share);
  budgets[sellerId] = (budgets[sellerId] ?? 0) - part;
  budgets[clause.teamId] += part;
  return part;
}

/** Montant de la clause de départ d'un joueur ($K). */
export const clauseAmount = (/** @type {Player} */ p) => Math.round(transferFee(p) * DEALS.clause.factor);

/**
 * Budget prévu à la fin de la saison : trésorerie, revenus connus, salaires, puis ce que coûte la recrue.
 * @param {{ budget: number, revenue: number, payroll: number, academy: number, office: number, dues: number }} now
 * @param {{ upfront?: number, later?: number, salary?: number }} [hire]
 */
export const projectBudget = (now, hire = {}) =>
  Math.round(now.budget + now.revenue + now.office - now.payroll - now.academy - now.dues - (hire.upfront ?? 0) - (hire.later ?? 0) - (hire.salary ?? 0));

/** Sommes promises pour la fin de saison (primes comprises). */
export const duesTotal = (/** @type {any} */ career) => (career?.dues ?? []).reduce((/** @type {number} */ s, /** @type {Due} */ d) => s + d.amount, 0);


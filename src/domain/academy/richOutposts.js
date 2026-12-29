// @ts-check
// Antenne obligatoire des clubs trop riches (Gauthier, 29/12/2026) : une org IA qui finit la saison au-dessus de RICH_OUTPOST.above ouvre
// une antenne dans une région à développer pendant RICH_OUTPOST.seasons saisons. Une part de l'argent va aux petits clubs de cette région.
// Seul l'argent est simulé : ces antennes n'ont ni jeunes ni coach. L'utilisateur, lui, choisit d'en ouvrir une vraie (outpost.js).
import { RICH_OUTPOST } from "../rules/economy.js";
import { isOrg } from "../players/players.js";

/** @typedef {import("../market/offseason.js").Team} Team */
/** @typedef {{ region: string, seasonsLeft: number }} RichOutpost career.richOutposts, par id de club */
/** @typedef {{ teamId: string, region: string, helped: number, share: number }} RichOpening helped : clubs aidés ; share : $K reçus par chacun */

/** Donne la part locale d'une dépense aux clubs modestes de la région. @returns {{ helped: string[], share: number }} */
function helpRegion(/** @type {Team[]} */ orgs, /** @type {Record<string, number>} */ budgets, /** @type {string} */ region, /** @type {number} */ spent) {
  const helped = orgs.filter((t) => t.region === region && (budgets[t.id] ?? 0) < RICH_OUTPOST.helpBelow).map((t) => t.id);
  const share = helped.length ? Math.round((spent * RICH_OUTPOST.localShare) / helped.length) : 0;
  for (const id of helped) budgets[id] = (budgets[id] ?? 0) + share;
  return { helped, share };
}

/**
 * Fin de saison : entretien des antennes ouvertes, puis ouvertures. À appeler une fois les gains versés et l'excédent réinvesti.
 * @param {{ teams: Team[], budgets: Record<string, number>, outposts: Record<string, RichOutpost>, weakRegions: string[], userTeamId: string }} world
 *   budgets et outposts sont modifiés
 * @param {import("../../shared/random.js").Rng} [rng]
 * @returns {{ openings: RichOpening[], userHelp: number }} userHelp : $K reçus par le club de l'utilisateur
 */
export function runRichOutposts({ teams, budgets, outposts, weakRegions, userTeamId }, rng = Math.random) {
  const orgs = teams.filter(isOrg);
  const payers = orgs.filter((t) => t.id !== userTeamId);
  /** @type {RichOpening[]} */ const openings = [];
  let userHelp = 0;
  const pay = (/** @type {string} */ teamId, /** @type {string} */ region, /** @type {number} */ cost) => {
    budgets[teamId] -= cost;
    const help = helpRegion(orgs, budgets, region, cost);
    if (help.helped.includes(userTeamId)) userHelp += help.share;
    return help;
  };

  // Club retiré, repris par l'utilisateur ou sans argent : son antenne ferme.
  const richest = payers.filter((t) => (budgets[t.id] ?? 0) > RICH_OUTPOST.above && !outposts[t.id]);
  for (const [teamId, outpost] of Object.entries(outposts)) {
    const canPay = payers.some((t) => t.id === teamId) && (budgets[teamId] ?? 0) >= RICH_OUTPOST.upkeep;
    if (canPay) pay(teamId, outpost.region, RICH_OUTPOST.upkeep);
    if (!canPay || --outpost.seasonsLeft <= 0) delete outposts[teamId];
  }
  for (const team of richest) {
    const regions = weakRegions.filter((r) => r !== team.region);
    if (!regions.length) continue;
    const region = regions[Math.floor(rng() * regions.length)];
    const { helped, share } = pay(team.id, region, RICH_OUTPOST.foundingCost);
    outposts[team.id] = { region, seasonsLeft: RICH_OUTPOST.seasons };
    openings.push({ teamId: team.id, region, helped: helped.length, share });
  }
  return { openings, userHelp };
}

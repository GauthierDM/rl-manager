// @ts-check
// Antenne obligatoire des clubs trop riches (Gauthier, 29/12/2026) : une org IA qui finit la saison au-dessus de RICH_OUTPOST.above ouvre
// une antenne dans une région à développer pendant RICH_OUTPOST.seasons saisons. Une part de l'argent va aux petits clubs de cette région.
// Elle a un coach et 3 jeunes de cette région, juste de quoi jouer le circuit des académies (Gauthier, 29/12/2026). Son entretien paie tout.
// Un jeune prêt, trop âgé, ou dont l'antenne ferme devient libre : les clubs de sa région peuvent le signer. L'utilisateur n'est jamais obligé (outpost.js).
import { RICH_OUTPOST } from "../rules/economy.js";
import { isOrg } from "../players/players.js";
import { ACADEMY_STARTERS } from "./academyCircuit.js";
import { addAlumnus, asFreeProspect, dissolveAcademy, isGraduate, releaseGraduate, trainAcademy } from "./academyShared.js";
import { aiSignProspect, signableProspects, staffAcademy } from "./aiAcademies.js";

/** @typedef {import("../market/offseason.js").Team} Team */
/** @typedef {import("../market/offseason.js").World} World */
/** @typedef {import("./academyShared.js").Academy & { region: string, seasonsLeft: number }} RichOutpost career.richOutposts, par id de club */
/** @typedef {{ id: string, p: import("../players/players.js").Player, kind: import("./academyRecords.js").ExitKind }} RichExit id : celui de l'antenne */
/** @typedef {{ teamId: string, region: string, helped: number, share: number }} RichOpening helped : clubs aidés ; share : $K reçus par chacun */

/** Id d'une antenne au circuit et dans les bilans : elle a ses propres points. */
export const richOutpostId = (/** @type {string} */ clubId, /** @type {string} */ region) => `${clubId}+${region}`;

/** Ferme l'antenne d'un club : ses jeunes et son coach deviennent libres. @returns {RichExit[]} */
export function closeRichOutpost(/** @type {World} */ world, /** @type {Record<string, RichOutpost>} */ outposts, /** @type {string} */ clubId) {
  const outpost = outposts[clubId];
  if (!outpost) return [];
  delete outposts[clubId];
  outpost.players ??= []; // antenne ouverte avant qu'elles aient des jeunes
  dissolveAcademy(world, outpost);
  return outpost.players.map((p) => ({ id: richOutpostId(clubId, outpost.region), p, kind: "closed" }));
}

/**
 * Intersaison des antennes : entraînement, départs, puis des jeunes libres de la région jusqu'à 3.
 * @returns {RichExit[]} jeunes partis
 */
export function trainRichOutposts(/** @type {World} */ world, /** @type {Record<string, RichOutpost>} */ outposts, /** @type {number} */ season, rng = Math.random) {
  /** @type {RichExit[]} */ const exits = [];
  for (const [clubId, outpost] of Object.entries(outposts)) {
    outpost.players ??= [];
    const leave = (/** @type {RichExit["p"]} */ p, /** @type {RichExit["kind"]} */ kind) => {
      world.prospects.push(asFreeProspect(p));
      exits.push({ id: richOutpostId(clubId, outpost.region), p, kind });
    };
    for (const p of trainAcademy(outpost, null, season, rng)) leave(p, "aged");
    for (const p of outpost.players.filter(isGraduate)) {
      addAlumnus(outpost, p, season, "released");
      leave(p, "released");
    }
    outpost.players = outpost.players.filter((p) => !isGraduate(p));
    releaseGraduate(world, outpost);
    staffAcademy(world, outpost);
    // Les pépites de ranked restent disputées en fin de fenêtre (pepiteContest.js).
    const free = signableProspects(world.prospects, outpost.region).filter((p) => !p.pepite).sort((a, b) => b.potential - a.potential);
    for (const p of free.slice(0, Math.max(0, ACADEMY_STARTERS - outpost.players.length))) aiSignProspect(world, outpost, p, undefined, season);
  }
  return exits;
}

/** Donne la part locale d'une dépense aux clubs modestes de la région. @returns {{ helped: string[], share: number }} */
function helpRegion(/** @type {Team[]} */ orgs, /** @type {Record<string, number>} */ budgets, /** @type {string} */ region, /** @type {number} */ spent) {
  const helped = orgs.filter((t) => t.region === region && (budgets[t.id] ?? 0) < RICH_OUTPOST.helpBelow).map((t) => t.id);
  const share = helped.length ? Math.round((spent * RICH_OUTPOST.localShare) / helped.length) : 0;
  for (const id of helped) budgets[id] = (budgets[id] ?? 0) + share;
  return { helped, share };
}

/**
 * Fin de saison : entretien des antennes ouvertes, puis ouvertures. À appeler une fois les gains versés et l'excédent réinvesti.
 * Les jeunes arrivent ensuite, à l'intersaison (trainRichOutposts).
 * @param {{ world: World, budgets: Record<string, number>, outposts: Record<string, RichOutpost>, weakRegions: string[], userTeamId: string, season: number }} ctx
 *   world, budgets et outposts sont modifiés
 * @param {import("../../shared/random.js").Rng} [rng]
 * @returns {{ openings: RichOpening[], closed: RichExit[], userHelp: number }} closed : jeunes des antennes fermées ; userHelp : $K reçus par le club de l'utilisateur
 */
export function runRichOutposts({ world, budgets, outposts, weakRegions, userTeamId, season }, rng = Math.random) {
  const orgs = world.teams.filter(isOrg);
  const payers = orgs.filter((t) => t.id !== userTeamId);
  /** @type {RichOpening[]} */ const openings = [];
  /** @type {RichExit[]} */ const closed = [];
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
    if (!canPay || --outpost.seasonsLeft <= 0) closed.push(...closeRichOutpost(world, outposts, teamId));
  }
  for (const team of richest) {
    const regions = weakRegions.filter((r) => r !== team.region);
    if (!regions.length) continue;
    const region = regions[Math.floor(rng() * regions.length)];
    const { helped, share } = pay(team.id, region, RICH_OUTPOST.foundingCost);
    outposts[team.id] = { founded: season, region, seasonsLeft: RICH_OUTPOST.seasons, players: [], coach: null, left: [] };
    openings.push({ teamId: team.id, region, helped: helped.length, share });
  }
  return { openings, closed, userHelp };
}

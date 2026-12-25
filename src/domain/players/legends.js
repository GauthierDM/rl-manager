// @ts-check
// Cartes de titres mondiaux (docs/design.md, section 8) : un joueur de l'utilisateur gagne son 2e ou son 3e titre mondial.
// Les légendes du club sont désignées à part, sur l'ensemble de leur passage : domain/history/clubLegends.js.
import { rewardedIds } from "../clubs/lineup.js";

/** @typedef {{ id: string, name: string, nationality?: string, region?: string, age: number, ovr: number, titles: number, teamId: string, teamName: string,
 *   reasons?: import("../history/clubLegends.js").Reason[] }} Legend reasons : il devient aussi légende du club ; titles : 0 sans titre fêté */

/** Paliers fêtés : une fois chacun, puisqu'un joueur gagne au plus un titre mondial par saison. */
const LEGEND_TITLES = [2, 3];

/**
 * Joueurs du club champion du monde qui atteignent un palier. À appeler une fois le titre crédité, avant les retraites.
 * @param {any} team équipe championne
 * @param {Record<string, any>} players
 * @param {{ worldTitles: (p: any) => number, ovr: (p: any) => number }} read titres mondiaux (réels et de carrière) et OVR d'un joueur
 * @returns {Legend[]}
 */
export function newLegends(team, players, { worldTitles, ovr }) {
  return rewardedIds(team, players)
    .map((id) => players[id])
    .filter((p) => p && p.role !== "coach" && LEGEND_TITLES.includes(worldTitles(p)))
    .map((p) => ({
      id: p.id, name: p.name, nationality: p.nationality, region: p.region, age: p.age, ovr: Math.round(ovr(p)),
      titles: worldTitles(p), teamId: team.id, teamName: team.name,
    }));
}

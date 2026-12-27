// @ts-check
// Usure des dynasties et réserves des clubs (docs/design.md, section 4 « Équilibre à long terme » ; réglages DYNASTY et
// RESERVES dans domain/rules/economy.js) : un club qui gagne les Worlds paie ses champions plus cher, et un club qui les
// gagne plusieurs fois voit partir ceux qui veulent un nouveau défi. Un club trop riche remet l'excédent en jeu.
import { DYNASTY, RESERVES } from "../rules/economy.js";
import { isOrg } from "../players/players.js";
import { lineupIds } from "./lineup.js";
import { traitOf, isHomeClub } from "../players/personality.js";

/** @typedef {import("../market/offseason.js").World} World */
/** @typedef {import("../market/offseason.js").Team} Team */
/** @typedef {import("../players/players.js").Player & { newChallenge?: boolean }} ChallengePlayer */

/**
 * Titres mondiaux du club sur les DYNASTY.seasons dernières saisons jouées.
 * @param {{ champion?: string }[] | undefined} history
 * @param {string} teamId
 */
export const recentWorldTitles = (history, teamId) =>
  (history ?? []).slice(-DYNASTY.seasons).filter((h) => h.champion === teamId).length;

/** Facteur sur le salaire demandé pour prolonger, selon les titres mondiaux récents du club. */
export const titleSalaryFactor = (/** @type {number} */ titles) => 1 + Math.min(DYNASTY.maxRenewalRaise, titles * DYNASTY.renewalPerTitle);

/** Chance qu'un titulaire champion veuille un nouveau défi (jamais un fidèle dans son club formateur). */
export function newChallengeChance(/** @type {import("../players/players.js").Player} */ p, /** @type {number} */ titles) {
  if (!titles || (traitOf(p) === "loyal" && isHomeClub(p, p.teamId))) return 0;
  return Math.min(DYNASTY.maxChallenge, titles * DYNASTY.challengePerTitle);
}

/**
 * Usure du club champion, à l'intersaison, une fois la saison rangée dans l'historique : les titulaires des clubs IA sont
 * augmentés tout de suite (l'utilisateur négocie à la fin du contrat, titleSalaryFactor), et certains veulent un nouveau
 * défi (p.newChallenge, lu par players/morale.js : ils demandent à partir à l'ouverture de la fenêtre).
 * @param {World} world
 * @param {{ champion?: string }[]} history dernière saison comprise
 * @param {string} userTeamId
 * @param {import("../../shared/random.js").Rng} [rng]
 */
export function wearChampions(world, history, userTeamId, rng = Math.random) {
  const team = world.teams.find((t) => t.id === history.at(-1)?.champion);
  if (!team || !isOrg(team)) return;
  const titles = recentWorldTitles(history, team.id);
  for (const id of lineupIds(team, world.players)) {
    const p = /** @type {ChallengePlayer} */ (world.players[id]);
    if (p.role === "coach") continue;
    if (team.id !== userTeamId) p.contract.salary = Math.round(p.contract.salary * (1 + DYNASTY.raisePerTitle));
    if (rng() < newChallengeChance(p, titles)) p.newChallenge = true;
  }
}

/** Dépense de fin de saison d'un club trop riche (centre d'entraînement, staff, autres équipes de l'org) : 0 sous RESERVES.above. */
export const reinvested = (/** @type {number} */ budget) =>
  Math.round(Math.max(0, budget - RESERVES.above) * RESERVES.share);

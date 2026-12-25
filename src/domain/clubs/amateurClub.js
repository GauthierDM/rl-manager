// @ts-check
// Toutes les équipes jouables (Gauthier 04/12/2026) : en plus des équipes pro et des rosters sans org de teams.json,
// l'utilisateur peut prendre une des 48 équipes amateurs des qualifs ouvertes de chaque région
// (competition/season/amateurs.js). Ces équipes n'existent que comme noms et notes dans les qualifs : en la
// choisissant, elle devient une vraie équipe sans org (id AMATEUR_CLUB_PREFIX…), avec 3 vrais joueurs (mêmes pseudos)
// au niveau des amateurs de sa catégorie (moyenne ou faible), sans coach ni budget. Elle joue alors les qualifs à la place de son
// fantôme (team.fromAmateur), comme les autres rosters sans org : l'utilisateur la professionnalise (CEO) ou la
// remplace par ses joueurs de ranked (My Team). Elle est gardée dans career.adoptedAmateur pour la recharger.
import { state } from "../../app/state.js";
import { amateurTeam, amateurIds, amateurPlayer } from "../competition/season/amateurs.js";
import { reservePseudos } from "../players/pseudos.js";
import { pseudoKey } from "../../lib/pseudoGenerator/index.js";
import { AMATEURS } from "../competition/season/config.js";
import { createAmateurPlayer } from "../players/regens.js";
import { teamRating } from "./lineup.js";
import { randInt } from "../../shared/random.js";

/** @typedef {import("../market/offseason.js").Team} Team */

export const AMATEUR_CLUB_PREFIX = "amc-";

/** Note estimée d'une équipe amateur : milieu de l'écart de sa catégorie sous la plus faible équipe pro de la région. */
function estimatedRating(/** @type {string} */ id, /** @type {string} */ region, /** @type {{ region: string, rating: number }[]} */ teams) {
  const pros = teams.filter((t) => t.region === region && !/** @type {any} */ (t).fromAmateur).map((t) => t.rating);
  const floor = pros.length ? Math.min(...pros) : AMATEURS.defaultFloor;
  const gap = amateurIds(region).indexOf(id) < AMATEURS.semiPro ? AMATEURS.semiProGap : AMATEURS.weakGap;
  return Math.round(floor - (gap.min + gap.max) / 2);
}

/**
 * Équipes amateurs d'une région à proposer au choix d'équipe (sans les joueurs, créés seulement si on la prend).
 * @param {string} region
 * @param {{ region: string, rating: number }[]} [teams] équipes pro de la région (pour la note estimée)
 */
export function amateurChoices(region, teams = state.teams) {
  return amateurIds(region).map((id) => {
    const ghost = /** @type {NonNullable<ReturnType<typeof amateurTeam>>} */ (amateurTeam(id));
    return { id, name: ghost.name, region, org: false, amateur: true, budget: 0, color: null, playerIds: [], coachId: null, rating: estimatedRating(id, region, teams) };
  });
}

/**
 * Prend une équipe amateur des qualifs : vraie équipe sans org ajoutée à state.teams, ses 3 joueurs à state.players.
 * @param {string} amateurId id de l'équipe fantôme (am-eu-07)
 * @param {() => number} [rng]
 * @returns {Team | null} null si l'id n'est pas une équipe amateur
 */
export function adoptAmateurTeam(amateurId, rng = Math.random) {
  const ghost = amateurTeam(amateurId);
  if (!ghost) return null;
  const id = AMATEUR_CLUB_PREFIX + amateurId.slice(3);
  const existing = state.teams.find((t) => t.id === id);
  if (existing) return /** @type {Team} */ (existing);
  const level = estimatedRating(amateurId, ghost.region, state.teams);
  const team = /** @type {Team} */ (/** @type {unknown} */ ({ id, name: ghost.name, region: ghost.region, org: false, budget: 0, color: null, playerIds: [], coachId: null, fromAmateur: amateurId, rating: 0 }));
  const taken = new Set(Object.values(state.players).map((p) => pseudoKey(p.name)));
  for (let k = 1; k <= 3; k++) {
    const p = createAmateurPlayer(rng, `${id}-${k}`, ghost.region, level + randInt(rng, -2, 2));
    // Il garde le pseudo affiché dans les qualifs, sauf s'il est déjà pris par un joueur.
    const shown = amateurPlayer(ghost.playerIds[k - 1])?.name;
    if (shown && !taken.has(pseudoKey(shown))) {
      p.name = shown;
      reservePseudos([shown]);
    }
    taken.add(pseudoKey(p.name));
    p.teamId = id;
    p.teamName = team.name;
    p.contract = { teamId: id, salary: 0, seasonsLeft: 1 };
    state.players[p.id] = p;
    team.playerIds.push(p.id);
  }
  team.rating = teamRating(team, state.players);
  state.teams.push(team);
  return team;
}

/** Ce qu'il faut garder dans la carrière pour recréer l'équipe au chargement (rosters et joueurs sont sauvés à part). */
export const adoptedRecord = (/** @type {any} */ team) => ({ id: team.id, name: team.name, region: team.region, org: false, budget: 0, color: null, fromAmateur: team.fromAmateur });

/** Au chargement d'une carrière : remet l'équipe amateur reprise dans state.teams (teams.json ne la connaît pas). */
export function restoreAdoptedAmateur(/** @type {any} */ career) {
  const rec = career?.adoptedAmateur;
  if (!rec || state.teams.some((t) => t.id === rec.id)) return;
  state.teams.push(/** @type {any} */ ({ ...rec, playerIds: [], coachId: null, rating: 0 }));
}

/** Annule la reprise (création de carrière refusée) : l'équipe et ses joueurs disparaissent. */
export function dropAdoptedAmateur(/** @type {Team | null} */ team) {
  if (!team) return;
  for (const id of team.playerIds) delete state.players[id];
  state.teams = state.teams.filter((t) => t.id !== team.id);
}

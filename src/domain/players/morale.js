// @ts-check
// Moral des joueurs, demandes de départ et liste des transferts (cahier des charges du 29/11/2026, section 4 ;
// réglages MORALE et TRANSFER_LIST dans data/economy.js, règles dans docs/design.md, sections 6 et 7).
// Champs posés sur le joueur (lus par l'interface, ex. la fiche joueur) :
//   p.morale         0 à 100 (absent = 50) ;
//   p.wantsOut       true : il demande à partir ;
//   p.newChallenge   true : champion plusieurs fois avec ce club, il veut un nouveau défi (clubs/dynasty.js) ;
//   p.exitDecision   réponse de l'utilisateur à sa demande : "accepted" (listé) ou "refused" ;
//   p.transferListed true : son club accepte de le vendre (prix réduit, plus d'offres).
import { MORALE, TRANSFER_LIST, RECRUITING_STYLES } from "../rules/economy.js";
import { ovrOf, salaryFor, isOrg } from "./players.js";
import { lineupIds, teamRating } from "../clubs/lineup.js";
import { styleKeyOf, weakLinks } from "../market/recruiting.js";
import { traitOf, isHomeClub } from "./personality.js";

/** @typedef {import("./players.js").Player} Player */
/** @typedef {import("../market/offseason.js").World} World */
/** @typedef {import("../market/offseason.js").Team} Team */
/**
 * @typedef {Player & { morale?: number, wantsOut?: boolean, newChallenge?: boolean, exitDecision?: "accepted" | "refused", transferListed?: boolean }} MoodPlayer
 */

const mood = (/** @type {Player} */ p) => /** @type {MoodPlayer} */ (p);
const clamp = (/** @type {number} */ x) => Math.max(0, Math.min(100, Math.round(x)));

/** Moral d'un joueur (50 s'il n'a jamais été calculé). */
export const moraleOf = (/** @type {Player} */ p) => mood(p).morale ?? 50;

/** Le joueur est-il sur la liste des transferts ? */
export const isListed = (/** @type {Player | null | undefined} */ p) => Boolean(p && mood(p).transferListed);

/**
 * Vrai si l'utilisateur négocie le contrat de ce joueur (prolongation encore sans réponse dans la fenêtre) :
 * on ne peut pas le mettre sur la liste des transferts pendant ce temps (Gauthier 03/12/2026).
 * @param {{ renewals?: { playerId: string, status: string }[] } | null | undefined} market
 * @param {string} playerId
 */
export const inContractTalks = (market, playerId) => Boolean(market?.renewals?.some((r) => r.playerId === playerId && r.status === "pending"));

/**
 * Vétéran d'un projet jeune (rebuild autour d'un vétéran) : le plus âgé des titulaires, s'il a l'âge de vétéran.
 * Il est fidèle : il ne demande jamais à partir.
 * @param {World} world
 * @param {Team} team
 * @param {Player} p
 */
export function isRebuildVeteran(world, team, p) {
  if (styleKeyOf(team) !== "youthProject") return false;
  const { veteranAge } = RECRUITING_STYLES.youthProject;
  const oldest = lineupIds(team, world.players).map((id) => world.players[id]).filter((x) => x && x.role !== "coach")
    .sort((a, b) => b.age - a.age)[0];
  return oldest?.id === p.id && p.age >= veteranAge;
}

/**
 * Moral visé par un joueur dans son équipe actuelle.
 * @param {World} world
 * @param {Team} team
 * @param {Player} p
 * @param {{ starters: Set<string>, rating: number, goal: boolean | undefined }} ctx goal : objectif de la saison passée
 */
function targetMorale(world, team, p, { starters, rating, goal }) {
  const M = MORALE;
  const trait = traitOf(p);
  let target = M.base;
  if (!starters.has(p.id)) target += M.bench;
  if (ovrOf(p) - rating >= M.tooGood.gap) target += M.tooGood.malus;
  if (goal === false) target += M.goalFailed * (trait === "trophies" ? 1.5 : 1);
  if (goal === true) target += M.goalMet;
  if (isOrg(team) && p.contract.salary < M.underpaid.below * salaryFor(ovrOf(p), team.region)) {
    target += M.underpaid.malus * (trait === "money" ? 1.5 : 1);
  }
  if (trait === "loyal") target += M.loyal;
  if (isHomeClub(p, team.id)) target += M.homeClub;
  return target;
}

/**
 * Recalcule le moral et les demandes de départ de tous les joueurs sous contrat (à l'ouverture de chaque fenêtre).
 * Le moral fait la moitié du chemin vers sa cible. Renvoie les joueurs de l'utilisateur qui viennent de demander à partir.
 * @param {World} world
 * @param {{ goalMet?: Record<string, boolean>, userTeamId?: string | null }} ctx
 * @returns {string[]}
 */
export function updateMorale(world, { goalMet = {}, userTeamId = null } = {}) {
  /** @type {string[]} */
  const newRequests = [];
  for (const team of world.teams) {
    const starters = new Set(lineupIds(team, world.players));
    const rating = teamRating(team, world.players);
    for (const id of team.playerIds) {
      const p = mood(world.players[id]);
      if (!p || p.role === "coach") continue;
      const veteran = isRebuildVeteran(world, team, p);
      const target = targetMorale(world, team, p, { starters, rating, goal: goalMet[team.id] });
      p.morale = clamp((moraleOf(p) + target) / 2);
      if (veteran) p.morale = Math.max(p.morale, MORALE.veteranFloor);
      const wanted = p.wantsOut === true;
      p.wantsOut = !veteran && p.contract.seasonsLeft > 0 && (p.newChallenge === true || p.morale < MORALE.wantsOutBelow);
      if (!p.wantsOut) delete p.exitDecision;
      if (p.wantsOut && !wanted && team.id === userTeamId) newRequests.push(p.id);
    }
  }
  return newRequests;
}

/**
 * Liste des transferts des équipes IA, revue à chaque fenêtre : joueurs qui veulent partir, remplaçants (hors coach)
 * et titulaires qui décrochent. Les joueurs de l'utilisateur ne sont jamais touchés (il gère sa liste).
 * @param {World} world
 * @param {{ userTeamId?: string | null, stats?: Record<string, { games: number, score: number }> }} ctx
 */
export function listAiPlayers(world, { userTeamId = null, stats = {} } = {}) {
  for (const team of world.teams) {
    if (team.id === userTeamId) continue;
    const starters = new Set(lineupIds(team, world.players));
    const weak = new Set(weakLinks(team, world.players, stats).map((p) => p.id));
    for (const id of team.playerIds) {
      const p = mood(world.players[id]);
      if (!p || p.role === "coach") continue;
      p.transferListed = Boolean(p.wantsOut) || !starters.has(id) || weak.has(id);
    }
  }
}

/** Le joueur quitte son club : plus de liste, plus de demande, moral remis à neutre. */
export function clearMood(/** @type {Player} */ p) {
  const m = mood(p);
  delete m.transferListed;
  delete m.wantsOut;
  delete m.newChallenge;
  delete m.exitDecision;
  delete /** @type {any} */ (m).loanListed; // liste des prêts (sim/transfers.js) : valait pour son ancien club
  m.morale = 50;
}

/** Facteur de prix d'un joueur listé (indemnité), 1 sinon. */
export const listedPriceFactor = (/** @type {Player} */ p) => (isListed(p) ? TRANSFER_LIST.priceFactor : 1);

/**
 * Malus de note d'équipe des joueurs dont l'utilisateur a refusé le départ (ils traînent des pieds).
 * @param {{ playerIds: string[] }} team
 * @param {Record<string, Player>} players
 */
export function unhappyMalus(team, players) {
  return team.playerIds.filter((id) => {
    const p = mood(players[id]);
    return p?.wantsOut && p.exitDecision === "refused";
  }).length * MORALE.refusedMalus;
}

/**
 * Réponse de l'utilisateur à une demande de départ : accepter le met sur la liste des transferts,
 * refuser le garde (malus de note, il ne prolongera pas).
 * @param {World} world
 * @param {string} userTeamId
 * @param {string} playerId
 * @param {boolean} accept
 * @returns {{ error: string } | null}
 */
export function answerExitRequest(world, userTeamId, playerId, accept) {
  const team = world.teams.find((t) => t.id === userTeamId);
  const p = mood(world.players[playerId]);
  if (!team?.playerIds.includes(playerId) || !p?.wantsOut) return { error: "This player has not asked to leave." };
  p.exitDecision = accept ? "accepted" : "refused";
  if (accept) p.transferListed = true;
  return null;
}

/**
 * L'utilisateur place ou retire un de ses joueurs de la liste des transferts.
 * @param {World} world
 * @param {string} userTeamId
 * @param {string} playerId
 * @param {{ renewals?: { playerId: string, status: string }[] } | null} [market] fenêtre ouverte : pas de liste pendant une négociation
 * @returns {{ error: string } | null}
 */
export function toggleTransferList(world, userTeamId, playerId, market = null) {
  const team = world.teams.find((t) => t.id === userTeamId);
  const p = mood(world.players[playerId]);
  if (!team?.playerIds.includes(playerId) || !p || p.role === "coach") return { error: "Only your own players can be listed." };
  if (!p.transferListed && inContractTalks(market, playerId)) return { error: "You are negotiating his contract: extend him or let him go before putting him on the transfer list." };
  p.transferListed = !p.transferListed;
  return null;
}

/** Demandes de départ de l'équipe de l'utilisateur sans réponse. */
export const pendingExitRequests = (/** @type {World} */ world, /** @type {string} */ userTeamId) =>
  (world.teams.find((t) => t.id === userTeamId)?.playerIds ?? [])
    .map((id) => mood(world.players[id]))
    .filter((p) => p?.wantsOut && !p.exitDecision);

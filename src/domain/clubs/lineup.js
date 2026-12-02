// @ts-check
// Composition d'équipe (docs/design.md, section 1 « Effectif, réserve et prêts ») :
// 3 titulaires + 1 remplaçant, les autres joueurs sous contrat sont en réserve.
// Sans rôle choisi, les meilleurs jouent (OVR + stabilité : titulaire en place, recrue payée cher, voir lineupScore) ;
// un rôle choisi (p.contract.role) passe avant :
// "starter" d'abord, puis automatique, puis "bench" (clause Remplaçant), la réserve en dernier.
// S'il manque un titulaire, le remplaçant entre, puis le coach avec son OVR de joueur, puis la réserve.
// Une équipe avec coach peut se contenter de 3 joueurs : le coach est alors le remplaçant.
// Un blessé ne joue que si personne d'autre ne peut le remplacer (sim/injuries.js).
import { ovrOf } from "../players/players.js";
import { ROSTER, LINEUP_STABILITY } from "../rules/playerRules.js";
import { positionModifier } from "../players/positions.js";
import { isInjured, injuryMalus } from "../players/injuries.js";
import { adaptationMalus } from "../players/adaptation.js";

/** @typedef {{ id?: string, region?: string, playerIds: string[], coachId?: string | null }} SquadTeam */
/**
 * Champs de stabilité posés sur le joueur : starterOf = club où il était titulaire au dernier événement,
 * signedFor = club qui l'a acheté et indemnité payée ($K).
 * @typedef {{ starterOf?: string, signedFor?: { teamId: string, fee: number } }} StabilityFields
 */
/** @typedef {{ starters: string[], bench: string[], reserve: string[] }} Squad */

const ROLE_RANK = { starter: 0, bench: 2, reserve: 3 };
const AUTO_RANK = 1;
const RESERVE_RANK = ROLE_RANK.reserve;

/** Rang du rôle choisi : un joueur prêté joue toujours en automatique chez son hôte. */
const roleRank = (/** @type {any} */ p) =>
  p?.loan ? AUTO_RANK : ROLE_RANK[/** @type {keyof typeof ROLE_RANK} */ (p?.contract?.role)] ?? AUTO_RANK;

/**
 * Score de sélection en rôle automatique : OVR + bonus du titulaire en place + bonus d'une recrue payée cher par ce club.
 * Un remplaçant ne prend la place d'un titulaire que s'il le dépasse nettement (LINEUP_STABILITY, data/playerRules.js).
 * @param {import("../players/players.js").Player & StabilityFields} p
 * @param {string | undefined} teamId
 */
export function lineupScore(p, teamId) {
  if (!teamId) return ovrOf(p);
  const incumbent = p.starterOf === teamId ? LINEUP_STABILITY.incumbentBonus : 0;
  const paid = p.signedFor?.teamId === teamId ? Math.min(LINEUP_STABILITY.maxFeeBonus, p.signedFor.fee / LINEUP_STABILITY.feePerPoint) : 0;
  return ovrOf(p) + incumbent + paid;
}

/**
 * Effectif classé : 3 titulaires, 1 remplaçant, le reste en réserve (blessures ignorées : c'est le plan de l'équipe).
 * @param {SquadTeam} team
 * @param {Record<string, import("../players/players.js").Player>} players
 * @returns {Squad}
 */
export function squadOf(team, players) {
  const ranked = team.playerIds
    .filter((id) => players[id])
    .sort((a, b) => roleRank(players[a]) - roleRank(players[b]) || lineupScore(players[b], team.id) - lineupScore(players[a], team.id));
  const active = ranked.filter((id) => roleRank(players[id]) < RESERVE_RANK);
  const starters = active.slice(0, ROSTER.starters);
  const bench = active.slice(ROSTER.starters, ROSTER.size);
  const taken = new Set([...starters, ...bench]);
  return { starters, bench, reserve: ranked.filter((id) => !taken.has(id)) };
}

/**
 * Les 3 joueurs qui jouent le prochain match.
 * @param {SquadTeam} team
 * @param {Record<string, import("../players/players.js").Player>} players
 * @returns {string[]}
 */
export function lineupIds(team, players) {
  const { starters, bench, reserve } = squadOf(team, players);
  const healthy = (/** @type {string} */ id) => !isInjured(players[id]);
  const lineup = [...starters, ...bench].filter(healthy).slice(0, ROSTER.starters);
  if (lineup.length < ROSTER.starters && team.coachId && players[team.coachId]) lineup.push(team.coachId);
  for (const id of reserve) if (lineup.length < ROSTER.starters && healthy(id)) lineup.push(id);
  // Dernier recours : les blessés jouent diminués plutôt que de laisser une place vide.
  for (const id of [...starters, ...bench, ...reserve]) if (lineup.length < ROSTER.starters && !lineup.includes(id)) lineup.push(id);
  return lineup;
}

/**
 * Membres récompensés (titres et cash prizes) : titulaires et remplaçant de l'effectif, plus le coach.
 * Ni la réserve ni un joueur prêté (il appartient à un autre club) n'en font partie.
 * @param {SquadTeam} team
 * @param {Record<string, import("../players/players.js").Player>} players
 * @returns {string[]}
 */
export function rewardedIds(team, players) {
  const { starters, bench } = squadOf(team, players);
  const own = [...starters, ...bench].filter((id) => !(/** @type {any} */ (players[id])?.loan));
  return team.coachId && players[team.coachId] ? [...own, team.coachId] : own;
}

/**
 * Retient les titulaires de chaque équipe (p.starterOf), à appeler avant chaque événement joué :
 * au prochain choix, ils gardent leur place sauf si un autre les dépasse nettement.
 * @param {Array<SquadTeam & { id: string }>} teams
 * @param {Record<string, import("../players/players.js").Player & StabilityFields>} players
 */
export function rememberStarters(teams, players) {
  for (const team of teams) {
    const starters = new Set(squadOf(team, players).starters);
    for (const id of team.playerIds) {
      const p = players[id];
      if (!p) continue;
      if (starters.has(id)) p.starterOf = team.id;
      else if (p.starterOf === team.id) delete p.starterOf;
    }
  }
}

/**
 * Note l'indemnité payée par le club acheteur (bonus de stabilité de lineupScore). Sans indemnité, rien n'est retenu.
 * @param {import("../players/players.js").Player & StabilityFields} p
 * @param {string} teamId
 * @param {number} fee
 */
export function recordSigningFee(p, teamId, fee) {
  delete p.starterOf;
  if (fee > 0) p.signedFor = { teamId, fee };
  else delete p.signedFor;
}

/** Nombre de joueurs visé : le coach compte comme remplaçant. */
export const rosterTarget = (/** @type {{ coachId?: string | null }} */ team) => (team.coachId ? ROSTER.starters : ROSTER.size);

/**
 * Note d'équipe = moyenne des OVR des titulaires (moins blessures et adaptation à la région, sim/adaptation.js),
 * moins le malus de postes (sim/positions.js).
 */
export function teamRating(/** @type {Parameters<typeof lineupIds>[0]} */ team, /** @type {Parameters<typeof lineupIds>[1]} */ players) {
  const ids = lineupIds(team, players);
  const avg = ids.reduce((s, id) => s + ovrOf(players[id]) - injuryMalus(players[id]) - adaptationMalus(players[id], team.region), 0) / Math.max(1, ids.length);
  return avg + positionModifier(ids.map((id) => players[id]));
}

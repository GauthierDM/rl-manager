// @ts-check
// Briques communes du mercato : valeur et indemnité d'un joueur, équipe par id, recrues proposées, titulaire ou non.
// Partie de domain/market/transfers.js (façade qui réexporte tout le mercato).
import { isRankedTeam, isRankedPlayer, amateurContract } from "../clubs/myTeam.js";
import { ovrOf, newContract, regionLevel, isOrg } from "../players/players.js";
import { PRO_MIN_AGE, PROSPECT_READY_GAP, ROSTER } from "../rules/playerRules.js";
import { TRANSFER_FEE_CURVE, TRANSFER_FEE_CAP, TRANSFER_TALENT, TRANSFER_YOUTH_AGE, SIGNING_CHOICES } from "../rules/economy.js";
import { rosterTarget, squadOf } from "../clubs/lineup.js";
import { createReplacement, isContestedPepite, waitsForWave } from "../players/regens.js";

/** @typedef {import("./transfers.js").Market} Market */
/** @typedef {import("./transfers.js").Player} Player */
/** @typedef {import("./transfers.js").Rng} Rng */
/** @typedef {import("./transfers.js").Team} Team */
/** @typedef {import("./transfers.js").World} World */
/** Valeur marchande d'un joueur. */
export const playerValue = (/** @type {Player} */ p) =>
  ovrOf(p) + Math.max(0, p.potential - ovrOf(p)) * (p.age <= TRANSFER_YOUTH_AGE ? 0.5 : p.age <= TRANSFER_TALENT.maxAge ? TRANSFER_TALENT.share : 0);

/** Indemnité de base selon la valeur : elle monte point par point, et très vite pour les cracks. */
export function transferFee(/** @type {Player} */ p) {
  const v = playerValue(p), C = TRANSFER_FEE_CURVE;
  const i = C.findIndex(([value]) => v < value);
  if (i === 0) return C[0][1];
  if (i < 0) return TRANSFER_FEE_CAP;
  const [[v0, f0], [v1, f1]] = [C[i - 1], C[i]];
  return Math.round(f0 + ((f1 - f0) * (v - v0)) / (v1 - v0));
}

/** Salaire restant du contrat, payé par l'acheteur. */
export const salaryLeft = (/** @type {Player} */ p) => p.contract.salary * Math.max(0, p.contract.seasonsLeft);

/** Le joueur n'est plus disponible (libéré, prêté, vendu) : ses offres, demandes de prêt et renouvellement en attente tombent. */
export function closePlayerTalks(/** @type {Market} */ market, /** @type {string} */ playerId) {
  for (const o of [...market.offers, ...(market.loanOffers ?? [])]) if (o.playerId === playerId && o.status === "pending") o.status = "refused";
  for (const r of market.renewals ?? []) if (r.playerId === playerId && r.status === "pending") r.status = "left";
}

export const teamOf = (/** @type {World} */ world, /** @type {string} */ id) => {
  const team = world.teams.find((t) => t.id === id);
  if (!team) throw new Error(`Unknown team ${id}`);
  return team;
};

/**
 * Une recrue proposée n'est plus libre : signée entre-temps par un autre club ou une académie (le vendeur d'un transfert
 * complète aussitôt son effectif). Une recrue générée n'existe nulle part avant sa signature.
 */
export const isTaken = (/** @type {World} */ world, /** @type {Market} */ market, /** @type {string} */ id) =>
  Boolean(world.players[id]) || (!id.startsWith(`rec-${market.season}-${market.window}-`) && !world.prospects.some((p) => p.id === id));

/**
 * Recrues proposées à l'utilisateur pour compléter son roster (3 titulaires : ni coach ni remplaçant obligatoire,
 * Gauthier 04/12/2026) : les meilleurs prospects prêts de sa région, complétés par des joueurs semi-pros générés.
 * Équipe amateur (pas encore pro) : ils viennent sans contrat (amateurContract).
 * @param {World} world
 * @param {Market} market
 * @param {Rng} rng
 */
export function refreshCandidates(world, market, rng) {
  const team = teamOf(world, market.userTeamId);
  if (team.playerIds.length >= ROSTER.starters) {
    market.candidates = [];
    return;
  }
  if (market.candidates.length && !market.candidates.some((c) => isTaken(world, market, c.id))) return;
  const ready = world.prospects
    .filter((p) => p.region === team.region && p.age >= PRO_MIN_AGE && ovrOf(p) >= regionLevel(team.region) - PROSPECT_READY_GAP)
    .filter((p) => !waitsForWave(p)) // génération dorée : à chercher et à convaincre au mercato
    // Équipe My Team en ranked : pas d'ancien pro (domain/clubs/myTeam.js).
    .filter((p) => !isRankedTeam(team.id) || isRankedPlayer(p))
    // Pépite de ranked : seulement pour une équipe amateur (les académies et les amateurs se la disputent).
    .filter((p) => isRankedTeam(team.id) || !isContestedPepite(p))
    .sort((a, b) => ovrOf(b) - ovrOf(a))
    .slice(0, SIGNING_CHOICES);
  const generated = Array.from({ length: SIGNING_CHOICES - ready.length }, () =>
    createReplacement(rng, `rec-${market.season}-${market.window}-${++market.seq}`, team.region)
  );
  const contractFor = (/** @type {Player} */ p) => (isRankedTeam(team.id) ? amateurContract(team.id) : newContract(rng, p, team.id, isOrg(team)));
  market.candidates = [...ready, ...generated].map((p) => ({ ...p, stats: { ...p.stats }, contract: contractFor(p) }));
}

/** Note le club que le joueur vient de quitter libre (fin de contrat ou libération). */
export const markLeftClub = (/** @type {Player} */ p, /** @type {string} */ teamId, /** @type {number} */ season) =>
  /** @type {Player & { leftClub?: { teamId: string, season: number } }} */ ({ ...p, leftClub: { teamId, season } });

/** Vient-il de quitter ce club libre, cette saison ou la précédente ? */
export function justLeft(/** @type {Player} */ p, /** @type {string} */ teamId, /** @type {number} */ season) {
  const left = /** @type {ReturnType<typeof markLeftClub>} */ (p).leftClub;
  return left?.teamId === teamId && season - left.season <= 1;
}

export const isCoach = (/** @type {Player} */ p) => p.role === "coach";

/**
 * Vrai si le joueur serait titulaire dans l'équipe : meilleur OVR que le 3e titulaire actuel (lui exclu),
 * ou moins de 3 titulaires. Un tel joueur refuse la clause Remplaçant.
 */
export function wouldStart(/** @type {World} */ world, /** @type {Team} */ team, /** @type {Player} */ p) {
  const others = { ...team, playerIds: team.playerIds.filter((id) => id !== p.id) };
  const starters = squadOf(others, world.players).starters;
  if (starters.length < ROSTER.starters) return true;
  return ovrOf(p) > Math.min(...starters.map((id) => ovrOf(world.players[id])));
}

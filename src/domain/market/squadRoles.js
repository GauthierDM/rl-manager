// @ts-check
// Clause Remplaçant, rôles dans l'effectif, prêts et liste des prêts (docs/design.md, section 1).
// Partie de domain/market/transfers.js (façade qui réexporte tout le mercato).
import { ovrOf } from "../players/players.js";
import { ROSTER, SQUAD_ROLES } from "../rules/playerRules.js";
import { teamRating, squadOf } from "../clubs/lineup.js";
import { LOANS } from "../rules/economy.js";
import { isOnLoan, loanRefusal, startLoan, weakestStarter } from "./loans.js";
import { closePlayerTalks, isCoach, refreshCandidates, teamOf } from "./marketShared.js";

/** @typedef {import("./transfers.js").LoanOffer} LoanOffer */
/** @typedef {import("./transfers.js").Market} Market */
/** @typedef {import("./transfers.js").Player} Player */
/** @typedef {import("./transfers.js").World} World */
// ---------- Clause Remplaçant, rôles dans l'effectif et prêts (docs/design.md, section 1) ----------

/**
 * Rôle d'un joueur de l'utilisateur dans l'effectif : "starter", "bench", "reserve" ou "" (automatique, selon l'OVR).
 * Au plus 3 titulaires et 1 remplaçant choisis : le rôle déjà pris par un autre repasse en automatique
 * (pour les titulaires, le plus faible d'entre eux). Possible à tout moment, hors fenêtre comprise.
 * @param {World} world
 * @param {string} userTeamId
 * @param {string} playerId
 * @param {string} role
 */
export function setSquadRole(world, userTeamId, playerId, role) {
  const team = teamOf(world, userTeamId);
  const p = world.players[playerId];
  if (!team.playerIds.includes(playerId) || !p) return { error: "This player is not in your team." };
  if (role && !SQUAD_ROLES.includes(role)) return { error: "Unknown role." };
  const others = team.playerIds.filter((id) => id !== playerId).map((id) => world.players[id]);
  const cap = role === "starter" ? ROSTER.starters : role === "bench" ? ROSTER.size - ROSTER.starters : Infinity;
  const same = others.filter((x) => x.contract.role === role).sort((a, b) => ovrOf(a) - ovrOf(b));
  while (same.length >= cap) delete /** @type {Player} */ (same.shift()).contract.role;
  if (role) p.contract.role = role;
  else delete p.contract.role;
  team.rating = teamRating(team, world.players);
  return null;
}

/**
 * Clubs qui accepteraient le joueur en prêt (pendant les Worlds, pas ceux qui les jouent), le plus intéressé d'abord :
 * celui dont le plus faible titulaire est le plus loin derrière lui.
 * @param {World} world
 * @param {Market} market
 * @param {Player} p
 * @param {Record<string, number>} budgets
 */
export function loanHosts(world, market, p, budgets) {
  return world.teams
    .filter((t) => t.id !== market.userTeamId && !(market.window === "worlds" && market.worldsField?.includes(t.id)))
    .filter((t) => !loanRefusal(world, p, t, budgets))
    .sort((a, b) => (a.region === p.region ? 0 : 1) - (b.region === p.region ? 0 : 1) || teamRating(a, world.players) - teamRating(b, world.players));
}

/**
 * Prête un joueur de la réserve de l'utilisateur jusqu'à la fin de la saison.
 * @param {World} world
 * @param {Market} market
 * @param {string} playerId
 * @param {string} hostId
 * @param {Record<string, number>} budgets
 */
export function loanOut(world, market, playerId, hostId, budgets) {
  const user = teamOf(world, market.userTeamId);
  const p = world.players[playerId];
  if (!p || !user.playerIds.includes(playerId)) return { error: "This player is not in your team." };
  if (!squadOf(user, world.players).reserve.includes(playerId)) return { error: "Only reserve players can be loaned: move him to the reserve first." };
  if (p.contract.seasonsLeft <= 0) return { error: "His contract has ended: extend it first." };
  const host = world.teams.find((t) => t.id === hostId);
  if (!host) return { error: "Unknown club." };
  if (market.window === "worlds" && market.worldsField?.includes(host.id)) return { error: "This team is playing the Worlds: wait for the next window." };
  const refusal = loanRefusal(world, p, host, budgets);
  if (refusal) return { error: refusal };
  startLoan(world, p, host, market.season);
  closePlayerTalks(market, p.id);
  refreshCandidates(world, market, Math.random);
  return null;
}

// ---------- Liste des prêts (onglet Roster) ----------

/** Le joueur est-il sur la liste des prêts de son club ? */
export const isLoanListed = (/** @type {Player | null | undefined} */ p) => Boolean(p && /** @type {any} */ (p).loanListed);

/**
 * Demandes de prêt pour un joueur listé de l'utilisateur (contrat en cours, pas déjà prêté), jusqu'à LOANS.listRequests en attente
 * (Gauthier, 28/12/2026 : une seule demande avant, toujours du club le plus faible de sa région). Les clubs à qui il apporte le plus
 * demandent d'abord, un par région, puis les suivants. Un club ne demande qu'une fois par fenêtre.
 * @param {World} world
 * @param {Market} market
 * @param {string} playerId
 * @param {Record<string, number>} budgets
 * @returns {LoanOffer[]}
 */
export function loanRequestsFor(world, market, playerId, budgets) {
  const p = world.players[playerId];
  if (!isLoanListed(p) || isOnLoan(p) || isCoach(p) || p.contract.seasonsLeft <= 0) return [];
  const known = market.loanOffers?.filter((o) => o.playerId === playerId) ?? [];
  const free = LOANS.listRequests - known.filter((o) => o.status === "pending").length;
  if (free <= 0) return [];
  const asked = new Set(known.map((o) => o.hostId));
  const hosts = loanHosts(world, market, p, budgets)
    .filter((t) => !asked.has(t.id))
    .sort((a, b) => weakestStarter(a, world.players) - weakestStarter(b, world.players));
  const firstOfRegion = hosts.filter((t, i) => hosts.findIndex((x) => x.region === t.region) === i);
  return [...new Set([...firstOfRegion, ...hosts])].slice(0, free)
    .map((host) => ({ id: `loan-${market.season}-${market.window}-${++market.seq}`, playerId, hostId: host.id, status: "pending" }));
}

/** Demandes de prêt encore sans réponse pour des joueurs toujours dans l'équipe de l'utilisateur. */
export const pendingLoanOffers = (/** @type {Market | null | undefined} */ market, /** @type {World} */ world) => {
  const user = market && world.teams.find((t) => t.id === market.userTeamId);
  return market?.loanOffers?.filter((o) => o.status === "pending" && user?.playerIds.includes(o.playerId)) ?? [];
};

/** Demandes de prêt d'un joueur qui part (vendu, prêté) : plus de réponse à donner. */
export function dropLoanRequests(/** @type {Market} */ market, /** @type {string} */ playerId) {
  for (const o of market.loanOffers ?? []) if (o.playerId === playerId && o.status === "pending") o.status = "refused";
}

/**
 * Place ou retire un joueur de l'utilisateur de la liste des prêts. Pendant une fenêtre ouverte, les clubs intéressés
 * envoient aussitôt leur demande ; hors fenêtre, les demandes arrivent à l'ouverture de la suivante.
 * @param {World} world
 * @param {string} userTeamId
 * @param {string} playerId
 * @param {{ market?: Market | null, budgets?: Record<string, number> }} [ctx] market : fenêtre ouverte, ou rien
 * @returns {{ error: string } | null}
 */
export function toggleLoanList(world, userTeamId, playerId, { market = null, budgets = {} } = {}) {
  const team = teamOf(world, userTeamId);
  const p = /** @type {any} */ (world.players[playerId]);
  if (!p || !team.playerIds.includes(playerId) || isCoach(p)) return { error: "Only your own players can be listed." };
  if (isOnLoan(p)) return { error: "He is already on loan." };
  p.loanListed = !p.loanListed;
  if (!p.loanListed) delete p.loanListed;
  if (!market) return null;
  if (!p.loanListed) {
    dropLoanRequests(market, playerId);
    return null;
  }
  (market.loanOffers ??= []).push(...loanRequestsFor(world, market, playerId, budgets));
  return null;
}

/**
 * Accepte une demande de prêt : le joueur part jusqu'à la fin de la saison, même s'il était titulaire
 * (60 % de son salaire payé par l'utilisateur, 40 % par l'hôte). Le club doit toujours vouloir de lui.
 * @param {World} world
 * @param {Market} market
 * @param {string} offerId
 * @param {Record<string, number>} budgets
 * @returns {{ error: string } | null}
 */
export function acceptLoanOffer(world, market, offerId, budgets) {
  const offer = pendingLoanOffers(market, world).find((o) => o.id === offerId);
  if (!offer) return { error: "This loan request is no longer valid." };
  const p = world.players[offer.playerId];
  const host = world.teams.find((t) => t.id === offer.hostId);
  const refusal = !host ? "Unknown club." : p.contract.seasonsLeft <= 0 ? "His contract has ended: extend it first." : loanRefusal(world, p, host, budgets);
  if (refusal || !host) {
    offer.status = "refused";
    return { error: refusal ?? "Unknown club." };
  }
  startLoan(world, p, host, market.season); // il quitte l'effectif, titulaire ou non : son rôle choisi est effacé
  delete /** @type {any} */ (p).loanListed;
  offer.status = "accepted";
  closePlayerTalks(market, p.id); // il joue ailleurs jusqu'à la fin de la saison
  refreshCandidates(world, market, Math.random);
  return null;
}

/** Refuse une demande de prêt : le joueur reste listé, et un autre club peut aussitôt demander à son tour. */
export function refuseLoanOffer(/** @type {World} */ world, /** @type {Market} */ market, /** @type {string} */ offerId, /** @type {Record<string, number>} */ budgets) {
  const offer = market.loanOffers?.find((o) => o.id === offerId && o.status === "pending");
  if (!offer) return;
  offer.status = "refused";
  market.loanOffers?.push(...loanRequestsFor(world, market, offer.playerId, budgets));
}

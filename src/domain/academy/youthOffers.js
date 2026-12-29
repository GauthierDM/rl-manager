// @ts-check
// Gros chèques pour un jeune d'académie (Gauthier, 28/12/2026) : un club riche peut offrir bien plus que son prix pour un de vos jeunes,
// qui rejoint alors SON académie ; vous pouvez faire la même offre pour un jeune d'une académie IA. Jamais forcé, une offre par
// mercato dans chaque sens. Réglages : ACADEMY.youthOffers. Affichage : ui/academy/youngExitModal.js et allAcademiesModal.js.
import { state } from "../../app/state.js";
import { ACADEMY } from "../rules/economy.js";
import { PRO_MIN_AGE } from "../rules/playerRules.js";
import { isOrg, ovrOf } from "../players/players.js";
import { pickByWeight } from "../../shared/random.js";
import { transferFee } from "../market/marketShared.js";
import { dealFor, recordDeal } from "../market/deals.js";
import { academyRoom } from "./academyLoans.js";
import { academyContract, addAlumnus, fitsAcademy, isGraduate, markJoined } from "./academyShared.js";
import { academyRecordsOf, recordExit } from "./academyRecords.js";
import { noteExit } from "./academyExits.js";
import { academyOf, aiAcademies, budgetOf, inAcademy, inOutpost, teamName, userTeam } from "./academyCore.js";

/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {{ playerId: string, teamId: string, fee: number, asked?: boolean, refused?: boolean }} YouthOffer asked : l'utilisateur a déjà demandé plus */

/** Crack d'académie qui vaut un gros chèque : âge pro, gros potentiel, pas encore assez fort pour une vente normale. */
const isWanted = (/** @type {Player} */ p) =>
  p.age >= PRO_MIN_AGE && p.age <= ACADEMY.maxAge && p.potential >= ACADEMY.youthOffers.minPotential && !isGraduate(p) && !p.callUp;

/** Prix normal d'un crack : l'indemnité de son niveau, ou le prix de son potentiel s'il est plus haut (à 48 d'OVR, transferFee ne vaut rien). */
export const crackPrice = (/** @type {Player} */ p) =>
  Math.max(transferFee(p), ACADEMY.youthOffers.basePrice + ACADEMY.youthOffers.perPotential * (p.potential - ACADEMY.youthOffers.minPotential));

const market = () => /** @type {{ season: number, window: string, youthOffer?: YouthOffer, youthBid?: { playerId: string, signed: boolean } } | null} */ (state.career.market);

/** Ouverture du mercato : tire l'offre d'un club riche, qui a une académie avec de la place et l'argent. */
export function drawYouthOffer(rng = Math.random) {
  const O = ACADEMY.youthOffers, m = market();
  const kids = academyOf()?.players.filter(isWanted) ?? [];
  if (!m || m.window === "worlds" || !kids.length || rng() >= O.chance) return;
  const p = pickByWeight(rng, kids, (k) => k.potential - O.minPotential + 1);
  const fee = Math.round(crackPrice(p) * (O.factor[0] + rng() * (O.factor[1] - O.factor[0])));
  const buyers = Object.entries(aiAcademies())
    .map(([teamId, academy]) => ({ teamId, academy, budget: state.career.budgets[teamId] ?? 0 }))
    .filter((b) => b.budget >= Math.max(O.minTreasury, fee) && b.academy.players.length < ACADEMY.ai.maxPlayers && isOrg(state.teams.find((t) => t.id === b.teamId)));
  if (buyers.length) m.youthOffer = { playerId: p.id, teamId: pickByWeight(rng, buyers, (b) => b.budget).teamId, fee };
}

/** Offre qui attend une réponse, avec le jeune concerné, ou null (refusée, mercato fermé ou jeune déjà parti). */
export function pendingYouthOffer() {
  const offer = market()?.youthOffer;
  const p = offer && !offer.refused ? inAcademy("main", academyOf)?.players.find((x) => x.id === offer.playerId) : null;
  return offer && p ? { ...offer, p, teamName: teamName(offer.teamId), price: crackPrice(p) } : null;
}

/** Refuse l'offre : elle ne revient pas pendant ce mercato. */
export function refuseYouthOffer() {
  const offer = market()?.youthOffer;
  if (offer) offer.refused = true;
  return {};
}

/** Demande plus, une seule fois : le club monte s'il peut, sinon il en reste à son offre. */
export function raiseYouthOffer(rng = Math.random) {
  const O = ACADEMY.youthOffers, offer = market()?.youthOffer;
  if (!offer || !pendingYouthOffer() || offer.asked) return { error: "This offer is no longer available." };
  offer.asked = true;
  const fee = Math.round(offer.fee * O.raise);
  if (rng() < O.raiseChance && (state.career.budgets[offer.teamId] ?? 0) >= fee) offer.fee = fee;
  return {};
}

/** Accepte l'offre : l'argent arrive au club, le jeune rejoint l'autre académie. */
export function acceptYouthOffer() {
  const offer = pendingYouthOffer(), mine = academyOf();
  const theirs = offer && aiAcademies()[offer.teamId], budgets = state.career.budgets;
  if (!offer || !mine || !theirs || theirs.players.length >= ACADEMY.ai.maxPlayers || (budgets[offer.teamId] ?? 0) < offer.fee) return { error: "This offer is no longer available." };
  const { p, fee, teamId } = offer;
  budgets[teamId] -= fee;
  budgets[state.career.userTeamId] += fee;
  mine.players = mine.players.filter((x) => x !== p);
  noteExit(mine, p, "sold", { toTeamId: teamId, fee });
  joinAcademy(theirs, p);
  return {};
}

function joinAcademy(/** @type {import("./academyShared.js").Academy} */ academy, /** @type {Player} */ p) {
  const salary = Math.max(ACADEMY.salary, p.contract?.salary ?? 0);
  p.contract = academyContract(salary);
  markJoined(p, state.career.season, salary);
  academy.players.push(p);
}

/**
 * Offres possibles pour un jeune d'une académie IA : montant et chance que son club dise oui. Un club riche lâche moins ses cracks,
 * un club sans argent plus facilement. Vide s'il n'intéresse pas ce marché.
 */
export function youthBidsFor(/** @type {Player} */ p, /** @type {string} */ teamId) {
  const O = ACADEMY.youthOffers, treasury = state.career.budgets?.[teamId] ?? 0;
  if (!isWanted(p) || !fitsAcademy(p)) return [];
  const mood = treasury >= ACADEMY.richTreasury ? -O.richPenalty : treasury < O.poorTreasury ? O.poorBonus : 0;
  return O.bids.map((b) => ({ fee: Math.round(crackPrice(p) * b.factor), chance: Math.max(O.minChance, b.chance + mood) }));
}

/** Pourquoi l'utilisateur ne peut pas faire d'offre pour un jeune d'une autre académie, ou null. */
export function youthBidRefusal() {
  if (!academyOf()) return "Found the academy first.";
  if (inOutpost()) return "Your second academy only signs players from its region.";
  if (market()?.youthBid) return "You have already made your offer for an academy player during this window.";
  return academyRoom() ? null : "The academy is full.";
}

/**
 * Fait un gros chèque pour un jeune d'une académie IA : une seule offre par mercato, son club dit oui ou non.
 * @param {string} id
 * @param {number} index offre choisie dans youthBidsFor
 */
export function bidForAcademyKid(id, index, rng = Math.random) {
  const refusal = youthBidRefusal(), mine = academyOf(), m = market();
  if (refusal || !mine || !m) return { error: refusal ?? "The transfer window is closed." };
  const [teamId, theirs] = Object.entries(aiAcademies()).find(([, a]) => a.players.some((x) => x.id === id)) ?? [];
  const p = theirs?.players.find((x) => x.id === id);
  const bid = p && teamId ? youthBidsFor(p, teamId)[index] : null;
  if (!p || !theirs || !teamId || !bid) return { error: "This player is no longer available." };
  if (budgetOf() < bid.fee) return { error: "Not enough budget for this offer." };
  const signed = rng() < bid.chance;
  m.youthBid = { playerId: id, signed };
  if (!signed) return { signed };
  const { career } = state, team = userTeam();
  career.budgets[career.userTeamId] -= bid.fee;
  career.budgets[teamId] = (career.budgets[teamId] ?? 0) + bid.fee;
  theirs.players = theirs.players.filter((x) => x !== p);
  addAlumnus(theirs, p, career.season, "sold");
  recordExit(academyRecordsOf(career), teamId, p, { season: career.season, kind: "sold", ovr: ovrOf(p), toTeamId: career.userTeamId, fee: bid.fee });
  joinAcademy(mine, p);
  recordDeal(career, dealFor(p, {
    kind: "academy", ovr: ovrOf(p), teamId: career.userTeamId, teamName: team?.name ?? teamName(career.userTeamId),
    fromName: null, salary: p.contract.salary, seasons: 0, season: career.season,
  }));
  return { signed };
}

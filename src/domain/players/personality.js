// @ts-check
// Personnalité des joueurs (docs/design.md, section 1 « Personnalité », réglages PERSONALITY dans data/playerRules.js) :
// fidèle au club, cherche l'argent, cherche les trophées, ou équilibré. Le trait pèse sur ses choix au mercato IA
// (sim/aiMarket.js) et sur la négociation avec l'utilisateur (sim/transfers.js).
import { PERSONALITY, CONTRACT_TALKS } from "../rules/playerRules.js";

/** @typedef {import("./players.js").Player} Player */
/** @typedef {"balanced" | "loyal" | "money" | "trophies"} Trait */
/** @typedef {Player & { trait?: Trait, homeClubId?: string }} PersonPlayer */

// Hachage FNV-1a : un même id donne toujours le même trait (pas besoin de l'enregistrer pour les anciens joueurs).
const hashOf = (/** @type {string} */ s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

/**
 * Trait du joueur : celui qui lui a été donné (club formateur), sinon tiré une fois pour toutes d'après son id.
 * @param {Player} p
 * @returns {Trait}
 */
export function traitOf(p) {
  const own = /** @type {PersonPlayer} */ (p).trait;
  if (own) return own;
  const total = PERSONALITY.traits.reduce((s, t) => s + t.weight, 0);
  let x = hashOf(`${p.id}:trait`) % total;
  for (const t of PERSONALITY.traits) {
    if (x < t.weight) return /** @type {Trait} */ (t.key);
    x -= t.weight;
  }
  return "balanced";
}

/**
 * Tirage fixe dans [0, 1) pour la fidélité d'un jeune promu de l'académie : la mentalité affichée avant la promotion
 * (prétentions salariales, academyView.js) est celle qu'il aura une fois promu.
 */
export const academyLoyalRoll = (/** @type {Player} */ p) => hashOf(`${p.id}:academyLoyal`) / 2 ** 32;

/**
 * Mentalité qu'aura un jeune une fois promu dans le club de son académie : fidèle avec academyLoyalChance
 * (même tirage que la promotion), sinon son trait habituel. Déjà passé pro : son trait actuel.
 * @param {Player} p
 * @returns {Trait}
 */
export function homegrownTraitOf(p) {
  if (/** @type {PersonPlayer} */ (p).homeClubId) return traitOf(p);
  return academyLoyalRoll(p) < PERSONALITY.academyLoyalChance ? "loyal" : traitOf(p);
}

/** Le joueur a-t-il été formé dans cette équipe ? */
export const isHomeClub = (/** @type {Player} */ p, /** @type {string | null | undefined} */ teamId) =>
  Boolean(teamId) && /** @type {PersonPlayer} */ (p).homeClubId === teamId;

/**
 * Premier contrat pro d'un jeune (homeClubAge ans ou moins) : l'équipe devient son club formateur,
 * et il y devient fidèle avec la chance donnée. Sans effet pour un coach ou un joueur déjà formé ailleurs.
 * @param {Player} p
 * @param {string} teamId
 * @param {import("../../shared/random.js").Rng} rng
 * @param {number} [chance]
 * @param {boolean} [anyAge] académie de l'utilisateur : club formateur quel que soit l'âge
 */
export function markFirstClub(p, teamId, rng, chance = PERSONALITY.homeClubLoyalChance, anyAge = false) {
  const pp = /** @type {PersonPlayer} */ (p);
  if (pp.homeClubId || p.role === "coach" || (!anyAge && p.age > PERSONALITY.homeClubAge)) return;
  pp.homeClubId = teamId;
  if (rng() < chance) pp.trait = "loyal";
}

/**
 * Facteur du trait sur le salaire demandé à l'utilisateur pour un nouveau contrat.
 * @param {Player} p
 * @param {{ fromTeamId: string | null, weaker: boolean, ratingGap: number }} ctx fromTeamId : équipe qu'il quitte (null : agent libre) ;
 *   weaker : l'équipe qui recrute est nettement plus faible ; ratingGap : note de l'équipe qui recrute − note de la sienne
 */
export function talksFactor(p, { fromTeamId, weaker, ratingGap }) {
  const T = PERSONALITY.talks;
  switch (traitOf(p)) {
    case "money":
      return T.money;
    case "loyal":
      return !fromTeamId ? 1 : isHomeClub(p, fromTeamId) ? T.loyalLeaveHome : T.loyalLeave;
    case "trophies":
      // Remplace le +15 % « équipe plus faible » par +30 % ; une équipe bien plus forte le fait venir moins cher.
      if (weaker) return T.trophiesWeaker / CONTRACT_TALKS.weakerTeamFactor;
      return ratingGap >= T.strongerGap ? T.trophiesStronger : 1;
    default:
      return 1;
  }
}

/**
 * Facteur du trait sur le salaire demandé pour prolonger.
 * @param {Player} p
 * @param {string} teamId
 * @param {boolean} failedGoal l'équipe a raté son objectif de la saison qui vient de finir
 */
export function renewalFactor(p, teamId, failedGoal) {
  const T = PERSONALITY.talks;
  switch (traitOf(p)) {
    case "money":
      return T.moneyRenewal;
    case "loyal":
      return isHomeClub(p, teamId) ? T.loyalHomeRenewal : T.loyalRenewal;
    case "trophies":
      return failedGoal ? T.trophiesFailedRenewal : 1;
    default:
      return 1;
  }
}

/** Modificateur du trait sur la chance de convaincre un joueur de quitter son trio sans org. */
export function pitchModifier(/** @type {Player} */ p, /** @type {number} */ ratingGap) {
  const P = PERSONALITY.pitch;
  const trait = traitOf(p);
  if (trait === "loyal") return -P.loyalMalus;
  if (trait === "trophies") return P.trophiesPerRatingPoint * ratingGap;
  return 0;
}

/**
 * Le joueur accepte-t-il ce transfert au mercato IA (en plus des règles de base) ?
 * - cherche l'argent : seulement vers une org qui a plus de revenus que la sienne ;
 * - cherche les trophées : seulement vers une équipe au moins aussi forte (à 1 point près s'il veut partir) ;
 * - fidèle : sa décision de rester est tirée une fois par fenêtre (loyalStayChance), pas ici.
 * @param {Player} p
 * @param {{ buyerIsOrg: boolean, buyerRevenue: number, sellerRevenue: number, buyerRating: number, sellerRating: number, unhappy: boolean }} ctx
 */
export function acceptsAiMove(p, { buyerIsOrg, buyerRevenue, sellerRevenue, buyerRating, sellerRating, unhappy }) {
  const trait = traitOf(p);
  if (trait === "money") return buyerIsOrg && buyerRevenue > sellerRevenue;
  if (trait === "trophies") return buyerRating >= sellerRating - (unhappy ? 1 : 0);
  return true;
}

/** Chance qu'un joueur fidèle refuse tout départ pendant une fenêtre (0 pour les autres traits). */
export function loyalStayChance(/** @type {Player} */ p) {
  if (traitOf(p) !== "loyal") return 0;
  return isHomeClub(p, p.teamId) ? PERSONALITY.ai.loyalHomeStay : PERSONALITY.ai.loyalStay;
}

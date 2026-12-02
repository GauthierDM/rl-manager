// @ts-check
// Surenchères perdues (demande de Gauthier, 01/12/2026 : « quand tu te fais outbid par une équipe, fais une pop-up »).
// Deux cas : 1) académie : l'enchère sous pli d'un jeune est perdue face à une académie IA (sim/academy.js, bidForYoung) ;
// 2) mercato pro : en phase 3, une équipe IA signe un joueur avec qui l'utilisateur négociait encore
// (offre acceptée, contre-offre ou trio à convaincre, sans contrat signé ; sim/career.js, finishUserWindow).
// Les surenchères attendent dans career.outbids jusqu'à leur affichage par ui/outbidModal.js.

/** @typedef {import("./transfers.js").Bid} Bid */
/** @typedef {import("./aiMarket.js").AiTransfer} AiTransfer */
/**
 * @typedef {{
 *   id: string, kind: "pro" | "academy", playerId: string, name: string, nationality?: string, region?: string,
 *   age: number, ovr: number, potential: number, rivalId: string, rivalName: string,
 *   yourOffer: number, theirOffer: number | null, season: number
 * }} Outbid kind "academy" : yourOffer / theirOffer = contrat d'attente par saison ($K), theirOffer null (offre secrète) ;
 *   kind "pro" : indemnité de transfert ($K) proposée par l'utilisateur et payée par le rival.
 */

/** Statuts d'une offre encore en discussion : le joueur pouvait encore signer chez l'utilisateur. */
export const OPEN_BID_STATUSES = Object.freeze(/** @type {Bid["status"][]} */ (["pitch", "agreed", "countered"]));

/** Surenchères gardées au plus en attente d'affichage (les plus anciennes sautent). */
const MAX_PENDING = 12;

/**
 * Ajoute une surenchère à la file d'affichage de la carrière.
 * @param {{ outbids?: Outbid[] }} career
 * @param {Omit<Outbid, "id">} outbid
 */
export function recordOutbid(career, outbid) {
  const list = (career.outbids ??= []);
  list.push({ ...outbid, id: `outbid-${outbid.season}-${outbid.playerId}-${list.length + 1}` });
  if (list.length > MAX_PENDING) list.splice(0, list.length - MAX_PENDING);
}

/**
 * Joueurs signés en phase 3 par une IA alors que l'utilisateur négociait encore avec eux.
 * Fonction pure : renvoie les surenchères sans toucher au marché.
 * @param {Bid[]} bids offres de l'utilisateur pendant la fenêtre
 * @param {AiTransfer[]} reactions transferts de la phase 3
 * @param {{
 *   season: number, playerOf: (id: string) => { name: string, nationality?: string, region?: string, age: number, potential: number } | undefined,
 *   ovrOf: (p: any) => number, teamName: (id: string) => string
 * }} ctx
 * @returns {Omit<Outbid, "id">[]}
 */
export function outbidsFromReactions(bids, reactions, { season, playerOf, ovrOf, teamName }) {
  /** @type {Omit<Outbid, "id">[]} */
  const found = [];
  for (const move of reactions) {
    if (move.kind && move.kind !== "player") continue;
    const bid = bids.find((b) => b.kind === "player" && b.playerId === move.playerId && OPEN_BID_STATUSES.includes(b.status));
    const p = bid && playerOf(move.playerId);
    if (!bid || !p) continue;
    found.push({
      kind: "pro", playerId: move.playerId, name: p.name, nationality: p.nationality, region: p.region,
      age: p.age, ovr: Math.round(ovrOf(p)), potential: p.potential,
      rivalId: move.toTeamId, rivalName: teamName(move.toTeamId),
      yourOffer: bid.fee, theirOffer: move.fee, season,
    });
  }
  return found;
}

/** Surenchères pas encore montrées. */
export const pendingOutbids = (/** @type {{ outbids?: Outbid[] } | null | undefined} */ career) => career?.outbids ?? [];

/** Vide la file une fois les pop-ups ouvertes. */
export function clearOutbids(/** @type {{ outbids?: Outbid[] }} */ career) {
  career.outbids = [];
}

// @ts-check
// Fenêtres de transferts (docs/design.md, sections 3 et 7) : façade du mercato.
// L'équipe de l'utilisateur n'est jamais modifiée automatiquement : les offres de l'IA
// pour ses joueurs lui sont présentées, et c'est lui qui complète son roster.
// Le code est réparti en 4 modules ; importer depuis ce fichier reste possible partout.
export * from "./marketShared.js";
export * from "./transferWindow.js";
export * from "./userBids.js";
export * from "./renewals.js";
export * from "./squadRoles.js";
export * from "./preContracts.js";
export * from "./dealTerms.js";

/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {import("./offseason.js").World} World */
/** @typedef {import("./offseason.js").Team} Team */
/** @typedef {import("../../shared/random.js").Rng} Rng */
/**
 * @typedef {"preseason" | "midSeason" | "worlds" | "postWorlds"} TransferWindow
 * worlds : ouverte pendant les Worlds pour une équipe non qualifiée (sans offre de l'IA ; les équipes
 * qui jouent les Worlds ne vendent pas, et un joueur en fin de contrat d'une équipe non qualifiée part gratuitement).
 */
/**
 * @typedef {{
 *   id: string, playerId: string, toTeamId: string,
 *   fee: number, salaryLeft: number, total: number,
 *   status: "pending" | "accepted" | "refused", clause?: boolean
 * }} Offer clause : clause de départ payée, impossible à refuser
 * @typedef {{ seasons: number, salary: number, position?: string, bench?: boolean, clause?: boolean, goal?: string, titleBonus?: number }} Terms contrat proposé au joueur ou au coach ;
 *   clause : clause de départ (salaire réduit, un club peut la payer sans son accord) ;
 *   titleBonus : prime par titre ($K, market/contractBonus.js), versée à chaque Open, Major ou Worlds gagné ;
 *   bench : clause Remplaçant (il ne joue que si un titulaire est blessé, salaire réduit) ;
 *   goal : objectif promis à un joueur de ranked qui rejoint l'équipe amateur de l'utilisateur (clubs/amateurTalks.js)
 * @typedef {{
 *   id: string, kind: "player" | "coach", playerId: string, fromTeamId: string | null, fee: number, asking: number,
 *   status: "pitch" | "agreed" | "refused" | "countered" | "signed" | "walkedAway" | "stays" | "cancelled", demand?: number,
 *   deal?: import("./dealTerms.js").Deal, bluffed?: boolean, amateur?: boolean, demandGoal?: string
 * }} Bid offre de l'utilisateur pour un joueur ou un coach d'une autre équipe (ou libre).
 *   pitch : joueur d'un trio sans org, à convaincre de quitter son projet avant le contrat ; stays : il reste avec son trio.
 *   countered : le club veut le prix demandé ; agreed : le club est d'accord, reste le contrat avec le joueur
 *   (demand = sa contre-proposition de salaire) ; signed : transfert fait ; walkedAway : le joueur a refusé ;
 *   cancelled : l'utilisateur a arrêté, il peut refaire une offre.
 *   amateur : joueur de ranked qui négocie avec l'équipe amateur de l'utilisateur un objectif promis, pas un salaire
 *   (demandGoal = l'objectif qu'il a redit après une promesse trop basse).
 * @typedef {{ id: string, playerId: string, hostId: string, status: "pending" | "accepted" | "refused" }} LoanOffer
 *   demande de prêt d'un club pour un joueur que l'utilisateur a mis sur la liste des prêts (p.loanListed)
 * @typedef {{ playerId: string, status: "pending" | "renewed" | "left", demand?: number }} Renewal
 *   contrat expiré d'un joueur (ou du coach) de l'utilisateur : à renouveler ou à laisser partir
 * @typedef {{
 *   window: TransferWindow, season: number, userTeamId: string,
 *   offers: Offer[], candidates: Player[], seq: number,
 *   bids?: Bid[], coachCandidates?: Player[], released?: string[],
 *   renewals?: Renewal[], worldsField?: string[], aiTransfers?: import("./aiMarket.js").AiTransfer[],
 *   phase?: 2 | 3, losses?: string[], surprised?: boolean, youthOffer?: import("../academy/youthOffers.js").YouthOffer, youthBid?: { playerId: string, signed: boolean }, loanOffers?: LoanOffer[], scouted?: string[]
 * }} Market phase : 2 pendant le mercato de l'utilisateur, 3 une fois que les IA ont réagi (fenêtre close) ;
 *   losses : équipes IA qui ont perdu un joueur pendant la fenêtre (elles réagissent en phase 3) ;
 *   scouted : joueurs listés pendant la fenêtre déjà regardés par les IA (scoutListedPlayer)
 * @typedef {{
 *   window: TransferWindow, season: number, userTeamId: string, budgets: Record<string, number>, worldsField?: string[]
 * }} WindowContext
 */

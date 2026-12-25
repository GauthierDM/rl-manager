// @ts-check
// Accords trouvés (demande de Gauthier, 01/12/2026 : « quand une négociation de contrat est réussie, fais une pop-up accord trouvé »).
// Trois cas : 1) mercato pro : le joueur ou le coach signe le contrat proposé après l'accord avec le club (sim/career.js, proposeContract) ;
// 2) prolongation d'un joueur ou du coach en fin de contrat (sim/career.js, renewContract) ;
// 3) académie : un jeune accepte le contrat d'attente, avec ou sans académie IA rivale (sim/academy.js, bidForYoung).
// Les accords attendent dans career.deals jusqu'à leur affichage par ui/dealModal.js (pendant positif de sim/outbids.js).

/**
 * @typedef {"transfer" | "coach" | "renewal" | "academy"} DealKind
 * @typedef {{
 *   id: string, kind: DealKind, playerId: string, name: string, nationality?: string, region?: string,
 *   age: number, ovr: number, potential: number, isCoach: boolean,
 *   teamId: string, teamName: string, fromName: string | null,
 *   fee: number, salary: number, seasons: number, position: string | null, bench: boolean, season: number
 * }} Deal fromName : club vendeur (null = agent libre, prolongation ou académie ; pour l'académie, académie IA battue à l'enchère) ;
 *   fee : indemnité de transfert ($K, 0 sans club vendeur) ; salary : salaire par saison ($K, contrat d'attente pour l'académie) ;
 *   seasons : durée du contrat (0 pour l'académie : contrat d'attente jusqu'à l'âge pro).
 */

/** Accords gardés au plus en attente d'affichage (les plus anciens sautent). */
const MAX_PENDING = 12;

/**
 * Ajoute un accord à la file d'affichage de la carrière.
 * @param {{ deals?: Deal[] }} career
 * @param {Omit<Deal, "id">} deal
 */
export function recordDeal(career, deal) {
  const list = (career.deals ??= []);
  list.push({ ...deal, id: `deal-${deal.season}-${deal.playerId}-${list.length + 1}` });
  if (list.length > MAX_PENDING) list.splice(0, list.length - MAX_PENDING);
}

/**
 * Accord construit à partir du joueur (ou du coach) qui vient de signer. Fonction pure.
 * @param {{ id: string, name: string, nationality?: string, region?: string, age: number, potential: number, role?: string }} p
 * @param {{
 *   kind: DealKind, ovr: number, teamId: string, teamName: string, fromName?: string | null, fee?: number,
 *   salary: number, seasons: number, position?: string | null, bench?: boolean, season: number
 * }} terms
 * @returns {Omit<Deal, "id">}
 */
export function dealFor(p, terms) {
  return {
    kind: terms.kind, playerId: p.id, name: p.name, nationality: p.nationality, region: p.region,
    age: p.age, ovr: Math.round(terms.ovr), potential: p.potential, isCoach: p.role === "coach",
    teamId: terms.teamId, teamName: terms.teamName, fromName: terms.fromName ?? null,
    fee: Math.max(0, Math.round(terms.fee ?? 0)), salary: Math.max(0, Math.round(terms.salary)), seasons: terms.seasons,
    position: p.role === "coach" ? null : terms.position ?? null, bench: Boolean(terms.bench), season: terms.season,
  };
}

/** Accords pas encore montrés. */
export const pendingDeals = (/** @type {{ deals?: Deal[] } | null | undefined} */ career) => career?.deals ?? [];

/** Vide la file une fois les pop-ups ouvertes. */
export function clearDeals(/** @type {{ deals?: Deal[] }} */ career) {
  career.deals = [];
}

// ---------- Négociations ratées (Gauthier 03/12/2026 : « afficher la raison dans une pop-up ») ----------
// Une offre de contrat de l'utilisateur (mercato pro ou prolongation) qui n'aboutit pas : la raison attend dans
// career.talksFailures jusqu'à son affichage par ui/market/talksFailedModal.js.

/**
 * @typedef {"countered" | "tooLow" | "walkedAway" | "refusesBench" | "error"} TalksStatus
 * @typedef {{
 *   id: string, kind: "transfer" | "renewal", playerId: string, name: string, nationality?: string, region?: string,
 *   isCoach: boolean, status: TalksStatus, offer: number, demand: number, message: string, season: number,
 *   promise?: { offered: string, demand: string }
 * }} TalksFailure message : texte du domaine (refus du conseil en dette, marge salariale…) quand status = "error" ;
 *   promise : équipe amateur, objectif promis et objectif exigé par le joueur de ranked (clubs/amateurTalks.js), à la place du salaire
 */

/**
 * Ajoute une négociation ratée à la file d'affichage (la dernière par joueur seulement).
 * @param {{ talksFailures?: TalksFailure[] }} career
 * @param {Omit<TalksFailure, "id">} failure
 */
export function recordTalksFailure(career, failure) {
  const list = (career.talksFailures ??= []).filter((f) => f.playerId !== failure.playerId);
  list.push({ ...failure, id: `talks-${failure.season}-${failure.playerId}-${Date.now()}` });
  career.talksFailures = list.slice(-MAX_PENDING);
}

/** Négociations ratées pas encore montrées. */
export const pendingTalksFailures = (/** @type {{ talksFailures?: TalksFailure[] } | null | undefined} */ career) => career?.talksFailures ?? [];

/** Vide la file une fois la pop-up ouverte. */
export function clearTalksFailures(/** @type {{ talksFailures?: TalksFailure[] }} */ career) {
  career.talksFailures = [];
}

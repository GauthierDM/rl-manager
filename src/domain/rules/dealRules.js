// @ts-check
// Réglages du mercato de l'utilisateur ajoutés le 25/12/2026 (docs/design.md, section 18) : recruteurs, essais, montages
// d'offre, clauses, agents, dernier jour. Montants en milliers de dollars.
export const SCOUTING = {
  /** Largeur de la fourchette de potentiel d'un joueur peu connu, selon son âge ; nulle après `knownAfter` années de pro. */
  width: { young: 10, adult: 6 },
  youngAge: 18,
  knownAfter: 4,
  /** Autre région : on le connaît moins. */
  abroad: 1.3,
  /** Recruteur dans le staff : facteur sur toutes les fourchettes, observations par événement. */
  scoutFactor: 0.6,
  reportsPerEvent: 3,
  /** Une observation divise la fourchette ; deux suffisent. */
  reportFactor: 0.35,
  exactAfter: 2,
  /** Réglage de difficulté : facteur sur la fourchette. */
  difficulty: /** @type {Record<string, number>} */ ({ easy: 0, normal: 1, hard: 1.5 }),
};
export const TRIAL = { cost: 10, perWindow: 2 };
export const DEALS = {
  /** Paiement en deux fois : la moitié maintenant, l'autre en fin de saison, pour un prix demandé plus haut. */
  split: { now: 0.5, markup: 1.1 },
  /** Joueur donné en échange : part de sa valeur que le vendeur accepte. */
  swapValue: 0.85,
  /** Prime promise si le club joue les Worlds : le vendeur n'en compte qu'une partie. */
  bonusTrust: 0.5,
  /** Pourcentage à la revente : part promise, remise sur le prix demandé ; à la vente, remise consentie à l'acheteur. */
  sellOn: { share: 0.2, discount: 0.1 },
  /** Clause de départ d'un joueur de l'utilisateur : prix = indemnité × factor ; il demande moins ; chance par fenêtre qu'un club la paie. */
  clause: { factor: 1.6, salaryFactor: 0.9, chance: 0.12 },
};
/** Agents : effet sur le salaire demandé, et chance de faire monter les enchères après une contre-offre. */
export const AGENTS = /** @type {Record<string, { demand: number, bluff: number }>} */ ({
  friendly: { demand: 0.96, bluff: 0 },
  patient: { demand: 1, bluff: 0.1 },
  greedy: { demand: 1.08, bluff: 0.25 },
  showman: { demand: 1.03, bluff: 0.45 },
});
export const DEADLINE = { hours: [18, 19, 20, 21, 22, 23], offerChance: 0.4, bargainChance: 0.4, offerMarkup: [1.05, 1.5], bargainFactor: 0.7 };

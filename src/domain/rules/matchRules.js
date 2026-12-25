// @ts-check
// Réglages des choix de l'utilisateur pendant un match (domain/competition/match/tactics.js, docs/design.md section 14).
// Tous les montants sont des points de note d'équipe : 1 point ≈ 3 % de chances de gagner une manche en plus.

/** @typedef {"balanced" | "aggressive" | "counter" | "boostControl"} StyleKey */

/** Styles de jeu : stats qui les portent, et style qu'ils dominent. */
export const PLAY_STYLES = /** @type {Record<StyleKey, { stats: string[], beats: StyleKey | null }>} */ ({
  balanced: { stats: [], beats: null },
  aggressive: { stats: ["attack", "mechanics"], beats: "boostControl" },
  counter: { stats: ["defense", "gameSpeed"], beats: "aggressive" },
  boostControl: { stats: ["mental", "goalkeeping"], beats: "counter" },
});
export const STYLE_KEYS = /** @type {StyleKey[]} */ (Object.keys(PLAY_STYLES));

export const TACTICS = {
  /** Style qui domine celui de l'adversaire (et l'inverse pour lui). */
  edge: 1.2,
  /** Style adapté aux stats du trio : écart (moyenne du style − moyenne des autres stats) / fitPer, borné à ±fitMax. */
  fitPer: 6,
  fitMax: 1,
  /** L'adversaire joue son style favori avec cette chance, sinon un autre. */
  favouriteChance: 0.75,
  /** Consigne donnée au bon joueur (ou au mauvais) : écart de sa stat à la moyenne du trio / rolePer, borné à ±roleMax. */
  rolePer: 12,
  roleMax: 0.4,
  /** Démolisseur désigné : facteur sur ses démos. */
  demoFactor: 2.5,
  /** Élan : manche gagnée, puis par manche de suite en plus (au plus max). */
  momentum: { win: 0.4, streak: 0.3, max: 1 },
  /** Temps mort : calmer annule l'élan adverse et rapporte calm pendant une manche ; remotiver rapporte motivate au joueur pendant 2 manches. */
  timeout: { calm: 0.6, motivate: 3, motivateGames: 2 },
  /** Changement de joueur pendant une série : coût de cohésion jusqu'à la fin de la série. */
  subCost: 0.8,
  /** Tout tenter, manche décisive d'un Major ou des Worlds : ± cette note, une chance sur deux. */
  allIn: 3,
};

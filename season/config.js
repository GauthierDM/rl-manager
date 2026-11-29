// Règles de la saison RLCS. Modifier les valeurs ici uniquement.
export const PRESSURE = { open: 0, major: 2, lcq: 1, worlds: 3 };
export const OPEN_POINTS = [16, 12, 9, 9, 6, 6, 6, 6, 4, 4, 4, 2, 2, 2, 1, 1];
export const MAJOR_MULTIPLIER = 2; // 1er au Major = 16 x 2 = 32
export const MAJOR_SLOTS = { EU: 4, NA: 4, MENA: 2, SAM: 2, OCE: 1, APAC: 1, SSA: 1 };
export const EXTRA_SLOT_REGION = "EU"; // reçoit le 16e slot et les slots des régions absentes
export const WORLDS_QUOTA = { EU: 4, NA: 4, MENA: 2, SAM: 2, OCE: 1, APAC: 1, SSA: 1 };
export const WORLDS_BONUS_SLOTS = 1; // attribué à la région la plus performante aux Majors
export const WORLDS_DIRECT = 12; // seeds 1 à 12 : groupes directs
export const PLAY_IN_SIZE = 8; // seeds 13 à 20 : play-in, 4 qualifiés pour les groupes
export const LCQ_REGIONS = ["EU", "NA", "MENA", "SAM"]; // régions majeures avec un LCQ
export const LCQ_ENTRANTS = 8; // non-qualifiés par LCQ régional
// Bilan des régions (season/regionReview.js) : toutes les `every` saisons, les slots de Major et le quota Worlds
// sont redistribués selon la puissance de chaque région sur les dernières saisons.
export const REGION_REVIEW = {
  every: 5,
  /** Poids des trois critères (parts de chaque région, additionnées). */
  weights: { results: 0.5, level: 0.35, investment: 0.15 },
  /** Niveau : moyenne des N meilleures équipes ; chaque `levelHalving` points sous la meilleure région divise le poids par 2. */
  topTeams: 4,
  levelHalving: 3,
  /** Points des Worlds par place (1er, 2e...) ; les Majors comptent leurs points de championnat. */
  worldsPoints: [48, 36, 27, 27, 18, 18, 18, 18, 12, 12, 12, 12, 6, 6, 6, 6, 3, 3, 3, 3],
  /** Bornes par région et variation au plus par bilan (une région gagne ou perd au plus `maxStep` slot). */
  minSlots: 1,
  maxSlots: 6,
  maxStep: 1,
};

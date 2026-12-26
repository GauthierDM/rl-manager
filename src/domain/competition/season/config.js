// Règles de la saison RLCS. Modifier les valeurs ici uniquement.
export const PRESSURE = { open: 0, major: 2, lcq: 1, worlds: 3 };
// Points RLCS officiels d'un Open (barème 2026) : 1er 15, 2e 10, 3-4 7, 5-6 5, 7-8 3, 9-12 2, 13-16 1.
/** Open : les quatre perdants des quarts partagent leurs points (barème officiel : 5, 5, 3, 3, pour un tableau à double élimination). */
export const OPEN_POINTS = [15, 10, 7, 7, 4, 4, 4, 4, 2, 2, 2, 2, 1, 1, 1, 1];
/** Major : double élimination, donc des 5-6 et des 7-8. Doublé (MAJOR_MULTIPLIER). */
export const MAJOR_BASE_POINTS = [15, 10, 7, 7, 5, 5, 3, 3, 2, 2, 2, 2, 1, 1, 1, 1];
// Qualifs ouvertes des Opens (Gauthier 04/12/2026) : 16 pros + 48 amateurs par région = 64 équipes.
// Double élimination jusqu'à 32 (2 victoires avant 2 défaites), Suisse jusqu'à 16, puis l'Open (groupes et Top 8).
// Amateurs : 16 de niveau moyen (1 à 7 points sous la plus faible équipe pro de la région), 32 faibles (8 à 18 sous).
export const AMATEURS = {
  perRegion: 48,
  semiPro: 16,
  semiProGap: { min: 1, max: 7 },
  weakGap: { min: 8, max: 18 },
  /** Note de départ si la région n'a pas d'équipe pro. */
  defaultFloor: 60,
  /** Niveau des joueurs amateurs dans le moteur de match (répartition des buts et arrêts seulement). */
  playerOvr: 62,
};
export const MAJOR_MULTIPLIER = 2; // 1er au Major = 16 x 2 = 32
// Quotas officiels RLCS 2026 (vérifiés le 29/11/2026, Dignitas et rocketleague.com) :
// Majors 16 = EU 4, NA 4, MENA 2, SAM 2, OCE 1, APAC 1, SSA 1 + 1 slot (gagné par l'EU au Kickoff) ;
// Worlds 20 = 16 aux points (mêmes quotas + 1 bonus) + 4 vainqueurs de LCQ des 4 meilleures régions de la saison.
// Résultat réel 2026 : EU 6, NA 5, MENA 3, SAM 3, OCE 1, APAC 1, SSA 1.
export const MAJOR_SLOTS = { EU: 4, NA: 4, MENA: 2, SAM: 2, OCE: 1, APAC: 1, SSA: 1 };
export const EXTRA_SLOT_REGION = "EU"; // reçoit le 16e slot et les slots des régions absentes
export const WORLDS_QUOTA = { EU: 4, NA: 4, MENA: 2, SAM: 2, OCE: 1, APAC: 1, SSA: 1 };
export const WORLDS_BONUS_SLOTS = 1; // attribué à la région la plus performante aux Majors (le Kickoff réel)
export const WORLDS_DIRECT = 12; // seeds 1 à 12 : groupes directs
export const PLAY_IN_SIZE = 8; // seeds 13 à 20 : play-in, 4 qualifiés pour les groupes
export const LCQ_COUNT = 4; // un LCQ dans chacune des 4 régions les plus performantes de la saison (points aux Majors)
export const LCQ_REGIONS = ["EU", "NA", "MENA", "SAM"]; // ordre de départage à égalité de points
export const LCQ_ENTRANTS = 8; // non-qualifiés par LCQ régional
// Exploits (cahier des charges, section 1) : à chaque événement, une équipe hors du top 3 de l'événement peut être
// « en état de grâce » et jouer bien au-dessus de son niveau tout l'événement. Très rare, mesuré dans
// 2_travail/simulation-exploits.mjs : voir JOURNAL.md.
export const UPSETS = {
  /** Chance par équipe et par événement. */
  hotChance: 0.025,
  /** Bonus de note pendant l'événement (tiré entre min et max). */
  boost: { min: 7, max: 12 },
  /** Les `protectedTop` meilleures équipes de l'événement n'y ont pas droit. */
  protectedTop: 3,
};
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

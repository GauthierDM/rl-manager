// Règles de la saison RLCS. Modifier les valeurs ici uniquement.
export const PRESSURE = { open: 0, tiebreak: 1, kickoff: 2, major: 2, ewc: 2, lcq: 1, challengers: 1, worlds: 3 };
/** Barrages de la ligue des partenaires : une licence en jeu, comme un Major. */
export const PROMOTION_PRESSURE = 2;
/** Points par place, règlement RLCS 2026, annexe A. Clé : split (Opens 1 à 3 et Major 1, puis Opens 4 à 6 et Major 2). */
export const OPEN_POINTS = {
  1: [15, 10, 7, 7, 5, 5, 3, 3, 2, 2, 2, 2, 1, 1, 1, 1],
  2: [18, 12, 8, 8, 6, 6, 4, 4, 2, 2, 2, 2, 1, 1, 1, 1],
};
export const MAJOR_POINTS = {
  1: [30, 20, 14, 14, 10, 10, 6, 6, 5, 5, 5, 5, 3, 3, 3, 3],
  2: [36, 24, 16, 16, 12, 12, 8, 8, 6, 6, 6, 6, 4, 4, 4, 4],
};
// Qualifs ouvertes des Opens (Gauthier 04/12/2026) : 16 pros (ou un peu plus) + 48 amateurs par région = 64 équipes,
// et 8 amateurs de plus aux Opens 2, 3, 5 et 6, où 8 têtes de série sont exemptées du tableau (règlement 2.2.2.2).
// Double élimination jusqu'à 32 (2 victoires avant 2 défaites), Suisse jusqu'à 16, puis l'Open (groupes et Top 8).
// Amateurs : 16 de niveau moyen (1 à 7 points sous la plus faible équipe pro de la région), 40 faibles (8 à 18 sous).
export const AMATEURS = {
  perRegion: 56,
  /** Équipes d'une région qui fixent le niveau des amateurs ; au-delà, voir amateurFloor. */
  prosPerRegion: 16,
  semiPro: 16,
  semiProGap: { min: 1, max: 7 },
  weakGap: { min: 8, max: 18 },
  /** Note de départ si la région n'a pas d'équipe pro. */
  defaultFloor: 60,
  /** Niveau des joueurs amateurs dans le moteur de match (répartition des buts et arrêts seulement). */
  playerOvr: 62,
};
// Quotas officiels RLCS 2026 (vérifiés le 29/11/2026, Dignitas et rocketleague.com) :
// Majors 16 = EU 4, NA 4, MENA 2, SAM 2, OCE 1, APAC 1, SSA 1 + 1 slot (gagné par l'EU au Kickoff) ;
// Worlds 20 = 16 aux points (mêmes quotas + 1 bonus) + 4 vainqueurs de LCQ des 4 meilleures régions de la saison.
// Résultat réel 2026 : EU 6, NA 5, MENA 3, SAM 3, OCE 1, APAC 1, SSA 1.
export const MAJOR_SLOTS = { EU: 4, NA: 4, MENA: 2, SAM: 2, OCE: 1, APAC: 1, SSA: 1 };
/** Régions du Kick-Off : la gagnante a un slot de plus aux deux Majors et aux Worlds (règlement 2.2.3). */
export const KICKOFF_REGIONS = ["EU", "NA"];
export const KICKOFF_TEAMS = 4; // par région, les premiers de l'Open 1
export const EXTRA_SLOT_REGION = "EU"; // reçoit les slots des régions absentes, et le 16e s'il n'y a pas de Kick-Off
export const WORLDS_QUOTA = { EU: 4, NA: 4, MENA: 2, SAM: 2, OCE: 1, APAC: 1, SSA: 1 };
export const WORLDS_BONUS_SLOTS = 1; // à la région qui gagne le Kick-Off ; sans Kick-Off, à la plus performante aux Majors
export const WORLDS_DIRECT = 12; // seeds 1 à 12 : groupes directs
export const PLAY_IN_SIZE = 8; // seeds 13 à 20 : play-in, 4 qualifiés pour les groupes
export const LCQ_COUNT = 4; // un LCQ dans chacune des 4 régions les plus performantes de la saison (points aux Majors)
export const LCQ_REGIONS = ["EU", "NA", "MENA", "SAM"]; // ordre de départage à égalité de points
/** Esports World Cup (season/ewc.js) : invitées par région, comme en 2026. S'y ajoutent le tenant du titre et un vainqueur de LCQ. */
export const EWC = { perRegion: /** @type {Record<string, number>} */ ({ EU: 3, NA: 3, MENA: 3, SAM: 2, OCE: 1, APAC: 1, SSA: 1 }) };
/** Utopia Cup (season/challengers.js, Gauthier 28/12/2026) : 32 équipes non qualifiées aux Worlds. */
export const CHALLENGERS = {
  /** Places garanties par région au classement Worlds, puis invitations au niveau. */
  perRegion: 2,
  /** Équipes d'une même région au plus, garanties comprises : les autres régions ont leur chance de gagner. */
  maxPerRegion: 7,
  /** Niveau : note de l'équipe + ce nombre de points pour la meilleure équipe de la saison, en proportion pour les autres. */
  pointsWeight: 3,
  /** L'invitation d'un vainqueur de LCQ reste dans sa région si la suivante est au plus à cet écart de la plus faible invitée. */
  levelMargin: 3,
  /** Points pour le bilan des régions, jamais pour la qualification aux Worlds. Assez hauts pour qu'une équipe forte sans
   * place aux Worlds compte à son vrai niveau : le vainqueur vaut une finale des Worlds (12 points avant le 28/12/2026). */
  points: [36, 27, 20, 20, 15, 15, 15, 15, ...Array(8).fill(8), ...Array(16).fill(3)],
};
/**
 * Têtes de série du premier Major (règlement 2.3.5.1) : « NA1 » = la 1re équipe NA aux points.
 * Ensuite, chaque slot suit les résultats de sa région (regionSlots.js).
 */
const SAME_SEEDS = ["NA1", "MENA1", "EU1", "EU2", "NA2", "EU3", "SAM1", "OCE1", "NA3", "EU4", "MENA2", "SAM2", "NA4"];
/** @type {Record<string, string[]>} selon la région qui gagne le Kick-Off */
export const FIRST_SLOT_SEEDS = { EU: [...SAME_SEEDS, "EU5", "APAC1", "SSA1"], NA: [...SAME_SEEDS, "APAC1", "SSA1", "NA5"] };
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
// Bilan des régions (season/regionReview.js, Gauthier 27/12/2026) : toutes les `every` saisons, les slots de Major et le quota
// Worlds repartent de zéro. Une place par région, puis chaque place se gagne grâce à une équipe : la 3e dépend de la 3e équipe de la
// région (Gauthier, 28/12/2026). Même règle pour toutes les régions ; ni le niveau des rosters ni l'argent ne comptent.
export const REGION_REVIEW = {
  every: 5,
  /** Une n-ième équipe doit avoir marqué pendant au moins ce nombre de saisons du bilan pour que ses points comptent. */
  minSeasons: 2,
  /** Sinon la région n'a pas encore pu le prouver : la place vaut la précédente multipliée par ce facteur. */
  unprovenFactor: 0.5,
  /** Niveau (prix des académies seulement) : moyenne des N meilleures équipes ; chaque `levelHalving` points sous la meilleure région divise le poids par 2. */
  topTeams: 4,
  levelHalving: 3,
  /** Points des Worlds par place (1er, 2e...) ; les Majors comptent leurs points de championnat. */
  worldsPoints: [48, 36, 27, 27, 18, 18, 18, 18, 12, 12, 12, 12, 6, 6, 6, 6, 3, 3, 3, 3],
  /** Bornes, les mêmes pour toutes les régions. */
  minSlots: 1,
  maxSlots: 7,
};

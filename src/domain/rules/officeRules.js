// @ts-check
// Bureau du club de l'utilisateur (domain/clubs/clubOffice.js, docs/design.md section 16). Montants en milliers de dollars.
/** Sélectionneur national (domain/competition/national.js). upTo : rang de force du pays ; reputation : minimum pour l'offre ;
 *  objective : place à atteindre pour être reconduit. */
export const NATIONAL = {
  tiers: [{ upTo: 2, reputation: 40, objective: 2 }, { upTo: 4, reputation: 30, objective: 4 }, { upTo: 8, reputation: 20, objective: 8 }, { upTo: 24, reputation: 10, objective: 16 }, { upTo: Infinity, reputation: 10, objective: 48 }],
  /** Points de réputation gagnés selon la place (1er, finaliste, demi-finaliste). */
  reputation: [8, 5, 3, 3],
};

/** Circuit FIFAe (domain/competition/fifae.js). places : qualifiés par région pour la World Cup à 16. */
export const FIFAE = {
  reputation: 10, fatigue: 5,
  places: /** @type {Record<string, number>} */ ({ EU: 4, NA: 3, SAM: 2, MENA: 3, AF: 2, APAC: 2 }),
  tiers: [{ upTo: 4, objective: 4 }, { upTo: 10, objective: 8 }, { upTo: Infinity, objective: 16 }],
};

export const OFFICE = {
  /** Confiance du conseil (0 à 100). En fin de saison, sous fire, il remercie le manager. */
  board: {
    start: 60, fire: 15, warn: 30,
    goalMet: 18, goalFailed: -20,
    majorWon: 8, worldsWon: 20, majorMissed: -5, debt: -12, popularPressure: 0.1,
  },
  /** Supporters (0 à 100) : maillots vendus = part des revenus de structure à 100 de popularité. */
  fans: { start: 35, merchShare: 0.16, openWon: 3, openTop4: 1, majorWon: 9, majorTop4: 4, majorMissed: -3, worldsWon: 16, worldsTop4: 8, worldsMissed: -5, star: 0.6, decay: 0.04 },
  /**
   * Sponsors au choix : part fixe des revenus de structure, primes par résultat (part des revenus), durée en saisons.
   */
  sponsors: /** @type {Record<string, { fixed: number, major: number, title: number, seasons: number }>} */ ({
    safe: { fixed: 0.3, major: 0, title: 0, seasons: 2 },
    mixed: { fixed: 0.15, major: 0.1, title: 0.24, seasons: 1 },
    bold: { fixed: 0.03, major: 0.14, title: 0.7, seasons: 1 },
  }),
  /**
   * Les offres montent avec les titres récents du club (`world`, `major` : bonus par titre des `…Seasons` dernières saisons)
   * et avec chaque star de l'effectif, championne du monde ou MVP de saison. `max` : bonus total au plus (1 = contrat doublé).
   */
  sponsorPrestige: { world: 0.5, worldSeasons: 4, major: 0.15, majorSeasons: 2, star: 0.1, max: 1 },
  /** Installations : prix de chaque niveau, entretien par saison et par niveau. */
  facilities: {
    costs: [120, 250, 450],
    upkeep: 20,
    /** Gaming house : récupération et entente ; salle d'entraînement : progrès ; suivi mental : pression et burn-out. */
    house: { recovery: 3 },
    training: { gain: 0.25 },
    mental: { pressure: 0.25, burnout: 0.25 },
  },
  /** Staff : salaire par saison, payé à l'embauche puis chaque saison. */
  staff: /** @type {Record<string, { salary: number }>} */ ({
    analyst: { salary: 45 }, // son rapport ajoute de la note quand le style choisi bat celui de l'adversaire
    psychologist: { salary: 45 }, // moral des joueurs après chaque événement
    scout: { salary: 35 }, // potentiels plus précis (market/scouting.js)
    manager: { salary: 50 }, // sponsors et maillots
  }),
  /** Staff déjà en place à l'arrivée du manager, selon les revenus de structure du club. */
  startingStaff: [
    { revenue: 1000, roles: ["analyst", "psychologist", "scout", "manager"] },
    { revenue: 600, roles: ["analyst", "psychologist", "manager"] },
    { revenue: 400, roles: ["analyst", "manager"] },
    { revenue: 250, roles: ["analyst"] },
  ],
  effects: { analystEdge: 0.4, psychologistMorale: 2, managerIncome: 1.15 },
  /** Stage avant un Major ou les Worlds : bonus pendant l'événement, fatigue en plus. */
  bootcamp: { cost: 60, rating: 0.8, fatigue: 10 },
  /** Offres d'autres clubs au manager, à l'intersaison : une org par palier de réputation. */
  jobs: { perSeason: 2, chance: 0.5, ratingPerReputation: 0.22, baseRating: 68 },
  /**
   * Trop longtemps au sommet (Gauthier 28/12/2026) : après titles titres mondiaux avec le même club, puis toutes les every
   * saisons, des petites équipes écrivent au manager. home : de sa région, away : une par autre région ; struggling : orgs en difficulté parmi elles.
   */
  restart: { titles: 5, every: 3, home: 2, away: 4, struggling: 1 },
};

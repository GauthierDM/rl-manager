// @ts-check
// Économie (docs/design.md, sections 2 et 4). Montants en $K.

/** Barème des salaires annuels par OVR (EU/NA). Du plus haut au plus bas. */
export const SALARY_TIERS = [
  { minOvr: 90, salary: 324 },
  { minOvr: 85, salary: 200 },
  { minOvr: 80, salary: 120 },
  { minOvr: 75, salary: 70 },
  { minOvr: -Infinity, salary: 40 },
];

/** Régions mineures : salaires réduits. */
export const MINOR_REGIONS = ["OCE", "APAC", "SSA"];
export const MINOR_SALARY_FACTOR = 0.4;

/**
 * Finances propres à chaque organisation, en $K (docs/design.md, section 4) :
 * - revenue : revenus de structure par saison (sponsors, partenaires, réseaux sociaux) ;
 * - treasury : trésorerie au lancement de la carrière.
 * Une grosse org (Gentle Mates, Falcons) peut s'offrir les meilleurs joueurs ; une petite org (OGC FC)
 * couvre à peine ses salaires et doit gagner de l'argent avec les cash prizes, les résultats et la revente de ses pépites.
 * Karmine Corp et FaZe Clan sont en difficulté financière : revenus réduits, presque pas de trésorerie.
 */
export const ORG_FINANCES = {
  // EU
  "gentle-mates": { revenue: 1500, treasury: 2000 },
  "team-vitality": { revenue: 1200, treasury: 1500 },
  "manchester-city-esports": { revenue: 800, treasury: 700 },
  "ninjas-in-pyjamas": { revenue: 700, treasury: 500 },
  "all-gamers-global": { revenue: 650, treasury: 400 },
  "geekay-esports": { revenue: 650, treasury: 500 },
  "team-heretics": { revenue: 500, treasury: 300 },
  "karmine-corp": { revenue: 450, treasury: 50 },
  big: { revenue: 450, treasury: 200 },
  ikkaku: { revenue: 380, treasury: 150 },
  "ogc-fc": { revenue: 280, treasury: 100 },
  "wlt-gaming": { revenue: 230, treasury: 80 },
  "frites-esports-club": { revenue: 220, treasury: 80 },
  // MENA
  "team-falcons": { revenue: 1500, treasury: 2000 },
  "twisted-minds": { revenue: 800, treasury: 700 },
  "team-x": { revenue: 280, treasury: 100 },
  "5head": { revenue: 260, treasury: 100 },
  // NA
  nrg: { revenue: 900, treasury: 900 },
  "shopify-rebellion": { revenue: 900, treasury: 700 },
  "fut-esports": { revenue: 700, treasury: 400 },
  "geng-mobil1-racing": { revenue: 700, treasury: 500 },
  "spacestation-gaming": { revenue: 650, treasury: 400 },
  m80: { revenue: 480, treasury: 250 },
  "next2nu-esports": { revenue: 220, treasury: 80 },
  // SAM
  furia: { revenue: 550, treasury: 300 },
  "faze-clan": { revenue: 420, treasury: 150 },
  "pcs-stride": { revenue: 320, treasury: 120 },
  mibr: { revenue: 280, treasury: 120 },
  "true-neutral": { revenue: 260, treasury: 100 },
  "t18-esports": { revenue: 260, treasury: 100 },
  "bs-competition": { revenue: 260, treasury: 100 },
  // OCE, APAC, SSA
  pwr: { revenue: 140, treasury: 80 },
  wildcard: { revenue: 130, treasury: 60 },
  "wolves-esports": { revenue: 140, treasury: 80 },
  pioneers: { revenue: 130, treasury: 60 },
};

/** Petite organisation absente de ORG_FINANCES : revenus par région, trésorerie = 1/3 des revenus. */
export const DEFAULT_ORG_REVENUE = { EU: 220, NA: 180, MENA: 180, SAM: 160, OCE: 90, APAC: 80, SSA: 75 };
export const DEFAULT_TREASURY_SHARE = 1 / 3;

/** Cash prizes par place ($K, par équipe), barèmes RLCS 2026. Index 0 = 1re place. */
const places = (/** @type {[number, number][]} */ rows) => rows.flatMap(([n, prize]) => Array(n).fill(prize));
export const EVENT_PRIZES = {
  worlds: places([[1, 300], [1, 153], [2, 99], [2, 84], [2, 66], [4, 37.5], [4, 17.25], [2, 9], [2, 6]]),
  major: places([[1, 102], [1, 51], [2, 36], [2, 22.5], [2, 15], [4, 9], [4, 4.5]]),
  /** Open EU/NA ; les autres régions appliquent OPEN_PRIZE_FACTOR. */
  open: places([[1, 21], [1, 12], [2, 8.1], [2, 4.8], [2, 3.6], [4, 2.4], [4, 1.8]]),
};

/** Cash prizes des Opens : coefficient par région (base EU = 133,2 K$, Liquipedia RLCS 2026). */
export const OPEN_PRIZE_FACTOR = { EU: 1, NA: 1, MENA: 0.58, SAM: 0.58, OCE: 0.58, APAC: 0.24, SSA: 0.24 };

/**
 * Les sponsors suivent les résultats : prime versée à l'organisation en fin de saison ($K),
 * selon sa place aux Worlds et ses Majors.
 */
export const RESULTS_SPONSORING = {
  worlds: [
    { maxPlace: 1, bonus: 300 },
    { maxPlace: 2, bonus: 200 },
    { maxPlace: 4, bonus: 150 },
    { maxPlace: 8, bonus: 100 },
    { maxPlace: Infinity, bonus: 50 }, // qualifié
  ],
  majorWon: 100,
  majorPlayed: 25,
};

/** Part des cash prizes gardée par l'organisation ; le reste va en 4 parts (3 joueurs + coach). */
export const ORG_PRIZE_SHARE = 0.2;
export const PRIZE_SHARES = 4;

/**
 * Indemnité de transfert par valeur (docs/design.md, section 3).
 * Valeur = OVR, ou (OVR + potentiel) / 2 pour un joueur de 18 ans ou moins.
 */
export const TRANSFER_FEE_TIERS = [
  { minValue: 90, fee: 330 },
  { minValue: 85, fee: 180 },
  { minValue: 80, fee: 90 },
  { minValue: 75, fee: 40 },
  { minValue: -Infinity, fee: 15 },
];
export const TRANSFER_FEE_CAP = 1000;
/** Âge jusqu'auquel la valeur tient compte du potentiel. */
export const TRANSFER_YOUTH_AGE = 18;

/** Offres de l'IA pour les joueurs de l'utilisateur, à chaque fenêtre de transferts. */
export const AI_OFFERS = {
  baseChance: 0.12, // chance qu'un joueur reçoive une offre
  perOvrAbove80: 0.03, // + par point d'OVR au-dessus de 80
  youthBonus: 0.1, // + si le joueur a 20 ans ou moins
  maxChance: 0.6,
  maxPerWindow: 2, // offres reçues au plus par fenêtre
  feeMarkup: [0, 0.25], // l'acheteur surenchérit de 0 à 25 % sur l'indemnité de base
  minUpgrade: 1, // l'acheteur n'enchérit que si le joueur dépasse son plus faible titulaire de ce nombre de points
};

/** Recrues proposées quand le roster de l'utilisateur est incomplet. */
export const SIGNING_CHOICES = 3;

/** Recrutement d'un coach par une équipe qui n'en a pas (début de saison). */
export const COACH_HIRING = {
  /** Note de coaching visée selon le budget de l'équipe ($K). */
  coachingByBudget: [
    { minBudget: 1500, coaching: [62, 78] },
    { minBudget: 800, coaching: [52, 68] },
    { minBudget: -Infinity, coaching: [42, 58] },
  ],
  /** Salaire annuel ($K) selon la note de coaching. */
  salaryByCoaching: [
    { minCoaching: 70, salary: 90 },
    { minCoaching: 60, salary: 60 },
    { minCoaching: -Infinity, salary: 35 },
  ],
  ages: [26, 36],
  playerOvr: [40, 55], // OVR de joueur du coach (s'il doit remplacer un titulaire)
  /** L'équipe garde au moins ce montant après une saison de salaire du coach. */
  reserve: 0,
  /**
   * Le coach n'est pas obligatoire : chaque début de saison, une org sans coach décide d'en chercher un
   * (chance selon son budget), et ne prend qu'un coach à la hauteur de son standing (minCoaching selon le budget)
   * qui rende l'équipe plus forte qu'aucun coach. Sinon, elle reste sans coach.
   */
  hireChanceByBudget: [
    { minBudget: 1500, chance: 0.9 },
    { minBudget: 800, chance: 0.6 },
    { minBudget: -Infinity, chance: 0.35 },
  ],
  /** Le marché des coachs n'est pas toujours garni : les coachs générés sont tirés de (bas de fourchette − marketSpread) au haut. */
  marketSpread: 15,
  /** Coachs libres (anciens joueurs) proposés en plus des coachs générés. */
  poolCandidates: 2,
  /** Une org IA remplace son coach par un coach libre meilleur d'au moins upgradeGap points (chance par intersaison). */
  upgradeChance: 0.5,
  upgradeGap: 5,
  /** Indemnité ($K) pour débaucher le coach d'une autre organisation, selon sa note de coaching. */
  buyoutByCoaching: [
    { minCoaching: 70, fee: 120 },
    { minCoaching: 60, fee: 60 },
    { minCoaching: -Infinity, fee: 20 },
  ],
};

/** Offres de l'utilisateur : réaction du club vendeur. */
export const USER_BIDS = {
  starterMarkup: 0.3, // un titulaire coûte 30 % de plus que l'indemnité de base
  bestPlayerMarkup: 0.2, // + 20 % pour le meilleur joueur de l'équipe
  counterFrom: 0.75, // offre entre 75 % et 100 % du prix demandé : contre-proposition au prix demandé
  freeAgentMinOvrGap: 18, // agents libres proposés : OVR ≥ niveau de la région − cet écart
  maxSearchResults: 30,
};

/**
 * Mercato entre équipes IA (docs/design.md, section 6), à la mi-saison et après les Worlds.
 * Une org achète un joueur plus fort que son plus faible titulaire à une équipe plus pauvre, de sa région ou de
 * l'étranger, si elle peut payer l'indemnité et tenir la saison suivante. Un joueur d'une équipe sans org part gratuitement.
 */
export const AI_MARKET = {
  /** Transferts au plus par fenêtre et par région (région de l'acheteur). */
  maxPerWindow: { preseason: 0, midSeason: 1, worlds: 0, postWorlds: 4 },
  /**
   * Un joueur refuse une équipe plus faible que la sienne de ce nombre de points,
   * sauf si elle a de plus gros revenus que son org (ou s'il n'a pas d'org).
   */
  weakerTeamGap: 2,
  /**
   * Transferts internationaux (cahier des charges, point 12) : aucun visa ni permis de travail. Une recrue étrangère
   * doit seulement dépasser le titulaire visé de ce nombre de points en plus (adaptation à une nouvelle région) ;
   * à score égal, l'org préfère un joueur de sa région. Le joueur garde au moins son salaire (sim/aiMarket.js, salaryIn).
   */
  foreignExtraGap: 5,
};

/**
 * Mentalités de recrutement des orgs (docs/design.md, section 6) :
 * - buyChance : chance d'agir quand un déclencheur le demande (RECRUIT_TRIGGERS) ;
 * - upgradeGap : la recrue dépasse le plus faible titulaire d'au moins ce nombre de points (OVR, ou valeur pour un jeune) ;
 * - maxBuys : achats au plus par fenêtre.
 */
export const RECRUITING_STYLES = {
  /** Les meilleurs joueurs, quel qu'en soit le prix. */
  superTeam: { label: "Super team", goal: "Win Majors and the Worlds", buyChance: 0.95, upgradeGap: 2, maxBuys: 2 },
  /** Rester dans le top 4 de sa région. */
  contender: { label: "Contender", goal: "Top 4 of the region", buyChance: 0.85, upgradeGap: 3, maxBuys: 1 },
  /**
   * Tourné vers l'avenir : des jeunes à fort potentiel autour d'un vétéran.
   * Un jeune (maxAge ans au plus, potentiel ≥ OVR + minPotentialGap) est jugé sur (OVR + potentiel) / 2 ;
   * un joueur plus âgé n'est recruté que s'il manque un vétéran (veteranAge ans ou plus) parmi les titulaires.
   */
  youthProject: {
    label: "Youth project", goal: "Build for the future around a veteran",
    buyChance: 0.8, upgradeGap: 3, maxBuys: 1, maxAge: 21, minPotentialGap: 5, veteranAge: 23,
  },
  /** Petit poucet : peu d'achats, pas chers (au plus maxBudgetShare du budget), au meilleur rapport niveau / prix. */
  underdog: { label: "Underdog", goal: "", buyChance: 0.6, upgradeGap: 3, maxBuys: 1, maxBudgetShare: 0.5 },
};

/**
 * Mentalité imposée à certaines orgs. Les autres, au début de la carrière : projet jeune si le trio compte
 * un vétéran et deux jeunes (YOUTH_PROJECT_ROSTER), sinon contender si revenus ≥ CONTENDER_REVENUE, sinon underdog.
 * Les événements financiers (CLUB_EVENTS) peuvent ensuite la changer.
 */
export const ORG_STYLE = {
  "team-falcons": "superTeam",
  "gentle-mates": "superTeam",
  "geng-mobil1-racing": "superTeam",
  "shopify-rebellion": "superTeam",
  "karmine-corp": "youthProject",
};
export const CONTENDER_REVENUE = 650;

/** Objectif d'un petit poucet selon son rang de note dans sa région. */
export const UNDERDOG_GOALS = [
  { maxRank: 6, goal: "Qualify for a Major" },
  { maxRank: 11, goal: "Finish mid-table" },
  { maxRank: Infinity, goal: "Avoid finishing last" },
];

/** Trio « projet jeune » : un vétéran (veteranAge ans ou plus) et deux jeunes (youngAge ans ou moins). */
export const YOUTH_PROJECT_ROSTER = { veteranAge: 23, youngAge: 21 };

/**
 * Déclencheurs du mercato IA : une org n'achète pas à chaque fenêtre, seulement quand quelque chose ne va pas.
 * - weakLink : un titulaire décroche, selon un mélange d'OVR et de note de saison :
 *   (OVR moyen des titulaires − son OVR) / ovrGap + (noteBaseline − sa note) / noteGap ≥ 1
 *   (la note ne compte qu'à partir de minGames manches) ;
 * - superTeamCutoff : une super team éliminée avant le bracket final (hors top 8) d'un Major ou des Worlds,
 *   ou absente, change 1 ou 2 joueurs ;
 * - contender qui rate un Major : change un joueur, ou son coach (contenderCoachChance).
 */
export const RECRUIT_TRIGGERS = {
  weakLink: { ovrGap: 5, noteGap: 0.6, minGames: 6 },
  superTeamCutoff: 8,
  contenderCoachChance: 0.4,
};

/**
 * Autres jeux où l'org est présente (à vérifier) : rend possibles le rachat d'un slot de ligue fermée
 * et les gros transferts sur un autre jeu.
 */
export const OTHER_GAMES = {
  "karmine-corp": ["LoL", "Valorant"],
  "team-vitality": ["LoL", "Counter-Strike", "Valorant", "Rainbow Six"],
  "gentle-mates": ["Valorant", "LoL"],
  "team-falcons": ["Counter-Strike", "Valorant", "Overwatch"],
  "team-heretics": ["LoL", "Valorant", "Counter-Strike"],
  "ninjas-in-pyjamas": ["Counter-Strike", "Rainbow Six", "LoL"],
  nrg: ["Valorant", "Counter-Strike", "Overwatch"],
  "shopify-rebellion": ["LoL", "Valorant"],
  "geng-mobil1-racing": ["LoL", "Valorant"],
  "spacestation-gaming": ["Rainbow Six", "Overwatch"],
  "twisted-minds": ["Overwatch", "Counter-Strike"],
  furia: ["Counter-Strike", "Valorant", "Rainbow Six", "LoL"],
  "faze-clan": ["Counter-Strike"],
  mibr: ["Counter-Strike", "Valorant", "Rainbow Six"],
  big: ["Counter-Strike"],
  m80: ["Counter-Strike", "Valorant"],
  "fut-esports": ["Valorant", "Counter-Strike"],
  "wolves-esports": ["Rainbow Six"],
};
/** Ligues fermées dont un slot peut être acheté, par jeu et par région de l'org (default sinon). */
export const PRIVATE_LEAGUES = {
  LoL: { EU: "LEC", NA: "LTA", SAM: "LTA", default: "LoL" },
  Valorant: { default: "VCT" },
};

/**
 * Événements financiers des clubs, tirés à chaque intersaison (au plus un par org).
 * chance : par saison ; les montants sont en $K. Les effets sur le roster ne touchent pas l'équipe de l'utilisateur.
 */
export const CLUB_EVENTS = {
  /** Nouveau sponsor : revenus +25 % ; un petit poucet qui passe le seuil devient contender ; un renfort à la fenêtre suivante. */
  sponsor: { chance: 0.06, revenueBoost: 1.25, cash: 150 },
  /**
   * Très gros sponsor (petit poucet ou projet jeune seulement, très rare) : revenus ×4, l'org garde son meilleur joueur,
   * prend un coach et deux joueurs bien plus forts à la fenêtre suivante.
   */
  megaSponsor: { chance: 0.002, revenueFactor: 4, cash: 2000 },
  /** Rachat d'un slot de ligue fermée sur un autre jeu (LEC, VCT) : la division RL perd 60 % de son budget et 20 % de revenus pendant 2 saisons. */
  leagueSlot: { chance: 0.04, budgetLoss: 0.6, revenueFactor: 0.8, seasons: 2 },
  /** Gros transfert sur un autre jeu : la division RL perd 30 % de son budget. */
  otherGameTransfer: { chance: 0.05, budgetLoss: 0.3 },
  /** Bootcamp annulé pour économiser : +50 K$, mais l'équipe joue un peu moins bien la saison suivante. */
  bootcampCancelled: { chance: 0.04, saving: 50, moraleMalus: 1 },
  /**
   * Org dans le rouge (budget sous debtBelow) : retards de salaires (joueurs moins efficaces), ou banqueroute.
   * Banqueroute : budget à 0, revenus de petit poucet, l'org repart avec 3 jeunes et un vétéran fort qui baisse son salaire.
   * Une fois sur 4, l'org préfère une pause d'un an : l'équipe joue la saison sans org, puis l'org revient.
   */
  debtBelow: -150,
  salaryDelays: { chance: 0.4, moraleMalus: 1.5 },
  bankruptcy: { chance: 0.3, veteranSalaryCut: 0.5, pauseShare: 0.25 },
};

/**
 * Équipe académique (cahier des charges, point 13). Montants en $K.
 * Elle se fonde quand la trésorerie atteint unlockTreasury ; une fois fondée, elle reste même si la trésorerie baisse.
 * Les jeunes de l'académie ne jouent pas les RLCS : ils s'entraînent (progression des prospects + trainingBonus d'OVR
 * par intersaison, avec le coach de l'équipe première) et peuvent monter dans le roster pendant une fenêtre de transferts.
 * Un jeune qui dépasse maxAge quitte l'académie s'il n'a pas été promu.
 */
export const ACADEMY = {
  unlockTreasury: 5000,
  foundingCost: 500,
  upkeep: 100, // fonctionnement par saison (staff, bootcamps)
  salary: 15, // par jeune et par saison
  maxPlayers: 4,
  maxAge: 21,
  scoutChoices: 6, // jeunes de la région proposés à chaque fenêtre (les plus gros potentiels)
  trainingBonus: 1,
  /** Jeunes du ranked repérés quand la région n'a pas assez de prospects : âge, OVR sous le niveau régional, potentiel minimum (OVR + minGrowth). */
  trialists: { ages: [15, 18], ovrGap: [-22, -12], minGrowth: 6 },
};

/**
 * Primes de performance exceptionnelle (cahier des charges, point 14). Montants en $K par membre de l'effectif
 * (joueurs et coach). Proposées à l'utilisateur après l'exploit, à verser ou non.
 * Versée : moral (bonus de note d'équipe sur la saison en cours, ou la suivante pour un exploit aux Worlds)
 * et fidélité (le joueur demande moins pour prolonger, pendant loyaltySeasons saisons).
 * Un exploit plus grand remplace le plus petit du même événement (ex. Perfect Split plutôt que Grand Chelem du split).
 */
export const PERFORMANCE_BONUSES = {
  perfectMajor: { perMember: 20, morale: 0.4, loyalty: 0.05 }, // Major gagné sans perdre une série
  splitSweep: { perMember: 30, morale: 0.5, loyalty: 0.06 }, // les 3 Opens et le Major d'un split gagnés
  perfectSplit: { perMember: 60, morale: 0.8, loyalty: 0.1 }, // idem, sans perdre une seule série
  perfectWorlds: { perMember: 60, morale: 0.6, loyalty: 0.08 }, // Worlds gagnés sans perdre une série
  goldenRoad: { perMember: 120, morale: 1, loyalty: 0.15 }, // les 2 Majors et les Worlds gagnés
};
export const BONUS_LIMITS = { maxMorale: 1.5, maxLoyalty: 0.25, loyaltySeasons: 2 };

/**
 * Arrivée de nouvelles structures (cahier des charges, point 15), tirée à chaque intersaison (sim/clubEvents.js,
 * rollNewOrgs) : au plus une arrivée, avec la chance `chance`, à partir de la saison `fromSeason` ; chaque org n'arrive
 * qu'une fois. L'org reprend le roster d'une équipe sans org (jamais celle de l'utilisateur) : nouvelle équipe (id
 * <key>-<région>, nom, logo logos/<logo ou id>.png) ; l'ancienne équipe garde son nom et son palmarès.
 * Profils :
 * - youth : retour d'une structure avec un projet jeunes ; elle reprend l'équipe sans org la plus jeune et prometteuse ;
 * - opportunist : elle signe le meilleur roster sans structure d'une région où elle n'est pas déjà présente ;
 * - giant : grosse org internationale ; elle reprend le meilleur roster sans org de la région, injecte cash
 *   et reconstruit au mercato suivant (garde son meilleur joueur, prend un coach et deux joueurs bien plus forts,
 *   y compris à l'étranger). Une seule grosse org par intersaison.
 * revenue : revenus de structure par saison ($K) ; cash : trésorerie apportée ($K).
 */
export const NEW_ORGS = {
  chance: 0.35,
  fromSeason: 1,
  orgs: [
    { key: "solary", name: "Solary", profile: "youth", regions: ["EU"], revenue: 350, cash: 250 },
    { key: "big", name: "BIG", logo: "big", profile: "opportunist", regions: ["EU", "NA", "MENA", "SAM"], revenue: 450, cash: 300 },
    { key: "aj", name: "AJ", profile: "opportunist", regions: ["EU", "NA", "MENA", "SAM"], revenue: 300, cash: 200 },
    { key: "blg", name: "BLG", profile: "giant", regions: ["APAC"], revenue: 1400, cash: 2500 },
    { key: "geng", name: "Gen.G", profile: "giant", regions: ["APAC"], revenue: 1200, cash: 2000 },
    { key: "team-one", name: "Team One", profile: "giant", regions: ["APAC"], revenue: 1000, cash: 1800 },
  ],
};

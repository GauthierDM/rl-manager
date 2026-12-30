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
 * Salaire demandé par un joueur formé dans l'académie de son club (Gauthier 04/12/2026, academy/homegrownPay.js) :
 * - prix du marché = barème d'une région majeure (marketRegion) pour son OVR, ce que lui paieraient les gros clubs ;
 * - il s'aligne sur les finances du club : facteur sur ce prix selon les revenus de structure du club (interpolé entre
 *   les points de wealthCurve), jamais moins que le barème de sa région ou de celle du club ;
 * - selon sa mentalité (promotion) : l'ambitieux financier exige au moins le prix du marché, majoré de money ;
 *   le fidèle accepte d'être payé moins (loyal) ; les autres demandent le salaire aligné sur le club.
 * Au renouvellement, la même base passe par les facteurs de prolongation (PERSONALITY.talks).
 */
export const HOMEGROWN_PAY = {
  marketRegion: "EU",
  /** Revenus de structure du club ($K par saison) → facteur sur le prix du marché. */
  wealthCurve: [
    { revenue: 75, factor: 0.4 },
    { revenue: 220, factor: 1 },
    { revenue: 1200, factor: 1.4 },
  ],
  traitFactor: { money: 1.3, loyal: 0.75, balanced: 1, trophies: 1 },
};

/**
 * Finances propres à chaque organisation, en $K (docs/design.md, section 4) :
 * - revenue : revenus de structure par saison (sponsors, partenaires, réseaux sociaux) ;
 * - treasury : trésorerie au lancement de la carrière.
 * Une grosse org (Gentle Mates, Falcons) peut s'offrir les meilleurs joueurs ; une petite org (OGC FC)
 * couvre à peine ses salaires et doit gagner de l'argent avec les cash prizes, les résultats et la revente de ses pépites.
 * Karmine Corp et FaZe Clan sont en difficulté financière : revenus réduits, presque pas de trésorerie.
 * @type {Record<string, { revenue: number, treasury: number }>}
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
  not: { revenue: 320, treasury: 120 }, // Team Vision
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

/**
 * Petite organisation absente de ORG_FINANCES : revenus par région, trésorerie = 1/3 des revenus.
 * @type {Record<string, number>}
 */
export const DEFAULT_ORG_REVENUE = { EU: 220, NA: 180, MENA: 180, SAM: 160, OCE: 90, APAC: 80, SSA: 75 };
export const DEFAULT_TREASURY_SHARE = 1 / 3;

/** Cash prizes par place ($K, par équipe), barèmes RLCS 2026. Index 0 = 1re place. */
const places = (/** @type {[number, number][]} */ rows) => rows.flatMap(([n, prize]) => Array(n).fill(prize));
export const EVENT_PRIZES = {
  worlds: places([[1, 300], [1, 153], [2, 99], [2, 84], [2, 66], [4, 37.5], [4, 17.25], [2, 9], [2, 6]]),
  /** Utopia Cup : 5 % des gains des Worlds, avec la même part à chaque tour (les places 17 à 24 se partagent celle des derniers). */
  challengers: places([[1, 15], [1, 7.65], [2, 4.95], [4, 3.75], [8, 1.36875], [8, 0.1875]]),
  /** Esports World Cup : les vrais montants de 2026. Au total moins que les Worlds, mais plus pour le vainqueur (Gauthier, 29/12/2026). */
  ewc: places([[1, 400], [1, 180], [1, 100], [1, 60], [4, 35], [4, 20], [4, 10]]),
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

/**
 * Utopia Cup, argent partagé à parts égales entre les 32 équipes ($K par équipe, competition/season/cupMoney.js) : droits télé
 * chaque année, et une édition sur deux un ou deux gros sponsors (noms en texte seulement, aucun logo). S'y ajoute une prime de résultat,
 * par place, versée au club. Limite : le dernier de la Coupe, même une année avec sponsor, touche moins que le dernier des Worlds,
 * qui touche moins que le vainqueur de la Coupe (RESULTS_SPONSORING.worlds, EVENT_PRIZES et ORG_PRIZE_SHARE).
 */
export const CUP_MONEY = {
  tv: 25,
  results: [30, 15, 8, 8],
  sponsor: {
    chance: 0.5, twoBrands: 0.5, amount: [12, 20],
    brands: ["HP", "Ferrari", "Red Bull", "Logitech", "Porsche", "Samsung", "Sony", "Adidas", "Puma", "BMW", "Lenovo", "Nike", "Intel", "Mastercard"],
    inventedBrands: ["Voltano", "Kerion", "Brisk Cola", "Halvor Motors", "Nuvexa", "Pixelane", "Tarmac Oil", "Orbello"],
  },
};

/**
 * Part des cash prizes gardée par l'organisation ; le reste est partagé à parts égales entre les membres récompensés :
 * 3 titulaires + 1 remplaçant + le coach (PRIZE_SHARES au plus). Ni la réserve ni un joueur prêté ne touchent rien.
 */
export const ORG_PRIZE_SHARE = 0.2;

/**
 * Passage pro d'une équipe My Team (Gauthier 04/12/2026) : tant qu'elle est en ranked, elle garde tous ses cash prizes
 * (prizeShare, les joueurs jouent sans salaire). Elle peut passer pro après openPlayoffs Top 8 d'Open, avec de quoi assumer
 * salarySeasons saisons de salaires de joueurs à bas salaire (Gauthier 04/12/2026 : « 3 ans de salaire de joueur basse
 * réputation », le plus bas palier du barème de sa région, pour chaque joueur du roster, au moins 3). En passant pro, les
 * sponsors arrivent : une saison de revenus de structure s'ajoute à sa caisse.
 */
export const MY_TEAM_PRO = { openPlayoffs: 3, salarySeasons: 3, prizeShare: 1 };

/**
 * Le chemin du passage pro (Gauthier 28/12/2026, clubs/proPath.js) : tous les objectifs required, et need objectifs parmi choices.
 * L'étape semi-pro rapporte un sponsor local par saison (K$). savings : K$ de côté ; prosBehind : clubs pros de la région derrière
 * l'équipe en fin de saison ; growth : niveaux gagnés par un joueur depuis son arrivée. Le reste vient de MY_TEAM_PRO.
 */
export const PRO_PATH = {
  sponsor: 40, opensPlayed: 2, savings: 15, prosBehind: 3, growth: 4,
  stages: {
    amateur: { required: ["opensPlayed"], choices: ["beatPro", "sameTrio", "bestOrgless", "savings"], need: 2 },
    semiPro: { required: ["openTop8", "cash"], choices: ["openTop4", "majorPlayed", "aheadOfPros", "growth", "rankedToPro", "keptWanted", "beatFormer"], need: 3 },
  },
};

/**
 * Équipe amateur de l'utilisateur (Gauthier 04/12/2026) : quand son org se retire (org vendue), l'équipe repasse
 * en amateur comme une équipe My Team en ranked. Les titulaires restent sans salaire mais sont listés comme libres : à
 * chaque fenêtre, un joueur qu'une org IA veut (attractiveGap points sous le niveau de la région ou mieux, et meilleur
 * d'au moins upgradeGap que le plus faible titulaire de cette org) reste avec la probabilité
 *   stayBase + stayFromReputation × réputation / 100 − (OVR − niveau de la région) / starPenalty, bornée [minStay, maxStay].
 * Le remplaçant et la réserve deviennent libres tout de suite, mais restent liés au roster : l'utilisateur peut les faire
 * revenir sans salaire tant que l'équipe est amateur.
 */
/**
 * Négociation d'un joueur de ranked avec l'équipe amateur de l'utilisateur (Gauthier 08/12/2026, domain/clubs/amateurTalks.js).
 * Pas de salaire : il pose une condition, un objectif de saison (goals, du plus modeste au plus ambitieux) à atteindre pour
 * rester dans le roster, toujours sur un Open (phase de groupes, playoffs, demies, finale, victoire). Objectif réaliste pour
 * le niveau de l'équipe à son arrivée : note de l'équipe face au niveau de la
 * région (levelSteps : écarts à partir desquels il monte d'un cran ; ex. en EU, 72, une équipe à 70 vise les playoffs d'un
 * Open, plus faible la phase de groupes). +1 cran s'il a starGap d'OVR de plus que l'équipe ou chasse les trophées ;
 * −1 s'il est fidèle, s'il revient dans son ancienne équipe (tiedTo) ou s'il accepte le banc (refusé s'il serait titulaire).
 * Prime par titre (CONTRACT_BONUS) : chaque bonusStepShare × petit salaire de la région par titre vaut un cran (au plus maxBonusSteps).
 * Promesse au moins égale : il signe. En dessous, chance cachée selon le nombre de crans manquants (chanceBelow[n]) ;
 * sinon il redit son exigence à 1 cran (contre-offre), il met fin aux discussions de la fenêtre à 2 crans ou plus.
 * Objectif raté en fin de saison : il quitte le roster et redevient libre.
 */
export const AMATEUR_TALKS = {
  // Gauthier 08/12/2026 : seulement des objectifs d'Open (plus de Major ni de Worlds).
  goals: ["openGroups", "openTop8", "openTop4", "openTop2", "openWin"],
  goalText: {
    openGroups: "Reach the group stage of an Open",
    openTop8: "Reach the playoffs of an Open",
    openTop4: "Reach the semi-finals of an Open",
    openTop2: "Reach the final of an Open",
    openWin: "Win an Open",
  },
  levelSteps: [-3, 0, 3, 6],
  starGap: 5,
  chanceBelow: [1, 0.35, 0.08],
  bonusStepShare: 0.25,
  maxBonusSteps: 2,
};

/**
 * Prime par titre dans les contrats de l'utilisateur (Gauthier 08/12/2026, remplace les primes de performance de l'onglet
 * Roster) : montant fixé à la signature (recrue, prolongation, joueur de ranked), versé automatiquement à chaque titre de son
 * équipe pendant qu'il en est titulaire ou remplaçant : Open × open, Major × major, Worlds × worlds. Négociation : chaque $K
 * de prime compte pour salaryWeight $K de salaire face à sa prétention (le curseur de signature bouge), jusqu'à maxShare
 * de sa prétention au plus.
 */
export const CONTRACT_BONUS = { challengers: 0.5, open: 1, major: 2, ewc: 2, worlds: 4, salaryWeight: 0.5, maxShare: 0.3 };

export const AMATEUR_TEAM = { stayBase: 0.35, stayFromReputation: 0.6, starPenalty: 40, minStay: 0.1, maxStay: 0.95, attractiveGap: 3, upgradeGap: 2, contractSeasons: 2 };

/**
 * Don à un roster sans org (Gauthier 04/12/2026, economy/donation.js) : une org IA qui recrute un joueur d'un roster non pro
 * lui verse un don avec la chance minChance + (OVR − fromOvr) × chancePerOvr (bornée [minChance, maxChance]) ; montant tiré
 * sans plafond (loi exponentielle) autour de meanValueShare × sa valeur marchande (transferFee : indemnité de transfert selon OVR et potentiel), au plus la caisse de l'acheteur.
 */
export const AMATEUR_DONATION = { minChance: 0.05, maxChance: 0.5, fromOvr: 60, chancePerOvr: 0.012, meanValueShare: 1 };

/**
 * Réputation du manager (0 à 100, Gauthier 04/12/2026) : son palmarès avec son équipe et les joueurs passés sous ses ordres.
 * - titres : points par titre (Worlds, Major, Open) et par Top 4 de Major ou des Worlds, au plus titlesMax ;
 * - joueurs : pour chaque joueur qui a joué au moins une saison chez lui, points selon son meilleur OVR connu, au plus playersMax.
 */
export const REPUTATION = {
  titles: { worlds: 25, major: 10, ewc: 8, open: 3, challengers: 2, bigTop4: 2 },
  titlesMax: 60,
  players: [{ minOvr: 88, points: 6 }, { minOvr: 84, points: 3 }, { minOvr: 80, points: 1 }],
  playersMax: 40,
};
export const PRIZE_SHARES = 5;

/**
 * Prêts (docs/design.md, section 1 « Effectif, réserve et prêts ») : un joueur de la réserve part jouer ailleurs
 * jusqu'à la fin de la saison (retour avant l'intersaison). Le club prêteur paie ownerShare du salaire, l'hôte hostShare.
 * Un club n'accueille qu'un prêté à la fois ; il l'accepte si le joueur est meilleur que son plus faible titulaire
 * (ou si son roster est incomplet) et s'il peut payer sa part. Le prêté ne touche ni titres ni cash prizes chez l'hôte.
 * IA : une org garde au plus aiReserveMax joueurs en réserve et prête sa réserve (aiChance par fenêtre)
 * à une équipe plus pauvre de sa région.
 * Liste des prêts : au plus listRequests demandes en attente par joueur ; un refus laisse la place au club suivant.
 * Jeune d'académie prêté (domain/academy/academyLoans.js) : l'hôte paie tout son salaire.
 */
export const LOANS = { ownerShare: 0.6, hostShare: 0.4, maxPerHost: 1, aiReserveMax: 1, aiChance: 0.5, listRequests: 3 };

/**
 * Indemnité de transfert par valeur (docs/design.md, section 3).
 * Valeur = OVR, ou (OVR + potentiel) / 2 pour un joueur de 18 ans ou moins.
 */
export const TRANSFER_FEE_CURVE = /** @type {[number, number][]} */ ([[72, 15], [77, 40], [82, 90], [87, 180], [91, 330], [94, 560], [97, 850], [99, 1000]]);
export const TRANSFER_FEE_CAP = 1000;
/** Âge jusqu'auquel la valeur tient compte du potentiel. */
export const TRANSFER_YOUTH_AGE = 18;
/** De 19 à 21 ans : part du potentiel restant ajoutée à l'OVR. */
export const TRANSFER_TALENT = { maxAge: 21, share: 0.25 };

/** Offres de l'IA pour les joueurs de l'utilisateur, à chaque fenêtre de transferts. */
export const AI_OFFERS = {
  baseChance: 0.12, // chance qu'un joueur reçoive une offre
  perOvrAbove80: 0.03, // + par point d'OVR au-dessus de 80
  youthBonus: 0.1, // + si le joueur a 20 ans ou moins
  maxChance: 0.6,
  maxPerWindow: 2, // offres reçues au plus par fenêtre
  feeMarkup: [0, 0.25], // l'acheteur surenchérit de 0 à 25 % sur l'indemnité de base
  homeRegionWeight: 2, // une org de la région a deux fois plus de chances d'être l'acheteur qu'une org étrangère de même budget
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
  /**
   * Titres récents (Gauthier, 28/12/2026) : chaque titre des `seasons` dernières saisons ajoute sa part au salaire de base, à la signature
   * ou au renouvellement seulement. first : gagné avec une équipe première ; academy : avec une académie. Plafonds en $K.
   */
  titles: {
    seasons: 3,
    first: /** @type {Record<string, number>} */ ({ open: 0.1, major: 0.25, ewc: 0.25, worlds: 0.5 }),
    academy: /** @type {Record<string, number>} */ ({ open: 0.05, major: 0.1, worlds: 0.2 }),
    max: 250, traineeMax: 60,
  },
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
  lastSeasonFactor: 0.8, // contrat dans sa dernière saison : le club vend moins cher plutôt que de le perdre gratuitement
  /**
   * Un gros club (revenus de structure) tient à sa star : son meilleur joueur, ou un titulaire de ce niveau, sous contrat
   * pour deux saisons ou plus. Il ne cède qu'à ce prix, ou au prix normal contre un remplaçant à `replacementGap` points au plus.
   * Jamais au-dessus de TRANSFER_FEE_CAP : personne n'est inachetable (Gauthier, 26/12/2026).
   */
  hold: { minRevenue: 400, minOvr: 88, factor: 1.5, replacementGap: 6 },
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
  /**
   * Petites équipes (sans org, petit poucet) : elles bougent quand elles ratent leur objectif de saison
   * (SEASON_GOALS), sur leur propre quota par région, entre elles et avec les agents libres.
   * Une équipe sans org ne peut prendre qu'un joueur d'une autre équipe sans org ou un agent libre (rien à payer).
   */
  small: {
    maxPerWindow: { preseason: 0, midSeason: 1, worlds: 0, postWorlds: 3 },
    trio: { buyChance: 0.7, upgradeGap: 2, maxBuys: 1 }, // équipe sans org, comme une mentalité
    freeAgentGap: 6, // agents libres retenus : OVR ≥ niveau de la région − cet écart
  },
  /**
   * Protection des petites équipes (sans org, petit poucet, projet jeune) contre le pillage :
   * - une équipe qui a vendu à la fenêtre précédente ne vend pas à celle-ci (au plus une vente par saison) ;
   * - objectif de saison atteint : chaque titulaire refuse de partir avec metGoalStay (le projet avance) ;
   * - un joueur d'un trio sans org doit être convaincu de partir (TRIO_PITCH, comme pour l'utilisateur).
   */
  protect: { metGoalStay: 0.7 },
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

/**
 * Objectifs de saison (sim/objectives.js), pour toutes les équipes, mesurés en fin de saison :
 * - title : gagner un Major ou finir dans le top 4 des Worlds ; worlds : se qualifier pour les Worlds ;
 * - regionTop4 : finir dans le top 4 de la région (points de la saison) ; major : jouer au moins un Major ;
 * - openTop8 : finir au moins une fois dans le top 8 d'un Open ; notLast : ne pas finir dernier de la région.
 * Super team : title ; contender : regionTop4 ; les autres (projet jeune, petit poucet, sans org) selon leur rang
 * de note dans la région au début de la saison (GOAL_LADDER ; un projet jeune ne vise pas plus haut qu'un Major).
 */
export const SEASON_GOALS = {
  title: "Win a Major or reach the Worlds top 4",
  worlds: "Qualify for the Worlds",
  regionTop4: "Finish in the region's top 4",
  major: "Qualify for a Major",
  openTop8: "Reach the top 8 of an Open",
  notLast: "Avoid finishing last of the region",
};
export const STYLE_GOALS = { superTeam: "title", contender: "regionTop4" };
export const GOAL_LADDER = [
  { maxRank: 2, goal: "worlds" },
  { maxRank: 6, goal: "major" },
  { maxRank: 11, goal: "openTop8" },
  { maxRank: Infinity, goal: "notLast" },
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
  sponsor: { chance: 0.07, revenueBoost: 1.25, cash: 150 },
  /**
   * Gros investisseur (02/12/2026, Gauthier : « j'ai que des malus ») : +300 K$ de trésorerie, sans changer les revenus.
   * Avec le sponsor, les bonnes nouvelles (≈ 12 %) pèsent autant que les malus d'une org présente sur d'autres jeux (13 %).
   */
  investor: { chance: 0.05, cash: 300 },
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
   * Org IA très endettée (budget sous debtBelow) : banqueroute, qui remet sa dette à zéro.
   * Banqueroute : budget à 0, revenus de petit poucet, l'org repart avec 3 jeunes et un vétéran fort qui baisse son salaire.
   * Une fois sur 4, l'org préfère une pause d'un an : l'équipe joue la saison sans org, puis l'org revient.
   * 02/12/2026 (Gauthier) : un club dans le rouge (budget < 0, IA ou utilisateur) ne subit plus aucun malus
   * (retards de salaires supprimés, ni slot de ligue, ni transfert, ni bootcamp annulé) ; les sponsors restent possibles.
   */
  debtBelow: -150,
  bankruptcy: { chance: 0.3, veteranSalaryCut: 0.5, pauseShare: 0.25 },
  /**
   * Org vendue (0,5 % par saison et par org, celle de l'utilisateur comprise) : les nouveaux propriétaires la retirent
   * de l'esport. L'équipe continue sans org (pas de salaires, cash prizes seulement), le budget tombe à 0 (une dette reste),
   * l'académie ferme. Si l'équipe gagne ensuite un Major ou les Worlds, l'org revient en petit poucet
   * (et nomme de nouveau l'utilisateur CEO). Remplace le décès du dirigeant (Gauthier, 23/12/2026).
   */
  orgSold: { chance: 0.005 },
};

/**
 * Usure des dynasties (23/12/2026, clubs/dynasty.js), selon les titres mondiaux du club sur les seasons dernières saisons :
 * - raisePerTitle : hausse de salaire des champions d'un club IA à chaque titre ;
 * - renewalPerTitle : club de l'utilisateur, hausse du salaire demandé pour prolonger, par titre récent (au plus
 *   maxRenewalRaise). 20 % et 60 % avant le 27/12/2026 : un trio champion demandait plus de 500 K par saison et par joueur ;
 * - challengePerTitle : chance, par titre récent, qu'un titulaire champion veuille un nouveau défi (au plus maxChallenge).
 */
export const DYNASTY = { seasons: 5, raisePerTitle: 0.2, renewalPerTitle: 0.05, maxRenewalRaise: 0.15, challengePerTitle: 0.3, maxChallenge: 0.75 };

/**
 * Pré-contrats des orgs IA éliminées des Worlds (market/preContracts.js), deux passes par saison (LCQ, Worlds) :
 * aiChance : chance qu'une org en cherche un à chaque passe ; maxPerRegion : signatures au plus par région acheteuse et par passe.
 */
export const PRE_CONTRACTS = { aiChance: 0.3, maxPerRegion: 2 };

/**
 * Réserves (23/12/2026) : en fin de saison, une org dépense share de sa trésorerie au-dessus de above ($K), utilisateur compris.
 * Sans cette règle, l'argent des clubs triplait en 15 saisons et les deux plus riches gagnaient tout.
 */
export const RESERVES = { above: 1500, share: 0.6 };

/**
 * Antenne obligatoire (Gauthier, 29/12/2026 ; academy/richOutposts.js) : une org IA qui finit la saison au-dessus de above ($K) paie
 * foundingCost, puis upkeep pendant `seasons` saisons. localShare de l'argent va aux clubs de la région qui ont moins de helpBelow.
 */
export const RICH_OUTPOST = { above: 1500, foundingCost: 1000, upkeep: 200, seasons: 2, localShare: 0.5, helpBelow: 1000 };

/**
 * Équipe académique (cahier des charges, points 13 et 5). Montants en $K.
 * 29/11/2026 (section 5 du cahier) : plus de seuil de trésorerie (ancien 5 M) ; il suffit de pouvoir payer
 * foundingCost (500 000), puis upkeep (100 000) par saison, plus les salaires des jeunes et du coach d'académie.
 * 02/12/2026 : ces deux montants sont des prix de base, ajustés selon la force de la région (regionPricing).
 * Ouverte à l'utilisateur et aux orgs IA les plus riches (ai). Chaque académie a son propre coach (2 coachs par structure).
 * Les jeunes ne jouent pas les RLCS : ils s'entraînent à l'intersaison et jouent le circuit académique (circuit),
 * qui ne fait monter que le potentiel. Un jeune qui dépasse maxAge quitte l'académie s'il n'a pas été promu.
 */
export const ACADEMY = {
  /**
   * Académie offerte (Gauthier, 27/12/2026 ; academy/fundedAcademies.js) : un club champion du monde sur les `titleSeasons`
   * dernières saisons paie costShare × le prix de fondation pour une autre équipe de sa région, une fois par saison.
   * Petite équipe (sans org, ou revenus sous smallRevenue, en $K) : il paie aussi l'entretien et le coach chaque saison.
   */
  funding: { costShare: 0.5, titleSeasons: 3, smallRevenue: 300 },
  foundingCost: 500,
  upkeep: 100, // fonctionnement par saison (staff, bootcamps)
  salary: 15, // jeune de 13 ans et plus signé sans concurrence (par saison)
  maxPlayers: 6,
  maxAge: 18, // 18 ans maximum (avant : 21) : à 19 ans, l'utilisateur le signe ou valide sa sortie (sinon il part en fin de mercato)
  scoutChoices: 6, // jeunes de 13 ans et plus de la région proposés à chaque fenêtre (les plus gros potentiels)
  /** Liste des prospects : jeunes du ranked de moins de underAge ans, signés avec un petit contrat d'attente. */
  prospects: { underAge: 13, choices: 8 },
  /**
   * Concurrence des académies IA (enchère sous pli) : l'utilisateur choisit son offre parmi bids ($K par saison).
   * L'académie IA la plus riche de la région qui a de la place s'aligne jusqu'à un plafond caché, selon le potentiel
   * (rivalBidByPotential) ; une académie riche (trésorerie ≥ richTreasury) monte d'un cran (rivalRichBid).
   * Une fois sur deux, le plafond est le cran en dessous. L'utilisateur signe s'il offre plus que le plafond, sinon le rival signe.
   */
  bids: [5, 10, 20],
  rivalBidByPotential: [
    { minPotential: 90, bid: 20 },
    { minPotential: 85, bid: 10 },
    { minPotential: 0, bid: 5 },
  ],
  rivalRichBid: 30,
  richTreasury: 2500, // 3000 avant la règle des réserves (RESERVES)
  trainingBonus: 1,
  /**
   * Jeune fort (Gauthier, 28/12/2026, remplace la sortie obligatoire à 75) : de graduateOvr à leaveOvr − 1, il peut rester jusqu'à
   * maxAge ans si son club lui paie keepSalaries ($K par saison, selon son OVR). À leaveOvr, il quitte l'académie. Il peut être promu,
   * prêté (academyLoans.js) ou vendu (transferFee × graduateSaleFactor). Une pop-up demande le choix avant la fin du mercato
   * (ui/academy/youngExitModal.js). Les académies IA suivent la même règle. On ne signe pas un jeune déjà à graduateOvr.
   */
  graduateOvr: 75,
  leaveOvr: 80,
  keepSalaries: /** @type {Record<number, number>} */ ({ 75: 40, 76: 55, 77: 70, 78: 90, 79: 110 }),
  graduateSaleFactor: 1,
  /**
   * Déménagement de l'académie vers une autre région (Gauthier 03/12/2026) : costShare × prix de fondation de la région
   * d'arrivée (prix de la saison, regionPricing), pendant une fenêtre de transferts, une fois par saison. Les jeunes suivent.
   */
  move: { costShare: 0.5 },
  /**
   * Jeunes pros à faire venir dans l'académie (Gauthier 03/12/2026 : « plus dur de les faire venir ») : joueurs de 13 à
   * maxAge ans sous graduateOvr, remplaçants ou en réserve d'un autre club (jamais un titulaire), choices proposés
   * (les plus gros potentiels). Indemnité au club = transferFee × feeFactor ; à l'académie, il garde salaryShare de son
   * salaire pro (au moins le plus gros contrat d'attente). Il accepte avec la chance baseChance, moins potentialPenalty
   * s'il a un potentiel d'au moins bigPotential, moins abroadPenalty si l'académie n'est pas dans sa région (au moins minChance).
   * Une seule tentative par joueur et par fenêtre.
   */
  /**
   * Contre-proposition après une enchère perdue (Gauthier 04/12/2026) : le jeune vient de signer dans l'académie IA,
   * l'utilisateur voit l'offre du rival et peut proposer factors × cette offre ($K par saison), une fois par jeune et par
   * fenêtre. Chance (jamais montrée) : baseChance + perExtra × (facteur − 1), au plus maxChance ; très faible.
   */
  counterOffer: { factors: [1.5, 2, 3], baseChance: 0.05, perExtra: 0.05, maxChance: 0.15 },
  youngPros: { choices: 8, feeFactor: 1.2, salaryShare: 0.5, baseChance: 0.55, bigPotential: 88, potentialPenalty: 0.15, abroadPenalty: 0.15, minChance: 0.15 },
  /**
   * Antenne (Gauthier, 28/12/2026 ; academy/outpost.js) : une seule deuxième académie, dans une des régions les plus faibles, hors de la
   * sienne, à plein tarif (foundingCost et upkeep, $K, sans réduction). maxPlayers : 3 jeunes, juste de quoi jouer le circuit (29/12/2026), comme les
   * antennes des clubs IA (RICH_OUTPOST). Il faut une académie ouverte depuis `after` saisons.
   */
  outpost: { foundingCost: 1000, upkeep: 200, maxPlayers: 3, after: 3 },
  /**
   * Gros chèques pour un crack d'académie (Gauthier, 28/12/2026 ; academy/youthOffers.js) : à chaque mercato, avec la chance `chance`, un
   * club qui a minTreasury ($K) et une place dans son académie offre factor × son prix pour un jeune d'au moins minPotential.
   * Son prix : l'indemnité normale, ou basePrice + perPotential par point de potentiel au-dessus de minPotential si c'est plus.
   * L'utilisateur peut demander plus une fois (× raise, raiseChance de réussir). Dans l'autre sens, il fait une offre par mercato (bids).
   */
  youthOffers: {
    minPotential: 85, basePrice: 40, perPotential: 15, chance: 0.4, minTreasury: 1000, factor: [1.5, 3], raise: 1.25, raiseChance: 0.5,
    bids: [{ factor: 1.5, chance: 0.3 }, { factor: 2, chance: 0.5 }, { factor: 3, chance: 0.75 }],
    richPenalty: 0.2, poorTreasury: 300, poorBonus: 0.2, minChance: 0.1,
  },
  /** Jeunes du ranked repérés quand la région n'a pas assez de prospects : âge, OVR sous le niveau régional, potentiel minimum (OVR + minGrowth). */
  trialists: { ages: [13, 17], ovrGap: [-22, -12], minGrowth: 6 },
  /** Coach d'académie : coachs libres proposés (les meilleurs), plus un coach généré bon marché (coaching tiré dans generated). */
  coach: { choices: 4, generated: [45, 60] },
  /**
   * Registre des retraités (Gauthier, 29/12/2026 ; academy/retirees.js) : jusqu'à maxAge ans. fees : prime pour sortir de la retraite ($K),
   * aucune pour un ancien du club. Dès starOvr, l'ancienne star ne vient que dans un club classé topRank ou mieux, ou à une académie titrée.
   */
  retirees: { maxAge: 40, fees: [{ minOvr: 85, fee: 40 }, { minOvr: 78, fee: 15 }], starOvr: 85, topRank: 4 },
  /**
   * Aspirants (Gauthier, 28/12/2026 ; academy/coachTraining.js) : un pro à la retraite qui veut coacher passe d'abord son diplôme dans une
   * académie, en `seasons` saisons, ou `fast` s'il y gagne un Major ou le Mondial. Sans académie pendant `alone` saisons, il le passe
   * seul et progresse deux fois moins. Il reste toujours au moins `perRegion` aspirants libres par région : le jeu en crée au besoin.
   */
  trainee: { seasons: 3, fast: 2, alone: 2, perRegion: 2, coaching: [40, 55], ages: [23, 30] },
  /**
   * Académies des orgs IA (Gauthier, 28/12/2026) : à l'intersaison, une org qui peut payer la fondation, garder `reserve` ($K, × facteur de
   * prix de sa région) et tenir sustainSeasons saisons avec ses revenus en ouvre une. Ses revenus : ceux de structure, et sportShare de
   * ce que ses résultats lui ont rapporté la saison passée. Elle le fait sans tirage au sort. Même règle partout.
   * Elle ne la ferme qu'en vraie difficulté : la saison suivante, académie comprise, la mettrait dans le rouge. La rouvrir devient
   * alors son objectif : elle achète moins (saving : part de ses chances d'achat et de sa caisse) et rouvre au plus tôt `wait` saisons
   * après, avec une réserve × reserveFactor, pour ne pas ouvrir et fermer en boucle.
   * Elle signe au plus signsPerSeason prospects par intersaison (les plus gros potentiels de sa région), garde au plus
   * maxPlayers jeunes et promeut au plus promotionsPerSeason jeunes prêts (13 ans et plus, sim/aiAcademies.js) :
   * quand il manque un joueur, quand le jeune dépasse le moins bon joueur de promoteMargin d'OVR (ce joueur est libéré),
   * ou en réserve s'il est à reserveGap du moins bon joueur ou à 18 ans (dernière chance avant de partir libre).
   */
  ai: {
    reserve: 150, sustainSeasons: 3, sportShare: 0.75, signsPerSeason: 1, maxPlayers: 4,
    promoteMargin: 2, reserveGap: 12, promotionsPerSeason: 2,
    reopen: { wait: 2, reserveFactor: 2, saving: { buyChance: 0.3, spendShare: 0.3 } },
  },
  /**
   * Classement des meilleures académies (Gauthier, 28/12/2026 ; academyHonours.js) : points par titre du circuit, et par joueur formé
   * devenu titulaire en RLCS (au moins starterGames matchs dans une saison). noteGames : manches qu'il faut pour le record de la meilleure note.
   */
  ranking: { points: { worlds: 10, major: 4, open: 1, trained: 2 }, starterGames: 30, noteGames: 20 },
  /**
   * Prix selon la force de la région de l'académie (02/12/2026, demande de Gauthier : laisser les régions faibles
   * rattraper l'Europe). Vaut pour l'utilisateur et les orgs IA ; calculé une fois par saison (domain/academy/academyPricing.js).
   * Force d'une région = weights.results × part des résultats internationaux (points de Majors + Worlds sur les `seasons`
   * dernières saisons) + weights.level × part du niveau des rosters (moyenne des 4 meilleures équipes, comme le bilan des
   * régions). Sans résultat encore joué (1re saison), seul le niveau compte.
   * Les `weakRegions` régions les plus faibles paient fondation et entretien × facteur, entre minFactor et 1 :
   * facteur = minFactor + (1 − minFactor) × (force de la région / force de la 1re région qui paie plein tarif).
   * Plus une région faible se rapproche du haut, plus son prix remonte, sans saut quand elle sort du lot.
   * La réserve des orgs IA de ces régions baisse du même facteur.
   * upkeepPremium : multiplicateur d'entretien par région, en plus (Europe plus chère à faire tourner).
   */
  regionPricing: {
    weakRegions: 3,
    minFactor: 0.4,
    seasons: 3,
    weights: { results: 0.6, level: 0.4 },
    upkeepPremium: { EU: 1.3 },
  },
  /**
   * Circuit académique parallèle (Opens, Majors, Worlds académiques), joué en même temps que les RLCS.
   * Refait le 28/12/2026 (Gauthier) : Opens en ligne dans chaque zone, Majors et Mondial tous ensemble, vrais matchs. Il faut 3 jeunes pour
   * s'inscrire, le coach ne joue pas. Une zone de moins de zoneSize académies est complétée par des équipes amateurs (note entre
   * amateurs.min et max). À chaque événement, une équipe joue à son niveau ± formSd (écart type).
   * Aucun gain d'OVR : chaque jeune aligné a une chance de +1 de potentiel selon sa place (potentialChance[kind][place-1]).
   */
  circuit: {
    zones: [
      { id: "EU", name: "Europe", regions: ["EU"] },
      { id: "AM", name: "Americas", regions: ["NA", "SAM"] },
      { id: "ME", name: "MENA and Africa", regions: ["MENA", "SSA"] },
      { id: "AP", name: "Asia-Pacific", regions: ["APAC", "OCE"] },
    ],
    zoneSize: 8,
    /** Qualifiées d'office par zone, au Major (points du split) et au Mondial (points de la saison) ; les 8 autres places du Mondial vont aux points. */
    perZone: 2,
    amateurs: { min: 30, max: 50 },
    formSd: 7,
    /** Petite prime ($K) versée au club dont l'académie gagne les Worlds académiques (utilisateur et IA, Gauthier 02/12/2026). */
    worldsPrize: 100,
    potentialChance: {
      open: [0.06, 0.03, 0.01, 0.01], // 4 vainqueurs par Open, un par zone
      major: [0.35, 0.2, 0.1, 0.1],
      worlds: [0.6, 0.3, 0.15, 0.15],
    },
  },
};

/** Plafonds du moral et de la fidélité des anciennes primes de performance (retirées le 08/12/2026), encore lus dans les vieilles sauvegardes. */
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
 * Liste : vraies orgs esport riches (classements Forbes des orgs les plus valorisées, grosses orgs de LoL en Asie,
 * clubs saoudiens), toutes absentes de teams.json au 29/11/2026. Une org déjà présente dans le jeu sous ce nom
 * (même avec un suffixe, ex. « Gen.G Mobil1 Racing ») n'arrive jamais (rollNewOrgs).
 */
export const NEW_ORGS = {
  chance: 0.35,
  fromSeason: 1,
  /** regions : région(s) d'origine. L'org peut ouvrir dans n'importe quelle région ; une région d'origine pèse homeWeight contre 1. */
  homeWeight: 2,
  orgs: [
    // Projets jeunes.
    { key: "solary", name: "Solary", profile: "youth", regions: ["EU"], revenue: 350, cash: 250 },
    { key: "mouz", name: "MOUZ", profile: "youth", regions: ["EU"], revenue: 500, cash: 300 },
    { key: "team-go", name: "Team GO", profile: "youth", regions: ["EU"], revenue: 250, cash: 150 },
    { key: "gameward", name: "GameWard", profile: "youth", regions: ["EU"], revenue: 250, cash: 150 },
    // Opportunistes : elles signent un roster sans structure.
    // France et Allemagne.
    { key: "team-bds", name: "Team BDS", profile: "opportunist", regions: ["EU"], revenue: 600, cash: 400 },
    { key: "ldlc-ol", name: "LDLC OL", profile: "opportunist", regions: ["EU"], revenue: 350, cash: 200 },
    { key: "sk-gaming", name: "SK Gaming", profile: "opportunist", regions: ["EU"], revenue: 550, cash: 350 },
    { key: "sprout", name: "Sprout", profile: "opportunist", regions: ["EU"], revenue: 300, cash: 150 },
    { key: "eintracht-frankfurt", name: "Eintracht Frankfurt", profile: "opportunist", regions: ["EU"], revenue: 400, cash: 250 },
    { key: "unicorns-of-love", name: "Unicorns of Love", profile: "opportunist", regions: ["EU"], revenue: 300, cash: 150 },
    // Reste de l'Europe.
    { key: "astralis", name: "Astralis", profile: "opportunist", regions: ["EU"], revenue: 600, cash: 350 },
    { key: "movistar-koi", name: "Movistar KOI", profile: "opportunist", regions: ["EU"], revenue: 500, cash: 300 },
    { key: "guild", name: "Guild Esports", profile: "opportunist", regions: ["EU"], revenue: 350, cash: 200 },
    { key: "endpoint", name: "Endpoint", profile: "opportunist", regions: ["EU"], revenue: 250, cash: 150 },
    // Amériques.
    { key: "team-liquid", name: "Team Liquid", profile: "opportunist", regions: ["NA", "EU"], revenue: 900, cash: 700 },
    { key: "cloud9", name: "Cloud9", profile: "opportunist", regions: ["NA"], revenue: 850, cash: 600 },
    { key: "g2", name: "G2 Esports", profile: "opportunist", regions: ["EU", "NA"], revenue: 800, cash: 600 },
    { key: "100-thieves", name: "100 Thieves", profile: "opportunist", regions: ["NA"], revenue: 800, cash: 500 },
    { key: "optic", name: "OpTic Gaming", profile: "opportunist", regions: ["NA"], revenue: 600, cash: 400 },
    { key: "fnatic", name: "Fnatic", profile: "opportunist", regions: ["EU"], revenue: 650, cash: 400 },
    { key: "dignitas", name: "Dignitas", profile: "opportunist", regions: ["EU", "NA"], revenue: 400, cash: 250 },
    { key: "loud", name: "LOUD", profile: "opportunist", regions: ["SAM"], revenue: 500, cash: 350 },
    { key: "pain", name: "paiN Gaming", profile: "opportunist", regions: ["SAM"], revenue: 400, cash: 250 },
    { key: "team-one", name: "Team One", profile: "opportunist", regions: ["SAM"], revenue: 250, cash: 150 },
    // Grosses orgs qui investissent lourdement dans une région en retrait.
    { key: "blg", name: "BLG", profile: "giant", regions: ["APAC"], revenue: 1400, cash: 2500 },
    { key: "t1", name: "T1", profile: "giant", regions: ["APAC"], revenue: 1300, cash: 2200 },
    { key: "edg", name: "EDward Gaming", profile: "giant", regions: ["APAC"], revenue: 1100, cash: 1800 },
    { key: "al-qadsiah", name: "Al Qadsiah", profile: "giant", regions: ["MENA"], revenue: 1000, cash: 1800 },
  ],
};

// ---------- Mercato en 3 phases et dynamique des transferts (cahier des charges du 29/11/2026, section 4) ----------

/**
 * Mercato en 3 phases (docs/design.md, section 7) : 1. les IA recrutent (sim/aiMarket.js, runAiMarket) ;
 * 2. l'utilisateur recrute ; 3. les IA réagissent (runAiReactions) : une équipe qui a perdu un titulaire pendant la fenêtre
 * (vendu à l'utilisateur ou à une autre IA) cherche un vrai remplaçant au lieu du prospect qui bouche le trou.
 * reactionsPerWindow : réactions au plus par région ; reactionGap : la recrue dépasse son plus faible titulaire de ce nombre de points.
 */
export const MERCATO_PHASES = {
  reactionsPerWindow: { preseason: 2, midSeason: 2, worlds: 0, postWorlds: 3 },
  reactionGap: 1,
};

/**
 * Liste des transferts (p.transferListed) : le club accepte de vendre.
 * - prix demandé × priceFactor ; offres de l'IA pour un joueur listé de l'utilisateur : chance × offerBoost ;
 * - une org IA peut acheter un joueur listé à une équipe plus riche qu'elle ;
 * - les IA listent à chaque fenêtre les joueurs qui veulent partir, leurs remplaçants (hors coach)
 *   et les titulaires qui décrochent (sim/morale.js, listAiPlayers).
 */
export const TRANSFER_LIST = { priceFactor: 0.8, offerBoost: 2, maxOfferChance: 0.8 };

/**
 * Moral des joueurs (p.morale, 0 à 100, 50 = neutre) et demandes de départ (p.wantsOut), recalculés à chaque fenêtre
 * (sim/morale.js). Cible = base + facteurs ; le moral fait la moitié du chemin vers la cible à chaque fenêtre.
 * Sous wantsOutBelow, le joueur demande à partir. Exception : le vétéran d'un projet jeune (rebuild) est fidèle,
 * son moral ne descend pas sous veteranFloor et il ne demande jamais à partir (il ne part que s'il est vendu).
 * Demande refusée par l'utilisateur : refusedMalus de note d'équipe tant qu'il reste et veut partir, et il refuse de prolonger.
 */
export const MORALE = {
  base: 60,
  bench: -20, // remplaçant
  tooGood: { gap: 4, malus: -15 }, // son OVR dépasse la note d'équipe d'au moins gap points
  goalFailed: -15, // objectif de saison raté (chasseur de trophées : × 1,5)
  goalMet: 10,
  underpaid: { below: 0.8, malus: -20 }, // salaire < below × barème de son niveau (cherche l'argent : × 1,5)
  loyal: 20,
  homeClub: 10,
  wantsOutBelow: 35,
  veteranFloor: 55,
  refusedMalus: 0.5,
};

/**
 * Rotation des gros rosters (cahier des charges : 80 % → 90 %) : après les Worlds, une org du top topRank de sa région
 * (note d'équipe) dont le trio n'a pas changé depuis staleSeasons saisons change au moins un joueur avec la chance chance
 * (raison « Roster figé »), hors quota de la région. Elle peut acheter à une équipe plus riche qu'elle (indemnité payée)
 * et se contente d'un joueur à peine moins bon que son plus faible titulaire (upgradeGap négatif : sang neuf ;
 * fallbackGap si elle ne trouve personne).
 */
export const ROSTER_ROTATION = { topRank: 4, staleSeasons: 2, chance: 0.9, upgradeGap: -2, fallbackGap: -5 };

/**
 * Nouvelle org riche (revenus ≥ minRevenue, ex. Al Qadsiah, Team Liquid) : à son premier mercato, sa première recrue vient
 * d'une équipe du top topRank de sa région (note d'équipe), même plus riche qu'elle ; le joueur demande salaryPremium × son salaire.
 */
export const NEW_ORG_TARGET = { minRevenue: 650, topRank: 3, salaryPremium: 1.3 };

/**
 * Objectifs dynamiques (sim/objectives.js, refreshGoals) : recalculés à la fin de chaque fenêtre selon la note du roster
 * (achats, ventes), puis décalés d'un cran selon la santé financière : budget < poorBelow ($K) → un cran plus bas ;
 * budget > richAbove × revenus → un cran plus haut. Ordre des objectifs, du plus facile au plus dur : order.
 */
export const DYNAMIC_GOALS = {
  poorBelow: 0,
  richAbove: 2,
  order: ["notLast", "openTop8", "major", "regionTop4", "worlds", "title"],
};

/**
 * Ambition qui suit le niveau réel (sim/ambition.js), revue à chaque fenêtre de transferts (et une fois au chargement
 * d'une ancienne sauvegarde). Niveau d'une équipe :
 * - elite : rang de note ≤ eliteRank dans la région et (note ≥ eliteRating ou titre récent), ou titre récent et rang ≤ strongRank ;
 * - strong : rang ≤ strongRank, ou Worlds joués la saison passée ; normal sinon.
 * Titre récent : Major ou Worlds gagné sur les titleSeasons dernières saisons.
 * Une org elite devient super team, une org strong au moins contender ; la mentalité gagnée retombe sur celle d'origine
 * quand le niveau ne suit plus. tierGoals : objectif minimal de chaque niveau, pour toutes les équipes (orgs ou non).
 */
export const AMBITION = {
  titleSeasons: 3,
  eliteRank: 2,
  eliteRating: 86,
  strongRank: 4,
  tierGoals: { elite: "title", strong: "regionTop4", normal: null },
};

/**
 * Retrait temporaire d'une org (cahier des charges, section 4) : en plus de la pause qui suit une banqueroute,
 * chaque org IA peut se retirer une saison au hasard (chance par saison). L'équipe joue sans org sous un nom généré
 * (pseudo de son meilleur joueur + suffix, ex. « Lefty Esport ») avec le drapeau de sa région.
 * Au retour, l'org rachète son trio s'il est encore dans le top keepTrioRank de la région, sinon le meilleur roster sans org.
 */
export const WITHDRAWAL = {
  chance: 0.01, suffix: "Esport", keepTrioRank: 8,
  /** Équipe laissée par une org : elle reprend son ancien nom, sauf celle-ci, qui en change (Gauthier, 30/12/2026). */
  rebrand: { "Radosin Corp": "Kaydop Corp" },
};

/**
 * Mode dette (Gauthier, 02/12/2026, sim/debt.js) : un club dont le budget passe sous 0 est en dette, sous deepBelow
 * en dette profonde. Ses joueurs partent en solde (fireSale × l'indemnité, au moins moitié prix) et les équipes IA
 * se jettent dessus. Pour l'utilisateur : offres plus nombreuses (offerChance minimale par joueur, maxOffers par fenêtre,
 * acheteurs de toute région, même pour un renfort à peine égal : minUpgrade), refus interdits par le conseil
 * (canRefuse), seuls les jeunes de youthAge ans ou moins peuvent être prolongés. Les orgs IA en dette vendent
 * leur meilleur joueur aux plus riches (aiMaxSales ventes par fenêtre au plus, tant qu'elles restent dans le rouge).
 */
export const DEBT = {
  below: 0,
  deepBelow: -300,
  fireSale: { debt: 0.5, deep: 0.35 },
  offerChance: { debt: 0.5, deep: 0.8 },
  maxOffers: { debt: 4, deep: 6 },
  minUpgrade: -3,
  canRefuse: false,
  youthAge: 21,
  aiMaxSales: 2,
  aiMinUpgrade: 0,
};

/**
 * Élan d'une région (Gauthier, 27/12/2026 ; economy/regionBoost.js) : une région d'au plus maxPlaces places aux Worlds gagne
 * le titre. Ses autres orgs reçoivent cash ($K) et revenueFactor × leurs revenus pendant `seasons` saisons, les `recruiters` plus
 * riches se renforcent. Avec cet argent, elles ouvrent plus vite une académie (ACADEMY.ai).
 */
export const REGION_BOOST = { maxPlaces: 2, cash: 250, revenueFactor: 1.5, seasons: 3, recruiters: 3 };

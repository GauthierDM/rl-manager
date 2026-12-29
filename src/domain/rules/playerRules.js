// @ts-check
// Règles joueurs (docs/design.md, section 1). Données pures, aucune logique.

/** Âge minimum pour jouer en pro (limite Psyonix). */
export const PRO_MIN_AGE = 13;

/** Stats techniques : elles progressent avec l'entraînement et les résultats. */
export const TECHNICAL_STATS = ["mechanics", "gameSpeed", "attack", "defense", "goalkeeping"];
/** Stats de maturité : elles viennent avec l'âge et le travail du coach. */
export const MATURITY_STATS = ["mental", "pressure"];

/**
 * Progression technique, stat par stat. Chaque saison, chaque stat technique reçoit :
 * gain naturel (part de l'écart OVR → potentiel, selon l'âge, plafonnée selon l'OVR)
 * + effet des résultats (-1, 0 ou +1) + un petit aléa (-1, 0 ou +1).
 */
export const GROWTH = {
  /** Part de l'écart OVR → potentiel comblée par saison, selon l'âge. */
  // 29/11/2026 : carrières plus courtes, les pépites doivent atteindre leur potentiel vers 19-21 ans (avant : 0,15 et 0,08).
  gapShareByAge: [
    { maxAge: 17, share: 0.35 },
    { maxAge: 20, share: 0.3 },
    { maxAge: 22, share: 0.15 },
  ],
  /**
   * Gain naturel maximal par stat technique et par saison, selon l'OVR actuel.
   * À 60 et plus, un gros écart au potentiel (pépite) ajoute +1 par tranche de gapStep points.
   * Niveau pro (75+) inchangé : +1 à +4 d'OVR par an pour un jeune pro (demande du 28/11/2026).
   * Semi-pro (60-74) : avant le 29/11/2026, +2 sans bonus ; une pépite y passe maintenant 2 à 3 fois plus vite.
   */
  maxGainByOvr: [
    { minOvr: 75, max: 1, gapStep: 6 },
    { minOvr: 60, max: 4, gapStep: 4 },
    { minOvr: 40, max: 12 },
    { minOvr: -Infinity, max: 14 },
  ],
  /** Probabilité d'un aléa de -1 ou de +1 sur chaque stat technique. */
  noiseChance: 0.25,
};

/**
 * Maturité (mental, pression) : chaque saison, la stat comble une part de l'écart
 * avec la valeur typique de son âge (elle ne baisse jamais), et un bon coach ajoute
 * une chance de +1 par stat.
 */
export const MATURITY = {
  /** Valeur typique selon l'âge (interpolée entre ces points). */
  byAge: [
    { age: 13, value: 40 },
    { age: 16, value: 55 },
    { age: 20, value: 68 },
    { age: 24, value: 78 },
    { age: 28, value: 85 },
  ],
  share: 0.3,
  /** Chance de +1 par stat = (coaching - coachFrom) / coachSpan, entre 0 et coachMax. */
  coachFrom: 40,
  coachSpan: 60,
  coachMax: 0.8,
};

/** Potentiel de départ d'un joueur réel sans valeur dans stats.json : OVR + marge. */
export const INITIAL_POTENTIAL = {
  baseMargin: [2, 5],
  /** Marge en plus par année sous cet âge. */
  youthAge: 20,
  perYoungYear: 1,
};

/**
 * Impact du coach sur la force de l'équipe en match (modificateur ajouté à la note moyenne).
 * Note de coaching : champ "coaching" de stats.json, sinon la stat mental du coach.
 * Repère : un écart de 8 points de note d'équipe ≈ 73 % de chances de gagner une manche.
 */
export const COACHING = {
  baseline: 60, // coaching neutre (modificateur nul)
  perPoint: 0.08, // modificateur par point au-dessus/en dessous du neutre
  noCoach: 40, // note utilisée pour une équipe sans coach
  pressureWeight: 0.15, // +15 % d'effet par niveau de pression (Worlds = 3 → +45 %)
  playingFactor: 0.5, // coach qui dépanne comme joueur : il garde la moitié de son effet (présence mentale)
  min: -2.5,
  max: 3,
};
/**
 * Réactivité (docs/design.md, section 1 « Réactivité ») : réflexes et vitesse de réaction, très haute chez les jeunes,
 * en baisse dès 23 ans puis de plus en plus vite. Elle pèse 25 % de l'OVR (STAT_WEIGHTS).
 * offsetByAge : écart typique entre la réactivité et le niveau du joueur (OVR des autres stats), interpolé.
 * Chaque intersaison, la réactivité perd offset(âge + 1) − offset(âge) : −3 à 23 ans (≈ −0,75 d'OVR),
 * −5 à 24 ans, −6 à 25 ans, −7 à 26-27 ans (≈ −1,75 d'OVR par saison).
 * À la création d'un joueur, l'OVR ne change pas : les autres stats compensent.
 */
export const REACTIVITY = {
  offsetByAge: [
    { age: 13, value: 10 },
    { age: 17, value: 10 },
    { age: 20, value: 8 },
    { age: 22, value: 6 },
    { age: 23, value: 3 },
    { age: 24, value: 0 },
    { age: 25, value: -5 },
    { age: 26, value: -11 },
    { age: 27, value: -18 },
    { age: 28, value: -25 },
    { age: 32, value: -45 },
  ],
};

/** Gain d'OVR passif par an en ranked (cracks de 11-12 ans). */
export const RANKED_GAIN = 2;
export const MAX_RATING = 99;

/**
 * Effet des résultats sur chaque stat technique, à tout âge.
 * score = personalWeight × (note − noteBaseline) + bonus d'équipe, tronqué puis borné.
 * Repères (notes de saison simulées depuis la refonte du 29/11/2026, sim/stats.js gameNote, baisses pour Majors
 * et Worlds manqués comprises : médiane ≈ 6 ; équipes des Worlds ≈ 6,75, non qualifiées ≈ 5,9 ; p10-p90 5,6 à 6,7, max ≈ 7,5) :
 * champion avec 7,5 de note → +4 par stat (≈ +3 d'OVR) ; non qualifié avec 4,9 → −2 par stat.
 */
export const RESULTS = {
  minGames: 10, // en dessous, la note personnelle ne compte pas
  noteBaseline: 6, // note médiane d'une saison, baisses pour Majors et Worlds manqués comprises
  personalWeight: 1.5,
  minBonus: -2,
  maxBonus: 4,
};

/** Bonus d'équipe selon la place aux Worlds (null = non qualifiée). */
export const teamResultScore = (/** @type {number | null} */ worldsPlace) => {
  if (worldsPlace == null) return -0.5;
  if (worldsPlace === 1) return 2;
  if (worldsPlace === 2) return 1.5;
  if (worldsPlace <= 4) return 1;
  if (worldsPlace <= 8) return 0.5;
  return 0;
};

/** Boost Worlds : champion +1 OVR, finaliste +1 potentiel. */
export const WORLDS_BOOST = { championOvr: 1, finalistPotential: 1 };

/** +1 potentiel pour les N meilleures notes moyennes de la saison. */
export const POTENTIAL_TOP = { count: 5, minGames: 20 };

/**
 * Retraite : probabilité de base par âge, puis modificateurs et bornes.
 * Carrières courtes (demande de Gauthier du 29/11/2026) : la plupart des joueurs arrêtent vers 24-26 ans,
 * même les stars ; les bons résultats ne retiennent un joueur que jusqu'à goodResultMaxAge.
 */
export const RETIREMENT = {
  byAge: [
    { maxAge: 19, chance: 0.01 },
    { maxAge: 21, chance: 0.02 },
    { maxAge: 22, chance: 0.04 },
    { maxAge: 23, chance: 0.08 },
    { maxAge: 24, chance: 0.18 },
    { maxAge: 25, chance: 0.35 },
    { maxAge: 26, chance: 0.55 },
    { maxAge: Infinity, chance: 0.8 },
  ],
  ovrDropThreshold: 2,
  ovrDropPenalty: 0.1,
  // « OVR faible » = sous le niveau de sa région moins cet écart.
  lowOvrGap: 5,
  lowOvrPenalty: 0.1,
  goodNote: 7.5, // ≈ meilleures notes de saison depuis la refonte des notes du 29/11/2026 (avant : 7 sur l'ancienne échelle)
  goodResultFactor: 0.5,
  goodResultMaxAge: 24, // au-delà, même un champion du monde n'est plus retenu par ses résultats
  min: 0.01,
  max: 0.9,
};

/**
 * Régens repérés en ranked dès 11 ans (section 5 du cahier, 29/11/2026 ; avant : 13 ans à 19-20 d'OVR).
 * OVR de départ abaissé de 2 saisons de gain en ranked (RANKED_GAIN) : à 13 ans, ils ont le niveau d'avant.
 */
export const REGEN_NORMAL = {
  age: 11,
  ovr: [15, 16],
  potentialTiers: [
    // Plus de grosses pépites (Gauthier, 29/11/2026) : 10 % à 90 et plus, dont 2 % à 95 et plus (avant : 80 / 15 / 4,9 / 0,1 %).
    { min: 70, max: 84, weight: 0.65 },
    { min: 85, max: 89, weight: 0.25 },
    { min: 90, max: 94, weight: 0.08 },
    { min: 95, max: 98, weight: 0.02 - 1e-6 },
    { min: 99, max: 99, weight: 1e-6 },
  ],
};

/** Jeunes déjà en ranked au début de la carrière (regens.js, startingProspects) : part des équipes qui en ont un, par âge. */
export const STARTING_YOUTH = { ages: [13, 14, 15, 16], perAge: 0.5 };

/** Cracks détectés à 11-12 ans. Potentiel pondéré par (100 - p). */
export const REGEN_CRACK = {
  ages: [11, 12],
  ovr: [30, 35],
  potential: [78, 99],
  chanceByRegion: { EU: 0.8, NA: 0.8, MENA: 0.55, SAM: 0.55, OCE: 0.4, APAC: 0.4, SSA: 0.4 }, // avant le 29/11/2026 : 0,45 / 0,3 / 0,2
};

/** Un prospect non signé à cet âge quitte le jeu. */
export const PROSPECT_MAX_AGE = 21;

/**
 * Joueurs de ranked (Gauthier 04/12/2026) : joueurs jamais passés pro, recrutables par tous et seuls recrutables
 * par une équipe My Team tant qu'elle n'est pas pro. Chaque saison, perRegion nouveaux par région (startPerRegion au début
 * de la carrière), quelques points sous le niveau de la région. Une pépite (pepite.chance par joueur, 1 %) :
 * 13 à 16 ans, déjà très fort (OVR ovr), potentiel 92 à 99.
 */
export const RANKED_POOL = {
  startPerRegion: 9,
  perRegion: 6,
  ages: [16, 20],
  ovrGap: [4, 12],
  potentialGain: [0, 10],
  pepite: { chance: 0.01, ages: [13, 16], ovr: [76, 82], potential: [92, 99] },
};

/**
 * Pépites de ranked disputées en fin de fenêtre (academy/pepiteContest.js) : poids d'une académie IA de la région avec de la
 * place et d'une équipe amateur IA (sans org) où elle serait titulaire ; contrat (sans salaire) chez un amateur.
 */
export const PEPITE_CONTEST = { academyWeight: 3, amateurWeight: 1, amateurSeasons: 2 };

/**
 * Pseudos réservés aux pépites de ranked (1 %) (Gauthier 04/12/2026 ; plus aux régens à 95 de potentiel depuis le 26/12/2026,
 * ils sortaient presque tous dès le début) : jamais donnés à un autre joueur. Chacun ne sert qu'une fois, à un joueur de sa région, qui prend sa nationalité.
 */
export const STAR_PSEUDOS = {
  names: [
    { name: "SamDaSeal", nationality: "us", region: "NA" },
    { name: "Kyotaro54", nationality: "fr", region: "EU" },
    { name: "EJ", nationality: "us", region: "NA" },
    { name: "MistakenJoe", nationality: "us", region: "NA" },
    { name: "AesAqua", nationality: "us", region: "NA" },
    { name: "Pat", nationality: "de", region: "EU" },
    { name: "agent_flemme", nationality: "fr", region: "EU" },
    { name: "Samousam", nationality: "fr", region: "EU" },
  ],
};
/** Un prospect peut remplacer un retraité s'il est à moins de cet écart du niveau régional. */
export const PROSPECT_READY_GAP = 18;

/** Remplaçant généré quand aucun prospect n'est prêt (provisoire, avant le mercato). */
export const REPLACEMENT = { ages: [17, 19], ovrGap: [-7, -1], potentialGain: [3, 12] };

/** Durée des contrats en saisons. */
export const CONTRACT_SEASONS = [1, 3];

/**
 * Effectif (docs/design.md, section 1 « Effectif, réserve et prêts ») : 3 titulaires + 1 remplaçant + le coach.
 * Seuls ces 5 membres touchent les titres et les cash prizes. Les joueurs en plus sous contrat vont en réserve,
 * sans limite pour l'utilisateur (les orgs IA en gardent au plus LOANS.aiReserveMax, data/economy.js).
 * Le coach peut tenir le rôle de remplaçant : une équipe avec coach peut n'avoir que 3 joueurs.
 */
export const ROSTER = { starters: 3, size: 4 };

/**
 * Stabilité des titulaires en rôle automatique (01/12/2026) : un titulaire ne perd pas sa place pour un point d'OVR.
 * Score de sélection = OVR + incumbentBonus s'il était titulaire au dernier événement de ce club
 * + indemnité payée par ce club / feePerPoint (au plus maxFeeBonus) : une recrue chère n'est pas mise au banc à la légère.
 */
export const LINEUP_STABILITY = { incumbentBonus: 1.5, feePerPoint: 100, maxFeeBonus: 2 };

/**
 * Rôle choisi dans l'effectif (p.contract.role) : absent = automatique (les meilleurs OVR jouent).
 * Un joueur signé avec la clause Remplaçant arrive avec le rôle "bench".
 */
export const SQUAD_ROLES = ["starter", "bench", "reserve"];

/**
 * Blessures (docs/design.md, section 1 « Blessures »). Tirées après chaque Open, Major, LCQ et Worlds.
 * Durée en événements : la fenêtre entre les splits compte comme un événement de repos.
 * Un blessé ne joue pas tant qu'un joueur valide ou le coach peut le remplacer ; sinon il joue diminué.
 */
export const INJURY = {
  chancePerEvent: 0.02,
  durations: [{ events: 1, weight: 60 }, { events: 2, weight: 30 }, { events: 3, weight: 10 }],
  illnessShare: 0.15, // part de maladies : une absence comme une blessure, seul le libellé change
  playHurtMalus: 6, // OVR de match en moins s'il doit jouer blessé
};

/** OVR d'un coach sans carrière pro connue (les ex-pros ont leurs stats dans stats.json). */
export const COACH_DEFAULT_OVR = [40, 50];

/**
 * Postes en 3v3 (rotation) : le 1er homme presse et finit les actions (zen, Daniel),
 * le 2e homme soutient au milieu (Atow), le 3e homme reste en dernier défenseur (Vatira).
 * Tout le monde tourne, le poste est la tendance de jeu du joueur.
 */
export const POSITIONS = {
  list: ["first", "second", "third"],
  label: { first: "1st man · Striker", second: "2nd man · Playmaker", third: "3rd man · Anchor" },
  short: { first: "1st", second: "2nd", third: "3rd" },
  missingMalus: 1.5, // note d'équipe : par poste non couvert parmi les 3 titulaires
  // OVR de match d'un joueur placé hors de son poste préféré : min, plus perStatPoint par point de stat
  // qui lui manque pour le nouveau poste (sim/positions.js, positionMalus), plafonné à max.
  // Un joueur complet (Vatira) ne perd que min ; un pur attaquant mis en 3e homme perd beaucoup plus.
  outOfPosition: { min: 1, perStatPoint: 1.5, max: 8 },
};

/** Négociation du contrat avec le joueur (ou le coach), une fois le club d'accord. */
export const CONTRACT_TALKS = {
  seasons: [1, 2, 3],
  wrongPositionFactor: 1.25, // le joueur veut 25 % de plus pour jouer hors de son poste
  weakerTeamFactor: 1.15, // + 15 % si l'équipe est nettement plus faible que la sienne
  weakerTeamGap: 3, // écart de note d'équipe à partir duquel elle est « nettement plus faible »
  veteranAge: 24, // à partir de cet âge, le joueur veut de la sécurité : + 10 % pour 1 saison
  shortDealFactor: 1.1,
  prospectAge: 20, // un jeune à fort potentiel ne veut pas s'engager trop longtemps : + 15 % pour 3 saisons
  prospectGap: 5,
  longDealFactor: 1.15,
  // Gauthier 04/12/2026 : dans la zone orange de la jauge (70 à 100 % de sa demande), il fait toujours une contre-offre.
  counterFrom: 0.7, // offre entre 70 % et 100 % du salaire demandé : il fait une contre-proposition (son prix)
  walkAwayBelow: 0.7, // sous 70 % : il met fin aux discussions (zone rouge)
  // Offre sous sa demande : chance cachée qu'il accepte quand même (market/lowOffer.js), nulle sous floor,
  // maxChance juste sous sa demande, en courbe : 95 % ≈ 40 %, 85 % ≈ 25 %, 70 % ≈ 8 %, 60 % ≈ 2 %.
  lowOffer: { floor: 0.5, maxChance: 0.5, curve: 2 },
  leaveTrioFactor: 1.3, // joueur d'un trio sans org : il abandonne son projet et ses coéquipiers, + 30 %
  trioLeaderFactor: 1.2, // en plus pour le meilleur joueur du trio, souvent celui qui a monté le projet
  // Clause Remplaçant : il ne joue que si un titulaire est blessé, et demande 25 % de moins.
  // Un joueur qui serait titulaire chez toi (meilleur que ton 3e titulaire) refuse la clause.
  benchFactor: 0.75,
  // Prolongation : agent, caractère, titres et finances du club cumulés ne dépassent jamais 125 % du prix du marché
  // (Gauthier 27/12/2026). Le poste, la durée et les clauses choisis s'appliquent après.
  maxRenewalFactor: 1.25,
};

/**
 * Joueur d'un trio sans org (docs/design.md, section 3) : avant de parler contrat, il faut le convaincre
 * de quitter son projet. Une seule tentative par fenêtre. Chance = base + perRatingPoint × (note de ton équipe
 * − note de son trio), bornée ; le meneur du trio est plus dur à convaincre.
 */
export const TRIO_PITCH = { base: 0.5, perRatingPoint: 0.06, leaderMalus: 0.15, min: 0.1, max: 0.9 };

/**
 * Libération d'un joueur ou d'un coach par l'utilisateur.
 * Coût = salaire restant de la saison en cours + indemnité (part du salaire des saisons suivantes).
 * Gratuit (salaire restant seulement) si le contrat finit à la fin de la saison et que la saison est entamée.
 */
export const RELEASE = {
  severanceShare: 0.5,
  /** Part de la saison qui reste à payer selon la fenêtre (les salaires sont payés en fin de saison). */
  seasonLeft: { preseason: 0, midSeason: 0.5, worlds: 0.15, postWorlds: 0 }, // Worlds : il reste ≈ 2 mois de contrat
};

/**
 * Note de saison : une équipe qui rate un Major (ou les Worlds) voit la note de chacun de ses joueurs
 * baisser d'autant, tout de suite (−0,45 au plus sur la saison). Les matchs suivants peuvent la faire remonter.
 * La plupart des équipes ratent Majors et Worlds : noteBaseline (RESULTS) en tient compte.
 */
export const MISSED_EVENT_NOTE = { major: 0.1, worlds: 0.25 };

/** Trophées individuels (sim/awards.js) : manches minimum sur la saison pour être éligible (Worlds en plus). */
export const AWARDS = { minGames: 20 };

/** Progression continue : chaque Open et chaque Major appliquent une part de la progression annuelle. */
export const IN_SEASON_GROWTH = { perEvent: 0.06, minGames: 3 };

/** Coachs : note de coaching qui monte avec l'âge et l'expérience jusqu'à leur potentiel, puis baisse dès 40 ans. */
export const COACH_GROWTH = {
  perSeason: [{ maxAge: 31, gain: 2 }, { maxAge: 37, gain: 1 }, { maxAge: Infinity, gain: 0 }],
  goodResultsBonus: 1, // équipe dans le top 4 des Worlds
  farFromPotential: { gap: 10, bonus: 1 }, // avant son déclin, un coach à au moins gap points de son potentiel apprend plus vite
  potentialMargin: [0, 5], // coach généré : potentiel = coaching + marge
  /** Vrai coach du départ : potentiel = coaching + (untilAge − âge) / yearsPerPoint, au moins 1 (Gauthier, 29/12/2026 ; avant : / 2). */
  realPotential: { untilAge: 38, yearsPerPoint: 4 },
  max: 95,
  /** Baisse par saison du coaching et du potentiel (Gauthier, 28/12/2026) : de plus en plus vite, jamais sous declineFloor. */
  decline: [{ maxAge: 39, loss: 0 }, { maxAge: 44, loss: 1 }, { maxAge: 49, loss: 2 }, { maxAge: 54, loss: 3 }, { maxAge: Infinity, loss: 4 }],
  /** Dès la baisse, le potentiel jamais atteint fond en plus de ce montant par saison, jusqu'à rejoindre le coaching. */
  unusedPotentialLoss: 2,
  declineFloor: 40,
  /**
   * Retraite des coachs (en poste ou libres) à partir de 50 ans (cahier des charges, section 7), de plus en plus probable avec l'âge.
   * Avant le 29/11/2026 : 30 % par saison dès 40 ans.
   */
  retireFromAge: 50,
  retireChanceByAge: [{ maxAge: 54, chance: 0.1 }, { maxAge: 59, chance: 0.2 }, { maxAge: 64, chance: 0.35 }, { maxAge: Infinity, chance: 0.6 }],
};

/** Joueurs retraités qui deviennent coachs. Une légende le devient presque toujours. */
export const RETIRED_TO_COACH = {
  legendOvr: 85,
  chance: [{ minOvr: 85, chance: 0.8 }, { minOvr: 78, chance: 0.3 }, { minOvr: -Infinity, chance: 0.05 }],
  /**
   * Coaching de départ = moyenne du mental et de la pression du joueur + statShift, borné (Gauthier, 29/11/2026 ;
   * avant : 50 + (OVR − 70) × 0,8). Un retraité débute sous les coachs titrés (Extra, Ferra) ; il monte ensuite avec son potentiel.
   */
  statShift: -10, min: 40, max: 72,
  /**
   * Un gros mental de joueur fait un bon coach (Gauthier, 29/12/2026), star ou pas. Son potentiel de coach dépend de son rang de mental parmi
   * les joueurs du moment ([rang, potentiel], interpolé ; 0,95 = plus fort mental que 95 % d'entre eux), ± potentialLuck, au moins minMargin
   * au-dessus de son coaching de départ. Un rang, pas un seuil fixe : les joueurs de 2027 ont presque tous un gros mental, et un seuil donnait
   * 30 coachs à 80 et plus en saison 20, puis presque aucun en saison 35.
   */
  potentialByMentalRank: [[0, 50], [0.5, 58], [0.8, 63], [0.9, 71], [0.95, 76], [0.98, 78], [1, 87]],
  peerAge: 23, // rang calculé parmi les joueurs de cet âge et plus : les recrues adolescentes ont presque toutes un mental faible
  potentialLuck: 5,
  minMargin: 2,
  /** Un gros mental donne aussi un peu plus envie de coacher : s'ajoute à `chance`. */
  mentalChance: { minRank: 0.95, bonus: 0.1 },
  poolMax: 40, // coachs libres gardés en mémoire
};

/**
 * Personnalité des joueurs (docs/design.md, section 1 « Personnalité », sim/personality.js) : un trait par joueur,
 * tiré une fois (stable pour un même id), qui pèse sur ses choix au mercato IA et sur la négociation avec l'utilisateur.
 * - balanced : aucun effet ;
 * - loyal (fidèle au club) : dur à faire partir, moins cher à prolonger, encore plus dans son club formateur ;
 * - money (cherche l'argent) : demande plus, ne part que vers une org plus riche ;
 * - trophies (cherche les trophées) : refuse une équipe plus faible, accepte moins pour une plus forte,
 *   veut partir d'une équipe qui a raté son objectif de saison.
 * Club formateur : un jeune qui signe son premier contrat pro à homeClubAge ans ou moins (prospect, académie) ;
 * il y devient fidèle avec homeClubLoyalChance (academyLoyalChance s'il sort de ton académie).
 */
export const PERSONALITY = {
  traits: [
    { key: "balanced", weight: 40 },
    { key: "loyal", weight: 20 },
    { key: "money", weight: 20 },
    { key: "trophies", weight: 20 },
  ],
  homeClubAge: 17,
  homeClubLoyalChance: 0.35,
  academyLoyalChance: 0.7,
  /** Négociation avec l'utilisateur (multiplie la demande de salaire). */
  talks: {
    money: 1.2, // nouveau contrat
    moneyRenewal: 1.1,
    loyalLeave: 1.25, // quitter son club actuel
    loyalLeaveHome: 1.5, // quitter son club formateur
    loyalRenewal: 0.85,
    loyalHomeRenewal: 0.75,
    trophiesWeaker: 1.3, // remplace le +15 % « équipe nettement plus faible »
    trophiesStronger: 0.9, // équipe plus forte d'au moins strongerGap points
    strongerGap: 3,
    trophiesFailedRenewal: 1.15, // prolonger dans une équipe qui a raté son objectif de saison
  },
  /** Convaincre un joueur d'un trio sans org (TRIO_PITCH) : malus du fidèle, bonus par point d'écart du chasseur de trophées. */
  pitch: { loyalMalus: 0.2, trophiesPerRatingPoint: 0.04 },
  /** Mercato IA : chance de refuser tout départ (tirée une fois par fenêtre), salaire demandé par l'ambitieux financier. */
  ai: { loyalStay: 0.8, loyalHomeStay: 0.95, moneySalary: 1.2, unhappyDiscount: 0.8 },
};

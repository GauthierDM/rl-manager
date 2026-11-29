// @ts-check
// Règles joueurs (docs/design.md, section 1). Données pures, aucune logique.

/** Âge minimum pour jouer en pro (limite Psyonix). */
export const PRO_MIN_AGE = 13;
/** Fin de la phase de forte progression. */
export const GROWTH_END_AGE = 18;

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
  gapShareByAge: [
    { maxAge: 17, share: 0.35 },
    { maxAge: 20, share: 0.15 },
    { maxAge: 22, share: 0.08 },
  ],
  /**
   * Gain naturel maximal par stat technique et par saison, selon l'OVR actuel.
   * À 75 et plus, un gros écart au potentiel (crack) ajoute +1 par tranche de highGapStep points.
   */
  highGapStep: 10,
  maxGainByOvr: [
    { minOvr: 75, max: 1 },
    { minOvr: 60, max: 2 },
    { minOvr: 40, max: 9 },
    { minOvr: -Infinity, max: 12 },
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

/** Retraite : probabilité de base par âge, puis modificateurs et bornes. */
export const RETIREMENT = {
  byAge: [
    { maxAge: 19, chance: 0.01 },
    { maxAge: 21, chance: 0.02 },
    { maxAge: 23, chance: 0.04 },
    { maxAge: 25, chance: 0.07 },
    { maxAge: 27, chance: 0.15 },
    { maxAge: Infinity, chance: 0.8 },
  ],
  ovrDropThreshold: 2,
  ovrDropPenalty: 0.1,
  // « OVR faible » = sous le niveau de sa région moins cet écart.
  lowOvrGap: 5,
  lowOvrPenalty: 0.1,
  goodNote: 7.5, // ≈ meilleures notes de saison depuis la refonte des notes du 29/11/2026 (avant : 7 sur l'ancienne échelle)
  goodResultFactor: 0.5,
  min: 0.01,
  max: 0.8,
};

/** Régens détectés à 13 ans. Tranches de potentiel et probabilités. */
export const REGEN_NORMAL = {
  age: 13,
  ovr: [19, 20],
  potentialTiers: [
    { min: 70, max: 84, weight: 0.8 },
    { min: 85, max: 89, weight: 0.15 },
    { min: 90, max: 95, weight: 0.049 },
    { min: 96, max: 98, weight: 0.001 - 1e-6 },
    { min: 99, max: 99, weight: 1e-6 },
  ],
};

/** Cracks détectés à 11-12 ans. Potentiel pondéré par (100 - p). */
export const REGEN_CRACK = {
  ages: [11, 12],
  ovr: [30, 35],
  potential: [78, 99],
  chanceByRegion: { EU: 0.45, NA: 0.45, MENA: 0.3, SAM: 0.3, OCE: 0.2, APAC: 0.2, SSA: 0.2 },
};

/** Un prospect non signé à cet âge quitte le jeu. */
export const PROSPECT_MAX_AGE = 21;
/** Un prospect peut remplacer un retraité s'il est à moins de cet écart du niveau régional. */
export const PROSPECT_READY_GAP = 18;

/** Remplaçant généré quand aucun prospect n'est prêt (provisoire, avant le mercato). */
export const REPLACEMENT = { ages: [17, 19], ovrGap: [-7, -1], potentialGain: [3, 12] };

/** Durée des contrats en saisons. */
export const CONTRACT_SEASONS = [1, 3];

/**
 * Roster : 3 titulaires et 1 remplaçant (en cas de blessure ou de méforme).
 * Le coach peut tenir le rôle de remplaçant : une équipe avec coach peut n'avoir que 3 joueurs.
 */
export const ROSTER = { starters: 3, size: 4 };

/**
 * Blessures (docs/design.md, section 1 « Blessures »). Tirées après chaque Open, Major, LCQ et Worlds.
 * Durée en événements : la fenêtre entre les splits compte comme un événement de repos.
 * Un blessé ne joue pas tant qu'un joueur valide ou le coach peut le remplacer ; sinon il joue diminué.
 */
export const INJURY = {
  chancePerEvent: 0.02,
  durations: [{ events: 1, weight: 60 }, { events: 2, weight: 30 }, { events: 3, weight: 10 }],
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
  counterFrom: 0.85, // offre entre 85 % et 100 % du salaire demandé : il fait une contre-proposition
  walkAwayBelow: 0.7, // sous 70 % : il met fin aux discussions ; entre 70 et 85 % : « trop bas », on peut retenter
  leaveTrioFactor: 1.3, // joueur d'un trio sans org : il abandonne son projet et ses coéquipiers, + 30 %
  trioLeaderFactor: 1.2, // en plus pour le meilleur joueur du trio, souvent celui qui a monté le projet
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

/** Coachs : note de coaching qui monte avec l'âge et l'expérience, jusqu'à leur potentiel. */
export const COACH_GROWTH = {
  perSeason: [{ maxAge: 31, gain: 2 }, { maxAge: 37, gain: 1 }, { maxAge: Infinity, gain: 0 }],
  goodResultsBonus: 1, // équipe dans le top 4 des Worlds
  potentialMargin: [2, 8], // coach généré : potentiel = coaching + marge
  max: 95,
  retireFromAge: 40,
  retireChance: 0.3,
};

/** Joueurs retraités qui deviennent coachs. Une légende le devient presque toujours. */
export const RETIRED_TO_COACH = {
  legendOvr: 85,
  chance: [{ minOvr: 85, chance: 0.8 }, { minOvr: 78, chance: 0.3 }, { minOvr: -Infinity, chance: 0.05 }],
  /** Coaching de départ = base + (OVR − ovrRef) × perOvr, borné. */
  base: 50, ovrRef: 70, perOvr: 0.8, min: 40, max: 72,
  legendPotential: [12, 18], // marge de potentiel de coaching d'une légende
  otherPotential: [3, 10],
  poolMax: 40, // coachs libres gardés en mémoire
};

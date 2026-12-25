// @ts-check
// Vie de l'équipe de l'utilisateur (domain/clubs/teamLife.js, docs/design.md section 15). Notes en points de note d'équipe
// ou de joueur. Tout est neutre par défaut : sans rien régler, l'équipe joue comme avant.
export const TEAM_LIFE = {
  /** Fatigue (0 à 100), ajoutée après chaque événement selon la charge d'entraînement et les manches jouées. */
  fatigue: {
    perGame: 0.6, // par manche jouée pendant l'événement
    window: 40, // récupération à la fenêtre entre les splits
    from: 50, // en dessous, aucun effet
    maxMalus: 3, // à 100 de fatigue
    burnoutFrom: 88,
    burnoutChance: 0.35,
    burnoutEvents: 2,
  },
  /** Charges : variation de fatigue par événement, chance de +1 sur la stat travaillée. */
  loads: /** @type {Record<string, { fatigue: number, gain: number }>} */ ({
    rest: { fatigue: -26, gain: 0 },
    normal: { fatigue: -11, gain: 0.12 },
    hard: { fatigue: 4, gain: 0.3 },
  }),
  /** Entente du trio : événements joués ensemble (au plus full), convertis en points entre start et max. */
  chemistry: { full: 12, start: 5, min: -0.6, max: 1, keepPerMate: 0.35, affinity: 0.3 },
  /** Capitaine : (mental − from) / per, borné à ±max ; compte double sous pression (Major, LCQ, Worlds). */
  captain: { from: 72, per: 30, max: 0.4 },
  /** Moral du trio : ±max à 100 ou 0 de moral. */
  morale: { max: 0.5 },
  /** Discussions : une par joueur et par événement. */
  talks: { reassure: 8, praise: 5, scold: { good: 6, bad: -10, goodChance: { trophies: 0.75, balanced: 0.5, money: 0.35, loyal: 0.6 } }, coldAbove: 85 },
  /** Promesses : effet à l'échéance, sur le joueur et sur ses coéquipiers. */
  promises: { made: 10, kept: 12, broken: -28, brokenTeam: -5, starterEvents: 4, maxMissed: 1 },
  /** Événements gardés pour la forme du moment. */
  recent: 5,
};
export const TRAINING_STATS = ["mechanics", "gameSpeed", "attack", "defense", "goalkeeping", "mental", "pressure"];

/** Coaching confié au coach (domain/clubs/headCoach.js). */
export const HEAD_COACH = {
  /** Chance de faire le bon choix : (coaching − from) / per, entre min et max. */
  goodCall: { from: 30, per: 65, min: 0.25, max: 0.95 },
  /** Tempérament selon la personnalité (domain/players/personality.js). */
  temperByTrait: /** @type {const} */ ({ trophies: "bold", balanced: "methodical", loyal: "protective", money: "gambler" }),
  /**
   * style : son style quand il lit mal l'adversaire ; hardBelow, restAbove : fatigue sous laquelle il fait travailler dur, au-dessus de
   * laquelle il repose ; allInGap : il tente tout si notre note moins la leur est en dessous ; motivates : temps mort pour un joueur
   * plutôt que pour calmer ; impatient : change parfois un joueur pour rien ; demos : envoie un joueur démolir.
   */
  tempers: {
    bold: { style: "aggressive", hardBelow: 45, restAbove: 72, allInGap: 0, motivates: true, impatient: true, demos: true },
    methodical: { style: "boostControl", hardBelow: 30, restAbove: 58, allInGap: -1.5, motivates: false, impatient: false, demos: false },
    protective: { style: "counter", hardBelow: 15, restAbove: 45, allInGap: -3, motivates: false, impatient: false, demos: false },
    gambler: { style: "aggressive", hardBelow: 40, restAbove: 65, allInGap: 3, motivates: true, impatient: true, demos: true },
  },
  hardWorker: 35, // hardBelow au-dessus duquel il fait travailler dur même sans y regarder
  alwaysRest: 80, // fatigue que n'importe quel coach voit
  styleGain: 0.5, // gain de note pour changer de style en cours de série
  panicSubLoss: 2, // perte de note qu'un impatient accepte sans la voir
};

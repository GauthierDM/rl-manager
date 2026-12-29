// @ts-check
// Réglages des régions qui montent et qui descendent (docs/design.md, section 24, Gauthier 27/12/2026). Données pures, aucune logique.

/**
 * Force d'un pays sur Rocket League (joueurs, popularité, pros). Elle décide où naissent les âges d'or.
 * Les pays absents valent DEFAULT_COUNTRY : ils ne lancent une vague que si un déclic les y aide.
 * Valeurs de Gauthier ; les petits pays africains, asiatiques et du Golfe sont estimés d'après leurs pros connus.
 * @type {Record<string, number>}
 */
export const COUNTRY_STRENGTH = {
  // Europe
  "gb-eng": 51, fr: 46, de: 38, es: 34, nl: 28, it: 26, be: 21, se: 17, no: 17, ch: 17, dk: 15, pt: 15, ie: 15, pl: 15, at: 13, fi: 13, ru: 12, tr: 11, hu: 10,
  // Amérique du Nord
  us: 100, ca: 35, mx: 18,
  // Moyen-Orient et Afrique du Nord ; ma : dralii champion du monde, eg : beaucoup de joueurs, peu de pros
  sa: 38, ma: 15, ae: 11, kw: 11, eg: 9,
  // Amérique du Sud
  br: 34, ar: 21, cl: 15, co: 9,
  // Océanie
  au: 37, nz: 14,
  // Asie ; ph : quelques pros en APAC
  jp: 19, in: 10, id: 8, sg: 8, ph: 7, my: 6, th: 4, kr: 3, cn: 2, // la Chine n'entre dans l'APAC qu'après un Major à Shanghai
  // Afrique subsaharienne ; re : 12 % des joueurs de la région, ke, ao, na et ng : quelques joueurs en tournoi
  za: 15, re: 8, ke: 5, ao: 5, na: 4, ng: 4,
};
export const DEFAULT_COUNTRY = 2;

/** Socle d'une région : ses pays du plus fort au plus faible, le 1er compte en entier, le 2e pour moitié, le 3e pour un quart... */
export const BASE_DECAY = 0.5;

/** Âges d'or (regions/goldenAges.js). Durées en saisons, niveaux en OVR. */
export const GOLDEN = {
  /** Une vague démarre `gap[0]` à `gap[1]` saisons après la précédente, dans le monde entier : 3 en moyenne. */
  gap: [2, 4],
  /** Une région attend son tour : sa chance est multipliée par 1 + saisons depuis sa dernière vague / waitSeasons. */
  waitSeasons: 4,
  /** Une région qui a gagné au moins `titles` des `seasons` derniers Worlds a sa chance multipliée par `factor`. */
  dominant: { titles: 2, seasons: 5, factor: 0.4 },
  /** Du déclic au début de l'âge d'or, puis durée de l'âge d'or. */
  wait: [2, 3],
  length: 5,
  /** Génération : 3 clubs de 3 joueurs, nés au déclic à cet âge et à ce niveau. */
  clubs: 3,
  perClub: 3,
  /** Clubs qui portent la vague : les moins forts parmi ce nombre d'orgs les plus riches de la région (28/12/2026), pour que le plus fort ait des rivaux. */
  richest: 5,
  ages: [15, 16],
  birthOvr: [76, 78],
  /** OVR moyen du trio du premier club, année par année ; le 2e et le 3e club sont en dessous (clubGap), et le trio est un peu étalé. */
  curve: [88, 91.5, 94, 93.5, 91],
  clubGap: [0, 2, 4],
  trioSpread: [1, 0, -1],
  /** Gain d'OVR au plus par intersaison : pas de saut visible d'un joueur. */
  maxGain: 6,
  /** Fin de l'âge d'or : ces joueurs perdent `loss` OVR de plus par intersaison, pendant `seasons` saisons. */
  fade: { loss: 3, seasons: 2 },
  /** Part des nouveaux joueurs de la région qui viennent du pays, du déclic à la fin de l'âge d'or. */
  regenShare: 0.35,
};

/**
 * Déclics : points ajoutés à la force du pays pendant `seasons` saisons. En points et non en pourcentage :
 * un petit pays en profite plus qu'un grand.
 */
export const SPARKS = {
  seasons: 3,
  /** title : un joueur du pays champion du monde ; streamer et celebrity : personnes inventées ; star : star étrangère dans un club du pays ; ambassador : payé par l'utilisateur. */
  points: { title: 15, streamer: 15, major: 8, star: 8, celebrity: 8, ambassador: 12 },
  /** Une « star étrangère » : OVR minimum, dans un club d'une autre région que la sienne. */
  starOvr: 88,
};

/** Sans déclic réel, la cause d'une vague est inventée : une chance sur deux chacune. Noms fictifs. */
export const INVENTED_CAUSES = {
  streamer: ["Nexoboost", "Turbolino", "Zefyron", "Pixelito", "Koraflip", "Vroomiko", "Tazumi", "Ondakick", "Bolidarc", "Mirakola"],
  celebrity: ["Elio Vardane", "Maya Torrentes", "Idris Kelmann", "Rafa Monteluz", "Jonah Strickwell", "Naoki Harumine", "Zinedra Okafemi", "Lena Brakfors"],
};

/**
 * Villes des Majors (regions/majorCities.js). Chaque saison, un Major reste dans un pays habitué (home : Europe et Amérique du
 * Nord), l'autre voyage dans les cinq autres régions (tour). Noms anglais, traduits à l'affichage.
 * @type {{ home: { city: string, country: string, region: string }[], tour: { city: string, country: string, region: string }[] }}
 */
export const MAJOR_CITIES = {
  home: [
    { city: "London", country: "gb-eng", region: "EU" }, { city: "Paris", country: "fr", region: "EU" }, { city: "Copenhagen", country: "dk", region: "EU" },
    { city: "Rotterdam", country: "nl", region: "EU" }, { city: "Madrid", country: "es", region: "EU" }, { city: "Berlin", country: "de", region: "EU" },
    { city: "Los Angeles", country: "us", region: "NA" }, { city: "Boston", country: "us", region: "NA" }, { city: "Dallas", country: "us", region: "NA" },
    { city: "Toronto", country: "ca", region: "NA" },
  ],
  tour: [
    { city: "Riyadh", country: "sa", region: "MENA" }, { city: "Dubai", country: "ae", region: "MENA" }, { city: "Casablanca", country: "ma", region: "MENA" }, { city: "Cairo", country: "eg", region: "MENA" },
    { city: "São Paulo", country: "br", region: "SAM" }, { city: "Buenos Aires", country: "ar", region: "SAM" }, { city: "Santiago", country: "cl", region: "SAM" }, { city: "Bogotá", country: "co", region: "SAM" },
    { city: "Sydney", country: "au", region: "OCE" }, { city: "Melbourne", country: "au", region: "OCE" }, { city: "Auckland", country: "nz", region: "OCE" },
    { city: "Tokyo", country: "jp", region: "APAC" }, { city: "Shanghai", country: "cn", region: "APAC" }, { city: "Singapore", country: "sg", region: "APAC" }, { city: "Mumbai", country: "in", region: "APAC" }, { city: "Jakarta", country: "id", region: "APAC" },
    { city: "Cape Town", country: "za", region: "SSA" }, { city: "Johannesburg", country: "za", region: "SSA" }, { city: "Nairobi", country: "ke", region: "SSA" }, { city: "Lagos", country: "ng", region: "SSA" }, { city: "Saint-Denis", country: "re", region: "SSA" },
  ],
};
/**
 * Lieux des Worlds (regions/worldsCities.js) : de vraies grandes salles, pour le réalisme seulement. Aucun effet sur le jeu.
 * regionWeight : l'Europe et l'Amérique du Nord reviennent plus souvent, comme en vrai. rest : saisons avant de revoir une ville.
 * @type {{ rest: number, regionWeight: Record<string, number>, venues: { city: string, arena: string, country: string, region: string }[] }}
 */
export const WORLDS_VENUES = {
  rest: 8,
  regionWeight: { EU: 3, NA: 3, MENA: 1, SAM: 1, APAC: 1, OCE: 0.7, SSA: 0.5 },
  venues: [
    { city: "Lyon", arena: "LDLC Arena", country: "fr", region: "EU" }, { city: "Paris", arena: "Accor Arena", country: "fr", region: "EU" },
    { city: "London", arena: "The O2", country: "gb-eng", region: "EU" }, { city: "Berlin", arena: "Uber Arena", country: "de", region: "EU" },
    { city: "Cologne", arena: "Lanxess Arena", country: "de", region: "EU" }, { city: "Düsseldorf", arena: "PSD Bank Dome", country: "de", region: "EU" },
    { city: "Madrid", arena: "Movistar Arena", country: "es", region: "EU" }, { city: "Barcelona", arena: "Palau Sant Jordi", country: "es", region: "EU" },
    { city: "Copenhagen", arena: "Royal Arena", country: "dk", region: "EU" }, { city: "Rotterdam", arena: "Rotterdam Ahoy", country: "nl", region: "EU" },
    { city: "Stockholm", arena: "Avicii Arena", country: "se", region: "EU" }, { city: "Katowice", arena: "Spodek", country: "pl", region: "EU" },
    { city: "Lisbon", arena: "MEO Arena", country: "pt", region: "EU" },
    { city: "Fort Worth", arena: "Dickies Arena", country: "us", region: "NA" }, { city: "Los Angeles", arena: "Crypto.com Arena", country: "us", region: "NA" },
    { city: "Newark", arena: "Prudential Center", country: "us", region: "NA" }, { city: "Las Vegas", arena: "T-Mobile Arena", country: "us", region: "NA" },
    { city: "Boston", arena: "TD Garden", country: "us", region: "NA" }, { city: "Chicago", arena: "United Center", country: "us", region: "NA" },
    { city: "Atlanta", arena: "State Farm Arena", country: "us", region: "NA" }, { city: "Seattle", arena: "Climate Pledge Arena", country: "us", region: "NA" },
    { city: "Toronto", arena: "Scotiabank Arena", country: "ca", region: "NA" }, { city: "Montreal", arena: "Bell Centre", country: "ca", region: "NA" },
    { city: "Abu Dhabi", arena: "Etihad Arena", country: "ae", region: "MENA" }, { city: "Dubai", arena: "Coca-Cola Arena", country: "ae", region: "MENA" },
    { city: "São Paulo", arena: "Ginásio do Ibirapuera", country: "br", region: "SAM" }, { city: "Buenos Aires", arena: "Movistar Arena", country: "ar", region: "SAM" },
    { city: "Santiago", arena: "Movistar Arena", country: "cl", region: "SAM" },
    { city: "Tokyo", arena: "Ariake Arena", country: "jp", region: "APAC" }, { city: "Singapore", arena: "Singapore Indoor Stadium", country: "sg", region: "APAC" },
    { city: "Melbourne", arena: "Rod Laver Arena", country: "au", region: "OCE" }, { city: "Sydney", arena: "Qudos Bank Arena", country: "au", region: "OCE" },
    { city: "Cape Town", arena: "Grand Arena", country: "za", region: "SSA" }, { city: "Pretoria", arena: "SunBet Arena", country: "za", region: "SSA" },
  ],
};

/**
 * Effet d'un Major à domicile, en plus du déclic (SPARKS.points.major) et pendant la même durée : part des nouveaux joueurs de la
 * région qui viennent du pays hôte. La même part pour tous : elle change beaucoup un petit pays, peu un grand.
 * Déclic et part doublent si une équipe du pays atteint les demi-finales (semiFactor).
 */
export const HOST = { regenShare: 0.08, semiFactor: 2, semiPlace: 4 };
/** Pays qui entrent dans une région après y avoir accueilli un Major : part des nouveaux joueurs de la région, pour toute la carrière. @type {Record<string, number>} */
export const NEW_COUNTRIES = { cn: 0.03 };

/**
 * Attractivité des régions (regions/attractiveness.js), de 0 à 100 : recalculée chaque saison sur les résultats des `seasons`
 * dernières. `start` remplace les saisons pas encore jouées. Un joueur qui joue dans une région moins attractive que sa région d'origine
 * demande un surcoût (premium, Gauthier 28/12/2026), à la signature comme au renouvellement. À partir de `minOvr`, il refuse au-delà de
 * `moneyGap` points d'écart ; une très grande star peut refuser avant, quel que soit le salaire (star).
 */
export const APPEAL = {
  /** @type {Record<string, number>} */
  start: { EU: 100, NA: 87, MENA: 78, SAM: 58, OCE: 40, APAC: 35, SSA: 30 },
  seasons: 5,
  minOvr: 82,
  moneyGap: 30,
  /** Surcoût de salaire par point d'écart, et son maximum : +50 % pour une star EU en MENA au départ. */
  premium: { perPoint: 0.023, max: 1 },
  /** Très grande star : chance de refuser par point d'écart, tirée une fois par saison et par région. */
  star: { minOvr: 90, refusePerPoint: 0.02 },
};

/**
 * Retraite dorée (regions/goldenRetirement.js) : une star en fin de carrière joue une dernière saison dans un club riche d'une
 * région moins attractive, puis s'arrête. Une au plus par saison dans le monde ; `chance` : qu'un club IA en tente une.
 * Elle demande `salaryFactor` fois le salaire du marché ; un sponsor en paie `sponsorShare`.
 */
export const GOLDEN_RETIREMENT = { chance: 0.35, minAge: 25, minOvr: 85, salaryFactor: 2, sponsorShare: 0.5, richClubs: 3 };

/** Ambassadeur payé par l'utilisateur dans un pays : prix ($K), une fois par saison. */
export const AMBASSADOR = { cost: 150 };

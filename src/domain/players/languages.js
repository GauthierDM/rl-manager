// @ts-check
// Langues et adaptation (docs/design.md, section 1 « Adaptation à une nouvelle région », 01/12/2026).
// Un joueur qui change de région joue moins bien tant qu'il n'est pas adapté (langue, vie, coéquipiers).

/**
 * Réglages de l'adaptation. Malus en points de note de match, effacé linéairement avec la progression (0 → 1).
 * 10 événements par saison (6 Opens, 2 Majors, LCQ, Worlds) : un joueur arrivé à l'intersaison
 * est adapté à la fin de sa première saison.
 */
export const ADAPTATION = {
  fullMalus: 3, // aucune langue commune avec la région (ex. Saoudien en Europe)
  sharedLanguageMalus: 1, // une langue commune (ex. Brésilien en Europe, Espagnol en Amérique du Sud)
  gainPerEvent: 0.08, // après chaque Open, Major, LCQ et Worlds
  gainPerOffseason: 0.2, // à l'intersaison
  eventsPerSeason: 10, // pour rattraper une saison simulée d'un coup
};

/** Langues parlées dans le milieu pro de chaque région, en plus de celles de ses nationalités (voir regionLanguages). */
export const REGION_EXTRA_LANGUAGES = {
  EU: ["en"], // l'anglais sert de langue commune dans les équipes européennes
  NA: ["en"],
  OCE: ["en"],
  SSA: ["en"],
  APAC: ["en"],
  SAM: [],
  MENA: [],
};

/**
 * Langues maternelles par nationalité (codes ISO des drapeaux, data/nationalities.js).
 * Nationalité absente : aucune langue connue, donc malus plein hors de sa région d'origine.
 * @type {Record<string, string[]>}
 */
export const NATIONALITY_LANGUAGES = {
  // Anglophones
  us: ["en"], gb: ["en"], "gb-eng": ["en"], "gb-sct": ["en"], "gb-wls": ["en"], ie: ["en"], au: ["en"], nz: ["en"],
  ca: ["en", "fr"], za: ["en"], na: ["en"], zw: ["en"], ke: ["en"], sg: ["en", "zh", "ms"], in: ["en", "hi"],
  ph: ["en", "tl"], pk: ["en", "ur"], my: ["ms", "en"], pr: ["es", "en"],
  // Europe
  fr: ["fr"], re: ["fr"], be: ["fr", "nl"], ch: ["fr", "de", "it"], de: ["de"], nl: ["nl"], es: ["es"], pt: ["pt"],
  it: ["it"], dk: ["da"], se: ["sv"], no: ["no"], fi: ["fi"], hu: ["hu"], pl: ["pl"], ro: ["ro"], ru: ["ru"],
  by: ["ru"], tr: ["tr"],
  "gb-nir": ["en"], at: ["de"], cz: ["cs"], is: ["is"], mt: ["mt", "en"], ee: ["et"], lt: ["lt"], lv: ["lv"], gr: ["el"],
  cy: ["el"], lu: ["fr", "de"], sk: ["sk"], ua: ["uk", "ru"], si: ["sl"], bg: ["bg"], al: ["sq"], mk: ["mk"], md: ["ro"],
  am: ["hy"], ge: ["ka"], ad: ["ca", "es"], mc: ["fr"], sm: ["it"], li: ["de"],
  // Serbo-croate (sh) : une seule langue pour se comprendre entre Croates, Serbes, Bosniens et Monténégrins.
  hr: ["sh"], rs: ["sh"], ba: ["sh"], me: ["sh"],
  // Amériques
  br: ["pt"], ar: ["es"], cl: ["es"], uy: ["es"], pe: ["es"], co: ["es"], py: ["es"], mx: ["es"],
  ve: ["es"], ec: ["es"], bo: ["es"], gy: ["en"], sr: ["nl"], cr: ["es"], pa: ["es"], do: ["es"], gt: ["es"],
  sv: ["es"], hn: ["es"], ni: ["es"], bz: ["en", "es"], ht: ["fr"], jm: ["en"], tt: ["en"], bs: ["en"], bb: ["en"],
  ag: ["en"], dm: ["en"], gd: ["en"], kn: ["en"], lc: ["en"], vc: ["en"], vi: ["en"],
  // Moyen-Orient, Afrique du Nord et Asie centrale
  sa: ["ar"], kw: ["ar"], ae: ["ar"], eg: ["ar"], jo: ["ar"], iq: ["ar"], ye: ["ar"], ma: ["ar", "fr"], dz: ["ar", "fr"],
  tn: ["ar", "fr"], lb: ["ar", "fr"], qa: ["ar"], om: ["ar"], bh: ["ar"], ps: ["ar"], ly: ["ar"], il: ["he", "ar"], kz: ["kk", "ru"],
  kg: ["ky", "ru"], uz: ["uz"], az: ["az"], tj: ["tg"], tm: ["tk"], af: ["fa", "ps"],
  // Afrique subsaharienne
  ng: ["en"], gh: ["en"], mu: ["en", "fr"], bw: ["en"], sz: ["en"], gm: ["en"], ls: ["en"], lr: ["en"], mw: ["en"],
  sl: ["en"], sc: ["en", "fr"], ug: ["en"], zm: ["en"], rw: ["rw", "en"], tz: ["sw", "en"], et: ["am"], er: ["ti"], sn: ["fr"],
  ci: ["fr"], mg: ["mg", "fr"], cm: ["fr", "en"], bj: ["fr"], bf: ["fr"], bi: ["rn", "fr"], cf: ["fr"], td: ["fr", "ar"], km: ["fr", "ar"],
  cg: ["fr"], cd: ["fr"], dj: ["fr", "ar"], ga: ["fr"], gn: ["fr"], ml: ["fr"], mr: ["ar", "fr"], ne: ["fr"], tg: ["fr"],
  ao: ["pt"], mz: ["pt"], cv: ["pt"], gw: ["pt"], st: ["pt"], gq: ["es"],
  // Asie
  jp: ["ja"], kr: ["ko"], cn: ["zh"], hk: ["zh"], th: ["th"], id: ["id"], mv: ["dv"],
  tw: ["zh"], mo: ["zh"], vn: ["vi"], bn: ["ms", "en"], bd: ["bn"], lk: ["si"], np: ["ne"], mn: ["mn"], kh: ["km"],
  mm: ["my"], la: ["lo"], bt: ["dz"], tl: ["pt"],
  // Océanie
  fj: ["en"], nc: ["fr"], pg: ["en"], ws: ["sm", "en"], to: ["to", "en"], vu: ["en", "fr"], sb: ["en"], ki: ["en"], fm: ["en"],
  mh: ["en"], nr: ["en"], pw: ["en"], tv: ["en"],
};

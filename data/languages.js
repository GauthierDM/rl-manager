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
  // Amériques
  br: ["pt"], ar: ["es"], cl: ["es"], uy: ["es"], pe: ["es"], co: ["es"], py: ["es"], mx: ["es"],
  // Moyen-Orient et Afrique du Nord
  sa: ["ar"], kw: ["ar"], ae: ["ar"], eg: ["ar"], jo: ["ar"], iq: ["ar"], ye: ["ar"], ma: ["ar", "fr"], dz: ["ar", "fr"],
  // Asie
  jp: ["ja"], kr: ["ko"], cn: ["zh"], hk: ["zh"], th: ["th"], id: ["id"], mv: ["dv"],
};

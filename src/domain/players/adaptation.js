// @ts-check
// Adaptation à une nouvelle région (docs/design.md, section 1, 01/12/2026). Fonctions pures, sauf advanceAdaptation.
// Au lancement de la carrière, chaque joueur est adapté à sa région d'origine (p.region), où il joue déjà.
// Un joueur qui joue pour une équipe d'une autre région a un malus de note de match qui s'efface avec le temps ;
// une fois adapté, la région est retenue (p.adaptedRegions) : il n'a plus de malus s'il y revient.
import { ADAPTATION, NATIONALITY_LANGUAGES, REGION_EXTRA_LANGUAGES } from "./languages.js";
import { REGION_NATIONALITIES } from "./nationalities.js";
import { nationalityOf } from "./nationality.js";

/**
 * Champs posés sur le joueur : adaptedRegions (régions où il est adapté), adaptation (région en cours, progression 0-1).
 * @typedef {{ id: string, region?: string, nationality?: string, role?: string,
 *   adaptedRegions?: string[], adaptation?: { region: string, progress: number } }} AdaptingPlayer
 * @typedef {{ id?: string, region: string, playerIds: string[] }} AdaptingTeam
 */

/** Part minimale des joueurs d'une région pour que la langue d'une nationalité y soit parlée : un pays rare n'impose pas la sienne. */
export const REGION_LANGUAGE_MIN_SHARE = 0.015;

/** Langues parlées dans une région : celles de ses nationalités courantes, plus la langue commune du milieu pro. */
export function regionLanguages(/** @type {string} */ region) {
  const pool = REGION_NATIONALITIES[region] ?? [];
  const total = pool.reduce((sum, [, weight]) => sum + weight, 0);
  const natives = pool.filter(([, weight]) => weight >= total * REGION_LANGUAGE_MIN_SHARE).flatMap(([code]) => NATIONALITY_LANGUAGES[code] ?? []);
  return new Set([...natives, ...(REGION_EXTRA_LANGUAGES[/** @type {keyof typeof REGION_EXTRA_LANGUAGES} */ (region)] ?? [])]);
}

/** Régions où le joueur est adapté : sa région d'origine par défaut. */
export const adaptedRegionsOf = (/** @type {AdaptingPlayer} */ p) => p.adaptedRegions ?? (p.region ? [p.region] : []);

/** Vrai si le joueur est chez lui dans cette région (ou si la région est inconnue). */
export const isAdapted = (/** @type {AdaptingPlayer} */ p, /** @type {string | null | undefined} */ region) =>
  !region || p.role === "coach" || adaptedRegionsOf(p).includes(region);

/** Vrai si le joueur parle une langue de la région (malus réduit). */
export function sharesLanguage(/** @type {AdaptingPlayer} */ p, /** @type {string} */ region) {
  const spoken = regionLanguages(region);
  return (NATIONALITY_LANGUAGES[nationalityOf(/** @type {any} */ (p))] ?? []).some((l) => spoken.has(l));
}

/** Progression de l'adaptation dans cette région (0 à 1 ; 1 = adapté). */
export function adaptationProgress(/** @type {AdaptingPlayer} */ p, /** @type {string | null | undefined} */ region) {
  if (isAdapted(p, region)) return 1;
  return p.adaptation?.region === region ? Math.min(1, Math.max(0, p.adaptation?.progress ?? 0)) : 0;
}

/**
 * Malus de note de match d'un joueur qui joue dans cette région (0 s'il est adapté).
 * @param {AdaptingPlayer | null | undefined} p
 * @param {string | null | undefined} region région de l'équipe pour laquelle il joue
 */
export function adaptationMalus(p, region) {
  if (!p || !region || isAdapted(p, region)) return 0;
  const base = sharesLanguage(p, region) ? ADAPTATION.sharedLanguageMalus : ADAPTATION.fullMalus;
  return base * (1 - adaptationProgress(p, region));
}

/**
 * Fait avancer l'adaptation de tous les joueurs des équipes (après un événement ou à l'intersaison).
 * Un joueur arrivé dans une nouvelle région repart de 0 ; à 1, la région rejoint ses régions adaptées.
 * @param {AdaptingTeam[]} teams
 * @param {Record<string, AdaptingPlayer>} players
 * @param {number} gain
 * @returns {string[]} ids des joueurs qui viennent de finir de s'adapter
 */
export function advanceAdaptation(teams, players, gain) {
  /** @type {string[]} */
  const done = [];
  for (const team of teams) {
    for (const id of team.playerIds) {
      const p = players[id];
      if (!p || isAdapted(p, team.region)) continue;
      const progress = adaptationProgress(p, team.region) + gain;
      if (progress >= 1) {
        p.adaptedRegions = [...adaptedRegionsOf(p), team.region];
        delete p.adaptation;
        done.push(id);
      } else {
        p.adaptation = { region: team.region, progress };
      }
    }
  }
  return done;
}

/**
 * Sauvegarde d'avant l'adaptation (01/12/2026) : chaque joueur est adapté à sa région d'origine et à celle
 * de l'équipe où il joue au chargement (règle de départ : tout le monde est déjà adapté là où il joue).
 * @param {AdaptingTeam[]} teams
 * @param {Record<string, AdaptingPlayer>} players
 */
export function adaptEveryoneInPlace(teams, players) {
  for (const team of teams) {
    for (const id of team.playerIds) {
      const p = players[id];
      if (!p) continue;
      p.adaptedRegions = [...new Set([...adaptedRegionsOf(p), team.region])];
      delete p.adaptation;
    }
  }
}

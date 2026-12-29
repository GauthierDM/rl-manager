// @ts-check
// Le coach d'académie est un aspirant (Gauthier, 28/12/2026) : il apprend le métier, passe son diplôme et s'en va.
// Durées dans ACADEMY.trainee. Les coachs déjà en poste avant cette règle (sans `trainee`) gardent leur place. Fonctions pures.
import { ACADEMY } from "../rules/economy.js";
import { REGIONS } from "../rules/constants.js";
import { randInt } from "../../shared/random.js";
import { ageCoachTitles, createCoach, declineCoach, isTrainee, progressCoach, takenCoachKeys } from "../clubs/coaches.js";

/** @typedef {import("../clubs/coaches.js").Coach} Coach */
/** @typedef {import("../market/offseason.js").World} World */
/** @typedef {Pick<World, "players"> & { coachPool?: any[], retired?: Record<string, any> }} CoachWorld */

/** Aspirant modeste créé par le jeu, quand aucun ancien pro n'est libre. @returns {Coach} */
export function createTrainee(/** @type {CoachWorld} */ world, /** @type {string} */ region, /** @type {import("../../shared/random.js").Rng} */ rng) {
  const { coaching, ages } = ACADEMY.trainee;
  const coach = createCoach(rng, `aspirant-${region.toLowerCase()}`, region, randInt(rng, coaching[0], coaching[1]), takenCoachKeys(world));
  return { ...coach, age: randInt(rng, ages[0], ages[1]), trainee: { seasons: 0, alone: 0 } };
}

/** Complète les aspirants libres de chaque région. */
export function fillTrainees(/** @type {CoachWorld} */ world, rng = Math.random) {
  const pool = (world.coachPool ??= []);
  for (const region of REGIONS) {
    for (let n = pool.filter((c) => isTrainee(c) && c.region === region).length; n < ACADEMY.trainee.perRegion; n++) pool.push(createTrainee(world, region, rng));
  }
}

/** Saisons qu'il lui reste avant son diplôme, s'il ne gagne rien de plus. */
export const seasonsToDiploma = (/** @type {Coach} */ c) =>
  (c.trainee ? Math.max(1, (c.trainee.big ? ACADEMY.trainee.fast : ACADEMY.trainee.seasons) - c.trainee.seasons) : null);

/**
 * Une saison de plus pour le coach d'une académie. Un aspirant progresse et peut obtenir son diplôme : il quitte alors l'académie.
 * @param {{ coach?: any }} academy
 * @returns {Coach | null} le nouveau diplômé
 */
export function trainCoach(academy) {
  const coach = /** @type {Coach | null} */ (academy.coach);
  if (!coach) return null;
  if (!coach.trainee) {
    ageCoachTitles(coach);
    declineCoach(coach);
    coach.age++;
    return null;
  }
  progressCoach(coach, null);
  coach.age++;
  coach.trainee.seasons++;
  if (coach.trainee.seasons < (coach.trainee.big ? ACADEMY.trainee.fast : ACADEMY.trainee.seasons)) return null;
  academy.coach = null;
  delete coach.trainee;
  return coach;
}

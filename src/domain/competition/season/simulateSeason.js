import { createSeasonRun, isRunFinished, playNextStep, seasonResult } from "./seasonRunner.js";

// Saison complète d'un coup (tests, simulation rapide). options : { season, rate, onGame, onSeries, regionSlots }.
// La logique de chaque étape est dans seasonRunner.js, partagée avec le mode match par match.
export function simulateSeason(teams, { season = 1, rate, onGame, onSeries, regionSlots = null, slotSeeds = null, ewcHolder = null } = {}) {
  const run = createSeasonRun(teams, season, regionSlots, slotSeeds, ewcHolder);
  while (!isRunFinished(run)) playNextStep(run, teams, { rate, onGame, onSeries });
  return seasonResult(run);
}

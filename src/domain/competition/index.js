// Point d'entrée de compatibilité : la logique est désormais dans season/.
export * from "./season/config.js";
export { makeSeriesResolver } from "./season/series.js";
export { resolveSlots, resolveWorldsQuota } from "./season/slots.js";
export { qualifyForMajor, bestRegionAtMajors, regionalWorldsQualifiers } from "./season/qualification.js";
export { simulateOpen, simulateMajor } from "./season/tournaments.js";
export { simulateSeason } from "./season/simulateSeason.js";export { createSeasonRun, playNextStep, seasonResult, isRunFinished, currentStep, SEASON_STEPS } from "./season/seasonRunner.js";

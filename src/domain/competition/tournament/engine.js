// Point d'entrée de compatibilité : les formats sont désormais dans tournament/.
export * from "./core.js";
export { SwissStage } from "./swiss.js";
export { Group4, GslGroup } from "./groups.js";
export { OpenStage } from "./formats/open.js";
export { OpenQualifier } from "./formats/qualifier.js";
export { MajorStage } from "./formats/major.js";
export { KickoffStage } from "./formats/kickoff.js";
export { WorldsStage } from "./formats/worlds.js";
export { EwcStage } from "./formats/ewc.js";
export { ChallengersStage } from "./formats/challengers.js";

// @ts-check
// API publique du générateur de visages.
export { personFace, personOptions, realPlayerKey } from "./person.js";
export { generateFace, faceLayer, LAYERS, toDataUri } from "./faceGenerator.js";
export { drawTraits, EXPRESSIONS } from "./traits.js";
export { CUT_NAMES } from "./draw/hair.js";
export { INVENTED_FACES_ONLY } from "./settings.js";
export { REAL_PLAYERS } from "./data/realPlayers.js";
export { PLAYER_LINKS } from "./data/playerLinks.js";
export { COUNTRIES, LOOKS, SKINS } from "./data/looks.js";

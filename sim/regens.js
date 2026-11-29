// @ts-check
// Génération des nouveaux joueurs (docs/design.md, section 1 « Régens »).
import { statsForOvr, regionLevel } from "../data/players.js";
import { randInt, pickByWeight } from "../core/random.js";
import { REGEN_NORMAL, REGEN_CRACK, REPLACEMENT } from "../data/playerRules.js";

/** @typedef {import("../data/players.js").Player} Player */
/** @typedef {import("../core/random.js").Rng} Rng */

const SYLLABLES = ["ka", "ze", "ro", "vy", "lix", "tor", "na", "mi", "zu", "rex", "ko", "ja", "fy", "lo", "dra", "sen"];

/** Pseudo de joueur généré. */
function makeName(/** @type {Rng} */ rng) {
  const n = randInt(rng, 2, 3);
  let s = "";
  for (let i = 0; i < n; i++) s += SYLLABLES[randInt(rng, 0, SYLLABLES.length - 1)];
  return s[0].toUpperCase() + s.slice(1);
}

/** Potentiel d'un régen de 13 ans : tranche tirée au sort, puis valeur uniforme. */
export function drawNormalPotential(/** @type {Rng} */ rng) {
  const tier = pickByWeight(rng, REGEN_NORMAL.potentialTiers, (t) => t.weight);
  return randInt(rng, tier.min, tier.max);
}

/** Potentiel d'un crack : de 78 à 99, poids proportionnel à (100 - p). */
export function drawCrackPotential(/** @type {Rng} */ rng) {
  const [min, max] = REGEN_CRACK.potential;
  const values = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  return pickByWeight(rng, values, (v) => 100 - v);
}

/**
 * Crée un joueur sans équipe.
 * @param {Rng} rng
 * @param {{ id: string, region: string, age: number, ovr: number, potential: number }} spec
 * @returns {Player}
 */
function makePlayer(rng, { id, region, age, ovr, potential }) {
  return {
    id,
    name: makeName(rng),
    region,
    teamId: null,
    teamName: "",
    stats: statsForOvr(rng, ovr),
    age,
    proYears: 0,
    potential: Math.max(potential, ovr),
    contract: { teamId: null, salary: 0, seasonsLeft: 0 },
    careerEarnings: 0,
  };
}

/** Régen détecté à 13 ans. */
export const createNormalRegen = (/** @type {Rng} */ rng, /** @type {string} */ id, /** @type {string} */ region) =>
  makePlayer(rng, {
    id,
    region,
    age: REGEN_NORMAL.age,
    ovr: randInt(rng, REGEN_NORMAL.ovr[0], REGEN_NORMAL.ovr[1]),
    potential: drawNormalPotential(rng),
  });

/** Crack détecté à 11-12 ans. */
export const createCrack = (/** @type {Rng} */ rng, /** @type {string} */ id, /** @type {string} */ region) =>
  makePlayer(rng, {
    id,
    region,
    age: randInt(rng, REGEN_CRACK.ages[0], REGEN_CRACK.ages[1]),
    ovr: randInt(rng, REGEN_CRACK.ovr[0], REGEN_CRACK.ovr[1]),
    potential: drawCrackPotential(rng),
  });

/** Vrai si un crack apparaît dans cette région cette saison. */
export const crackAppears = (/** @type {Rng} */ rng, /** @type {string} */ region) =>
  rng() < (REGEN_CRACK.chanceByRegion[region] ?? 0);

/** Remplaçant provisoire (en attendant le mercato) : joueur semi-pro proche du niveau régional. */
export function createReplacement(/** @type {Rng} */ rng, /** @type {string} */ id, /** @type {string} */ region) {
  const ovr = regionLevel(region) + randInt(rng, REPLACEMENT.ovrGap[0], REPLACEMENT.ovrGap[1]);
  return makePlayer(rng, {
    id,
    region,
    age: randInt(rng, REPLACEMENT.ages[0], REPLACEMENT.ages[1]),
    ovr,
    potential: Math.min(99, ovr + randInt(rng, REPLACEMENT.potentialGain[0], REPLACEMENT.potentialGain[1])),
  });
}

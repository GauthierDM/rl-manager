// @ts-check
// Génération des nouveaux joueurs (docs/design.md, section 1 « Régens »).
import { statsForOvr, regionLevel } from "./players.js";
import { randInt, pickByWeight } from "../../shared/random.js";
import { progressPlayer } from "./progression.js";
import { REGEN_NORMAL, STARTING_YOUTH, REGEN_CRACK, REPLACEMENT, RANKED_GAIN, RANKED_POOL } from "../rules/playerRules.js";
import { drawNationality } from "./nationality.js";
import { newPseudo, newStarPseudo } from "./pseudos.js";
import { state } from "../../app/state.js";

/** @typedef {import("./players.js").Player} Player */
/** @typedef {import("../../shared/random.js").Rng} Rng */

/** Potentiel d'un régen (repéré à 11 ans) : tranche tirée au sort, puis valeur uniforme. */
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
 * Pépite de ranked encore disputée (Gauthier 04/12/2026) : libre, jamais passée pro ni signée en académie. Seules les
 * équipes amateurs (sans org) et les académies se la disputent (academy/pepiteContest.js) ; les orgs IA ne la signent pas
 * directement.
 * @param {Player} p
 */
export const isContestedPepite = (p) => Boolean(p?.pepite) && !p.teamId && !(p.proYears > 0) && !p.academyJoin;

/**
 * Crée un joueur sans équipe.
 * @param {Rng} rng
 * @param {{ id: string, region: string, age: number, ovr: number, potential: number, star?: boolean, country?: string }} spec
 *   star : pépite de ranked, prend un pseudo réservé s'il en reste un de sa région (STAR_PSEUDOS) ;
 *   country : nationalité imposée. Sinon tirée dans la région, où un âge d'or ou un Major à domicile favorise un pays (career.nationalityPull)
 * @returns {Player}
 */
function makePlayer(rng, { id, region, age, ovr, potential, star = false, country }) {
  // Pépite de ranked seulement (Gauthier 26/12/2026) : un pseudo réservé de sa région, avec sa nationalité.
  const reserved = star ? newStarPseudo(rng, region) : null;
  // Nationalité d'abord : elle oriente les prénoms du pseudo (sim/pseudos.js, 02/12/2026).
  const nationality = reserved?.nationality ?? country ?? drawNationality(id, region, state.career?.nationalityPull?.[region]);
  return {
    id,
    name: reserved?.name ?? newPseudo(rng, nationality, region),
    region,
    teamId: null,
    teamName: "",
    stats: statsForOvr(rng, ovr, age),
    age,
    proYears: 0,
    potential: Math.max(potential, ovr),
    contract: { teamId: null, salary: 0, seasonsLeft: 0 },
    careerEarnings: 0,
    nationality,
  };
}

/** Régen repéré en ranked à 11 ans (REGEN_NORMAL.age). */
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

/** Jeune d'une génération dorée (regions/goldenAges.js) : pays, niveau et potentiel imposés. */
export const createGoldenYouth = (/** @type {Rng} */ rng, /** @type {{ id: string, region: string, country: string, age: number, ovr: number, potential: number }} */ spec) => makePlayer(rng, spec);

/** Joueur libre d'une génération dorée : les clubs IA et les recrues proposées d'office l'ignorent, il signe avec sa vague. L'utilisateur peut le chercher au mercato. */
export const waitsForWave = (/** @type {Player} */ p) => Boolean(/** @type {any} */ (p)?.golden) && !p.teamId;

/** Vrai si un crack apparaît dans cette région cette saison. */
export const crackAppears = (/** @type {Rng} */ rng, /** @type {string} */ region) =>
  rng() < (/** @type {Record<string, number>} */ (REGEN_CRACK.chanceByRegion)[region] ?? 0);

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

/**
 * Joueur de ranked (RANKED_POOL) : joueur libre jamais passé pro, quelques points sous le niveau de sa région ;
 * 1 fois sur 100, une pépite de 13 à 16 ans déjà très forte, au potentiel de 92 à 99 (p.pepite).
 * @param {Rng} rng
 * @param {string} id
 * @param {string} region
 * @returns {Player}
 */
export function createRankedPlayer(rng, id, region) {
  const pep = RANKED_POOL.pepite;
  if (rng() < pep.chance) {
    const p = makePlayer(rng, { id, region, age: randInt(rng, pep.ages[0], pep.ages[1]), ovr: randInt(rng, pep.ovr[0], pep.ovr[1]), potential: randInt(rng, pep.potential[0], pep.potential[1]), star: true });
    return { ...p, ranked: true, pepite: true };
  }
  const ovr = regionLevel(region) - randInt(rng, RANKED_POOL.ovrGap[0], RANKED_POOL.ovrGap[1]);
  const p = makePlayer(rng, {
    id,
    region,
    age: randInt(rng, RANKED_POOL.ages[0], RANKED_POOL.ages[1]),
    ovr,
    potential: Math.min(99, ovr + randInt(rng, RANKED_POOL.potentialGain[0], RANKED_POOL.potentialGain[1])),
  });
  return { ...p, ranked: true };
}

/**
 * Joueur d'une équipe amateur des qualifs reprise par l'utilisateur (clubs/amateurClub.js) : jamais passé pro, à l'OVR donné.
 * @param {Rng} rng
 * @param {string} id
 * @param {string} region
 * @param {number} ovr
 * @returns {Player}
 */
export function createAmateurPlayer(rng, id, region, ovr) {
  const p = makePlayer(rng, {
    id,
    region,
    age: randInt(rng, RANKED_POOL.ages[0], RANKED_POOL.ages[1]),
    ovr,
    potential: Math.min(99, ovr + randInt(rng, RANKED_POOL.potentialGain[0], RANKED_POOL.potentialGain[1])),
  });
  return { ...p, ranked: true };
}

/**
 * Joueurs de ranked d'une série de régions.
 * @param {Rng} rng
 * @param {string[]} regions
 * @param {number} perRegion
 * @param {() => string} nextId
 */
export const createRankedPool = (rng, regions, perRegion, nextId) =>
  regions.flatMap((region) => Array.from({ length: perRegion }, () => createRankedPlayer(rng, nextId(), region)));

/**
 * Prospects de début de carrière (Gauthier, 30/11/2026) : les régens apparaissent à 11 ans, donc sans eux
 * les premiers jeunes prêts arriveraient 2 saisons trop tard. Un régen par équipe, dans sa région,
 * une équipe sur deux à 11 ans, l'autre à 12 ans (avec déjà une saison de ranked : +RANKED_GAIN d'OVR),
 * soit à peu près autant par âge que de retraités par saison.
 * S'y ajoutent STARTING_YOUTH.perAge jeunes par équipe et par âge de 13 à 16 ans (23/12/2026), déjà passés par la même
 * progression : sans eux, personne ne remplaçait les pros partis entre les saisons 4 et 10 et le niveau moyen plongeait.
 * @param {Rng} rng
 * @param {{ id: string, region: string }[]} teams
 * @returns {Player[]}
 */
export function startingProspects(rng, teams) {
  const older = teams.flatMap((team) => STARTING_YOUTH.ages.flatMap((age) => {
    if (rng() >= STARTING_YOUTH.perAge) return [];
    const p = createNormalRegen(rng, `start-${team.id}-${age}`, team.region);
    while (p.age < age) {
      progressPlayer(p, { note: null, worldsPlace: null }, rng);
      p.age++;
    }
    return [p];
  }));
  return [...older, ...teams.map((team, i) => {
    const p = createNormalRegen(rng, `start-${team.id}`, team.region);
    if (i % 2) {
      p.age += 1;
      p.stats = statsForOvr(rng, randInt(rng, REGEN_NORMAL.ovr[0], REGEN_NORMAL.ovr[1]) + RANKED_GAIN, p.age);
    }
    return p;
  })];
}

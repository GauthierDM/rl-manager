// @ts-check
// Équipes amateurs des qualifs ouvertes (Gauthier 04/12/2026) : en plus des 16 équipes pro, chaque région a
// 56 équipes amateurs, 16 de niveau moyen et 40 faibles, qui ne jouent que les qualifs des Opens.
// Pas de mercato ni de budget pour elles ; assez de points les mènent au Major (majorRace) et aux Worlds (worldsRace). Leur nom et leurs 3 joueurs viennent de leur id
// (toujours les mêmes d'une partie à l'autre ; noms : vrais noms de la région, amateurNames.js) ; leur note est tirée à chaque saison, sous la plus faible
// équipe pro de la région, et gardée dans la saison (run.amateurs).
import { statsForOvr } from "../../players/players.js";
import { AMATEURS } from "./config.js";
import { REAL_AMATEUR_NAMES, FILL_AMATEUR_NAMES } from "./amateurNames.js";

/** @typedef {{ id: string, name: string, region: string, amateur: true, playerIds: string[], coachId: null, rating: number }} AmateurTeam */
/** @typedef {{ id: string, name: string, teamId: string, stats: Record<string, number> }} AmateurPlayer */

const PREFIX = "am-";
const FIRST_NAMED = 48;
const FIRST = ["Nova", "Apex", "Vortex", "Lunar", "Crimson", "Iron", "Shadow", "Rapid", "Atomic", "Echo", "Frost", "Pulse", "Zenith", "Rogue", "Nebula", "Titan", "Blaze", "Storm", "Onyx", "Vanguard", "Solar", "Hydra", "Comet", "Phantom"];
const SECOND = ["Esports", "Gaming", "Squad", "Rising", "Collective", "Club", "Union", "Wolves", "Falcons", "Kings", "Legion", "Crew"];
const SYLLABLES = ["ka", "zu", "ri", "mo", "ne", "vix", "lo", "ta", "shi", "ro", "dex", "fi", "ky", "no", "ra", "zen", "ve", "ox", "li", "tor"];

/** Générateur pseudo-aléatoire déterministe (mulberry32) à partir d'un texte. */
function seeded(/** @type {string} */ text) {
  let h = 1779033703;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 3432918353) >>> 0;
  return () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let x = h;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export const isAmateurId = (/** @type {unknown} */ id) => typeof id === "string" && id.startsWith(PREFIX);

/** Ids des équipes amateurs d'une région : les `semiPro` premières sont de niveau moyen, les autres faibles. */
export const amateurIds = (/** @type {string} */ region) =>
  Array.from({ length: AMATEURS.perRegion }, (_, i) => `${PREFIX}${region.toLowerCase()}-${String(i + 1).padStart(2, "0")}`);

/** Noms des équipes d'une région, tous différents (tirés une fois pour toutes par région). */
const namesCache = new Map();
let invented = false;
/** Base inventée (domain/career/customDatabase.js) : plus aucun vrai nom d'équipe amateur. */
export function useInventedNames(/** @type {boolean} */ on) {
  if (invented === on) return;
  invented = on;
  namesCache.clear();
  teams.clear();
}
function namesOf(/** @type {string} */ region) {
  if (!namesCache.has(region)) {
    const rng = seeded(`names-${region}`);
    const shuffle = (/** @type {string[]} */ list) => {
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
      return list;
    };
    // Vrais noms de la région d'abord ; noms inventés (puis génériques) seulement s'il en manque.
    const real = invented ? [] : [...(REAL_AMATEUR_NAMES[region] ?? [])];
    const fill = shuffle([...(FILL_AMATEUR_NAMES[region] ?? [])]);
    const generic = shuffle(FIRST.flatMap((a) => SECOND.map((b) => `${a} ${b}`)));
    const all = [...real, ...fill, ...generic];
    // Les 48 premières gardent le nom qu'elles avaient avant l'arrivée des 8 autres (26/12/2026).
    const first = shuffle(all.slice(0, Math.max(real.length, FIRST_NAMED))).slice(0, FIRST_NAMED);
    const taken = new Set(first);
    namesCache.set(region, [...first, ...all.filter((n) => !taken.has(n))].slice(0, AMATEURS.perRegion));
  }
  return namesCache.get(region);
}

/** Pseudo inventé. */
export const amateurPseudo = (/** @type {() => number} */ rng) => {
  const n = 2 + Math.floor(rng() * 2);
  const word = Array.from({ length: n }, () => SYLLABLES[Math.floor(rng() * SYLLABLES.length)]).join("");
  return word[0].toUpperCase() + word.slice(1);
};

/** @type {Map<string, AmateurTeam>} */
const teams = new Map();
/** @type {Map<string, AmateurPlayer>} */
const players = new Map();

/** Équipe amateur (même objet à chaque appel), ou null si l'id n'en est pas une. */
export function amateurTeam(/** @type {string} */ id) {
  if (!isAmateurId(id)) return null;
  const cached = teams.get(id);
  if (cached) return cached;
  const parts = id.split("-");
  if (parts.length !== 3) return null; // id d'un joueur amateur, pas d'une équipe
  const [, code, num] = parts;
  const region = code.toUpperCase();
  const index = Number(num) - 1;
  const name = namesOf(region)[index];
  if (!name) return null;
  const playerIds = [1, 2, 3].map((k) => `${id}-${k}`);
  const team = /** @type {AmateurTeam} */ ({ id, name, region, amateur: true, playerIds, coachId: null, rating: 0 });
  teams.set(id, team);
  for (const pid of playerIds) {
    const rng = seeded(pid);
    players.set(pid, { id: pid, name: amateurPseudo(rng), teamId: id, stats: statsForOvr(rng, AMATEURS.playerOvr) });
  }
  return team;
}

/** Joueur d'une équipe amateur (pour le moteur de match et le direct), ou null. */
export function amateurPlayer(/** @type {string} */ id) {
  if (!isAmateurId(id)) return null;
  amateurTeam(id.split("-").slice(0, 3).join("-"));
  return players.get(id) ?? null;
}

/**
 * Note sous laquelle jouent les amateurs d'une région : sa 16e équipe. Les équipes au-delà (petites équipes réelles ajoutées,
 * équipe amateur reprise) passent par les mêmes qualifs et ne rendent pas les amateurs plus faibles.
 * @param {{ region: string, rating: number }[]} teams
 * @param {string} region
 */
export function amateurFloor(teams, region) {
  const ratings = teams.filter((t) => t.region === region).map((t) => t.rating).sort((a, b) => b - a);
  return ratings.length ? ratings[Math.min(ratings.length, AMATEURS.prosPerRegion) - 1] : AMATEURS.defaultFloor;
}

/**
 * Notes des équipes amateurs d'une saison, sous la plus faible équipe pro de chaque région.
 * @param {{ region: string, rating: number }[]} proTeams
 * @param {string[]} regions
 * @returns {Record<string, number>}
 */
export function drawAmateurRatings(proTeams, regions, rng = Math.random) {
  /** @type {Record<string, number>} */
  const out = {};
  for (const region of regions) {
    const floor = amateurFloor(proTeams, region);
    amateurIds(region).forEach((id, i) => {
      const gap = i < AMATEURS.semiPro ? AMATEURS.semiProGap : AMATEURS.weakGap;
      out[id] = Math.round((floor - gap.min - rng() * (gap.max - gap.min)) * 10) / 10;
    });
  }
  return out;
}

/** Équipes amateurs d'une région avec leur note de la saison. */
export function amateursOf(/** @type {string} */ region, /** @type {Record<string, number>} */ ratings) {
  return amateurIds(region).map((id) => {
    const team = /** @type {AmateurTeam} */ (amateurTeam(id));
    team.rating = ratings[id] ?? team.rating;
    return team;
  });
}

/** Note de manche d'une équipe amateur : sa note, la même pour ses 3 joueurs. */
export const amateurRate = (/** @type {AmateurTeam} */ team) => ({
  avg: team.rating,
  ratings: team.playerIds.map((id) => ({ id, r: team.rating })),
});

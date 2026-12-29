// @ts-check
// Équipes amateurs de jeunes (Gauthier, 28/12/2026) : elles prennent les places libres d'une zone du circuit académique, pour qu'il
// existe dès la première saison. Tirées une fois par saison et gardées dans le circuit. Sans club, sans argent, sans carnet.
import { ACADEMY } from "../rules/economy.js";
import { randInt } from "../../shared/random.js";
import { amateurPseudo } from "../competition/season/amateurs.js";
import { statsForOvr } from "../players/players.js";

/** @typedef {import("../../shared/random.js").Rng} Rng */
/** @typedef {{ id: string, name: string, age: number, stats: Record<string, number> }} YouthPlayer */
/** @typedef {{ id: string, name: string, region: string, amateur: true, players: YouthPlayer[] }} YouthTeam */

/** Début de l'id d'une équipe amateur : pas de bilan ni de palmarès pour elle. */
const AMATEUR_PREFIX = "ky-";
export const isAmateurTeam = (/** @type {string} */ id) => id.startsWith(AMATEUR_PREFIX);

/** Noms par région : assez pour remplir une zone entière. */
const NAMES = /** @type {Record<string, string[]>} */ ({
  EU: ["Nova Lille", "Rhein Kids", "Lynx 08", "Porto Juniors", "Malmö Sparks", "Turin Rookies", "Seine Academy", "Baltic Cubs", "Dublin Sprouts", "Praha Next", "Iberia U18", "Tulip Squad"],
  NA: ["Prairie Kids", "Austin Rookies", "Maple Juniors", "Harbor U18", "Desert Cubs", "Lakeside Next"],
  SAM: ["Ipanema Kids", "Rosario Juniors", "Andes U18", "Pampa Rookies", "Recife Next", "Curitiba Cubs"],
  MENA: ["Atlas Juniors", "Riyadh Rookies", "Oasis Kids", "Cedar U18", "Carthage Next", "Gulf Cubs"],
  SSA: ["Kruger Kids", "Durban Juniors", "Savanna U18", "Nairobi Rookies", "Table Bay Next", "Lagos Cubs"],
  APAC: ["Osaka Rookies", "Busan Kids", "Manila Juniors", "Bangkok U18", "Saigon Next", "Kansai Cubs"],
  OCE: ["Bondi Kids", "Otago Juniors", "Outback U18", "Perth Rookies", "Tasman Next", "Coral Cubs"],
});

/**
 * Tire les n équipes amateurs d'une zone, ses régions à tour de rôle.
 * @param {{ id: string, regions: string[] }} zone
 * @param {number} n
 * @param {Rng} rng
 * @returns {YouthTeam[]}
 */
export function drawYouthTeams(zone, n, rng) {
  const { min, max } = ACADEMY.circuit.amateurs;
  const lists = zone.regions.map((r) => [...NAMES[r]].sort(() => rng() - 0.5));
  return Array.from({ length: n }, (_, i) => {
    const region = zone.regions[i % zone.regions.length];
    const id = `${AMATEUR_PREFIX}${zone.id.toLowerCase()}-${i + 1}`;
    const level = min + rng() * (max - min);
    const players = [1, 2, 3].map((k) => {
      const age = randInt(rng, 13, ACADEMY.maxAge);
      return { id: `${id}-${k}`, name: amateurPseudo(rng), age, stats: statsForOvr(rng, Math.round(level + randInt(rng, -4, 4)), age) };
    });
    return { id, name: lists[i % lists.length][Math.floor(i / lists.length)], region, amateur: true, players };
  });
}

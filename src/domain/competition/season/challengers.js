// @ts-check
// Utopia Cup (Gauthier, 28/12/2026 ; docs/design.md, section 12 ; réglages CHALLENGERS, config.js) : les Worlds des équipes non
// qualifiées, entre le LCQ et les Worlds. un nombre de places par région, prises dans l'ordre du classement Worlds.
// Pur : la liste se lit à tout moment de la saison, elle est définitive une fois le LCQ joué.
import { CHALLENGERS, WORLDS_BONUS_SLOTS } from "./config.js";
import { worldsBonusRegion, worldsRace } from "./qualification.js";
import { CHALLENGERS_SIZE } from "../tournament/formats/challengers.js";

/** @typedef {{ id: string, region: string, rating: number }} CupTeam */

const byRegion = (/** @type {CupTeam[]} */ teams) => {
  /** @type {Record<string, CupTeam[]>} */
  const out = {};
  for (const t of teams) (out[t.region] ??= []).push(t);
  return out;
};

/**
 * Équipes de la coupe, dans l'ordre des têtes de série (niveau et points de la saison). Vide s'il n'y a pas assez d'équipes.
 * Avant le LCQ : si la saison s'arrêtait là. Après : les vainqueurs de LCQ sortent de la liste, les suivantes montent.
 * @param {any} run saison en cours
 * @param {any[]} teams
 * @returns {CupTeam[]}
 */
export function challengersField(run, teams) {
  const race = worldsRace(run, teams), points = (/** @type {CupTeam} */ t) => race.points[t.id] ?? 0;
  const ranked = byRegion([...race.teams].sort((a, b) => points(b) - points(a) || b.rating - a.rating));
  const best = Math.max(1, ...race.teams.map(points));
  // Niveau : note de l'équipe, et ses points de la saison comparés à ceux de la meilleure.
  const level = (/** @type {CupTeam} */ t) => t.rating + (CHALLENGERS.pointsWeight * points(t)) / best;
  const prep = run.worldsPrep;
  const winners = new Set(prep?.lcqWinners ?? []); // ils vont aux Worlds
  /** @type {Set<string>} */
  let qualified;
  if (prep) qualified = new Set(prep.qualifiedIds);
  else {
    const bonus = worldsBonusRegion(run, byRegion(teams));
    qualified = new Set(Object.entries(ranked).flatMap(([r, list]) => list.slice(0, (run.worldsQuota?.[r] ?? 0) + (r === bonus ? WORLDS_BONUS_SLOTS : 0)).map((t) => t.id)));
  }
  const free = Object.fromEntries(Object.entries(ranked).map(([r, list]) => [r, list.filter((t) => !qualified.has(t.id) && !winners.has(t.id))]));
  if (Object.values(free).flat().length < CHALLENGERS_SIZE) return [];

  // Chaque région a son nombre de places, prises dans l'ordre du classement.
  const places = Object.entries(free).flatMap(([r, list]) => list.slice(0, CHALLENGERS.places[r] ?? 0));
  // Région absente ou trop petite (bases réduites) : les meilleures restantes, toutes régions confondues.
  const rest = Object.values(free).flat().filter((t) => !places.includes(t)).sort((a, b) => points(b) - points(a) || b.rating - a.rating);
  places.push(...rest.slice(0, Math.max(0, CHALLENGERS_SIZE - places.length)));
  return places.slice(0, CHALLENGERS_SIZE).sort((a, b) => level(b) - level(a));
}

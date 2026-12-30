// @ts-check
// Utopia Cup (Gauthier, 28/12/2026 ; docs/design.md, section 12 ; réglages CHALLENGERS, config.js) : les Worlds des équipes non
// qualifiées, entre le LCQ et les Worlds. 2 équipes garanties par région au classement Worlds, puis les places restantes aux points.
// Pur : la liste se lit à tout moment de la saison, elle est définitive une fois le LCQ joué.
import { CHALLENGERS, WORLDS_BONUS_SLOTS } from "./config.js";
import { worldsBonusRegion, worldsRace } from "./qualification.js";
import { CHALLENGERS_SIZE } from "../tournament/formats/challengers.js";

/** @typedef {{ id: string, region: string, rating: number }} CupTeam */
/** @typedef {{ team: CupTeam, invited: boolean }} CupPlace */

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
 * @returns {CupPlace[]}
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

  /** @type {CupPlace[]} */
  const places = Object.values(free).flatMap((list) => list.slice(0, CHALLENGERS.perRegion).map((team) => ({ team, invited: false })));
  const taken = new Set(places.map((x) => x.team.id));
  /** @type {Record<string, number>} */
  const invited = {};
  const invite = (/** @type {CupTeam} */ team) => {
    places.push({ team, invited: true });
    taken.add(team.id);
    invited[team.region] = (invited[team.region] ?? 0) + 1;
  };
  const waiting = Object.values(free).flat().filter((t) => !taken.has(t.id)).sort((a, b) => points(b) - points(a) || b.rating - a.rating);
  for (const team of waiting) if (places.length < CHALLENGERS_SIZE && CHALLENGERS.perRegion + (invited[team.region] ?? 0) < CHALLENGERS.maxPerRegion) invite(team);
  for (const team of waiting) if (places.length < CHALLENGERS_SIZE && !taken.has(team.id)) invite(team); // pas assez de régions pour remplir la coupe : plus de plafond

  return places.sort((a, b) => level(b.team) - level(a.team));
}

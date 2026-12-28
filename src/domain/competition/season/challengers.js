// @ts-check
// Coupe Challengers (Gauthier, 28/12/2026 ; docs/design.md, section 12 ; réglages CHALLENGERS, config.js) : les Worlds des équipes non
// qualifiées, entre le LCQ et les Worlds. 2 équipes garanties par région au classement Worlds, puis des invitations au niveau.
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
 * Avant le LCQ : si la saison s'arrêtait là. Après : la place d'un vainqueur de LCQ descend dans sa région.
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
  /** @type {Set<string>} */
  let qualified;
  if (prep) qualified = new Set(prep.qualifiedIds);
  else {
    const bonus = worldsBonusRegion(run, byRegion(teams));
    qualified = new Set(Object.entries(ranked).flatMap(([r, list]) => list.slice(0, (run.worldsQuota?.[r] ?? 0) + (r === bonus ? WORLDS_BONUS_SLOTS : 0)).map((t) => t.id)));
  }
  const free = Object.fromEntries(Object.entries(ranked).map(([r, list]) => [r, list.filter((t) => !qualified.has(t.id))]));
  if (Object.values(free).flat().length < CHALLENGERS_SIZE + (prep?.lcqWinners.length ?? 0)) return [];

  /** @type {CupPlace[]} */
  let places = Object.values(free).flatMap((list) => list.slice(0, CHALLENGERS.perRegion).map((team) => ({ team, invited: false })));
  const taken = new Set(places.map((x) => x.team.id));
  /** @type {Record<string, number>} */
  const invited = {};
  const invite = (/** @type {CupTeam} */ team) => {
    places.push({ team, invited: true });
    taken.add(team.id);
    invited[team.region] = (invited[team.region] ?? 0) + 1;
  };
  const waiting = Object.values(free).flat().filter((t) => !taken.has(t.id)).sort((a, b) => level(b) - level(a));
  for (const team of waiting) if (places.length < CHALLENGERS_SIZE && CHALLENGERS.perRegion + (invited[team.region] ?? 0) < CHALLENGERS.maxPerRegion) invite(team);
  for (const team of waiting) if (places.length < CHALLENGERS_SIZE && !taken.has(team.id)) invite(team); // pas assez de régions pour remplir la coupe : plus de plafond

  // Vainqueur de LCQ déjà dans la liste : il va aux Worlds, sa place descend à la suivante de sa région.
  const winners = new Set(prep?.lcqWinners ?? []);
  for (const id of winners) {
    const out = places.find((x) => x.team.id === id);
    if (!out) continue;
    places = places.filter((x) => x !== out);
    const list = free[out.team.region].filter((t) => !winners.has(t.id));
    if (!out.invited) {
      const next = list.find((t) => !places.some((x) => !x.invited && x.team.id === t.id));
      const already = next && places.find((x) => x.team.id === next.id);
      if (next && !already) places.push({ team: next, invited: false });
      if (already) already.invited = false; // déjà invitée : elle prend la place garantie, son invitation se libère
      if (next && !already) continue;
    }
    const outside = (/** @type {CupTeam} */ t) => !winners.has(t.id) && !places.some((x) => x.team.id === t.id);
    const floor = Math.min(...places.filter((x) => x.invited).map((x) => level(x.team))) - CHALLENGERS.levelMargin;
    const next = list.find((t) => outside(t) && level(t) >= floor) ?? waiting.find(outside);
    if (next) places.push({ team: next, invited: true });
  }
  return places.sort((a, b) => level(b.team) - level(a.team));
}

// @ts-check
// Décès des retraités et des coachs (cahier des charges, section 7 ; docs/design.md, section 1 « Décès »).
// Fonctions pures : rng injectable. Les joueurs en activité (16-28 ans) ne sont pas concernés.
// Un décès est noté dans world.retired : diedSeason, deathAge (un coach en poste ou libre y entre à ce moment-là).
import { DEATH } from "../rules/playerRules.js";

/** @typedef {import("../market/offseason.js").World} World */
/** @typedef {import("../market/offseason.js").RetiredEntry} RetiredEntry */
/** @typedef {{ id: string, name: string, age: number, role: string, teamId: string | null, inPost?: boolean }} Death inPost : coach mort en poste (teamId = son équipe) */

/** Part cumulée des personnes décédées à cet âge (0 à 1, jamais 1). */
export function deathShare(/** @type {number} */ age) {
  const pts = DEATH.cumulative;
  if (age <= pts[0].age) return pts[0].share;
  const last = pts[pts.length - 1];
  if (age >= last.age) return 1 - (1 - last.share) * 0.5 ** ((age - last.age) / DEATH.afterHalfLife);
  const i = pts.findIndex((pt) => pt.age >= age);
  const [a, b] = [pts[i - 1], pts[i]];
  return a.share + ((b.share - a.share) * (age - a.age)) / (b.age - a.age);
}

/** Chance de mourir dans l'année quand on a cet âge (survivant à cet âge). */
export function deathChance(/** @type {number} */ age) {
  const alive = 1 - deathShare(age);
  return alive <= 0 ? 1 : (deathShare(age + 1) - deathShare(age)) / alive;
}

/** Âge actuel d'un retraité : son âge à la retraite plus les saisons passées depuis. */
export const ageOfRetired = (/** @type {RetiredEntry} */ r, /** @type {number} */ season) => r.age + Math.max(0, season - r.season);

/**
 * Intersaison : tire les décès des retraités vivants, des coachs en poste et des coachs libres.
 * Un coach en poste qui décède laisse son équipe sans coach. Retourne les décès de l'année.
 * @param {World} world
 * @param {number} season saison qui vient de se jouer
 * @param {import("../../shared/random.js").Rng} [rng]
 * @returns {Death[]}
 */
export function rollDeaths(world, season, rng = Math.random) {
  /** @type {Death[]} */
  const deaths = [];
  // Un joueur retraité devenu coach garde sa fiche de retraité : il est tiré plus bas, comme coach.
  const active = new Set([...Object.keys(world.players), ...(world.coachPool ?? []).map((c) => c.id)]);
  for (const [id, r] of Object.entries(world.retired)) {
    if (r.diedSeason != null || active.has(id)) continue;
    const age = ageOfRetired(r, season);
    if (rng() >= deathChance(age)) continue;
    r.diedSeason = season;
    r.deathAge = age;
    deaths.push({ id, name: r.name, age, role: r.role ?? "player", teamId: r.teamId ?? null });
  }
  for (const team of world.teams) {
    const coach = team.coachId ? world.players[team.coachId] : null;
    if (!coach || rng() >= deathChance(coach.age)) continue;
    world.retired[coach.id] = { ...world.retired[coach.id], name: coach.name, age: coach.age, teamName: team.name, teamId: team.id, region: team.region, season, role: "coach", diedSeason: season, deathAge: coach.age, nationality: coach.nationality };
    delete world.players[coach.id];
    team.coachId = null;
    deaths.push({ id: coach.id, name: coach.name, age: coach.age, role: "coach", teamId: team.id, inPost: true });
  }
  world.coachPool = (world.coachPool ?? []).filter((c) => {
    if (rng() >= deathChance(c.age)) return true;
    world.retired[c.id] = { ...world.retired[c.id], name: c.name, age: c.age, teamName: world.retired[c.id]?.teamName ?? "", teamId: world.retired[c.id]?.teamId ?? null, region: c.region, season, role: "coach", diedSeason: season, deathAge: c.age, nationality: c.nationality };
    deaths.push({ id: c.id, name: c.name, age: c.age, role: "coach", teamId: world.retired[c.id].teamId ?? null });
    return false;
  });
  return deaths;
}

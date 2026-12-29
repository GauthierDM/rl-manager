// @ts-check
// Esports World Cup (Gauthier, 29/12/2026 ; docs/design.md, section 12 ; réglages EWC, config.js) : 16 équipes entre le Major 2 et le LCQ.
// Les premières de chaque région aux points de la saison, le tenant du titre, et le vainqueur d'un LCQ à 8.
import { EWC } from "./config.js";
import { worldsRace } from "./qualification.js";
import { EWC_INVITED, EWC_LCQ } from "../tournament/formats/ewc.js";

/** @typedef {{ id: string, region: string, rating: number, formerTeamId?: string, fromAmateur?: string }} EwcTeam */

/** Vainqueur de la vraie édition 2026, tenant du titre en première saison de carrière. */
const REAL_HOLDER = "team-falcons";
/** Tenant du titre d'une carrière : le vainqueur de la saison précédente. Null si elle n'a pas été jouée. @returns {string | null} */
export const ewcHolderOf = (/** @type {any} */ career) => (career.history?.length ? career.history.at(-1).ewc?.ranking?.[0] ?? null : career.invented ? null : REAL_HOLDER);

/**
 * Équipes du tournoi, de la meilleure à la moins bonne. Null s'il n'y a pas assez d'équipes.
 * @param {any} run saison en cours ; run.ewcHolder : vainqueur de l'édition précédente
 * @param {any[]} teams
 * @returns {{ invited: EwcTeam[], lcq: EwcTeam[], holder: string | null } | null}
 */
export function ewcEntry(run, teams) {
  const race = worldsRace(run, teams);
  const ranked = /** @type {EwcTeam[]} */ ([...race.teams].sort((a, b) => (race.points[b.id] ?? 0) - (race.points[a.id] ?? 0) || b.rating - a.rating));
  if (ranked.length < EWC_INVITED + EWC_LCQ) return null;
  // Reprise depuis par une nouvelle org ou par l'utilisateur, l'équipe a changé d'id mais garde sa place.
  const holder = run.ewcHolder ? ranked.find((t) => [t.id, t.formerTeamId, t.fromAmateur].includes(run.ewcHolder)) : undefined;
  /** @type {Record<string, number>} */
  const taken = {};
  const invited = new Set(holder ? [holder] : []);
  for (const t of ranked) {
    if (t === holder || (taken[t.region] ?? 0) >= (EWC.perRegion[t.region] ?? 0)) continue;
    invited.add(t);
    taken[t.region] = (taken[t.region] ?? 0) + 1;
  }
  for (const t of ranked) if (invited.size < EWC_INVITED) invited.add(t); // pas de tenant, ou région absente : les meilleures restantes
  const rest = ranked.filter((t) => !invited.has(t));
  return { invited: ranked.filter((t) => invited.has(t)), lcq: rest.slice(0, EWC_LCQ), holder: holder?.id ?? null };
}

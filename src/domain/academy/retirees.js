// @ts-check
// Registre des retraités (Gauthier, 29/12/2026) : tout ancien pro sans poste ni diplôme peut devenir coach d'académie, qu'il soit
// aspirant libre ou simplement retraité. Un diplômé ne coache plus qu'en équipe première. Réglages : ACADEMY.retirees (rules/economy.js). Lecture seule : la signature est dans academyExits.js.
import { ACADEMY } from "../rules/economy.js";
import { RETIRED_TO_COACH } from "../rules/playerRules.js";
import { seededRng } from "../../shared/random.js";
import { statsForOvr, ovrOf } from "../players/players.js";
import { coachFromRetired, coachPay, mentalRank } from "../clubs/coaches.js";
import { countTitles } from "./academyRecords.js";

/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {import("../clubs/coaches.js").Coach} Coach */
/**
 * @typedef {{
 *   id: string, coach: Coach & { coachPotential?: number }, ovr: number, years: number,
 *   teamId: string | null, teamName: string, fee: number, salary: number, own: boolean, star: boolean
 * }} Retiree coach : tel qu'il entrera à l'académie ; teamId, teamName : son dernier club de joueur ; star : ancienne star, elle pose une condition
 */

const R = ACADEMY.retirees;
const generated = (/** @type {{ name: string }} */ p) => p.name.startsWith("Coach ");
const seedOf = (/** @type {string} */ id) => [...id].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

/** Personnes qui ont déjà un poste, ou qui jouent encore. */
function busyIds(/** @type {any} */ career, /** @type {Record<string, Player>} */ players) {
  const ids = new Set([...Object.keys(players), ...(career.prospects ?? []).map((/** @type {Player} */ p) => p.id)]);
  for (const a of [career.academy, career.outpost, ...Object.values(career.aiAcademies ?? {}), ...Object.values(career.richOutposts ?? {})]) {
    for (const person of [a?.coach, a?.graduate, ...(a?.players ?? [])]) if (person) ids.add(person.id);
  }
  return ids;
}

/**
 * Anciens retraités devenus coachs puis sortis des coachs libres : passé le délai pour l'avoir seul (ACADEMY.trainee.alone),
 * ils ont leur diplôme. entry.diploma le note (coaches.js) ; les parties d'avant ne l'ont que dans leurs rapports d'intersaison
 * et les bilans d'académie.
 */
function diplomaIds(/** @type {any} */ career) {
  const ids = new Set();
  for (const h of career.history ?? []) {
    if (career.season - h.season < ACADEMY.trainee.alone) continue;
    for (const id of h.offseason?.newCoaches ?? []) ids.add(id);
  }
  for (const record of Object.values(/** @type {Record<string, any>} */ (career.academyRecords ?? {}))) {
    for (const c of record.coaches ?? []) if (c.kind === "diploma") ids.add(c.id);
  }
  return ids;
}

/**
 * Le coach que devient un ancien joueur qui n'avait pas pris cette voie : même calcul qu'à la retraite (coachFromRetired),
 * avec un tirage fixe par personne. Retraités d'avant le registre : mental et pression non gardés, estimés d'après leur OVR.
 */
function coachOf(/** @type {string} */ id, /** @type {any} */ entry, /** @type {number} */ age, /** @type {number[]} */ mentals) {
  const rng = seededRng(seedOf(id));
  const stats = statsForOvr(rng, entry.ovr, age);
  const guess = () => Math.max(1, Math.min(99, entry.ovr + Math.floor(rng() * 15) - 9));
  const [mental, pressure] = [guess(), guess()];
  stats.mental = entry.mental ?? mental;
  stats.pressure = entry.pressure ?? pressure;
  const player = /** @type {any} */ ({
    id, name: entry.name, nationality: entry.nationality, region: entry.region, age, proYears: entry.proYears,
    teamId: null, teamName: "", stats, potential: entry.ovr, careerEarnings: 0, contract: { teamId: null, salary: 0, seasonsLeft: 0 },
  });
  return /** @type {Retiree["coach"]} */ (coachFromRetired(rng, player, mentalRank(player, mentals)));
}

/**
 * Les anciens pros qu'une académie peut engager, le meilleur coaching en tête.
 * @param {any} career
 * @param {Record<string, Player>} players
 * @returns {Retiree[]}
 */
export function retirees(career, players) {
  const busy = busyIds(career, players);
  const qualified = diplomaIds(career);
  const mentals = Object.values(players).filter((p) => p.role !== "coach" && p.age >= RETIRED_TO_COACH.peerAge).map((p) => p.stats.mental);
  const entries = career.retired ?? {};
  /** @type {Retiree[]} */
  const list = [];
  const add = (/** @type {Retiree["coach"]} */ coach, /** @type {number} */ ovr, /** @type {any} */ entry) => {
    const own = entry?.teamId === career.userTeamId;
    list.push({
      id: coach.id, coach, ovr, years: entry?.proYears ?? coach.proYears, teamId: entry?.teamId ?? null, teamName: entry?.teamName ?? "",
      fee: own ? 0 : R.fees.find((f) => ovr >= f.minOvr)?.fee ?? 0, salary: coachPay(coach), own, star: !own && ovr >= R.starOvr,
    });
  };
  const free = new Set();
  // Aspirants libres. Un coach libre déjà diplômé ne revient pas en académie.
  for (const c of /** @type {Coach[]} */ (career.coachPool ?? [])) {
    free.add(c.id);
    if (busy.has(c.id) || !c.trainee || generated(c) || !(c.proYears > 0) || c.age > R.maxAge) continue;
    add(c, entries[c.id]?.ovr ?? Math.round(ovrOf(c)), entries[c.id]);
  }
  // Retraités qui ne coachent pas.
  for (const [id, entry] of Object.entries(/** @type {Record<string, any>} */ (entries))) {
    if (free.has(id) || busy.has(id) || entry.role === "coach" || entry.coachRetired || entry.diploma || qualified.has(id) || !(entry.proYears > 0) || !entry.ovr || generated(entry)) continue;
    const age = entry.age + Math.max(0, career.season - entry.season);
    if (age <= R.maxAge) add(coachOf(id, entry, age, mentals), entry.ovr, entry);
  }
  const coaching = (/** @type {Retiree} */ r) => r.coach.stats.coaching ?? 0;
  return list.sort((a, b) => coaching(b) - coaching(a) || b.ovr - a.ovr || a.id.localeCompare(b.id));
}

/**
 * La condition d'une ancienne star : un club dans le top de sa région (points de la saison passée, sinon note d'équipe),
 * ou une académie qui a déjà un titre. rank : null si le club n'est pas classé.
 * @param {any} career
 * @param {{ id: string, region: string, rating: number }[]} teams
 * @returns {{ met: boolean, rank: number | null, titles: number }}
 */
export function starCondition(career, teams) {
  const team = teams.find((t) => t.id === career.userTeamId);
  const totals = career.history?.at(-1)?.totals;
  const value = (/** @type {{ id: string, rating: number }} */ t) => (totals ? totals[t.id] ?? 0 : t.rating);
  const rank = team ? teams.filter((t) => t.region === team.region && value(t) > value(team)).length + 1 : null;
  const records = career.academyRecords ?? {};
  const titles = [career.userTeamId, `${career.userTeamId}+outpost`].reduce((n, id) => n + countTitles(records[id]?.titles ?? []).total, 0);
  return { met: titles > 0 || (rank != null && rank <= R.topRank && value(/** @type {any} */ (team)) > 0), rank, titles };
}

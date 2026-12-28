// @ts-check
// Réputation du manager (Gauthier 04/12/2026) : son palmarès avec son équipe et les joueurs passés sous ses ordres.
// Elle convainc les joueurs de son équipe amateur de rester sans salaire le temps de regagner assez d'argent
// (domain/clubs/myTeam.js, amateurDepartures). Joueurs suivis dans career.managed[id] = { seasons, best }.
import { state } from "../../app/state.js";
import { ovrOf } from "../players/players.js";
import { REPUTATION } from "../rules/economy.js";

/** @typedef {{ seasons: number, best: number }} Managed saisons jouées chez l'utilisateur, meilleur OVR connu */

/**
 * Saisons jouées (archivées ou non) puis la saison en cours, chacune une seule fois : en fin de saison, la saison qui vient
 * d'être archivée est encore la saison en cours.
 * @param {any} career
 * @param {number} [since] première saison comptée
 * @returns {any[]}
 */
export function playedRuns(career, since = 1) {
  const past = (career?.history ?? []).filter((/** @type {any} */ h) => h.splits && h.season >= since);
  const live = career?.currentRun?.run;
  const fresh = live && live.season >= since && !past.some((/** @type {any} */ h) => h.season === live.season);
  return fresh ? [...past, live] : past;
}

const place = (/** @type {any} */ event, /** @type {string} */ teamId) => (event?.ranking ?? []).indexOf(teamId);

/** Points de palmarès d'une saison (archivée ou non) pour une équipe. */
function seasonTitlePoints(/** @type {any} */ run, /** @type {string} */ teamId) {
  const T = REPUTATION.titles;
  const big = (/** @type {any} */ event, /** @type {number} */ win) => {
    const i = place(event, teamId);
    return i === 0 ? win : i > 0 && i < 4 ? T.bigTop4 : 0;
  };
  let points = big(run?.worlds, T.worlds);
  if (place(run?.challengers, teamId) === 0) points += T.challengers;
  for (const split of run?.splits ?? []) {
    points += big(split.major, T.major);
    points += (split.opens ?? []).filter((/** @type {any} */ o) => place(o, teamId) === 0).length * T.open;
  }
  return points;
}

/** Points d'un joueur selon son meilleur OVR. */
const playerPoints = (/** @type {number} */ best) => REPUTATION.players.find((r) => best >= r.minOvr)?.points ?? 0;

/**
 * Réputation du manager, de 0 à 100, avec son détail.
 * @returns {{ total: number, titles: number, players: number, developed: number }}
 *   developed : joueurs passés sous ses ordres qui rapportent des points
 */
export function managerReputation() {
  const career = state.career;
  if (!career) return { total: 0, titles: 0, players: 0, developed: 0 };
  // Le club dirigé cette saison-là : le manager peut en changer (managerJobs.js).
  const clubOf = (/** @type {any} */ run) => run.userTeamId ?? career.jobs?.[0]?.teamId ?? career.userTeamId;
  const titles = Math.min(REPUTATION.titlesMax, playedRuns(career).reduce((sum, run) => sum + seasonTitlePoints(run, run === career.currentRun?.run ? career.userTeamId : clubOf(run)), 0));
  const scored = Object.values(/** @type {Record<string, Managed>} */ (career.managed ?? {})).map((m) => playerPoints(m.best));
  const players = Math.min(REPUTATION.playersMax, scored.reduce((a, b) => a + b, 0));
  return { total: Math.round(titles + players), titles, players, developed: scored.filter((x) => x > 0).length };
}

/**
 * Fin de saison : les joueurs de l'utilisateur comptent une saison de plus sous ses ordres, et le meilleur OVR de tous
 * ceux qui sont passés chez lui est mis à jour (un joueur qui explose ailleurs fait aussi sa réputation).
 * @param {any} career
 * @param {{ players: Record<string, any>, teams: any[], prospects?: any[] }} world
 */
export function recordManagedPlayers(career, world) {
  const managed = /** @type {Record<string, Managed>} */ (career.managed ??= {});
  const team = world.teams.find((t) => t.id === career.userTeamId);
  for (const id of team?.playerIds ?? []) {
    const p = world.players[id];
    if (!p || p.role === "coach") continue;
    managed[id] ??= { seasons: 0, best: 0 };
    managed[id].seasons++;
  }
  const free = new Map((world.prospects ?? []).map((p) => [p.id, p]));
  for (const [id, m] of Object.entries(managed)) {
    const p = world.players[id] ?? free.get(id);
    if (p) m.best = Math.max(m.best, Math.round(ovrOf(p)));
  }
}

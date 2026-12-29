// @ts-check
// Réputation du manager (Gauthier 04/12/2026) : son palmarès avec son équipe et les joueurs passés sous ses ordres.
// Elle convainc les joueurs de son équipe amateur de rester sans salaire le temps de regagner assez d'argent
// (domain/clubs/myTeam.js, amateurDepartures). Joueurs suivis dans career.managed[id] : voir Managed.
import { state } from "../../app/state.js";
import { ovrOf } from "../players/players.js";
import { REPUTATION } from "../rules/economy.js";
import { NATIONAL } from "../rules/officeRules.js";

/**
 * @typedef {object} Managed
 * @property {number} seasons  Saisons jouées chez l'utilisateur.
 * @property {number} best     Meilleur OVR connu, même après son départ.
 * @property {number} [from]   Niveau à son arrivée ; absent d'une ancienne sauvegarde qui ne permet pas de le retrouver.
 * @property {number} [level]  Meilleur niveau atteint sous ses ordres.
 * @property {number} [last]   Dernière saison sous ses ordres.
 */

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
  if (place(run?.ewc, teamId) === 0) points += T.ewc;
  if (place(run?.challengers, teamId) === 0) points += T.challengers;
  for (const split of run?.splits ?? []) {
    points += big(split.major, T.major);
    points += (split.opens ?? []).filter((/** @type {any} */ o) => place(o, teamId) === 0).length * T.open;
  }
  return points;
}

/**
 * Club dirigé par le manager pendant une saison : il peut en changer (managerJobs.js).
 * @param {any} career
 * @returns {(run: any) => string}
 */
export const managedClub = (career) => (run) => (run === career.currentRun?.run ? career.userTeamId : run.userTeamId ?? career.jobs?.[0]?.teamId ?? career.userTeamId);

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
  const clubOf = managedClub(career);
  const national = [...(career.nationalRecord ?? []), ...(career.fifaeRecord ?? [])].reduce((/** @type {number} */ sum, /** @type {any} */ r) => sum + (NATIONAL.reputation[r.place - 1] ?? 0), 0);
  const titles = Math.min(REPUTATION.titlesMax, national + playedRuns(career).reduce((sum, run) => sum + seasonTitlePoints(run, clubOf(run)), 0));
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
    // Première saison ensemble : son niveau d'arrivée est celui de la fin de saison précédente (en début de carrière, celui du moment).
    managed[id] ??= { seasons: 0, best: 0, from: p.track?.at(-1)?.[1] ?? Math.round(ovrOf(p)) };
    managed[id].seasons++;
    managed[id].last = career.season;
  }
  const free = new Map((world.prospects ?? []).map((p) => [p.id, p]));
  for (const [id, m] of Object.entries(managed)) {
    const p = world.players[id] ?? free.get(id);
    if (p) m.best = Math.max(m.best, Math.round(ovrOf(p)));
  }
}

/**
 * Après l'intersaison, une fois la courbe des joueurs à jour (p.track) : niveau atteint par ceux qui viennent de jouer pour l'utilisateur.
 * @param {any} career
 * @param {Record<string, any>} players
 */
export function recordManagedLevels(career, players) {
  for (const [id, m] of Object.entries(/** @type {Record<string, Managed>} */ (career.managed ?? {}))) {
    const ovr = players[id] ? ovrOf(players[id]) : career.retired?.[id]?.ovr;
    if (m.last === career.season && ovr) m.level = Math.max(m.level ?? 0, Math.round(ovr));
  }
}

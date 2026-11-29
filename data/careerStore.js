// @ts-check
// Sauvegarde des joueurs dans la carrière. Les joueurs évoluent (âge, OVR, retraites),
// donc l'état vivant est stocké dans career, pas relu depuis teams.json.
import { state } from "../core/state.js";
import { teamRating } from "../sim/lineup.js";

/**
 * @typedef {{ id: string, name: string, key: string, season: number, logo?: string }} NewOrgEntry
 *   nouvelle structure (sim/clubEvents.js, rollNewOrgs), enregistrée dans career.newOrgs sous l'id de l'équipe
 *   dont elle a repris le roster : id, nom et logo (fichier logos/<logo>.png) de la nouvelle équipe.
 */

const clone = (/** @type {any} */ x) => structuredClone(x);

/**
 * Équipe d'une nouvelle structure : même région et même roster que l'équipe reprise, mais son propre id, son nom
 * et son logo. L'équipe reprise garde son id, son nom et son palmarès (state.formerTeams).
 * @param {any} old
 * @param {NewOrgEntry} entry
 */
export const orgTeamFrom = (old, entry) => ({
  ...old,
  id: entry.id,
  name: entry.name,
  org: true,
  color: null,
  logo: entry.logo ?? entry.id,
  formerTeamId: old.id,
});

/** Copie l'état vivant (joueurs, rosters) dans la carrière avant sauvegarde. */
export function snapshotWorld(/** @type {any} */ career) {
  career.players = clone(state.players);
  career.rosters = Object.fromEntries(state.teams.map((t) => [t.id, [...t.playerIds]]));
  career.coaches = Object.fromEntries(state.teams.map((t) => [t.id, t.coachId ?? null]));
  career.prospects ??= [];
  career.retired ??= {};
  career.coachPool ??= [];
}

/**
 * Recharge l'état vivant depuis la carrière.
 * Une ancienne sauvegarde sans joueurs démarre depuis les données de base.
 */
export function restoreWorld(/** @type {any} */ career) {
  if (!career.players) return snapshotWorld(career);
  state.players = clone(career.players);
  // Équipes dont une nouvelle structure a repris le roster (vidées si les équipes viennent d'être rechargées de teams.json).
  if (!state.teams.some((t) => t.formerTeamId)) state.formerTeams = [];
  state.teams.forEach((base, i) => {
    // Nouvelle structure arrivée en cours de carrière : elle prend la place de l'équipe dont elle a repris le roster.
    const newOrg = career.newOrgs?.[base.id];
    const team = newOrg ? orgTeamFrom(base, newOrg) : base;
    if (newOrg) {
      if (!state.formerTeams.some((t) => t.id === base.id)) state.formerTeams.push({ ...base, playerIds: [], coachId: null });
      state.teams[i] = team;
    }
    team.playerIds = career.rosters[team.id] ?? team.playerIds;
    if (career.coaches && team.id in career.coaches) team.coachId = career.coaches[team.id];
    // Org en pause d'un an (événement financier) : l'équipe joue cette saison sans org.
    if (career.clubs?.[team.id]?.pausedSeason === career.season) team.org = false;
    team.rating = teamRating(team, state.players);
  });
}

/** Nom d'un joueur actif ou retraité. */
export const playerName = (/** @type {string} */ id) =>
  state.players[id]?.name ?? state.career?.retired?.[id]?.name ?? id;

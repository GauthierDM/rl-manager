// @ts-check
// Sauvegarde des joueurs dans la carrière. Les joueurs évoluent (âge, OVR, retraites),
// donc l'état vivant est stocké dans career, pas relu depuis teams.json.
import { state } from "../core/state.js";
import { teamRating } from "../sim/lineup.js";
import { ensureReactivity } from "./players.js";
import { ensureNationality } from "../sim/nationality.js";
import { dedupeCoaches } from "../sim/coaches.js";
import { archiveOldSeasons } from "./historyArchive.js";
import { backfillSeasonClubs } from "../sim/seasonClubs.js";
import { adaptEveryoneInPlace } from "../sim/adaptation.js";
import { reservePeople } from "../sim/pseudos.js";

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
  logo: entry.logo ?? entry.key,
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
  if (!career.players) {
    career.adaptationSince ??= career.season; // nouvelle carrière : chacun est adapté à sa région d'origine
    return snapshotWorld(career);
  }
  // Sauvegarde d'avant l'archivage (01/12/2026) : les anciennes saisons perdent le détail des matchs, jamais relu.
  archiveOldSeasons(career.history);
  state.players = clone(career.players);
  // Sauvegarde d'avant la réactivité (29/11/2026) : on l'ajoute sans changer les OVR.
  const everyone = [
    ...Object.values(state.players), ...(career.prospects ?? []), ...(career.coachPool ?? []),
    ...(career.academy?.players ?? []), ...(career.academy?.trialists?.players ?? []),
    // Académies IA et coachs d'académie (section 5 du cahier, 29/11/2026).
    ...Object.values(career.aiAcademies ?? {}).flatMap((a) => [...a.players, ...(a.coach ? [a.coach] : [])]),
    ...(career.academy?.coach ? [career.academy.coach] : []),
  ];
  ensureReactivity(everyone);
  // Sauvegarde d'avant les drapeaux (29/11/2026) : nationalité réelle ou plausible de la région, fixée une fois.
  ensureNationality(everyone);
  // Pseudos de la sauvegarde (joueurs, jeunes, retraités) : un nouveau régen ne les reprend pas.
  reservePeople([...Object.values(state.players), ...everyone], career.retired);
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
    if (career.clubs?.[team.id]?.pausedSeason === career.season) {
      team.org = false;
      if (career.clubs[team.id].withdrawal) team.withdrawn = true; // retrait d'un an : drapeau neutre, pas de logo
    }
    // Org retirée après le décès de son dirigeant (pausedSeason vide) : sans org jusqu'à son retour (sim/clubEvents.js).
    if (career.withdrawnOrgs?.[team.id]) {
      team.org = false;
      team.withdrawn = true;
    }
    // Équipe renommée en cours de carrière (org en retrait : « Lefty Esport », trio revendu à son retour).
    if (career.teamNames?.[team.id]) team.name = career.teamNames[team.id];
    team.rating = teamRating(team, state.players);
  });
  // Sauvegarde d'avant l'adaptation (01/12/2026) : chacun est adapté là où il joue au chargement.
  if (career.adaptationSince == null) {
    adaptEveryoneInPlace(state.teams, state.players);
    career.adaptationSince = career.season;
  }
  // Anciennes sauvegardes : un même coach pouvait être en poste dans deux équipes.
  const world = { players: state.players, teams: state.teams, coachPool: (career.coachPool ??= []), retired: (career.retired ??= {}) };
  if (dedupeCoaches(world, career.userTeamId)) {
    career.coachPool = world.coachPool;
    for (const team of state.teams) team.rating = teamRating(team, state.players);
  }
  // Sauvegarde d'avant le club par saison (01/12/2026) : club des saisons passées reconstitué au mieux.
  backfillSeasonClubs(career.history, (id) => lastKnownClub(id, career.retired));
}

/**
 * Club actuel d'un joueur (effectif, réserve ou prêt), sinon dernier club d'un retraité.
 * @param {string} id
 * @param {Record<string, any>} retired career.retired
 * @returns {string | null}
 */
function lastKnownClub(id, retired) {
  const inRoster = state.teams.find((t) => t.playerIds.includes(id))?.id;
  if (inRoster) return inRoster;
  const p = /** @type {any} */ (state.players[id]);
  if (p?.teamId) return p.teamId;
  const gone = retired?.[id];
  return gone?.teamId ?? state.teams.find((t) => t.name === gone?.teamName)?.id ?? state.formerTeams.find((t) => t.name === gone?.teamName)?.id ?? null;
}

/** Nom d'un joueur actif ou retraité. */
export const playerName = (/** @type {string} */ id) =>
  state.players[id]?.name ?? state.career?.retired?.[id]?.name ?? id;

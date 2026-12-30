// @ts-check
// Sauvegarde des joueurs dans la carrière. Les joueurs évoluent (âge, OVR, retraites),
// donc l'état vivant est stocké dans career, pas relu depuis teams.json.
import { convertNotebook } from "../../domain/academy/academyNotebook.js";
import { backfillExits } from "../../domain/academy/academyRecords.js";
import { orgTeamFrom } from "../../domain/economy/clubEvents.js";
import { state } from "../../app/state.js";
import { INJURY } from "../../domain/rules/playerRules.js";
import { formerIdentity, nameAfterOrg, provisionalNames } from "../../domain/clubs/formerIdentity.js";
import { teamRating } from "../../domain/clubs/lineup.js";
import { ensureReactivity, isOrg, ovrOf, salaryFor, startingTreasury } from "../../domain/players/players.js";
import { ensureNationality } from "../../domain/players/nationality.js";
import { fillTrainees } from "../../domain/academy/coachTraining.js";
import { coachPay, dedupeCoaches, isTrainee } from "../../domain/clubs/coaches.js";
import { archiveOldSeasons } from "./historyArchive.js";
import { backfillSeasonClubs, estimateClubParts } from "../../domain/clubs/seasonClubs.js";
import { adaptEveryoneInPlace } from "../../domain/players/adaptation.js";
import { reservePeople } from "../../domain/players/pseudos.js";
import { removeStarPlayers } from "../../domain/players/starNames.js";
import { applyUserOrgLogo } from "../../domain/clubs/userOrg.js";
import { applyMyTeamLogo } from "../../domain/clubs/myTeam.js";
import { applyLogos } from "../../domain/career/customDatabase.js";
import { useInventedNames } from "../../domain/competition/season/amateurs.js";
import { CUP_NAME, renameCup } from "../../domain/rules/cupName.js";
import { addPromotionStep, upgradeCalendar } from "../../domain/competition/season/seasonRunner.js";
import { restoreAdoptedAmateur } from "../../domain/clubs/amateurClub.js";
import { computeAppeal } from "../../domain/regions/attractiveness.js";
import { ensureMajorCities } from "../../domain/regions/majorCities.js";
import { ensureEwcVenues } from "../../domain/regions/ewcCities.js";
import { mixSeed, seededRng } from "../../shared/random.js";

/** @typedef {import("../../domain/economy/clubEvents.js").NewOrgEntry} NewOrgEntry */

/** Équipes de teams.json renommées le 28/12/2026 (rosters réels de décembre) : une carrière commencée avant garde leur ancien nom. */
const NAMES_BEFORE_DECEMBER = { arancini: "arancini", parmiticos: "parmiticos", "nokar-esports": "NOKAR Esports", "marine-region": "Marine Region" };

/** Rend leur ancien nom et leur ancien logo aux équipes renommées, dans une carrière commencée avant le 28/12/2026. */
function keepNamesBeforeDecember(/** @type {any} */ career) {
  if (career.decemberRosters) return;
  for (const [id, name] of Object.entries(NAMES_BEFORE_DECEMBER)) {
    const team = state.teams.find((t) => t.id === id);
    if (!team) continue;
    team.name = name;
    delete team.logo;
  }
}

/**
 * Équipes ajoutées à teams.json après le début de la carrière (29/12/2026 : PxR Team, Overlooked...) : elles n'y entrent pas,
 * leurs joueurs sont déjà ailleurs dans la partie, ou n'y existent pas. Une équipe dont une nouvelle org a pris la place reste.
 */
function dropTeamsAddedSince(/** @type {any} */ career) {
  state.teams = state.teams.filter((t) => t.id in career.rosters || career.newOrgs?.[t.id]);
}

/**
 * Équipes sans org devenues des orgs dans teams.json le 29/12/2026 : Team Vision (id « not »), ROUNDS, Team Abyssal et Midwest
 * Mafia. Dans une carrière commencée avant, leurs joueurs et leur coach n'ont pas de salaire : ils passent au barème et le club
 * reçoit sa caisse de départ. Si l'utilisateur dirige une de ces équipes, elle reste sans org : son passage pro continue
 * (career.keptWithoutOrg). Fait une seule fois par équipe (career.lateOrgs) : plus tard, des salaires à zéro sont ceux d'une org
 * en pause ou vendue.
 */
export const LATE_ORGS = ["not", "rounds", "team-abyssal", "midwest-mafia"];
const unpaid = (/** @type {any} */ career, /** @type {string[]} */ ids) => ids.length > 0 && ids.every((id) => !career.players[id]?.contract?.salary);
function keepUserWithoutOrg(/** @type {any} */ career) {
  /** @type {Set<string>} */
  const kept = new Set(career.keptWithoutOrg ?? []);
  if (career.visionWithoutOrg) kept.add("not"); // première écriture de cette marque, pour Team Vision seule
  delete career.visionWithoutOrg;
  const mine = career.userTeamId;
  if (LATE_ORGS.includes(mine) && !career.lateOrgs?.includes(mine) && unpaid(career, career.rosters[mine] ?? [])) kept.add(mine);
  // Équipe amateur qu'il a quittée : le jeu la garde sans org tant qu'il n'en dirige pas une autre (career.myTeam).
  const amateur = career.myTeam?.status === "ranked" ? career.myTeam.teamId : null;
  if (LATE_ORGS.includes(amateur) && !career.lateOrgs?.includes(amateur)) kept.add(amateur);
  if (!kept.size) return;
  career.keptWithoutOrg = [...kept];
  for (const team of state.teams) if (kept.has(team.id)) team.org = false;
}
function payLateOrgs(/** @type {any} */ career) {
  for (const team of state.teams) {
    if (!LATE_ORGS.includes(team.id) || career.lateOrgs?.includes(team.id) || !isOrg(team) || team.id === career.userTeamId || !unpaid(career, team.playerIds)) continue;
    for (const id of team.playerIds) {
      const p = state.players[id];
      if (p?.contract && !(/** @type {any} */ (p).loan)) p.contract.salary = salaryFor(ovrOf(p), p.region);
    }
    const coach = team.coachId ? state.players[team.coachId] : null;
    if (coach?.contract) coach.contract.salary ||= coachPay(coach);
    career.budgets ??= {};
    career.budgets[team.id] = Math.max(career.budgets[team.id] ?? 0, startingTreasury(team));
  }
  career.lateOrgs = [...LATE_ORGS];
}

/**
 * Équipes laissées par une org avant le 30/12/2026 : elles jouaient sous un nom provisoire (« Lefty Esport »). Elles reprennent
 * leur ancien nom (ou un nom pour rire si le leur en était un), et la Radosin Corp devient la Kaydop Corp (clubs/formerIdentity.js). Rend aussi leur ancien logo aux équipes
 * qu'une nouvelle org a quittées. Une org retirée présente depuis le début garde son nom provisoire ; un nom choisi par l'utilisateur reste.
 * @param {any} career
 * @param {Map<string, string>} realNames noms de teams.json, par id
 */
function dropProvisionalNames(career, realNames) {
  if (career.invented) return;
  const names = /** @type {Record<string, string>} */ (career.teamNames ??= {});
  const founded = [...(career.pastOrgs ?? []), career.userOrg].map((org) => org?.teamId);
  const provisional = provisionalNames([...Object.values(state.players), ...(career.prospects ?? []), ...(career.coachPool ?? []), ...Object.values(career.retired ?? {})]);
  const rename = (/** @type {any} */ team, /** @type {string} */ name) => {
    team.name = name;
    for (const id of [...team.playerIds, team.coachId]) if (id && state.players[id]) state.players[id].teamName = name;
  };
  const taken = (/** @type {string} */ id, /** @type {string} */ name) => state.teams.some((t) => t.id !== id && t.name === name);
  // Roster racheté par une org de retour (équipe encore en jeu, ou reprise depuis par une nouvelle org).
  for (const [id, old] of Object.entries(names)) {
    const real = realNames.get(id);
    if (!real || !provisional(old) || founded.includes(id) || career.clubs?.[id]?.withdrawal) continue;
    const team = state.teams.find((t) => t.id === id);
    const name = team && isOrg(team) ? real : nameAfterOrg(id, real, false); // devenue une org dans teams.json : son vrai nom
    if (taken(id, name)) continue;
    if (name === real) delete names[id];
    else names[id] = name;
    if (team) rename(team, name);
  }
  // Org retirée ou vendue.
  for (const team of /** @type {any[]} */ (state.teams)) {
    const former = team.withdrawn ? formerIdentity(team) : null;
    if (!former) continue;
    if (provisional(team.name) && !taken(team.id, former.name)) rename(team, (names[team.id] = former.name));
    if (!provisional(team.name)) team.formerLogo = former.logo;
  }
}

const clone = (/** @type {any} */ x) => structuredClone(x);

/**
 * Sauvegarde d'avant le 23/12/2026 : plus de décès ni de maladie longue dans le jeu, en place. Les annonces de décès
 * partent, une org retirée après celui de son dirigeant devient une org vendue, une maladie devient une absence comme une blessure.
 */
function dropMorbidRules(/** @type {any} */ career) {
  delete career.dramas;
  if (career.myTeam?.cause === "ceoDeath") career.myTeam.cause = "orgSold";
  for (const season of career.history ?? []) {
    if (!season.clubEvents) continue;
    season.clubEvents = season.clubEvents
      .filter((/** @type {any} */ e) => !e.kind.startsWith("death"))
      .map((/** @type {any} */ e) => (e.kind === "ceoDeath" ? { ...e, kind: "orgSold" } : e));
  }
  for (const p of Object.values(state.players)) {
    const { illness } = /** @type {any} */ (p);
    if (!illness) continue;
    const longest = Math.max(...INJURY.durations.map((d) => d.events));
    if (illness.eventsLeft > 0) /** @type {any} */ (p).injury ??= { eventsLeft: Math.min(longest, illness.eventsLeft), illness: true };
    delete /** @type {any} */ (p).illness;
  }
}

/** Sauvegarde d'avant le 28/12/2026 : carnets des jeunes regroupés par saison, et anciens départs repris au bilan. */
function upgradeAcademyMemory(/** @type {any} */ career) {
  const convert = (/** @type {any} */ p, /** @type {string | null} */ teamId) => convertNotebook(p, teamId, career.season);
  const { userTeamId, academy, academyPast } = career;
  for (const p of academy?.players ?? []) convert(p, userTeamId);
  for (const [teamId, a] of Object.entries(career.aiAcademies ?? {})) for (const p of a.players) convert(p, teamId);
  for (const p of [...Object.values(state.players), ...(career.prospects ?? [])]) convert(p, /** @type {any} */ (p).homeClubId ?? null);
  for (const a of [...(academy?.alumni ?? []), ...(academyPast?.alumni ?? [])]) {
    const kid = { id: a.id, age: a.age, potential: a.potential, academyLog: a.log };
    convert(kid, userTeamId);
    a.log = kid.academyLog;
  }
  backfillExits(career);
  // Avant les aspirants (28/12/2026) : les coachs déjà là gardent leur statut, de nouveaux aspirants arrivent.
  if (!(career.coachPool ?? []).some(isTrainee)) fillTrainees({ players: state.players, coachPool: (career.coachPool ??= []), retired: career.retired ?? {} });
}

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
  useInventedNames(Boolean(career.invented));
  if (!career.players) {
    career.starPlayersRemoved = true; // rien à corriger
    career.decemberRosters = true;
    career.lateOrgs = [...LATE_ORGS];
    career.cupName = CUP_NAME.full;
    career.adaptationSince ??= career.season; // nouvelle carrière : chacun est adapté à sa région d'origine
    return snapshotWorld(career);
  }
  // Sauvegarde d'avant les villes des Majors (27/12/2026) : les mêmes à chaque chargement, tant qu'elle n'est pas resauvegardée.
  ensureMajorCities(career, seededRng(mixSeed(career.season, Object.keys(career.players).length)));
  ensureEwcVenues(career); // et les Worlds
  // Sauvegarde d'avant l'archivage (01/12/2026) : les anciennes saisons perdent le détail des matchs, jamais relu.
  archiveOldSeasons(career.history);
  // Sauvegarde d'avant le 26/12/2026 : les joueurs aux pseudos réservés quittent la partie.
  removeStarPlayers(career);
  state.players = clone(career.players);
  dropMorbidRules(career);
  // Sauvegarde d'avant la réactivité (29/11/2026) : on l'ajoute sans changer les OVR.
  const everyone = [
    ...Object.values(state.players), ...(career.prospects ?? []), ...(career.coachPool ?? []),
    ...[career.academy, career.outpost].flatMap((a) => [...(a?.players ?? []), ...(a?.trialists?.players ?? []), ...(a?.coach ? [a.coach] : [])]),
    // Académies IA et coachs d'académie (section 5 du cahier, 29/11/2026).
    ...[...Object.values(career.aiAcademies ?? {}), ...Object.values(career.richOutposts ?? {})].flatMap((a) => [...(a.players ?? []), ...(a.coach ? [a.coach] : [])]),
  ];
  ensureReactivity(everyone);
  upgradeAcademyMemory(career);
  // Sauvegarde d'avant les drapeaux (29/11/2026) : nationalité réelle ou plausible de la région, fixée une fois.
  ensureNationality(everyone);
  // Pseudos de la sauvegarde (joueurs, jeunes, retraités) : un nouveau régen ne les reprend pas.
  reservePeople([...Object.values(state.players), ...everyone], career.retired);
  // Équipes dont une nouvelle structure a repris le roster (vidées si les équipes viennent d'être rechargées de teams.json).
  if (!state.teams.some((t) => t.formerTeamId)) state.formerTeams = [];
  // Équipe amateur des qualifs reprise par l'utilisateur : absente de teams.json (domain/clubs/amateurClub.js).
  restoreAdoptedAmateur(career);
  renameCup(career); // sauvegarde d'avant le nom « Utopia Cup » (28/12/2026)
  upgradeCalendar(career.currentRun);
  addPromotionStep(career.currentRun);
  dropTeamsAddedSince(career);
  keepNamesBeforeDecember(career);
  keepUserWithoutOrg(career);
  const realNames = new Map(state.teams.map((t) => [t.id, t.name]));
  state.teams.forEach((base, i) => {
    // Nouvelle structure arrivée en cours de carrière : elle prend la place de l'équipe dont elle a repris le roster.
    // Elle a pu se retirer à son tour et être reprise par une autre : on suit la chaîne jusqu'à la dernière.
    let team = base;
    for (let org = career.newOrgs?.[base.id]; org; org = career.newOrgs[team.id]) {
      const former = team;
      if (!state.formerTeams.some((t) => t.id === former.id)) state.formerTeams.push({ ...former, playerIds: [], coachId: null });
      team = orgTeamFrom(former, org);
    }
    state.teams[i] = team;
    team.playerIds = career.rosters[team.id] ?? team.playerIds;
    if (career.coaches && team.id in career.coaches) team.coachId = career.coaches[team.id];
    // Roster sans org professionnalisé par l'utilisateur (domain/clubs/userOrg.js) : c'est une org (sauf pause ou retrait ci-dessous).
    // Celles qu'il a fondées avant de changer de club aussi (career.pastOrgs).
    const founded = [...(career.pastOrgs ?? []), career.userOrg].find((/** @type {any} */ org) => org?.teamId === team.id);
    if (founded) {
      team.org = true;
      applyUserOrgLogo(team, founded);
    }
    // Équipe My Team (domain/clubs/myTeam.js) : son logo, et sans org tant qu'elle est en ranked.
    // Équipe redevenue amateur après le retrait de son org : drapeau neutre (retrait ci-dessous), pas de logo.
    if (career.myTeam?.teamId === team.id) {
      if (!career.myTeam.cause) applyMyTeamLogo(team);
      team.org = career.myTeam.status === "pro";
    }
    // Org en pause d'un an (événement financier) : l'équipe joue cette saison sans org.
    if (career.clubs?.[team.id]?.pausedSeason === career.season) {
      team.org = false;
      if (career.clubs[team.id].withdrawal) team.withdrawn = true; // retrait d'un an : drapeau neutre, pas de logo
    }
    // Org vendue et retirée de l'esport (pausedSeason vide) : sans org jusqu'à son retour (sim/clubEvents.js).
    if (career.withdrawnOrgs?.[team.id]) {
      team.org = false;
      team.withdrawn = true;
    }
    // Équipe renommée en cours de carrière (org en retrait : « Lefty Esport », trio revendu à son retour).
    if (career.teamNames?.[team.id]) team.name = career.teamNames[team.id];
    team.rating = teamRating(team, state.players);
  });
  payLateOrgs(career);
  dropProvisionalNames(career, realNames);
  // Sauvegarde d'avant l'attractivité des régions (27/12/2026).
  career.regionAppeal ??= computeAppeal(career.history ?? [], Object.fromEntries([...state.formerTeams, ...state.teams].map((t) => [t.id, t.region])));
  applyLogos(career); // logos choisis dans l'éditeur
  // Sauvegarde d'avant l'adaptation (01/12/2026) : chacun est adapté là où il joue au chargement.
  if (career.adaptationSince == null) {
    adaptEveryoneInPlace(state.teams, state.players);
    career.adaptationSince = career.season;
  }
  // Anciennes sauvegardes : un même coach pouvait être en poste dans deux équipes.
  const world = { players: state.players, teams: state.teams, coachPool: (career.coachPool ??= []), retired: (career.retired ??= {}) };
  if (dedupeCoaches(/** @type {any} */ (world), career.userTeamId)) {
    career.coachPool = world.coachPool;
    for (const team of state.teams) team.rating = teamRating(team, state.players);
  }
  // Sauvegarde d'avant le club par saison (01/12/2026) : club des saisons passées reconstitué au mieux.
  backfillSeasonClubs(career.history, (id) => lastKnownClub(id, career.retired));
  // Sauvegarde d'avant le 26/12/2026 : part de chaque club pour les joueurs transférés à la mi-saison.
  for (const h of career.history ?? []) estimateClubParts(h, h.players);
  estimateClubParts(career.currentRun?.run, career.currentRun?.seasonStats);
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

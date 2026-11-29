// @ts-check
// Événements financiers des clubs (docs/design.md, section 4), tirés à chaque intersaison, au plus un par org :
// sponsors, rachat d'un slot de ligue fermée ou gros transfert sur un autre jeu, bootcamp annulé,
// retards de salaires, banqueroute ou pause d'un an de la structure.
// Les effets sur le roster (reconstruction, banqueroute, pause) ne touchent jamais l'équipe de l'utilisateur.
import { CLUB_EVENTS, OTHER_GAMES, PRIVATE_LEAGUES, CONTENDER_REVENUE, DEFAULT_ORG_REVENUE, YOUTH_PROJECT_ROSTER, NEW_ORGS } from "../data/economy.js";
import { PRO_MIN_AGE } from "../data/playerRules.js";
import { ovrOf, structureRevenue, salaryFor, isOrg } from "../data/players.js";
import { clubOf, clubRevenue, existingClub } from "./clubs.js";
import { freeCoach } from "./coaches.js";
import { fillRoster } from "./offseason.js";
import { teamRating } from "./lineup.js";
import { orgTeamFrom } from "../data/careerStore.js";

/** @typedef {import("./offseason.js").World} World */
/** @typedef {import("./offseason.js").Team} Team */
/** @typedef {import("./clubs.js").RecruitingStyle} RecruitingStyle */
/**
 * @typedef {"sponsor" | "megaSponsor" | "leagueSlot" | "otherGameTransfer" | "bootcampCancelled" | "salaryDelays" | "bankruptcy" | "pause" | "comeback"
 *   | "newOrgYouth" | "newOrgOpportunist" | "newOrgGiant"} ClubEventKind newOrg* : arrivée d'une nouvelle structure (rollNewOrgs)
 * @typedef {import("../data/careerStore.js").NewOrgEntry} NewOrgEntry
 * @typedef {{ teamId: string, kind: ClubEventKind, params?: Record<string, string | number> }} ClubEvent
 *   texte affiché par ui/marketView.js (CLUB_EVENT_TEXT), traduit avec params
 */

/** Mentalité un cran en dessous (super team → contender → petit poucet). */
const DOWNGRADE = /** @type {Record<RecruitingStyle, RecruitingStyle>} */ ({
  superTeam: "contender", contender: "underdog", youthProject: "underdog", underdog: "underdog",
});

/** Facteur de revenus qui ramène une org au niveau d'un petit poucet de sa région. */
const underdogFactor = (/** @type {Team} */ team) =>
  Math.min(1, (DEFAULT_ORG_REVENUE[/** @type {keyof typeof DEFAULT_ORG_REVENUE} */ (team.region)] ?? 75) / Math.max(1, structureRevenue(team)));

/** Perte d'une part du budget (seulement s'il est positif). */
const loseShare = (/** @type {Record<string, number>} */ budgets, /** @type {string} */ id, /** @type {number} */ share) => {
  const loss = Math.round(Math.max(0, budgets[id] ?? 0) * share);
  budgets[id] -= loss;
  return loss;
};

/**
 * Banqueroute d'une org IA : elle garde son meilleur vétéran (qui baisse son salaire), libère tout le monde
 * (coach compris) et signe trois jeunes à fort potentiel.
 * @param {World} world
 * @param {Team} team
 * @param {() => string} nextId
 * @param {import("../core/random.js").Rng} rng
 */
function restartWithYouth(world, team, nextId, rng) {
  const { veteranAge, youngAge } = YOUTH_PROJECT_ROSTER;
  const roster = team.playerIds.map((id) => world.players[id]);
  const veteran = [...roster].sort((a, b) => Number(b.age >= veteranAge) - Number(a.age >= veteranAge) || ovrOf(b) - ovrOf(a))[0];
  for (const p of roster.filter((x) => x !== veteran)) {
    delete world.players[p.id];
    world.prospects.push({ ...p, teamId: null, teamName: "", contract: { teamId: null, salary: 0, seasonsLeft: 0 } });
  }
  team.playerIds = veteran ? [veteran.id] : [];
  if (veteran) veteran.contract = { ...veteran.contract, salary: Math.round(salaryFor(ovrOf(veteran), veteran.region) * CLUB_EVENTS.bankruptcy.veteranSalaryCut) };
  freeCoach(world, team);
  // Trois jeunes de la région, choisis sur le potentiel ; s'il en manque, fillRoster complète.
  const youngsters = world.prospects
    .filter((p) => p.region === team.region && p.age >= PRO_MIN_AGE && p.age <= youngAge)
    .sort((a, b) => b.potential - a.potential || ovrOf(b) - ovrOf(a))
    .slice(0, 3);
  for (const p of youngsters) {
    world.prospects = world.prospects.filter((x) => x !== p);
    p.teamId = team.id;
    p.teamName = team.name;
    p.contract = { teamId: team.id, salary: salaryFor(ovrOf(p), p.region), seasonsLeft: 3 };
    world.players[p.id] = p;
    team.playerIds.push(p.id);
  }
  fillRoster(world, team, nextId, rng);
}

/**
 * Pause d'un an : l'org se retire, l'équipe joue la saison suivante sans org (pas de salaires, cash prizes aux joueurs).
 * @param {World} world
 * @param {Team} team
 */
function pauseStructure(world, team) {
  team.org = false;
  for (const id of [...team.playerIds, team.coachId].filter(Boolean)) world.players[id ?? ""].contract.salary = 0;
}

/**
 * Fin de pause : l'org revient en petit poucet, avec un budget d'une saison de revenus, et paie de nouveau ses joueurs.
 * @param {World} world
 * @param {Team} team
 * @param {Record<string, number>} budgets
 */
function resumeStructure(world, team, budgets) {
  const club = clubOf(team);
  team.org = true;
  club.pausedSeason = null;
  club.style = "underdog";
  club.revenueFactor = underdogFactor(team);
  budgets[team.id] = clubRevenue(team);
  for (const id of team.playerIds) {
    const p = world.players[id];
    p.contract.salary = salaryFor(ovrOf(p), p.region);
  }
}

/**
 * Reprise des structures en pause dont la saison sans org vient de se jouer.
 * @param {World} world
 * @param {Record<string, number>} budgets
 * @param {number} season saison qui vient de se terminer
 * @returns {ClubEvent[]}
 */
export function resumePausedClubs(world, budgets, season) {
  /** @type {ClubEvent[]} */
  const events = [];
  for (const team of world.teams) {
    const club = existingClub(team);
    if (club?.pausedSeason == null || club.pausedSeason > season) continue;
    resumeStructure(world, team, budgets);
    events.push({ teamId: team.id, kind: "comeback" });
  }
  return events;
}

/**
 * Tire les événements financiers de fin de saison et applique leurs effets.
 * @param {World} world
 * @param {Record<string, number>} budgets
 * @param {{ season: number, userTeamId: string }} ctx season : saison qui vient de se terminer
 * @param {import("../core/random.js").Rng} [rng]
 * @returns {ClubEvent[]}
 */
export function rollClubEvents(world, budgets, { season, userTeamId }, rng = Math.random) {
  /** @type {ClubEvent[]} */
  const events = [];
  const next = season + 1;
  let seq = 0;
  const nextId = () => `club-${season}-${++seq}`;
  const E = CLUB_EVENTS;
  for (const team of world.teams.filter((t) => isOrg(t))) {
    const club = clubOf(team);
    const isUser = team.id === userTeamId;
    const games = /** @type {Record<string, string[]>} */ (OTHER_GAMES)[team.id] ?? [];
    const leagues = games.filter((g) => g in PRIVATE_LEAGUES);
    /** @param {ClubEventKind} kind @param {Record<string, string | number>} [params] */
    const log = (kind, params) => events.push({ teamId: team.id, kind, ...(params ? { params } : {}) });
    const r = rng();

    // Dans le rouge : retards de salaires, ou banqueroute (parfois une pause d'un an à la place).
    if ((budgets[team.id] ?? 0) < E.debtBelow) {
      if (r < E.bankruptcy.chance) {
        if (!isUser && rng() < E.bankruptcy.pauseShare) {
          club.pausedSeason = next;
          budgets[team.id] = 0;
          pauseStructure(world, team);
          log("pause");
          continue;
        }
        budgets[team.id] = 0;
        club.revenueFactor = underdogFactor(team);
        club.tempRevenue = null;
        club.styleRestore = null;
        club.style = "youthProject";
        if (!isUser) restartWithYouth(world, team, nextId, rng);
        log("bankruptcy", { user: Number(isUser) });
      } else if (r < E.bankruptcy.chance + E.salaryDelays.chance) {
        club.morale = { malus: E.salaryDelays.moraleMalus, season: next };
        log("salaryDelays");
      }
      continue;
    }

    // Sinon, au plus un événement, tiré dans l'ordre : très gros sponsor, sponsor, slot de ligue, transfert, bootcamp.
    let acc = 0;
    const hit = (/** @type {number} */ chance) => r < (acc += chance);
    if ((club.style === "underdog" || club.style === "youthProject") && hit(E.megaSponsor.chance)) {
      club.revenueFactor *= E.megaSponsor.revenueFactor;
      budgets[team.id] += E.megaSponsor.cash;
      club.style = "contender";
      if (!isUser) club.rebuild = "mega";
      log("megaSponsor", { user: Number(isUser) });
    } else if (hit(E.sponsor.chance)) {
      club.revenueFactor *= E.sponsor.revenueBoost;
      budgets[team.id] += E.sponsor.cash;
      if (club.style === "underdog" && clubRevenue(team, next) >= CONTENDER_REVENUE) club.style = "contender";
      if (!isUser) club.rebuild = "sponsor";
      log("sponsor", { pct: Math.round((E.sponsor.revenueBoost - 1) * 100) });
    } else if (leagues.length && hit(E.leagueSlot.chance)) {
      const game = leagues[Math.floor(rng() * leagues.length)];
      const loss = loseShare(budgets, team.id, E.leagueSlot.budgetLoss);
      club.tempRevenue = { factor: E.leagueSlot.revenueFactor, until: season + E.leagueSlot.seasons };
      if (club.style !== DOWNGRADE[club.style]) {
        club.styleRestore = { style: club.style, until: season + E.leagueSlot.seasons };
        club.style = DOWNGRADE[club.style];
      }
      const byRegion = /** @type {Record<string, Record<string, string>>} */ (PRIVATE_LEAGUES)[game];
      const league = byRegion[team.region] ?? byRegion.default;
      log("leagueSlot", { league, game, loss, seasons: E.leagueSlot.seasons });
    } else if (games.length && hit(E.otherGameTransfer.chance)) {
      const game = games[Math.floor(rng() * games.length)];
      const loss = loseShare(budgets, team.id, E.otherGameTransfer.budgetLoss);
      log("otherGameTransfer", { game, loss });
    } else if (hit(E.bootcampCancelled.chance)) {
      budgets[team.id] += E.bootcampCancelled.saving;
      club.morale = { malus: E.bootcampCancelled.moraleMalus, season: next };
      log("bootcampCancelled");
    }
  }
  for (const team of world.teams) team.rating = teamRating(team, world.players);
  return events;
}

// ---------- Nouvelles structures (cahier des charges, point 15) ----------

/** Valeur « jeunesse » d'un roster : moyenne de (OVR + potentiel) / 2 de ses jeunes, 0 sans jeune. */
const youthValue = (/** @type {World} */ world, /** @type {Team} */ team) => {
  const young = team.playerIds.map((id) => world.players[id]).filter((p) => p && p.role !== "coach" && p.age <= YOUTH_PROJECT_ROSTER.youngAge);
  return young.length ? young.reduce((s, p) => s + (ovrOf(p) + p.potential) / 2, 0) / young.length + young.length : 0;
};

/**
 * L'org reprend le roster (joueurs et coach) de l'équipe sans org : une nouvelle équipe, avec son id, son nom et son logo,
 * prend sa place dans la région ; l'ancienne équipe garde son id, son nom et son palmarès (formerTeams).
 * Les joueurs et le coach sont désormais payés.
 * @param {World} world
 * @param {Team} old
 * @param {Record<string, number>} budgets
 * @param {{ key: string, name: string, profile: string, revenue: number, cash: number, logo?: string }} org
 * @param {NewOrgEntry} entry
 * @param {Team[]} formerTeams
 */
function takeOver(world, old, budgets, org, entry, formerTeams) {
  const team = orgTeamFrom(old, entry);
  world.teams.splice(world.teams.indexOf(old), 1, team);
  formerTeams.push({ ...old, playerIds: [], coachId: null });
  const club = clubOf(team);
  club.revenueFactor = org.revenue / Math.max(1, structureRevenue(team));
  club.style = org.profile === "giant" ? "superTeam" : org.profile === "youth" ? "youthProject" : org.revenue >= CONTENDER_REVENUE ? "contender" : "underdog";
  // Grosse org : reconstruction au prochain mercato ; opportuniste : un renfort.
  club.rebuild = org.profile === "giant" ? "mega" : org.profile === "opportunist" ? "sponsor" : null;
  budgets[team.id] = org.cash;
  for (const id of [...team.playerIds, team.coachId].filter(Boolean)) {
    const p = world.players[id ?? ""];
    if (!p) continue;
    p.teamId = team.id;
    p.teamName = team.name;
    p.contract = { ...p.contract, teamId: team.id };
    if (p.role !== "coach") p.contract = { ...p.contract, salary: salaryFor(ovrOf(p), p.region), seasonsLeft: Math.max(p.contract.seasonsLeft, 2) };
  }
  team.rating = teamRating(team, world.players);
  return team;
}

/**
 * Arrivée éventuelle d'une nouvelle structure à l'intersaison (au plus une). Elle reprend le roster d'une équipe
 * sans org (ni celle de l'utilisateur, ni une org en pause) ; l'arrivée est enregistrée dans arrived (career.newOrgs,
 * par id de l'ancienne équipe) et l'ancienne équipe rejoint formerTeams (state.formerTeams).
 * @param {World} world
 * @param {Record<string, number>} budgets
 * @param {{ season: number, userTeamId: string, arrived: Record<string, NewOrgEntry>, formerTeams: Team[] }} ctx season : saison qui vient de se terminer
 * @param {import("../core/random.js").Rng} [rng]
 * @returns {ClubEvent[]}
 */
export function rollNewOrgs(world, budgets, { season, userTeamId, arrived, formerTeams }, rng = Math.random) {
  if (season < NEW_ORGS.fromSeason || rng() >= NEW_ORGS.chance) return [];
  const done = new Set(Object.values(arrived).map((a) => a.key));
  const free = world.teams.filter((t) => !isOrg(t) && t.id !== userTeamId && existingClub(t)?.pausedSeason == null);
  // Pour chaque org pas encore arrivée : l'équipe dont elle reprendrait le roster.
  const options = [];
  for (const org of NEW_ORGS.orgs.filter((o) => !done.has(o.key))) {
    const regions = org.regions.filter((r) => !world.teams.some((t) => t.region === r && isOrg(t) && t.name === org.name));
    const pool = free.filter((t) => regions.includes(t.region));
    const score = (/** @type {Team} */ t) => (org.profile === "youth" ? youthValue(world, t) : teamRating(t, world.players));
    const team = pool.sort((a, b) => score(b) - score(a))[0];
    if (team && (org.profile !== "youth" || score(team) > 0)) options.push({ org, team });
  }
  if (!options.length) return [];
  const { org, team: old } = options[Math.floor(rng() * options.length)];
  /** @type {NewOrgEntry} */
  const entry = { id: `${org.key}-${old.region.toLowerCase()}`, name: org.name, key: org.key, season: season + 1, ...(org.logo ? { logo: org.logo } : {}) };
  arrived[old.id] = entry;
  const team = takeOver(world, old, budgets, org, entry, formerTeams);
  const kind = /** @type {ClubEventKind} */ (`newOrg${org.profile[0].toUpperCase()}${org.profile.slice(1)}`);
  return [{ teamId: team.id, kind, params: { name: org.name, roster: old.name, region: team.region, cash: org.cash } }];
}

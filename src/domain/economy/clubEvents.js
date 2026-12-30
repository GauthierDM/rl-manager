// @ts-check
// Événements financiers des clubs (docs/design.md, section 4), tirés à chaque intersaison, au plus un par org :
// sponsors, rachat d'un slot de ligue fermée ou gros transfert sur un autre jeu, bootcamp annulé,
// retards de salaires, banqueroute ou pause d'un an de la structure, vente de l'org (elle se retire de l'esport).
// Les effets sur le roster (reconstruction, banqueroute, pause) ne touchent jamais l'équipe de l'utilisateur
// (mêmes chances que les orgs IA, mais seulement les effets d'argent et de moral).
// Un club dans le rouge (budget < 0, sim/debt.js) ne tire plus que les bonnes nouvelles (GOOD_NEWS) ; seule une org IA
// très endettée peut encore faire banqueroute. « salaryDelays » n'est plus tiré (gardé pour les anciennes sauvegardes).
import { waitsForWave } from "../players/regens.js";
import { CLUB_EVENTS, OTHER_GAMES, PRIVATE_LEAGUES, CONTENDER_REVENUE, DEFAULT_ORG_REVENUE, YOUTH_PROJECT_ROSTER, NEW_ORGS, WITHDRAWAL, NEW_ORG_TARGET } from "../rules/economy.js";
import { PRO_MIN_AGE } from "../rules/playerRules.js";
import { ovrOf, structureRevenue, salaryFor, isOrg } from "../players/players.js";
import { clubOf, clubRevenue, existingClub, renameTeam } from "../clubs/clubs.js";
import { formerIdentity, nameAfterOrg } from "../clubs/formerIdentity.js";
import { freeCoach, coachPay } from "../clubs/coaches.js";
import { coachingOf } from "../clubs/coachInfluence.js";
import { fillRoster } from "../market/offseason.js";
import { releaseSurplus } from "../market/transferWindow.js";
import { teamRating, lineupIds } from "../clubs/lineup.js";
import { isInDebt } from "./debt.js";

/** @typedef {import("../market/offseason.js").World} World */
/** @typedef {import("../market/offseason.js").Team} Team */
/** @typedef {import("../clubs/clubs.js").RecruitingStyle} RecruitingStyle */
/**
 * @typedef {"sponsor" | "megaSponsor" | "investor" | "leagueSlot" | "otherGameTransfer" | "bootcampCancelled" | "salaryDelays" | "bankruptcy" | "pause" | "withdrawal" | "comeback" | "comebackRoster"
 *   | "newOrgYouth" | "newOrgOpportunist" | "newOrgGiant" | "orgSold" | "ceoReturn" | "worldsPlace" | "regionBoost" | "academyFunding" | "academyClosed" | "academyReopened" | "richOutpost" | "majorCities" | "worldsCity" | "ewcCity" | "cupSponsor" | "farewell" | "goldenStart" | "goldenEnd" | `golden_${keyof typeof import("../rules/regionRules.js").SPARKS.points}`} ClubEventKind
 *   newOrg* : arrivée d'une nouvelle structure (rollNewOrgs) ; orgSold : org vendue qui quitte l'esport ; ceoReturn : son retour ;
 *   worldsPlace : place aux Worlds prise par la région championne (règle retirée le 28/12/2026, encore lue dans les sauvegardes d'avant) ; regionBoost : élan de la région (regionBoost.js) ;
 *   academyFunding : l'utilisateur champion du monde peut payer une académie (academy/fundedAcademies.js)
 * @typedef {{ season: number, name: string, user: boolean }} WithdrawnOrg org vendue et retirée de l'esport
 *   (career.withdrawnOrgs, par id d'équipe) : name, nom de l'équipe à ce moment-là
 * @typedef {{ teamId: string, kind: ClubEventKind, params?: Record<string, string | number> }} ClubEvent
 *   texte affiché par ui/marketView.js (CLUB_EVENT_TEXT), traduit avec params
 */

/**
 * @typedef {{ id: string, name: string, key: string, season: number, logo?: string }} NewOrgEntry
 *   nouvelle structure (sim/clubEvents.js, rollNewOrgs), enregistrée dans career.newOrgs sous l'id de l'équipe
 *   dont elle a repris le roster : id, nom et logo (fichier logos/<logo>.png) de la nouvelle équipe.
 */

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
  withdrawn: undefined, // équipe d'une org vendue : son drapeau neutre et son absence de logo ne passent pas à la nouvelle
});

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
 * @param {import("../../shared/random.js").Rng} rng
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
    .filter((p) => p.region === team.region && p.age >= PRO_MIN_AGE && p.age <= youngAge && !waitsForWave(p))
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
 * Nom d'une équipe sans org généré par ses joueurs : pseudo de son meilleur titulaire + WITHDRAWAL.suffix
 * (ex. « Lefty Esport »), sans doublon avec une autre équipe.
 * @param {World} world
 * @param {Team} team
 */
export function orglessName(world, team) {
  const leaders = lineupIds(team, world.players).map((id) => world.players[id]).filter((p) => p && p.role !== "coach");
  for (const p of leaders) {
    const name = `${p.name} ${WITHDRAWAL.suffix}`;
    if (!world.teams.some((t) => t !== team && t.name === name)) return name;
  }
  return `${leaders[0]?.name ?? team.region} ${WITHDRAWAL.suffix} ${team.region}`;
}

/**
 * Pause d'un an : l'org se retire, l'équipe joue la saison suivante sans org (pas de salaires, cash prizes aux joueurs),
 * sous un nom généré par ses joueurs et avec un drapeau neutre (team.withdrawn). Le nom de l'org est gardé dans club.withdrawal.
 * Org arrivée en cours de carrière : l'équipe reprend le nom et le logo qu'elle avait avant elle (formerIdentity.js).
 * Sans org, une équipe IA ne peut plus payer de réserve : les joueurs en trop (hors titulaires) deviennent libres.
 * @param {World} world
 * @param {Team} team
 * @param {boolean} [isUser] équipe de l'utilisateur : il garde tout son effectif
 */
function pauseStructure(world, team, isUser = false) {
  const club = clubOf(team);
  club.withdrawal = { name: team.name, region: team.region };
  team.org = false;
  /** @type {any} */ (team).withdrawn = true;
  if (!isUser) releaseSurplus(world, team);
  for (const id of [...team.playerIds, team.coachId].filter(Boolean)) world.players[id ?? ""].contract.salary = 0;
  const former = formerIdentity(team), free = former && !world.teams.some((t) => t !== team && t.name === former.name);
  /** @type {any} */ (team).formerLogo = free ? former.logo : undefined;
  renameTeam(team, free ? former.name : orglessName(world, team), world.players);
}

/**
 * Retour de l'org : elle rachète son trio s'il est encore dans le top WITHDRAWAL.keepTrioRank de sa région, sinon le
 * meilleur roster sans org de la région (les deux rosters s'échangent ; l'autre équipe garde son nom ou en prend un pour rire, voir nameAfterOrg).
 * @param {World} world
 * @param {Team} team
 * @param {string | null} userTeamId
 * @returns {string | null} nom du roster racheté quand ce n'est pas son ancien trio
 */
function buyBackRoster(world, team, userTeamId) {
  const region = world.teams.filter((t) => t.region === team.region).sort((a, b) => teamRating(b, world.players) - teamRating(a, world.players));
  if (region.indexOf(team) < WITHDRAWAL.keepTrioRank) return null;
  const other = region.find((t) => t !== team && !isOrg(t) && t.id !== userTeamId && existingClub(t)?.pausedSeason == null);
  if (!other || teamRating(other, world.players) <= teamRating(team, world.players)) return null;
  const bought = other.name;
  [team.playerIds, other.playerIds] = [other.playerIds, team.playerIds];
  [team.coachId, other.coachId] = [other.coachId ?? null, team.coachId ?? null];
  for (const t of [team, other]) {
    for (const id of [...t.playerIds, t.coachId].filter(Boolean)) {
      const p = world.players[id ?? ""];
      if (!p) continue;
      p.teamId = t.id;
      p.contract = { ...p.contract, teamId: t.id };
    }
  }
  // Son ancien trio joue pour l'autre équipe, qui garde son nom. Un nom tiré d'un joueur parti suit les nouveaux.
  const lent = /** @type {any} */ (other).withdrawn && !/** @type {any} */ (other).formerLogo;
  const name = lent ? orglessName(world, other) : nameAfterOrg(other.id, bought);
  if (name !== bought) renameTeam(other, name, world.players);
  else for (const id of [...other.playerIds, other.coachId].filter(Boolean)) if (world.players[id ?? ""]) world.players[id ?? ""].teamName = name;
  other.rating = teamRating(other, world.players);
  return bought;
}

/** L'équipe redevient une org : son coach, sans salaire tant qu'elle n'en avait pas, est de nouveau payé. */
function payCoachAgain(/** @type {World} */ world, /** @type {Team} */ team) {
  const coach = team.coachId ? world.players[team.coachId] : null;
  if (!coach) return;
  coach.contract.salary = coachPay(coach);
  coach.contract.seasonsLeft = Math.max(coach.contract.seasonsLeft, 1);
}

/**
 * Fin de pause : l'org revient en petit poucet, avec un budget d'une saison de revenus, reprend son nom, rachète un roster
 * (buyBackRoster) et paie de nouveau ses joueurs.
 * @param {World} world
 * @param {Team} team
 * @param {Record<string, number>} budgets
 * @param {string | null} [userTeamId]
 * @returns {string | null} roster racheté (autre que son ancien trio), ou null
 */
function resumeStructure(world, team, budgets, userTeamId = null) {
  const club = clubOf(team);
  team.org = true;
  delete /** @type {any} */ (team).withdrawn;
  club.pausedSeason = null;
  club.style = "underdog";
  club.revenueFactor = underdogFactor(team);
  budgets[team.id] = clubRevenue(team);
  const bought = club.withdrawal ? buyBackRoster(world, team, userTeamId) : null;
  if (club.withdrawal) renameTeam(team, null, world.players, club.withdrawal.name);
  club.withdrawal = null;
  for (const id of team.playerIds) {
    const p = world.players[id];
    p.contract.salary = salaryFor(ovrOf(p), p.region);
    p.contract.seasonsLeft = Math.max(p.contract.seasonsLeft, 1);
  }
  payCoachAgain(world, team);
  team.rating = teamRating(team, world.players);
  return bought;
}

/**
 * Org vendue : la nouvelle direction la retire de l'esport. L'équipe joue sans org (pas de salaires),
 * le budget tombe à 0 (une dette reste) et les effets en cours (sponsor, reconstruction, moral) s'arrêtent.
 * @param {World} world
 * @param {Team} team
 * @param {Record<string, number>} budgets
 * @param {boolean} isUser
 */
function withdrawOrg(world, team, budgets, isUser) {
  const club = clubOf(team);
  Object.assign(club, { pausedSeason: null, rebuild: null, tempRevenue: null, styleRestore: null, morale: null });
  budgets[team.id] = Math.min(0, budgets[team.id] ?? 0);
  pauseStructure(world, team, isUser);
}

/**
 * Retour des orgs vendues et retirées : l'équipe sans org qui gagne un Major ou les Worlds
 * convainc l'org de revenir (en petit poucet ; l'utilisateur redevient CEO). Une équipe reprise entre-temps
 * par une nouvelle structure (rollNewOrgs) sort de la liste.
 * @param {World} world
 * @param {Record<string, number>} budgets
 * @param {{ result: { splits?: { major?: { ranking?: string[] } }[], worlds?: { ranking?: string[] } }, withdrawn: Record<string, WithdrawnOrg>, userTeamId: string }} ctx
 * @returns {ClubEvent[]}
 */
export function returnWithdrawnOrgs(world, budgets, { result, withdrawn, userTeamId }) {
  /** @type {ClubEvent[]} */
  const events = [];
  const winners = new Set([...(result.splits ?? []).map((s) => s.major?.ranking?.[0]), result.worlds?.ranking?.[0]].filter(Boolean));
  for (const [id, entry] of Object.entries(withdrawn)) {
    const team = world.teams.find((t) => t.id === id);
    if (!team || isOrg(team)) {
      delete withdrawn[id];
      continue;
    }
    if (!winners.has(id)) continue;
    resumeStructure(world, team, budgets);
    delete withdrawn[id];
    events.push({ teamId: id, kind: "ceoReturn", params: { user: Number(id === userTeamId), name: entry.name } });
  }
  return events;
}

/**
 * Reprise des structures en pause dont la saison sans org vient de se jouer.
 * @param {World} world
 * @param {Record<string, number>} budgets
 * @param {number} season saison qui vient de se terminer
 * @param {string | null} [userTeamId] son équipe ne peut pas être rachetée
 * @returns {ClubEvent[]}
 */
export function resumePausedClubs(world, budgets, season, userTeamId = null) {
  /** @type {ClubEvent[]} */
  const events = [];
  for (const team of world.teams) {
    const club = existingClub(team);
    if (club?.pausedSeason == null || club.pausedSeason > season) continue;
    const bought = resumeStructure(world, team, budgets, userTeamId);
    events.push(bought ? { teamId: team.id, kind: "comebackRoster", params: { roster: bought } } : { teamId: team.id, kind: "comeback" });
  }
  return events;
}

/** Événements financiers sans malus : les seuls qu'un club dans le rouge peut encore tirer. */
export const GOOD_NEWS = new Set(/** @type {ClubEventKind[]} */ (["sponsor", "megaSponsor", "investor"]));

/**
 * Événement d'une org (IA ou club de l'utilisateur, mêmes chances) : le tirage r tombe dans la chance de l'un d'eux (cumulées dans l'ordre), sinon rien.
 * @param {{ kind: ClubEventKind, chance: number }[]} options
 * @param {number} r
 * @returns {ClubEventKind | null}
 */
function pickEvent(options, r) {
  let acc = 0;
  return options.find((o) => r < (acc += o.chance))?.kind ?? null;
}

/**
 * Vente de l'org (rare, même chance pour toutes les orgs, celle de l'utilisateur comprise), tiré après les événements
 * financiers : la nouvelle direction retire l'org de l'esport (withdrawOrg) et l'équipe est notée dans withdrawn.
 * @param {World} world
 * @param {Record<string, number>} budgets
 * @param {{ season: number, userTeamId: string, withdrawn: Record<string, WithdrawnOrg> }} ctx season : saison qui vient de se terminer
 * @param {import("../../shared/random.js").Rng} [rng]
 * @returns {ClubEvent[]}
 */
export function rollOrgSales(world, budgets, { season, userTeamId, withdrawn }, rng = Math.random) {
  /** @type {ClubEvent[]} */
  const events = [];
  const { chance } = CLUB_EVENTS.orgSold;
  for (const team of world.teams.filter((t) => isOrg(t))) {
    if (rng() >= chance) continue;
    const isUser = team.id === userTeamId;
    const org = team.name;
    withdrawn[team.id] = { season: season + 1, name: org, user: isUser };
    withdrawOrg(world, team, budgets, isUser);
    // org : nom de l'org qui se retire (celui que le joueur connaît) ; orgless : nom sous lequel l'équipe joue désormais.
    events.push({ teamId: team.id, kind: "orgSold", params: { user: Number(isUser), org, orgless: team.name } });
  }
  return events;
}

/**
 * Tire les événements financiers de fin de saison et applique leurs effets.
 * @param {World} world
 * @param {Record<string, number>} budgets
 * @param {{ season: number, userTeamId: string }} ctx season : saison qui vient de se terminer
 * @param {import("../../shared/random.js").Rng} [rng]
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
    let r = rng();
    const inDebt = isInDebt(budgets, team.id);

    // Org IA très endettée : banqueroute (parfois une pause d'un an à la place), qui remet sa dette à zéro.
    // Jamais le club de l'utilisateur : en dette, il ne subit plus aucun malus (Gauthier, 02/12/2026).
    if (!isUser && (budgets[team.id] ?? 0) < E.debtBelow) {
      if (r < E.bankruptcy.chance) {
        budgets[team.id] = 0;
        if (rng() < E.bankruptcy.pauseShare) {
          club.pausedSeason = next;
          pauseStructure(world, team);
          log("pause", { org: club.withdrawal?.name ?? team.name, orgless: team.name });
          continue;
        }
        club.revenueFactor = underdogFactor(team);
        club.tempRevenue = null;
        club.styleRestore = null;
        club.style = "youthProject";
        restartWithYouth(world, team, nextId, rng);
        log("bankruptcy", { user: 0 });
        continue;
      }
      // Pas de banqueroute : le tirage, ramené sur [0, 1[, sert aux bonnes nouvelles ci-dessous.
      r = (r - E.bankruptcy.chance) / (1 - E.bankruptcy.chance);
    }

    // Retrait d'un an au hasard (cahier des charges, section 4) : jamais l'org de l'utilisateur, ni une org dans le rouge.
    if (!isUser && !inDebt && rng() < WITHDRAWAL.chance) {
      club.pausedSeason = next;
      pauseStructure(world, team);
      log("withdrawal", { org: club.withdrawal?.name ?? team.name, orgless: team.name });
      continue;
    }

    // Sinon, au plus un événement, tiré dans l'ordre : très gros sponsor, sponsor, investisseur, slot de ligue, transfert, bootcamp.
    // Club dans le rouge (IA ou utilisateur) : seulement les bonnes nouvelles, sinon il ne s'en sort jamais.
    /** @type {{ kind: ClubEventKind, chance: number }[]} */
    const options = [
      ...(club.style === "underdog" || club.style === "youthProject" ? [{ kind: /** @type {ClubEventKind} */ ("megaSponsor"), chance: E.megaSponsor.chance }] : []),
      { kind: /** @type {ClubEventKind} */ ("sponsor"), chance: E.sponsor.chance },
      { kind: /** @type {ClubEventKind} */ ("investor"), chance: E.investor.chance },
      ...(leagues.length ? [{ kind: /** @type {ClubEventKind} */ ("leagueSlot"), chance: E.leagueSlot.chance }] : []),
      ...(games.length ? [{ kind: /** @type {ClubEventKind} */ ("otherGameTransfer"), chance: E.otherGameTransfer.chance }] : []),
      { kind: /** @type {ClubEventKind} */ ("bootcampCancelled"), chance: E.bootcampCancelled.chance },
    ].filter((o) => !inDebt || GOOD_NEWS.has(o.kind));
    const kind = pickEvent(options, r);
    if (kind === "megaSponsor") {
      club.revenueFactor *= E.megaSponsor.revenueFactor;
      budgets[team.id] += E.megaSponsor.cash;
      club.style = "contender";
      if (!isUser) club.rebuild = "mega";
      log("megaSponsor", { user: Number(isUser) });
    } else if (kind === "sponsor") {
      club.revenueFactor *= E.sponsor.revenueBoost;
      budgets[team.id] += E.sponsor.cash;
      if (club.style === "underdog" && clubRevenue(team, next) >= CONTENDER_REVENUE) club.style = "contender";
      if (!isUser) club.rebuild = "sponsor";
      log("sponsor", { pct: Math.round((E.sponsor.revenueBoost - 1) * 100) });
    } else if (kind === "investor") {
      budgets[team.id] += E.investor.cash;
      log("investor", { cash: E.investor.cash });
    } else if (kind === "leagueSlot") {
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
    } else if (kind === "otherGameTransfer") {
      const game = games[Math.floor(rng() * games.length)];
      const loss = loseShare(budgets, team.id, E.otherGameTransfer.budgetLoss);
      log("otherGameTransfer", { game, loss });
    } else if (kind === "bootcampCancelled") {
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
  // Nouvelle org riche : sa première recrue vient du top 3 de la région (sim/aiMarket.js).
  club.targetTop3 = org.revenue >= NEW_ORG_TARGET.minRevenue;
  budgets[team.id] = org.cash;
  for (const id of [...team.playerIds, team.coachId].filter(Boolean)) {
    const p = world.players[id ?? ""];
    if (!p) continue;
    p.teamId = team.id;
    p.teamName = team.name;
    p.contract = { ...p.contract, teamId: team.id };
    if (p.role !== "coach") p.contract = { ...p.contract, salary: salaryFor(ovrOf(p), p.region), seasonsLeft: Math.max(p.contract.seasonsLeft, 2) };
  }
  payCoachAgain(world, team);
  team.rating = teamRating(team, world.players);
  return team;
}

/** Vrai si l'équipe porte le nom de l'org (à la casse près, éventuellement suivi d'un suffixe après une espace). */
const sameOrg = (/** @type {string} */ teamName, /** @type {string} */ orgName) => {
  const a = teamName.toLowerCase();
  const b = orgName.toLowerCase();
  return a === b || a.startsWith(`${b} `);
};

/**
 * Arrivée éventuelle d'une nouvelle structure à l'intersaison (au plus une). Elle reprend le roster d'une équipe
 * sans org (ni celle de l'utilisateur, ni une org en pause) ; l'arrivée est enregistrée dans arrived (career.newOrgs,
 * par id de l'ancienne équipe) et l'ancienne équipe rejoint formerTeams (state.formerTeams).
 * @param {World} world
 * @param {Record<string, number>} budgets
 * @param {{ season: number, userTeamId: string, arrived: Record<string, NewOrgEntry>, formerTeams: Team[] }} ctx season : saison qui vient de se terminer
 * @param {import("../../shared/random.js").Rng} [rng]
 * @returns {ClubEvent[]}
 */
export function rollNewOrgs(world, budgets, { season, userTeamId, arrived, formerTeams }, rng = Math.random) {
  if (season < NEW_ORGS.fromSeason || rng() >= NEW_ORGS.chance) return [];
  const done = new Set(Object.values(arrived).map((a) => a.key));
  const free = world.teams.filter((t) => !isOrg(t) && t.id !== userTeamId && existingClub(t)?.pausedSeason == null);
  // Pour chaque org pas encore arrivée : dans chaque région, l'équipe dont elle reprendrait le roster.
  const options = [];
  for (const org of NEW_ORGS.orgs.filter((o) => !done.has(o.key))) {
    // Une org déjà dans le jeu, quelle que soit la région (même nom, ou nom suivi d'un suffixe : « Gen.G Mobil1 Racing »), n'arrive pas.
    if (world.teams.some((t) => sameOrg(t.name, org.name))) continue;
    const score = (/** @type {Team} */ t) => (org.profile === "youth" ? youthValue(world, t) : teamRating(t, world.players));
    /** @type {Record<string, Team>} */
    const byRegion = {};
    for (const t of free) if (!byRegion[t.region] || score(t) > score(byRegion[t.region])) byRegion[t.region] = t;
    const teams = Object.values(byRegion).filter((t) => org.profile !== "youth" || score(t) > 0);
    if (teams.length) options.push({ org, teams });
  }
  if (!options.length) return [];
  const { org, teams } = options[Math.floor(rng() * options.length)];
  // N'importe quelle région, avec un peu plus de chances pour la région d'origine de l'org (homeWeight contre 1).
  const weight = (/** @type {Team} */ t) => (org.regions.includes(t.region) ? NEW_ORGS.homeWeight : 1);
  const ordered = [...teams].sort((a, b) => weight(b) - weight(a));
  let draw = rng() * ordered.reduce((s, t) => s + weight(t), 0);
  const old = ordered.find((t) => (draw -= weight(t)) < 0) ?? ordered[0];
  /** @type {NewOrgEntry} */
  const entry = { id: `${org.key}-${old.region.toLowerCase()}`, name: org.name, key: org.key, season: season + 1, logo: /** @type {{ logo?: string }} */ (org).logo ?? org.key }; // logo : logos/<key>.png, quelle que soit la région
  arrived[old.id] = entry;
  const team = takeOver(world, old, budgets, org, entry, formerTeams);
  const kind = /** @type {ClubEventKind} */ (`newOrg${org.profile[0].toUpperCase()}${org.profile.slice(1)}`);
  return [{ teamId: team.id, kind, params: { name: org.name, roster: old.name, region: team.region, cash: org.cash } }];
}

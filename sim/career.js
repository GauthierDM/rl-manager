import { state } from "../core/state.js";
import { simulateSeason } from "../rlcs.js";
import { isOrg } from "../data/players.js";
import { PRIZE_SHARES, ORG_PRIZE_SHARE, EVENT_PRIZES, OPEN_PRIZE_FACTOR, RESULTS_SPONSORING } from "../data/economy.js";
import { snapshotWorld } from "../data/careerStore.js";
import { IN_SEASON_GROWTH, MISSED_EVENT_NOTE } from "../data/playerRules.js";
import { rateTeam } from "./rating.js";
import { recordGame } from "./stats.js";
import { runOffseason } from "./offseason.js";
import { progressPlayer, seasonNote } from "./progression.js";
import { computeAwards, worldsStats } from "./awards.js";
import { coachingOf } from "./coach.js";
import { teamRating, lineupIds } from "./lineup.js";
import {
  openTransferWindow, acceptOffer, refuseOffer, signCandidate, marketIsBlocking,
  placeBid, acceptCounter, offerContract, pitchProject, releasePlayer, releaseCoach, setPosition, hireCoach,
  offerRenewal, letContractExpire,
} from "./transfers.js";
import { hireMissingCoaches, upgradeCoaches } from "./coaches.js";
import { runAiMarket } from "./aiMarket.js";
import { clubRevenue, initClubs, expireClubEffects } from "./clubs.js";
import { rollClubEvents, resumePausedClubs, rollNewOrgs } from "./clubEvents.js";
import { computeRegionReview, isReviewSeason } from "../season/regionReview.js";
import { REGION_REVIEW } from "../season/config.js";
import { resolveSlots, resolveWorldsQuota } from "../season/slots.js";
import { academyCost, academyOffseason, foundAcademy, signToAcademy, releaseFromAcademy, promoteFromAcademy } from "./academy.js";
import { detectFeats, expireBonuses, payBonus, declineBonus } from "./bonuses.js";
import { rosterTarget } from "./lineup.js";

// Coût annuel des salaires d'une équipe, coach compris (0 pour une équipe sans organisation).
export const salaryCost = (team) =>
  [...team.playerIds, ...(team.coachId ? [team.coachId] : [])].reduce((sum, id) => sum + (state.players[id]?.contract.salary ?? 0), 0);

// Lance une saison complète. Remet à zéro les stats de saison avant.
export function runSeason(season) {
  state.seasonStats = {};
  return simulateSeason(state.teams, { season, rate: rateTeam, onGame: recordGame, regionSlots: state.career?.regionSlots ?? null });
}

// Dernière saison jouée avec le format actuel (les anciennes sauvegardes sont ignorées).
export const lastSeason = () => state.career?.history?.filter((h) => h.splits).at(-1) ?? null;

// Vrai si la saison en cours doit être regardée avant d'en simuler une autre.
export const mustWatchFirst = () => Boolean(lastSeason()) && state.career?.seenSeason !== true;

// ---------- Fenêtres de transferts (sim/transfers.js) ----------

// Monde vivant vu par les modules de simulation.
const liveWorld = () => ({
  players: state.players,
  teams: state.teams,
  prospects: (state.career.prospects ??= []),
  retired: (state.career.retired ??= {}),
  coachPool: (state.career.coachPool ??= []),
});

// Reporte dans la carrière les listes que les modules de simulation ont pu remplacer.
const keepLists = (world) => {
  state.career.prospects = world.prospects;
  state.career.coachPool = world.coachPool;
};

// Ouvre une fenêtre pour l'équipe de l'utilisateur et la range dans career.market.
function openWindow(window, worldsField = []) {
  const world = liveWorld();
  // Les équipes IA font leur mercato entre elles d'abord (sur déclencheur) : l'utilisateur voit les rosters à jour.
  const aiTransfers = runAiMarket(world, state.career.budgets, {
    window,
    season: state.career.season,
    skipTeamIds: [state.career.userTeamId],
    ...recentResults(window),
  });
  state.career.market = openTransferWindow(world, {
    window,
    season: state.career.season,
    userTeamId: state.career.userTeamId,
    budgets: state.career.budgets,
    worldsField,
  });
  state.career.market.aiTransfers = aiTransfers;
  keepLists(world);
}

// Notes et événements joués depuis la fenêtre précédente : le Major 1 à la mi-saison ;
// le Major 2 et les Worlds après la saison (déjà rangée dans l'historique).
function recentResults(window) {
  const pick = (kind, e) => (e?.ranking?.length ? [{ kind, field: e.field, ranking: e.ranking }] : []);
  if (window === "midSeason") {
    const run = state.career.currentRun?.run;
    return { stats: state.seasonStats ?? {}, events: pick("major", run?.splits?.[0]?.major) };
  }
  if (window === "postWorlds") {
    const last = state.career.history?.at(-1);
    return { stats: last?.players ?? {}, events: [...pick("major", last?.splits?.[1]?.major), ...pick("worlds", last?.worlds)] };
  }
  return { stats: {}, events: [] };
}

// Fenêtre entre les splits : appelée par le déroulé de saison, entre le Major 1 et l'Open 4.
export const openMidSeasonWindow = () => openWindow("midSeason");

// Fenêtre pendant les Worlds : seulement si l'équipe de l'utilisateur n'est pas qualifiée.
// Appelée par le déroulé de saison une fois l'étape des Worlds jouée.
export function openWorldsWindow(field) {
  if (field.includes(state.career.userTeamId)) return;
  openWindow("worlds", field);
  snapshotWorld(state.career);
}

// Début de carrière : les équipes IA sans coach en recrutent un, puis la fenêtre de pré-saison s'ouvre
// (l'utilisateur peut déjà recruter avant le premier match).
export function startCareer() {
  initClubs(state.teams); // mentalités de recrutement calculées sur les rosters de départ
  const world = liveWorld();
  hireMissingCoaches(world, state.career.budgets, { season: state.career.season, skipTeamIds: [state.career.userTeamId] });
  keepLists(world);
  openWindow("preseason");
  snapshotWorld(state.career);
}

// Vrai si une fenêtre de transferts est ouverte : avant le premier match de la saison
// (pré-saison ou après les Worlds), ou pendant l'étape « window » entre les splits.
export function windowIsOpen() {
  const market = state.career?.market;
  if (!market) return false;
  const run = state.career.currentRun;
  if (market.window === "midSeason") return run?.view?.kind === "window";
  if (market.window === "worlds") return run?.view?.kind === "worlds";
  return !run?.view;
}

// Vrai tant que l'utilisateur doit répondre à une offre ou compléter son roster.
export const mustHandleMarket = () => marketIsBlocking(state.career);

// Actions de l'utilisateur sur la fenêtre en cours. Les rosters sont resauvegardés ensuite.
function onMarket(action) {
  const world = liveWorld();
  action(world, state.career.market);
  keepLists(world);
  snapshotWorld(state.career);
}
export const acceptTransfer = (offerId) => onMarket((w, m) => acceptOffer(w, m, offerId, state.career.budgets));
export const refuseTransfer = (offerId) => onMarket((_, m) => refuseOffer(m, offerId));
export const signRecruit = (candidateId) => onMarket((w, m) => signCandidate(w, m, candidateId));

// Offres de l'utilisateur aux autres équipes. Renvoient un message à afficher (erreur ou réponse), ou null.
const guarded = (action) => {
  if (!windowIsOpen()) return "The transfer window is closed.";
  let message = null;
  onMarket((w, m) => (message = action(w, m)?.error ?? null));
  return message;
};
const budgets = () => state.career.budgets;
export const bidForPlayer = (playerId, fee) =>
  guarded((w, m) => {
    const res = placeBid(w, m, playerId, fee, budgets());
    if ("error" in res) return res;
    const name = w.players[playerId]?.name ?? w.prospects.find((p) => p.id === playerId)?.name ?? w.coachPool.find((c) => c.id === playerId)?.name;
    if (res.status === "pitch") return { error: `${name} plays in a trio without an org: convince him to leave his teammates first.` };
    if (res.status === "agreed") return { error: `Deal agreed with the club. Now offer ${name} a contract.` };
    if (res.status === "countered") return { error: `The club wants ${res.asking}K.` };
    return { error: "The club refused and stops talking about this player." };
  });
// Joueur d'un trio sans org : une tentative par fenêtre pour le convaincre de quitter son projet.
export const pitchToPlayer = (bidId) =>
  guarded((w, m) => {
    const res = pitchProject(w, m, bidId);
    if ("error" in res) return res;
    return { error: res.status === "agreed" ? "He is convinced by your project. Now offer him a contract." : "He stays with his teammates. Try again next window." };
  });
export const acceptCounterOffer = (bidId) => guarded((w, m) => {
  const res = acceptCounter(w, m, bidId, budgets());
  return "error" in res ? res : { error: "Deal agreed with the club. Now offer a contract." };
});
// Contrat proposé au joueur ou au coach (durée, salaire, poste) après l'accord avec le club.
export const proposeContract = (bidId, terms) =>
  guarded((w, m) => {
    const res = offerContract(w, m, bidId, terms, budgets());
    if ("error" in res) return res;
    if (res.status === "signed") return { error: "Contract signed. Welcome to the team!" };
    if (res.status === "countered") return { error: `Not enough: asks for ${res.demand}K per season.` };
    if (res.status === "tooLow") return { error: "Far from what he expects. Raise your offer (or change the terms)." };
    return { error: "Offer too low: talks are over for this window." };
  });
export const releaseFromRoster = (playerId) => guarded((w, m) => releasePlayer(w, m, playerId, budgets()));
export const releaseTeamCoach = () => guarded((w, m) => releaseCoach(w, m, budgets()));
export const changePosition = (playerId, position) => guarded((w, m) => setPosition(w, m, playerId, position));
export const hireStaffCoach = (coachId) => guarded((w, m) => hireCoach(w, m, coachId, budgets()));
// Fin de contrat de ses propres joueurs : prolonger (durée, salaire, poste) ou laisser partir.
export const renewContract = (playerId, terms) =>
  guarded((w, m) => {
    const res = offerRenewal(w, m, playerId, terms);
    if ("error" in res) return res;
    if (res.status === "signed") return { error: "Contract extended." };
    if (res.status === "countered") return { error: `Not enough: asks for ${res.demand}K per season to stay.` };
    if (res.status === "tooLow") return { error: "Far from what he expects. Raise your offer (or change the terms)." };
    return { error: "He felt undervalued and left as a free agent." };
  });
export const letGo = (playerId) => guarded((w, m) => letContractExpire(w, m, playerId));

// ---------- Académie et primes de performance (sim/academy.js, sim/bonuses.js) ----------

// Une action qui renvoie { error } ; les rosters sont resauvegardés ensuite. Renvoie le message d'erreur, ou null.
const clubAction = (action) => {
  const res = action();
  snapshotWorld(state.career);
  return res?.error ?? null;
};
export const createAcademy = () => clubAction(foundAcademy);
// Recruter ou promouvoir change l'effectif : seulement pendant une fenêtre de transferts. Libérer un jeune, tout le temps.
export const signAcademyPlayer = (id) => (windowIsOpen() ? clubAction(() => signToAcademy(id)) : "The transfer window is closed.");
export const releaseAcademyPlayer = (id) => clubAction(() => releaseFromAcademy(id));
export function promoteAcademyPlayer(id) {
  if (!windowIsOpen()) return "The transfer window is closed.";
  return clubAction(() => {
    const res = promoteFromAcademy(id);
    // Roster complet : plus besoin des recrues proposées par la fenêtre (elles bloqueraient la saison).
    const team = state.teams.find((t) => t.id === state.career.userTeamId);
    if (!res.error && state.career.market && team.playerIds.length >= rosterTarget(team)) state.career.market.candidates = [];
    return res;
  });
}
export const payPerformanceBonus = (id) => clubAction(() => payBonus(id));
export const declinePerformanceBonus = (id) => clubAction(() => declineBonus(id));

// ---------- Palmarès : Worlds et Majors gagnés ----------

/** Titres gagnés par joueur (et coach) : career.titles[id] = { worlds, majors }. */
export const titlesOf = (id) => state.career?.titles?.[id] ?? { worlds: 0, majors: 0 };

// Crédite un titre à tout l'effectif du vainqueur (titulaires, remplaçant et coach).
function creditTitle(teamId, kind) {
  const team = state.teams.find((t) => t.id === teamId);
  if (!team) return;
  const titles = (state.career.titles ??= {});
  for (const id of [...team.playerIds, team.coachId].filter(Boolean)) {
    titles[id] ??= { worlds: 0, majors: 0 };
    titles[id][kind]++;
  }
}

// Majors joués et pas encore crédités (marqués titleCounted), au fil de la saison ou à la fin.
function creditMajors(splits) {
  for (const major of (splits ?? []).map((s) => s.major).filter((m) => m?.ranking?.length && !m.titleCounted)) {
    creditTitle(major.ranking[0], "majors");
    major.titleCounted = true;
    // Nom du vainqueur au moment du titre, pour le classement des orgs (data/honours.js).
    major.winnerName = state.teams.find((t) => t.id === major.ranking[0])?.name;
  }
}

/**
 * Effectif champion du monde, lu juste après les Worlds : nom de l'équipe au moment du titre,
 * titulaires (les 3 qui ont joué le plus de manches aux Worlds), remplaçants entrés en jeu,
 * remplaçants restés sur le banc, coach. Le coach peut figurer chez les titulaires ou les entrés s'il a joué.
 * Sans instantané d'avant-Worlds (ancienne sauvegarde), titulaires = composition du moment, personne d'entré.
 */
function squadAtWorlds(teamId) {
  const team = state.teams.find((t) => t.id === teamId);
  if (!team) return null;
  const before = state.career.currentRun?.preWorldsStats;
  const played = before ? worldsStats(state.seasonStats ?? {}, before) : null;
  const games = (id) => played?.[id]?.games ?? 0;
  const members = [...team.playerIds, ...(team.coachId ? [team.coachId] : [])];
  const starters = played
    ? members.filter((id) => games(id) > 0).sort((a, b) => games(b) - games(a)).slice(0, 3)
    : lineupIds(team, state.players);
  const subbedIn = members.filter((id) => !starters.includes(id) && games(id) > 0);
  const bench = team.playerIds.filter((id) => !starters.includes(id) && !subbedIn.includes(id));
  return { name: team.name, starters, subbedIn, bench, coach: team.coachId ?? null };
}

// ---------- Trophées individuels (docs/design.md, section 1) ----------

/** Trophées individuels gagnés : career.awards[id] = { seasonMvp: 2, bestStriker: 1, ... }. */
export const awardsOf = (id) => state.career?.awards?.[id] ?? {};

/** Nombre total de trophées individuels d'un joueur. */
export const awardCount = (id) => Object.values(awardsOf(id)).reduce((n, v) => n + v, 0);

// Trophées de la saison : candidats = joueurs des équipes qualifiées pour les Worlds.
function seasonAwards(result) {
  const field = new Set(result.worlds?.field ?? []);
  const candidates = state.teams
    .filter((t) => field.has(t.id))
    .flatMap((t) => t.playerIds.map((id) => ({ id, teamId: t.id, proYears: state.players[id]?.proYears })));
  const before = state.career.currentRun?.preWorldsStats;
  return computeAwards({
    candidates,
    seasonStats: state.seasonStats ?? {},
    worldsStats: before ? worldsStats(state.seasonStats ?? {}, before) : null,
    championId: result.worlds.ranking[0],
  });
}

function creditAwards(awards) {
  const all = (state.career.awards ??= {});
  for (const a of awards) {
    all[a.playerId] ??= {};
    all[a.playerId][a.kind] = (all[a.playerId][a.kind] ?? 0) + 1;
  }
}

// ---------- Cash prizes et sponsoring (docs/design.md, section 4) ----------

/** Cash prize ($K) d'une place (0 = 1re) dans un Open, un Major ou les Worlds. */
export function eventPrize(kind, place, region) {
  const base = EVENT_PRIZES[kind]?.[place] ?? 0;
  return kind === "open" ? base * (OPEN_PRIZE_FACTOR[region] ?? 0) : base;
}

// Verse les cash prizes d'un événement terminé (une fois, marqué prizePaid).
// Org : elle garde ORG_PRIZE_SHARE, le reste va aux 3 titulaires et au coach. Sans org : tout pour eux.
function payEvent(event, kind) {
  if (!event?.ranking?.length || event.prizePaid) return;
  event.ranking.forEach((teamId, place) => {
    const team = state.teams.find((t) => t.id === teamId);
    const prize = eventPrize(kind, place, event.region ?? team?.region);
    if (!team || prize <= 0) return;
    const orgShare = isOrg(team) ? prize * ORG_PRIZE_SHARE : 0;
    state.career.budgets[team.id] = (state.career.budgets[team.id] ?? 0) + orgShare;
    for (const id of [...team.playerIds.slice(0, 3), team.coachId].filter(Boolean)) {
      state.players[id].careerEarnings = (state.players[id].careerEarnings ?? 0) + (prize - orgShare) / PRIZE_SHARES;
    }
  });
  event.prizePaid = true;
}

// Tous les événements terminés et pas encore payés : au fil de la saison, puis en fin de saison.
function payPrizes(run) {
  for (const split of run?.splits ?? []) {
    (split.opens ?? []).forEach((open) => payEvent(open, "open"));
    payEvent(split.major, "major");
  }
  payEvent(run?.worlds, "worlds");
}

// Les sponsors suivent les résultats : prime de fin de saison selon les Worlds et les Majors.
function payResultsSponsoring(result) {
  const bonus = {};
  const add = (id, amount) => (bonus[id] = (bonus[id] ?? 0) + amount);
  (result.worlds?.ranking ?? []).forEach((id, i) => add(id, RESULTS_SPONSORING.worlds.find((r) => i + 1 <= r.maxPlace)?.bonus ?? 0));
  for (const major of (result.splits ?? []).map((s) => s.major).filter(Boolean)) {
    for (const id of major.field ?? []) add(id, RESULTS_SPONSORING.majorPlayed);
    if (major.ranking?.[0]) add(major.ranking[0], RESULTS_SPONSORING.majorWon);
  }
  for (const [id, amount] of Object.entries(bonus)) {
    if (isOrg(state.teams.find((t) => t.id === id))) state.career.budgets[id] += amount;
  }
}

// ---------- Note de saison : Major ou Worlds manqués ----------

// Baisse la note de saison des joueurs des équipes absentes de l'événement (une fois par événement).
// La note est score / games : retirer drop × games la fait baisser de drop tout de suite.
function penalizeMissed(event, drop) {
  if (!event?.field?.length || event.notePenalized) return;
  const field = new Set(event.field);
  for (const team of state.teams.filter((t) => !field.has(t.id))) {
    for (const id of team.playerIds) {
      const s = state.seasonStats?.[id];
      if (s?.games) s.score = Math.max(0, s.score - drop * s.games);
    }
  }
  event.notePenalized = true;
}
const penalizeMissedMajors = (splits) => (splits ?? []).forEach((s) => penalizeMissed(s.major, MISSED_EVENT_NOTE.major));

// ---------- Progression continue (docs/design.md, section 1) ----------

/**
 * Après chaque Open et chaque Major : tous les joueurs sous contrat gagnent une petite part de leur
 * progression annuelle, selon leur âge, leur potentiel, leur note depuis le début de saison et leur coach.
 * La part appliquée est retenue dans career.seasonGrowth et déduite à l'intersaison.
 */
export function progressDuringSeason(stepKind) {
  const run = state.career.currentRun?.run;
  payPrizes(run);
  detectFeats(run, state.career.season); // exploits de l'équipe de l'utilisateur : primes proposées
  // Stats juste avant les Worlds, pour isoler celles des Worlds (MVP des Worlds, sim/awards.js).
  if (stepKind === "lcq" && state.career.currentRun) state.career.currentRun.preWorldsStats = structuredClone(state.seasonStats ?? {});
  if (stepKind === "worlds") penalizeMissed(run?.worlds, MISSED_EVENT_NOTE.worlds);
  if (stepKind !== "open" && stepKind !== "major") return;
  // Un Major gagné compte tout de suite dans le palmarès ; les équipes non qualifiées voient leur note baisser.
  if (stepKind === "major") {
    creditMajors(run?.splits);
    penalizeMissedMajors(run?.splits);
  }
  const share = IN_SEASON_GROWTH.perEvent;
  for (const team of state.teams) {
    const coaching = team.coachId ? coachingOf(state.players[team.coachId]) : null;
    for (const id of team.playerIds) {
      const note = seasonNote(state.seasonStats?.[id], IN_SEASON_GROWTH.minGames);
      progressPlayer(state.players[id], { note, worldsPlace: null, coaching, share, inSeason: true }, Math.random);
    }
    team.rating = teamRating(team, state.players);
  }
  state.career.seasonGrowth = (state.career.seasonGrowth ?? 0) + share;
  snapshotWorld(state.career);
}

// Applique au career les effets d'une saison : budgets, prix, apparitions, MVP, historique, intersaison.
/**
 * Bilan des régions (season/regionReview.js) sur les dernières saisons jouées : enregistre la nouvelle répartition
 * dans career.regionSlots (lue par la saison suivante) et renvoie le bilan, gardé dans l'historique.
 */
function runRegionReview(career) {
  const regions = [...new Set(state.teams.map((t) => t.region))];
  const current = career.regionSlots ?? { major: resolveSlots(regions), worlds: resolveWorldsQuota(regions) };
  const review = computeRegionReview({
    teams: state.teams.map((t) => ({ ...t, rating: teamRating(t, state.players) })),
    history: career.history.filter((h) => h.splits).slice(-REGION_REVIEW.every),
    revenueOf: clubRevenue,
    current,
  });
  career.regionSlots = review.after;
  return review;
}

export function applySeason(result) {
  const career = state.career;

  // Budgets : revenus de structure (événements financiers compris) moins salaires, cash prizes pas encore versés,
  // prime des sponsors. Une org en pause revient ensuite, en petit poucet.
  for (const t of state.teams) {
    career.budgets[t.id] += clubRevenue(t) - salaryCost(t);
  }
  career.budgets[career.userTeamId] -= academyCost(); // fonctionnement et salaires de l'académie
  const comebacks = resumePausedClubs(liveWorld(), career.budgets, career.season);
  payPrizes(result);
  payResultsSponsoring(result);

  // Notes : baisse pour les Majors et les Worlds manqués, si elle n'a pas déjà été appliquée pendant la saison.
  penalizeMissedMajors(result.splits);
  penalizeMissed(result.worlds, MISSED_EVENT_NOTE.worlds);

  // Palmarès : Worlds gagnés (vainqueur de la finale) et Majors pas encore crédités pendant la saison.
  creditTitle(result.worlds.ranking[0], "worlds");
  creditMajors(result.splits);
  detectFeats(result, career.season); // exploits pas encore vus pendant la saison (simulation d'un coup)
  // Effectif sacré (avant l'intersaison), pour l'historique des champions du monde affiché en jeu.
  const championRoster = [...(state.teams.find((t) => t.id === result.worlds.ranking[0])?.playerIds ?? [])];
  const championSquad = squadAtWorlds(result.worlds.ranking[0]);

  // Trophées individuels (MVP, meilleur attaquant...) : avant l'intersaison, rosters des Worlds intacts.
  const awards = seasonAwards(result);
  creditAwards(awards);

  // Intersaison : progression, potentiel, retraites, régens. Les rosters peuvent changer.
  const world = liveWorld();
  const offseason = runOffseason(world, {
    season: career.season,
    seasonStats: state.seasonStats,
    worldsRanking: result.worlds.ranking,
    protectedTeamIds: [career.userTeamId],
    inSeasonShare: career.seasonGrowth ?? 0,
    budgets: career.budgets,
  });
  career.seasonGrowth = 0;
  keepLists(world);
  const academyLeft = academyOffseason(); // les jeunes de l'académie s'entraînent et vieillissent
  // Début de la saison suivante : les équipes IA sans coach en recrutent un si elles en ont les moyens.
  const skip = { season: career.season + 1, skipTeamIds: [career.userTeamId] };
  const coachesHired = [...upgradeCoaches(world, career.budgets, skip), ...hireMissingCoaches(world, career.budgets, skip)];
  // Événements financiers des clubs (sponsors, slot de ligue, banqueroute...), affichés à la fenêtre d'après-Worlds.
  const clubEvents = [...comebacks, ...rollClubEvents(world, career.budgets, { season: career.season, userTeamId: career.userTeamId })];
  // Arrivée éventuelle d'une nouvelle structure (Solary, BIG, BLG...), qui reprend une équipe sans org.
  clubEvents.push(...rollNewOrgs(world, career.budgets, { season: career.season, userTeamId: career.userTeamId, arrived: (career.newOrgs ??= {}), formerTeams: (state.formerTeams ??= []) }));
  keepLists(world);

  career.history.push({
    season: career.season,
    champion: result.worlds.ranking[0],
    championRoster,
    championSquad,
    slots: result.slots,
    splits: result.splits,
    totals: result.totals,
    majorPoints: result.majorPoints,
    worlds: result.worlds,
    players: state.seasonStats,
    mvp: awards.find((a) => a.kind === "seasonMvp")?.playerId ?? null,
    awards,
    offseason: { ...offseason, coachesHired, academyLeft },
    clubEvents,
  });
  // Bilan des régions toutes les 5 saisons : slots de Major et quota Worlds redistribués dès la saison suivante.
  if (isReviewSeason(career.season)) career.history.at(-1).regionReview = runRegionReview(career);
  career.season++;
  expireClubEffects(career.season);
  expireBonuses(career.season);
  // Fenêtre d'après-Worlds : offres pour les joueurs de l'utilisateur, recrues s'il manque du monde.
  openWindow("postWorlds");
  snapshotWorld(career);
  // Une nouvelle saison ne se simule qu'après avoir été regardée.
  career.seenSeason = false;
}

// Pendant et à la fin de la saison : titres, trophées, cash prizes, notes et progression continue.
import { state, teamById } from "./state.js";
import { amateurTeam } from "../domain/competition/season/amateurs.js";
import { isOrg } from "../domain/players/players.js";
import { CUP_MONEY, EVENT_PRIZES, MY_TEAM_PRO, OPEN_PRIZE_FACTOR, ORG_PRIZE_SHARE, RESULTS_SPONSORING } from "../domain/rules/economy.js";
import { isRankedTeam } from "../domain/clubs/myTeam.js";
import { cupShare } from "../domain/competition/season/cupMoney.js";
import { snapshotWorld } from "../infra/persistence/careerStore.js";
import { IN_SEASON_GROWTH, MISSED_EVENT_NOTE } from "../domain/rules/playerRules.js";
import { progressPlayer, seasonNote } from "../domain/players/progression.js";
import { computeAwards, worldsStats } from "../domain/players/awards.js";
import { noteCoachTitle } from "../domain/clubs/coaches.js";
import { coachingOf } from "../domain/clubs/coachInfluence.js";
import { lineupIds, rewardedIds, squadOf, teamRating } from "../domain/clubs/lineup.js";
import { officeOf } from "../domain/clubs/clubOffice.js";
import { payTitleBonuses } from "../domain/market/contractBonus.js";

// ---------- Palmarès : Worlds et Majors gagnés ----------

/** Titres gagnés par joueur (et coach) : career.titles[id] = { worlds, majors }. */
export const titlesOf = (id) => state.career?.titles?.[id] ?? { worlds: 0, majors: 0 };

// Crédite un titre aux membres récompensés du vainqueur : 3 titulaires, 1 remplaçant et le coach
// (ni la réserve ni un joueur prêté, sim/lineup.js rewardedIds).
export function creditTitle(teamId, kind) {
  const team = state.teams.find((t) => t.id === teamId);
  if (!team) return;
  const titles = (state.career.titles ??= {});
  for (const id of rewardedIds(team, state.players)) {
    titles[id] ??= { worlds: 0, majors: 0 };
    titles[id][kind]++;
  }
}

// Majors joués et pas encore crédités (marqués titleCounted), au fil de la saison ou à la fin.
export function creditMajors(splits) {
  for (const major of (splits ?? []).map((s) => s.major).filter((m) => m?.ranking?.length && !m.titleCounted)) {
    creditTitle(major.ranking[0], "majors");
    major.titleCounted = true;
    // Nom du vainqueur au moment du titre, pour le classement des orgs (data/honours.js).
    major.winnerName = teamById(major.ranking[0])?.name;
  }
}

/**
 * Effectif champion du monde, lu juste après les Worlds : nom de l'équipe au moment du titre,
 * titulaires (les 3 qui ont joué le plus de manches aux Worlds), remplaçants entrés en jeu,
 * remplaçants restés sur le banc, coach. Le coach peut figurer chez les titulaires ou les entrés s'il a joué.
 * Sans instantané d'avant-Worlds (ancienne sauvegarde), titulaires = composition du moment, personne d'entré.
 */
export function squadAtWorlds(teamId) {
  const team = state.teams.find((t) => t.id === teamId);
  const amateur = team ? null : amateurTeam(teamId);
  if (amateur) return { name: amateur.name, starters: [...amateur.playerIds], subbedIn: [], bench: [], coach: null };
  if (!team) return null;
  const before = state.career.currentRun?.preWorldsStats;
  const played = before ? worldsStats(state.seasonStats ?? {}, before) : null;
  const games = (id) => played?.[id]?.games ?? 0;
  const members = [...team.playerIds, ...(team.coachId ? [team.coachId] : [])];
  const starters = played
    ? members.filter((id) => games(id) > 0).sort((a, b) => games(b) - games(a)).slice(0, 3)
    : lineupIds(team, state.players);
  const subbedIn = members.filter((id) => !starters.includes(id) && games(id) > 0);
  // Banc : le remplaçant de l'effectif s'il n'est pas entré (la réserve n'est pas sur la feuille de match).
  const bench = squadOf(team, state.players).bench.filter((id) => !starters.includes(id) && !subbedIn.includes(id));
  return { name: team.name, starters, subbedIn, bench, coach: team.coachId ?? null };
}

// ---------- Trophées individuels (docs/design.md, section 1) ----------

/** Trophées individuels gagnés : career.awards[id] = { seasonMvp: 2, bestStriker: 1, ... }. */
export const awardsOf = (id) => state.career?.awards?.[id] ?? {};

/** Nombre total de trophées individuels d'un joueur. */
export const awardCount = (id) => Object.values(awardsOf(id)).reduce((n, v) => n + v, 0);

// Trophées de la saison : candidats = joueurs des équipes qualifiées pour les Worlds.
export function seasonAwards(result) {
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

export function creditAwards(awards) {
  const all = (state.career.awards ??= {});
  for (const a of awards) {
    all[a.playerId] ??= {};
    all[a.playerId][a.kind] = (all[a.playerId][a.kind] ?? 0) + 1;
  }
}

// ---------- Cash prizes et sponsoring (docs/design.md, section 4) ----------

/** Cash prize ($K) d'une place (0 = 1re) dans un Open, un Major, l'Utopia Cup ou les Worlds. */
export function eventPrize(kind, place, region) {
  const base = EVENT_PRIZES[kind]?.[place] ?? 0;
  return kind === "open" ? base * (OPEN_PRIZE_FACTOR[region] ?? 0) : base;
}

// Recette de l'utilisateur déjà versée au budget : notée dans les comptes de la saison (clubs/clubOffice.js).
const noteLedger = (line, amount) => {
  const { ledger } = officeOf(state.career);
  ledger[line] = (ledger[line] ?? 0) + amount;
};

// Argent gagné par les résultats d'un club cette saison (career.sportIncome) : les académies IA y comptent (domain/academy/aiAcademies.js).
function addSportMoney(teamId, amount) {
  state.career.budgets[teamId] = (state.career.budgets[teamId] ?? 0) + amount;
  const income = (state.career.sportIncome ??= {});
  income[teamId] = (income[teamId] ?? 0) + amount;
}

// Verse les cash prizes d'un événement terminé (une fois, marqué prizePaid).
// Org : elle garde ORG_PRIZE_SHARE, le reste est partagé entre les membres récompensés (3 titulaires, remplaçant, coach ;
// ni réserve ni joueur prêté). Sans org : tout pour eux.
function payEvent(event, kind) {
  if (!event?.ranking?.length || event.prizePaid) return;
  event.coach = state.teams.find((t) => t.id === event.ranking[0])?.coachId ?? null; // coach du vainqueur, pour le palmarès des coachs (domain/history/coachTitles.js)
  event.winnerName ??= teamById(event.ranking[0])?.name; // nom au moment du titre : le club peut être renommé ou repris (domain/history/honours.js)
  if (event.coach) noteCoachTitle(state.players[event.coach], kind); // son prochain salaire en tient compte
  event.ranking.forEach((teamId, place) => {
    const team = state.teams.find((t) => t.id === teamId);
    const prize = eventPrize(kind, place, event.region ?? team?.region);
    if (!team || prize <= 0) return;
    // Équipe My Team en ranked : elle garde ses cash prizes pour passer pro (domain/clubs/myTeam.js).
    const orgShare = isRankedTeam(team.id) ? prize * MY_TEAM_PRO.prizeShare : isOrg(team) ? prize * ORG_PRIZE_SHARE : 0;
    addSportMoney(team.id, orgShare);
    if (team.id === state.career.userTeamId) noteLedger("prizes", orgShare);
    const members = rewardedIds(team, state.players);
    for (const id of members) {
      state.players[id].careerEarnings = (state.players[id].careerEarnings ?? 0) + (prize - orgShare) / members.length;
    }
    // Titre de l'équipe de l'utilisateur : primes par titre de leurs contrats (domain/market/contractBonus.js).
    if (place === 0 && team.id === state.career.userTeamId) noteLedger("prizes", -payTitleBonuses(kind, members, state.players, state.career.budgets, team.id));
  });
  event.prizePaid = true;
}

// Utopia Cup, une seule fois : droits télé et gros sponsor, le même montant pour chaque équipe (competition/season/cupMoney.js),
// puis la prime de résultat des premières. L'argent va au club ; sans org, à ses joueurs. Une équipe amateur des qualifs n'a pas de caisse.
function payCupShare(run) {
  const cup = run?.challengers;
  if (!cup || cup.sharePaid) return;
  const share = cupShare(state.career, run.season);
  for (const team of state.teams.filter((t) => cup.field.includes(t.id))) {
    const amount = share + (CUP_MONEY.results[cup.ranking.indexOf(team.id)] ?? 0);
    if (isOrg(team) || isRankedTeam(team.id)) {
      addSportMoney(team.id, amount);
      if (team.id === state.career.userTeamId) noteLedger("prizes", amount);
    } else {
      const members = rewardedIds(team, state.players);
      for (const id of members) state.players[id].careerEarnings = (state.players[id].careerEarnings ?? 0) + amount / members.length;
    }
  }
  cup.sharePaid = share;
}

// Tous les événements terminés et pas encore payés : au fil de la saison, puis en fin de saison.
export function payPrizes(run) {
  for (const split of run?.splits ?? []) {
    (split.opens ?? []).forEach((open) => payEvent(open, "open"));
    payEvent(split.major, "major");
  }
  payEvent(run?.ewc, "ewc");
  payCupShare(run);
  payEvent(run?.challengers, "challengers");
  payEvent(run?.worlds, "worlds");
}

// Les sponsors suivent les résultats : prime de fin de saison selon les Worlds et les Majors.
export function payResultsSponsoring(result) {
  const bonus = {};
  const add = (id, amount) => (bonus[id] = (bonus[id] ?? 0) + amount);
  (result.worlds?.ranking ?? []).forEach((id, i) => add(id, RESULTS_SPONSORING.worlds.find((r) => i + 1 <= r.maxPlace)?.bonus ?? 0));
  for (const major of (result.splits ?? []).map((s) => s.major).filter(Boolean)) {
    for (const id of major.field ?? []) add(id, RESULTS_SPONSORING.majorPlayed);
    if (major.ranking?.[0]) add(major.ranking[0], RESULTS_SPONSORING.majorWon);
  }
  for (const [id, amount] of Object.entries(bonus)) {
    const team = state.teams.find((t) => t.id === id);
    if (!team || !isOrg(team)) continue; // équipe amateur au Major : ni org ni budget
    addSportMoney(id, amount);
    if (id === state.career.userTeamId) noteLedger("results", amount);
  }
}

/** Cachet de la ligue des partenaires (app/league.js) : un gain sportif, comme les cash prizes. */
export function payLeagueFee(teamId, amount) {
  addSportMoney(teamId, amount);
  if (teamId === state.career.userTeamId) noteLedger("league", amount);
}

// ---------- Note de saison : Major ou Worlds manqués ----------

// Baisse la note de saison des joueurs des équipes absentes de l'événement (une fois par événement).
// La note est score / games : retirer drop × games la fait baisser de drop tout de suite.
export function penalizeMissed(event, drop) {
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

export const penalizeMissedMajors = (splits) => (splits ?? []).forEach((s) => penalizeMissed(s.major, MISSED_EVENT_NOTE.major));

// ---------- Progression continue (docs/design.md, section 1) ----------

/**
 * Après chaque Open et chaque Major : tous les joueurs sous contrat gagnent une petite part de leur
 * progression annuelle, selon leur âge, leur potentiel, leur note depuis le début de saison et leur coach.
 * La part appliquée est retenue dans career.seasonGrowth et déduite à l'intersaison.
 */
export function progressDuringSeason(stepKind) {
  const run = state.career.currentRun?.run;
  payPrizes(run);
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

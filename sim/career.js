import { state } from "../core/state.js";
import { simulateSeason } from "../rlcs.js";
import { PRIZES, SPONSOR_RATE } from "../data/constants.js";
import { rateTeam } from "./rating.js";
import { recordGame, noteOf } from "./stats.js";

// Coût annuel des salaires d'une équipe.
export const salaryCost = (team) => team.playerIds.reduce((sum, id) => sum + state.players[id].salary, 0);

// Lance une saison complète. Remet à zéro les stats de saison avant.
export function runSeason(season) {
  state.seasonStats = {};
  return simulateSeason(state.teams, { season, rate: rateTeam, onGame: recordGame });
}

// Dernière saison jouée avec le format actuel (les anciennes sauvegardes sont ignorées).
export const lastSeason = () => state.career?.history?.filter((h) => h.splits).at(-1) ?? null;

// Vrai si la saison en cours doit être regardée avant d'en simuler une autre.
export const mustWatchFirst = () => Boolean(lastSeason()) && state.career?.seenSeason !== true;

// Applique au career les effets d'une saison : budgets, prix, apparitions, MVP, historique.
export function applySeason(result) {
  const career = state.career;

  // Budgets : sponsors moins salaires, puis gains des Worlds.
  for (const t of state.teams) {
    career.budgets[t.id] += Math.round(t.budget * SPONSOR_RATE) - salaryCost(t);
  }
  result.worlds.ranking.forEach((id, i) => (career.budgets[id] += PRIZES[i] ?? 0));

  // Apparitions aux Worlds par joueur.
  career.worlds ??= {};
  for (const id of result.worlds.field) {
    for (const pid of state.teams.find((t) => t.id === id).playerIds) {
      career.worlds[pid] = (career.worlds[pid] ?? 0) + 1;
    }
  }

  // MVP de saison : meilleure note moyenne parmi les joueurs qui ont joué.
  const mvp =
    Object.entries(state.seasonStats)
      .filter(([, s]) => s.games > 0)
      .sort((a, b) => b[1].score / b[1].games - a[1].score / a[1].games)[0]?.[0] ?? null;

  career.history.push({
    season: career.season,
    champion: result.worlds.ranking[0],
    slots: result.slots,
    splits: result.splits,
    totals: result.totals,
    majorPoints: result.majorPoints,
    worlds: result.worlds,
    players: state.seasonStats,
    mvp,
  });
  career.season++;
  // Une nouvelle saison ne se simule qu'après avoir été regardée.
  career.seenSeason = false;
}
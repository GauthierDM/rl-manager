// Monde vivant vu par les modules de simulation, et lectures communes de la carrière.
import { ewcHolderOf } from "../domain/competition/season/ewc.js";
import { state } from "./state.js";
import { simulateSeason } from "../domain/competition/index.js";
import { rateTeam } from "../domain/clubs/rating.js";
import { recordGame } from "../domain/competition/match/stats.js";
import { rememberStarters } from "../domain/clubs/lineup.js";
import { payrollOf } from "../domain/market/loans.js";
import { seasonGoals } from "../domain/clubs/objectives.js";

// Coût annuel des salaires d'une équipe, coach et réserve compris (0 pour une équipe sans organisation).
// Prêts : le club prêteur paie 60 % du salaire, l'hôte 40 % (sim/loans.js).
export const salaryCost = (team) => payrollOf(state.players, team);

// Lance une saison complète. Remet à zéro les stats de saison avant.
export function runSeason(season) {
  state.seasonStats = {};
  if (state.career) seasonGoals(state.career, state.teams, state.players); // objectifs fixés au début de la saison
  rememberStarters(state.teams, state.players); // titulaires en place (stabilité du lineup, sim/lineup.js)
  return simulateSeason(state.teams, { season, rate: rateTeam, onGame: recordGame, regionSlots: state.career?.regionSlots ?? null, slotSeeds: state.career?.slotSeeds ?? null, ewcHolder: state.career ? ewcHolderOf(state.career) : null });
}

// Dernière saison jouée avec le format actuel (les anciennes sauvegardes sont ignorées).
export const lastSeason = () => state.career?.history?.filter((h) => h.splits).at(-1) ?? null;

// Vrai si la saison en cours doit être regardée avant d'en simuler une autre.
export const mustWatchFirst = () => Boolean(lastSeason()) && state.career?.seenSeason !== true;

// ---------- Fenêtres de transferts (sim/transfers.js) ----------

// Monde vivant vu par les modules de simulation.
export const liveWorld = () => ({
  players: state.players,
  teams: state.teams,
  prospects: (state.career.prospects ??= []),
  retired: (state.career.retired ??= {}),
  coachPool: (state.career.coachPool ??= []),
});

// Reporte dans la carrière les listes que les modules de simulation ont pu remplacer.
export const keepLists = (world) => {
  state.career.prospects = world.prospects;
  state.career.coachPool = world.coachPool;
};

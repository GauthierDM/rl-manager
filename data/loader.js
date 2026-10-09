import { state } from "../core/state.js";
import { STATS, STAT_WEIGHTS, REGION_LEVEL, REGION_BUDGET, TEAM_COLORS } from "./constants.js";

// Hash déterministe d'une chaîne : même joueur, mêmes stats à chaque chargement.
export function hash(str) {
  let h = 0;
  for (const c of str) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}

// Stats d'un joueur : niveau de la région ± jitter, puis surcharges de stats.json.
export function makeStats(id, region, override) {
  const base = REGION_LEVEL[region] ?? 60;
  const stats = {};
  for (const s of STATS) {
    const jitter = (hash(id + s) % 11) - 5;
    stats[s] = Math.min(99, Math.max(1, base + jitter));
  }
  return { ...stats, ...override };
}

// Note globale d'un joueur (OVR), pondérée par STAT_WEIGHTS.
export function overall(p) {
  return Object.entries(STAT_WEIGHTS).reduce((sum, [k, w]) => sum + p.stats[k] * w, 0);
}

// Moyenne des OVR des joueurs d'une équipe.
export function teamOverall(team) {
  return team.playerIds.reduce((s, id) => s + overall(state.players[id]), 0) / team.playerIds.length;
}

// Charge teams.json et stats.json, remplit state.players et state.teams.
export async function loadData() {
  const [rawTeams, overrides] = await Promise.all([
    fetch("data/teams.json").then((r) => r.json()),
    fetch("data/stats.json").then((r) => r.json()),
  ]);
  state.players = {};
  state.teams = rawTeams.map((t) => {
    const playerIds = t.players.map((p) => {
      const { salary, ...statOverride } = overrides[p.id] ?? {};
      const player = {
        id: p.id,
        name: p.name,
        teamId: t.id,
        teamName: t.name,
        region: t.region,
        stats: makeStats(p.id, t.region, statOverride),
        salary: 0,
      };
      player.salary = salary ?? Math.round(overall(player) * 1.2);
      state.players[p.id] = player;
      return p.id;
    });
    const team = {
      id: t.id,
      name: t.name,
      region: t.region,
      budget: REGION_BUDGET[t.region] ?? 600,
      color: TEAM_COLORS[t.id] ?? null,
      playerIds,
      rating: 0,
    };
    team.rating = teamOverall(team);
    return team;
  });
}
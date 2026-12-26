// @ts-check
// Bilan d'une saison du club, pour l'écran de fin de saison (ui/season/wrappedView.js) et la carte de saison (ui/season/seasonCard.js).
// Relu dans career.history : une ancienne saison donne aussi son bilan, sans ce qui n'était pas encore noté (adversaires, conseil).
import { eventRange } from "../competition/placeRange.js";
import { sortByPoints } from "../../shared/format.js";
import { clubStats } from "../clubs/seasonClubs.js";

/** @typedef {import("../competition/placeRange.js").EventKind} EventKind */
/** @typedef {{ name: string, kind: EventKind, range: [number, number] | null }} Played range : null si le club n'y était pas */
/** @typedef {{ id: string, games: number, goals: number, assists: number, saves: number, note: number }} Mate */
/** @typedef {{ teamId: string, w: number, l: number }} Rival */

const TIER = { open: 0, openDirect: 0, openLong: 0, kickoff: 0, cup: 0, major: 1, worlds: 2 };

/** Place du club dans un événement, qualifications de l'Open comprises. @returns {[number, number] | null} */
function rangeIn(/** @type {any} */ event, /** @type {EventKind} */ kind, /** @type {string} */ teamId) {
  const i = event?.ranking?.indexOf(teamId) ?? -1;
  if (i >= 0) return eventRange(kind, event, i + 1);
  const out = event?.qualifier?.eliminated?.indexOf(teamId) ?? -1;
  return out >= 0 ? eventRange(kind, event, 17 + out) : null;
}

/**
 * @param {any} season entrée de career.history
 * @param {{ id: string, region: string }} team
 * @param {any[]} teams
 */
export function seasonRecap(season, team, teams) {
  /** @type {Played[]} */
  const events = season.splits.flatMap((/** @type {any} */ s) => [
    ...(s.opens ?? []).filter((/** @type {any} */ o) => o.region === team.region).map((/** @type {any} */ o) => ({ name: o.name.replace(/ \(.*/, ""), kind: "open", range: rangeIn(o, "open", team.id) })),
    { name: s.major?.name ?? "", kind: "major", range: rangeIn(s.major, "major", team.id) },
  ]);
  events.push({ name: "Worlds", kind: "worlds", range: rangeIn(season.worlds, "worlds", team.id) });
  // Meilleur tournoi : la meilleure place, le plus prestigieux à égalité, puis le plus récent.
  const best = events.filter((e) => e.range).reduce((/** @type {Played | null} */ top, e) => {
    if (!top?.range || !e.range) return e;
    return e.range[1] < top.range[1] || (e.range[1] === top.range[1] && TIER[e.kind] >= TIER[top.kind]) ? e : top;
  }, null);

  /** @type {Mate[]} ceux qui ont le plus joué pour le club, du meilleur au moins bon */
  const mates = Object.entries(season.players ?? {})
    .map(([id, all]) => /** @type {[string, any]} */ ([id, clubStats(all, team.id)])) // sans leurs matchs dans un autre club
    .filter(([, s]) => s?.games)
    .sort((a, b) => b[1].games - a[1].games)
    .slice(0, 3)
    .map(([id, s]) => ({ id, games: Math.round(s.games), goals: Math.round(s.goals), assists: Math.round(s.assists), saves: Math.round(s.saves), note: s.score / s.games }))
    .sort((a, b) => b.note - a.note);

  /** @type {Rival[]} */
  const rivals = Object.entries(season.rivals ?? {}).map(([teamId, r]) => ({ teamId, ...r }));
  const nemesis = rivals.filter((r) => r.l > r.w).sort((a, b) => b.l - b.w - (a.l - a.w) || b.l - a.l)[0] ?? null;
  const victim = rivals.filter((r) => r.w > r.l).sort((a, b) => b.w - b.l - (a.w - a.l) || b.w - a.w)[0] ?? null;

  const rank = sortByPoints(teams.filter((t) => t.region === team.region), season.totals ?? {}).findIndex((t) => t.id === team.id) + 1;
  return {
    events, best, mates, nemesis, victim, rank, points: season.totals?.[team.id] ?? 0,
    games: Math.max(0, ...mates.map((m) => m.games)), goals: mates.reduce((n, m) => n + m.goals, 0), board: season.board ?? null,
  };
}

/**
 * Ce qui distingue chaque joueur du trio, un trait différent par joueur.
 * @param {Mate[]} mates
 * @returns {Record<string, { key: "goals" | "saves" | "assists" | "note" | "games", value: number }>}
 */
export function mateTraits(mates) {
  const total = mates.reduce((n, m) => n + m.goals, 0) || 1;
  /** @type {Record<string, { key: "goals" | "saves" | "assists" | "note" | "games", value: number }>} */
  const out = {};
  for (const key of /** @type {const} */ (["goals", "saves", "assists"])) {
    const free = mates.filter((m) => !out[m.id]);
    const top = [...mates].sort((a, b) => b[key] - a[key])[0];
    if (top && top[key] > 0 && free.includes(top)) out[top.id] = { key, value: key === "goals" ? Math.round((100 * top.goals) / total) : top[key] };
  }
  for (const m of mates) out[m.id] ??= m.goals >= m.saves ? { key: "games", value: Math.round((100 * m.goals) / total) } : { key: "note", value: m.saves };
  return out;
}

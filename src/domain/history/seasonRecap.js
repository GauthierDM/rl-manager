// @ts-check
// Bilan d'une saison du club, pour l'écran de fin de saison (ui/season/wrappedView.js) et la carte de saison (ui/season/seasonCard.js).
// Relu dans career.history : une ancienne saison donne aussi son bilan, sans ce qui n'était pas encore noté (adversaires, conseil).
import { CUP_NAME } from "../rules/cupName.js";
import { eventRange } from "../competition/placeRange.js";
import { sortByPoints } from "../../shared/format.js";
import { MAJOR_POINTS, OPEN_POINTS } from "../competition/season/config.js";
import { worldsRace } from "../competition/season/qualification.js";
import { EWC_NAME } from "../competition/season/seasonRunner.js";
import { clubStats } from "../clubs/seasonClubs.js";

/** @typedef {import("../competition/placeRange.js").EventKind} EventKind */
/** @typedef {{ name: string, kind: EventKind, range: [number, number] | null }} Played range : null si le club n'y était pas */
/** @typedef {{ id: string, games: number, goals: number, assists: number, saves: number, note: number }} Mate */
/** @typedef {{ teamId: string, w: number, l: number }} Rival */

const TIER = { open: 0, openDirect: 0, openLong: 0, kickoff: 0, challengers: -1, cup: 0, major: 1, ewc: 1, worlds: 2 };

/** Place du club dans un événement, qualifications de l'Open comprises. @returns {[number, number] | null} */
function rangeIn(/** @type {any} */ event, /** @type {EventKind} */ kind, /** @type {string} */ teamId) {
  const i = event?.ranking?.indexOf(teamId) ?? -1;
  if (i >= 0) return eventRange(kind, event, i + 1);
  if (event?.userRange) return event.userRange; // saison archivée : sorti en qualifications
  const out = event?.qualifier?.eliminated?.indexOf(teamId) ?? -1;
  return out >= 0 ? eventRange(kind, event, 17 + out) : null;
}

/** Opens joués le 26/12/2026 au matin : quatre places partagées de la 5e à la 8e. */
const SHARED_OPEN_POINTS = [15, 10, 7, 7, 4, 4, 4, 4, 2, 2, 2, 2, 1, 1, 1, 1];

/**
 * Points de saison possibles d'une saison archivée sans ses totaux (avant le 27/12/2026), recalculés depuis les classements.
 * Les points de Major gardés disent quel barème était en place ; aucun ne colle : liste vide. Un Open sans « hybrid » a pu être joué avec deux barèmes.
 * @returns {Record<string, number>[]}
 */
function rebuiltTotals(/** @type {any} */ season) {
  const [first, second] = season.splits;
  /** @param {Record<string, number>} sum @param {any} event @param {number[]} table */
  const add = (sum, event, table) => event?.ranking?.forEach((/** @type {string} */ id, /** @type {number} */ i) => (sum[id] = (sum[id] ?? 0) + (table[i] ?? 0)));
  const saved = Object.entries(season.majorPoints ?? {});
  const late = /** @type {const} */ ([2, 1]).find((k) => {
    /** @type {Record<string, number>} */
    const majors = {};
    add(majors, first?.major, MAJOR_POINTS[1]);
    add(majors, second?.major, MAJOR_POINTS[k]);
    return saved.length && saved.every(([id, n]) => n === (majors[id] ?? 0));
  });
  if (!late) return [];
  return [OPEN_POINTS[1], SHARED_OPEN_POINTS].map((old) => {
    const sum = Object.fromEntries(saved);
    for (const [s, table] of /** @type {const} */ ([[first, OPEN_POINTS[1]], [second, OPEN_POINTS[late]]])) for (const o of s?.opens ?? []) add(sum, o, o.hybrid ? table : old);
    return sum;
  });
}

/** Place dans la région et points de la saison ; null pour ce que la sauvegarde ne permet pas de savoir. */
function standing(/** @type {any} */ season, /** @type {{ id: string, region: string }} */ team, /** @type {any[]} */ teams) {
  const race = season.totals && season.splits ? worldsRace(season, teams) : null; // équipes amateurs comprises
  const region = (race?.teams ?? teams).filter((t) => t.region === team.region);
  const found = (season.totals ? [race?.points ?? season.totals] : season.archived ? rebuiltTotals(season) : [{}])
    .map((totals) => ({ rank: sortByPoints(region, totals).findIndex((t) => t.id === team.id) + 1, points: totals[team.id] ?? 0 }));
  const sure = (/** @type {"rank" | "points"} */ key) => (found.length && found.every((x) => x[key] === found[0][key]) ? found[0][key] : null);
  return { rank: sure("rank"), points: sure("points") };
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
  if (season.ewc?.ranking?.includes(team.id)) events.push({ name: EWC_NAME, kind: "ewc", range: rangeIn(season.ewc, "ewc", team.id) });
  if (season.challengers?.ranking?.includes(team.id)) events.push({ name: CUP_NAME.full, kind: "challengers", range: rangeIn(season.challengers, "challengers", team.id) });
  events.push({ name: "Worlds", kind: "worlds", range: rangeIn(season.worlds, "worlds", team.id) });
  // Meilleur tournoi : la meilleure place, le plus prestigieux à égalité, puis le plus récent.
  const best = events.filter((e) => e.range).reduce((/** @type {Played | null} */ top, e) => {
    if (!top?.range || !e.range) return e;
    return e.range[1] < top.range[1] || (e.range[1] === top.range[1] && TIER[e.kind] >= TIER[top.kind]) ? e : top;
  }, null);

  /** @type {Mate[]} tous ceux qui ont joué pour le club, du plus au moins aligné */
  const played = Object.entries(season.players ?? {})
    .map(([id, all]) => /** @type {[string, any]} */ ([id, clubStats(all, team.id)])) // sans leurs matchs dans un autre club
    .filter(([, s]) => s?.games)
    .sort((a, b) => b[1].games - a[1].games)
    .map(([id, s]) => ({ id, games: Math.round(s.games), goals: Math.round(s.goals), assists: Math.round(s.assists), saves: Math.round(s.saves), note: s.score / s.games }));
  // Le trio le plus aligné d'abord, du meilleur au moins bon : un remplaçant de quelques manches ne devient pas MVP.
  const mates = [...played.slice(0, 3).sort((a, b) => b.note - a.note), ...played.slice(3)];

  /** @type {Rival[]} */
  const rivals = Object.entries(season.rivals ?? {}).map(([teamId, r]) => ({ teamId, ...r }));
  const nemesis = rivals.filter((r) => r.l > r.w).sort((a, b) => b.l - b.w - (a.l - a.w) || b.l - a.l)[0] ?? null;
  const victim = rivals.filter((r) => r.w > r.l).sort((a, b) => b.w - b.l - (a.w - a.l) || b.w - a.w)[0] ?? null;

  return {
    events, best, mates, nemesis, victim, ...standing(season, team, teams),
    games: Math.max(0, ...mates.map((m) => m.games)), goals: mates.reduce((n, m) => n + m.goals, 0), board: season.board ?? null,
  };
}

/**
 * Ce qui distingue chaque joueur, un trait différent par joueur.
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

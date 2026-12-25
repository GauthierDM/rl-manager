// @ts-check
// Statistiques d'une série regardée : tirs attendus, possession, tirs, arrêts, démos, homme du match, carte des tirs.
// Pur : tout est lu dans les comptes rendus du moteur (matchEngine.js), rien n'est tiré au hasard.
import { attackDir } from "./matchEngine.js";

/** Chance moyenne qu'un tir entre, selon son issue : un but vient souvent d'une grosse occasion, un tir à côté rarement. */
const XG = { goal: 0.42, save: 0.28, shot: 0.1 };
/** Un tir plus proche du but et plus au centre vaut plus (facteur entre 0,6 et 1,4). */
const distanceFactor = (/** @type {number} */ x, /** @type {number} */ y) => Math.max(0.6, Math.min(1.4, 0.7 + x - Math.abs(y) * 0.5));
/** Instant avant l'action où le tir part (s). */
const SHOT_LEAD = 1.2;
/** Le moteur donne le ballon par images clés, toujours aux mêmes distances du but : départ de tir étalé, toujours le même pour une action. */
const spread = (/** @type {number} */ t, /** @type {number} */ k) => {
  const v = Math.sin(t * 12.9898 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
};
/** Le ballon va d'un camp à l'autre par grands blocs : la part brute est resserrée vers 50 % (possessions réelles : 35 à 65 %). */
const POSSESSION_SPREAD = 0.4;

/** @typedef {{ x: number, y: number, side: 0 | 1, goal: boolean, playerId: string | undefined, xg: number }} Shot x : vers le but adverse (0 à 1), y : largeur (−1 à 1) */
/** @typedef {{ xg: number, shots: number, goals: number, saves: number, demos: number, possession: number }} SideStats */

/** Remontée : le vainqueur de la série a été mené de deux manches. */
export function isComeback(/** @type {{ aWins: boolean }[]} */ games) {
  const aWon = games.filter((g) => g.aWins).length > games.length / 2;
  let gap = 0;
  let worst = 0;
  for (const g of games) worst = Math.min(worst, (gap += g.aWins === aWon ? 1 : -1));
  return worst <= -2;
}

/** Position du ballon à l'instant t (interpolation simple). */
function ballAt(/** @type {{ t: number, x: number, y: number }[]} */ keys, /** @type {number} */ t) {
  const i = keys.findIndex((k) => k.t >= t);
  if (i <= 0) return keys[i === 0 ? 0 : keys.length - 1];
  const [a, b] = [keys[i - 1], keys[i]];
  const u = (t - a.t) / Math.max(0.001, b.t - a.t);
  return { t, x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
}

/**
 * @param {import("./matchEngine.js").GameReport[]} games manches avec leur timeline (events, ball)
 * @returns {{ sides: [SideStats, SideStats], shots: Shot[], mvpId: string | null, comeback: boolean } | null} null sans timeline
 */
export function seriesStats(games) {
  if (!games.length || games.some((g) => !g.events || !g.ball?.length)) return null;
  const empty = () => ({ xg: 0, shots: 0, goals: 0, saves: 0, demos: 0, possession: 0 });
  /** @type {[SideStats, SideStats]} */
  const sides = [empty(), empty()];
  /** @type {Shot[]} */
  const shots = [];
  /** @type {Record<string, number>} */
  const points = {};
  let time = 0;
  for (const g of games) {
    for (const [id, line] of Object.entries(g.lines)) points[id] = (points[id] ?? 0) + line.score;
    for (const e of g.events) {
      if (e.type === "demo") sides[e.side].demos++;
      if (e.type !== "goal" && e.type !== "save" && e.type !== "shot") continue;
      const side = /** @type {0 | 1} */ (e.type === "save" ? 1 - e.side : e.side);
      const pos = ballAt(/** @type {any} */ (g.ball), e.t - SHOT_LEAD);
      const x = Math.max(0.1, Math.min(0.96, pos.x * attackDir(side) - spread(e.t, 1) * 0.45));
      const y = Math.max(-0.9, Math.min(0.9, pos.y + (spread(e.t, 2) - 0.5) * 1.1));
      const xg = XG[e.type] * distanceFactor(x, y);
      sides[side].xg += xg;
      sides[side].shots++;
      if (e.type === "goal") sides[side].goals++;
      if (e.type === "save") sides[e.side].saves++;
      shots.push({ x, y, side, goal: e.type === "goal", playerId: e.type === "save" ? e.victimId : e.playerId, xg });
    }
    // Possession : temps passé dans le camp adverse.
    const keys = /** @type {any[]} */ (g.ball);
    for (let i = 1; i < keys.length; i++) {
      const dt = keys[i].t - keys[i - 1].t;
      sides[(keys[i].x + keys[i - 1].x) / 2 >= 0 ? 0 : 1].possession += dt;
      time += dt;
    }
  }
  sides[0].possession = Math.round(50 + ((100 * sides[0].possession) / Math.max(1, time) - 50) * POSSESSION_SPREAD);
  sides[1].possession = 100 - sides[0].possession;
  const best = Object.entries(points).sort((a, b) => b[1] - a[1])[0];
  return { sides, shots, mvpId: best?.[0] ?? null, comeback: isComeback(games) };
}

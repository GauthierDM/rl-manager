// @ts-check
// Jeu à l'écran d'une manche : qui touche le ballon, passes, tirs, place et hauteur des six joueurs à chaque instant.
// Pur, et déduit du compte rendu du moteur (matchEngine.js) : buts, passes décisives, arrêts, tirs, démos et ballon sont
// respectés, le reste (passes entre deux actions, déplacements, hauteurs) est inventé. Rien n'est sauvegardé et aucun
// tirage de la partie n'est consommé : la même manche redonne toujours les mêmes passes.
import { mixSeed, seededRng } from "../../../shared/random.js";
import { REGULATION_SEC, attackDir } from "./matchEngine.js";

/** @typedef {0 | 1} Side */
/** @typedef {{ x: number, y: number, z: number }} Point x et y : terrain du moteur ; z : 0 au sol, 1 au plafond */
/** @typedef {Point & { t: number, id: string | null, kind: "touch" | "shot" | "goal" | "save" | "miss" | "kickoff" }} Node touche de balle (id nul : but, tir à côté, engagement) */
/** @typedef {{ t0: number, t1: number, kind: "carry" | "pass" | "shot" | "loose" | "reset", from: string | null, to: string | null, side: Side | null, a: Node, b: Node, bend: number, arc: number }} Move */
/** @typedef {{ from: number, to: number, side: Side, type: "goal" | "save" | "shot", event: import("./matchEngine.js").GameEvent }} Chance action chaude : de la première touche à la fin du tir */
/** @typedef {Point & { t: number, side: Side, keeper: boolean, id: string | null }} Challenge saut d'un défenseur qui ne touche pas le ballon ; id : le mieux placé, choisi pendant le jeu */
/** @typedef {{ moves: Move[], challenges: Challenge[], chances: Chance[], playerAt: (id: string, t: number) => Point & { dead: boolean }, ballAt: (t: number) => Point, moveAt: (t: number) => Move }} Plays */

/** Haut de la cage, en part de la hauteur du terrain. */
export const GOAL_HEIGHT = 0.31;
/** Pas de la simulation des déplacements (s). Les buts tombent sur ce pas : le moteur arrondit au dixième. */
const STEP = 0.1;
/** Durée d'une action construite (s) : but, puis arrêt ou tir à côté. */
const BUILD_UP = { goal: 5, save: 3.6, shot: 3.6 };
/** Entre deux actions : passe à un coéquipier, balle gardée, sinon balle perdue. */
const FREE_PLAY = { pass: 0.55, keep: 0.23 };
/** Part des passes qu'un défenseur essaie de couper en sautant : dans une action chaude, puis dans le reste du jeu. */
const CUT_CHANCE = { chance: 0.6, rest: 0.3 };
/** Temps qu'un défenseur se donne pour aller contester (s). */
const CHALLENGE_LEAD = 1.3;
const KICKOFF_SEC = 1.5;
const RESPAWN_SEC = 3;
/** Distance du ballon au centre du joueur qui le conduit. */
const REACH = 0.05;
/** Vitesse d'une voiture (longueurs de demi-terrain par seconde) : en course, et au plus pour une balle à aller chercher. */
const SPEED = { cruise: 0.42, max: 0.95 };
/** Coup d'envoi, côté gauche : diagonales, puis joueur du fond. */
const KICKOFF = [{ x: -0.55, y: -0.4 }, { x: -0.55, y: 0.4 }, { x: -0.88, y: 0 }];

const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => Math.min(hi, Math.max(lo, v));
const mix = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ u) => a + (b - a) * u;
const dist = (/** @type {{ x: number, y: number }} */ a, /** @type {{ x: number, y: number }} */ b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Le ballon ralentit un peu en route. */
const travel = (/** @type {number} */ u) => 1 - (1 - u) ** 1.35;

/** Point d'une passe ou d'un tir, u de 0 à 1 le long de la trajectoire. */
export function alongMove(/** @type {Move} */ m, /** @type {number} */ u) {
  const { a, b } = m;
  const c = { x: (a.x + b.x) / 2 - (b.y - a.y) * m.bend * 1.4, y: clamp((a.y + b.y) / 2 + (b.x - a.x) * m.bend * 2.2, -0.95, 0.95) };
  const v = 1 - u;
  return { x: v * v * a.x + 2 * u * v * c.x + u * u * b.x, y: v * v * a.y + 2 * u * v * c.y + u * u * b.y, z: mix(a.z, b.z, u) + m.arc * 4 * u * v };
}

/** Part du trajet d'une passe ou d'un tir faite à l'instant t (0 à 1). */
export const moveProgress = (/** @type {Move} */ m, /** @type {number} */ t) => travel(clamp((t - m.t0) / Math.max(0.01, m.t1 - m.t0), 0, 1));

/**
 * @param {Pick<import("./matchEngine.js").GameReport, "events" | "ball" | "rosters" | "duration">} report
 * @returns {Plays}
 */
export function buildPlays({ events, ball, rosters, duration }) {
  const rng = seededRng(mixSeed(Math.round(duration * 10), ...events.slice(0, 40).map((e) => Math.round(e.t * 10) * 7 + e.side)));
  const rnd = (/** @type {number} */ lo, /** @type {number} */ hi) => lo + rng() * (hi - lo);
  const flip = () => (rng() < 0.5 ? -1 : 1);
  const pick = (/** @type {string[]} */ list) => list[Math.floor(rng() * list.length)];
  /** @type {Record<string, Side>} */
  const sideOf = {};
  rosters.forEach((ids, side) => ids.forEach((id) => (sideOf[id] = /** @type {Side} */ (side))));
  const demos = events.filter((e) => e.type === "demo");
  const isDown = (/** @type {string} */ id, /** @type {number} */ t) => demos.some((d) => d.victimId === id && t > d.t - 0.4 && t < d.t + RESPAWN_SEC + 0.6);
  const free = (/** @type {Side} */ side, /** @type {number} */ t, /** @type {(string | null | undefined)[]} */ ...except) => {
    const mates = rosters[side].filter((id) => !except.includes(id));
    const up = mates.filter((id) => !isDown(id, t));
    return up.length ? up : mates;
  };

  // ---------- Touches de balle ----------
  /** @type {Node[]} */
  const nodes = [];
  /** @type {Chance[]} */
  const chances = [];
  const last = () => nodes[nodes.length - 1];
  const touch = (/** @type {number} */ t, /** @type {string | null} */ id, /** @type {number} */ x, /** @type {number} */ y, z = 0, /** @type {Node["kind"]} */ kind = "touch") =>
    nodes.push({ t, id, x: clamp(x, -1.05, 1.05), y: clamp(y, -0.86, 0.86), z, kind });
  const kickoff = (/** @type {number} */ t, /** @type {number} */ until) => {
    touch(t, null, 0, 0, 0, "kickoff");
    if (until - t > KICKOFF_SEC + 1.2) touch(t + KICKOFF_SEC, rosters[rng() < 0.5 ? 0 : 1][rng() < 0.5 ? 0 : 1] ?? rosters[0][0], 0, 0);
  };

  /** Jeu entre deux actions : le ballon suit les images clés du moteur, de joueur en joueur. */
  const freePlay = (/** @type {number} */ until) => {
    for (const k of ball ?? []) {
      if (k.t < last().t + 0.9 || k.t > until - 0.8) continue;
      const holder = last().id;
      const roll = rng();
      let id = holder;
      if (!holder) id = pick(free(k.x > 0 ? 1 : 0, k.t)); // balle qui traîne : la défense la récupère
      else if (roll < FREE_PLAY.pass || isDown(holder, k.t)) id = pick(free(sideOf[holder], k.t, holder)) ?? holder;
      else if (roll > FREE_PLAY.pass + FREE_PLAY.keep) id = pick(free(/** @type {Side} */ (1 - sideOf[holder]), k.t));
      touch(k.t, id ?? holder, clamp(k.x, -0.88, 0.88), k.y);
    }
  };

  /** Action qui finit par un but, un arrêt ou un tir à côté : construction, puis tir. */
  const buildChance = (/** @type {import("./matchEngine.js").GameEvent} */ e) => {
    const type = /** @type {Chance["type"]} */ (e.type);
    const side = /** @type {Side} */ (type === "save" ? 1 - e.side : e.side);
    const shooter = /** @type {string} */ (type === "save" ? e.victimId : e.playerId);
    const dir = attackDir(side);
    const room = e.t - last().t;
    if (room < 0.25) return; // deux actions au même instant : la seconde reste dans le fil du match
    const time = Math.min(BUILD_UP[type], room - 0.8);
    const wing = flip();
    const from = nodes.length;
    const aerial = rng() < 0.4 ? rnd(0.25, 0.6) : 0;
    const mates = free(side, e.t - 2, shooter);
    const helper = type === "goal" ? e.assistId : pick(mates);
    if (time >= 3 && helper) {
      const third = pick(free(side, e.t - time, shooter, helper)) ?? shooter;
      touch(e.t - time, type === "goal" ? (rng() < 0.6 ? third : shooter) : helper, dir * rnd(-0.4, 0.15), -wing * rnd(0.2, 0.65));
      if (type === "goal") {
        touch(e.t - time * 0.6, helper, dir * rnd(0.25, 0.5), wing * rnd(0.45, 0.7), rng() < 0.35 ? rnd(0.2, 0.4) : 0);
        touch(e.t - time * 0.38, helper, dir * rnd(0.6, 0.82), wing * rnd(0.45, 0.65));
      } else touch(e.t - time * 0.55, shooter, dir * rnd(0.3, 0.5), wing * rnd(0.2, 0.55));
    } else if (time >= 1.4 && helper) {
      touch(e.t - time, helper, dir * rnd(0.35, 0.6), wing * rnd(0.35, 0.6));
    } else if (time >= 1.4) {
      touch(e.t - time, shooter, dir * rnd(-0.3, 0.2), wing * rnd(0.1, 0.5)); // action en solitaire
    }
    const wind = clamp(room * 0.4, 0.15, type === "goal" ? 0.8 : 0.7);
    touch(e.t - wind, shooter, dir * rnd(0.55, 0.75), -wing * rnd(0, 0.3), aerial, "shot");
    if (type === "goal") {
      const key = ball?.find((k) => k.t === e.t && Math.abs(k.x) > 1);
      touch(e.t, null, dir * 1.04, key?.y ?? 0, rnd(0.04, GOAL_HEIGHT - 0.06), "goal");
    } else if (type === "save") touch(e.t, e.playerId ?? null, dir * 0.92, rnd(-0.18, 0.18), rnd(0, GOAL_HEIGHT - 0.03), "save");
    else {
      const wide = rng() < 0.6;
      touch(e.t, null, dir * 0.98, flip() * (wide ? rnd(0.36, 0.6) : rnd(0, 0.2)), wide ? rnd(0, 0.35) : rnd(0.4, 0.6), "miss");
    }
    chances.push({ from: nodes[from].t, to: e.t, side, type, event: e });
  };

  const beats = events.filter((e) => e.type === "goal" || e.type === "save" || e.type === "shot" || e.type === "overtime");
  kickoff(0, beats[0]?.t ?? duration);
  beats.forEach((e, i) => {
    if (e.type === "overtime") {
      freePlay(e.t);
      return kickoff(e.t, beats[i + 1]?.t ?? duration);
    }
    freePlay(e.t - BUILD_UP[/** @type {Chance["type"]} */ (e.type)]);
    buildChance(e);
    if (e.type === "goal" && e.t < duration) kickoff(e.t + 0.05, beats[i + 1]?.t ?? duration);
  });
  freePlay(duration + 0.8);
  if (last().t < duration) touch(duration, last().id, last().x, last().y);

  /** @type {Move[]} */
  const moves = nodes.slice(1).map((b, i) => {
    const a = nodes[i];
    const side = a.id ? sideOf[a.id] : null;
    const kind = b.kind === "kickoff" ? "reset" : a.kind === "shot" ? "shot" : !a.id || !b.id || sideOf[b.id] !== side ? "loose" : a.id === b.id ? "carry" : "pass";
    const far = dist(a, b);
    return {
      t0: a.t, t1: b.t, kind, from: a.id, to: b.id, side, a, b,
      bend: kind === "pass" ? flip() * rnd(0.04, 0.14) : 0,
      arc: kind === "pass" ? (far > 0.55 && rng() < 0.7 ? rnd(0.25, 0.55) : rnd(0.02, 0.1)) : kind === "shot" ? 0.03 : 0,
    };
  });
  const moveAt = (/** @type {number} */ t) => {
    let lo = 0;
    let hi = moves.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (moves[mid].t1 < t) lo = mid + 1;
      else hi = mid;
    }
    return moves[lo];
  };

  // ---------- Défense ----------
  // Les défenseurs vont au duel, coupent les passes et plongent devant la cage. Ils arrivent un peu tard, trop court ou
  // à côté : le résultat reste celui du moteur.
  /** @type {Challenge[]} */
  const challenges = [];
  const challenge = (/** @type {number} */ t, /** @type {Side} */ side, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z, keeper = false) =>
    challenges.push({ t, side, x: clamp(x, -0.95, 0.95), y: clamp(y, -0.84, 0.84), z: clamp(z, 0.12, 0.7), keeper, id: null });
  for (const m of moves) {
    if (m.side === null || (m.kind !== "pass" && m.kind !== "shot")) continue;
    const rival = /** @type {Side} */ (1 - m.side);
    const dir = attackDir(m.side);
    if (m.kind === "shot") {
      challenge(m.t0 + rnd(0, 0.15), rival, m.a.x + dir * rnd(0.08, 0.13), m.a.y + flip() * rnd(0.05, 0.12), m.a.z * rnd(0.6, 0.9) + rnd(0, 0.15));
      // Le gardien battu : parti trop haut sur un ballon bas, trop bas sur un ballon haut, et décalé.
      if (m.b.kind !== "save") challenge(m.t1 - rnd(0, 0.1), rival, dir * 0.93, clamp(m.b.y, -0.3, 0.3) + flip() * rnd(0.1, 0.18), m.b.z < 0.14 ? rnd(0.24, 0.36) : 0.12, true);
    } else {
      const hot = chances.some((c) => m.t0 >= c.from && m.t1 <= c.to);
      if (rng() > (hot ? CUT_CHANCE.chance : CUT_CHANCE.rest)) continue;
      const u = rnd(0.55, 0.85);
      const p = alongMove(m, u);
      challenge(mix(m.t0, m.t1, 1 - (1 - u) ** (1 / 1.35)) + rnd(-0.1, 0.15), rival, p.x + dir * rnd(0.05, 0.1), p.y + flip() * rnd(0.07, 0.14), p.z * rnd(0.55, 0.85) + rnd(0.03, 0.12));
    }
  }
  challenges.sort((p, q) => p.t - q.t);

  // ---------- Déplacements ----------
  const ids = rosters.flat();
  /** @type {Record<string, Node[]>} */
  const touches = Object.fromEntries(ids.map((id) => [id, nodes.filter((n) => n.id === id)]));
  /** Démolition : absent jusqu'à sa réapparition, ou jusqu'à sa prochaine touche si elle est trop proche. */
  const downs = demos.map((d) => {
    const id = /** @type {string} */ (d.victimId);
    const next = touches[id]?.find((n) => n.t >= d.t)?.t ?? Infinity;
    return { id, by: /** @type {string} */ (d.playerId), t: d.t, until: Math.max(d.t, Math.min(d.t + RESPAWN_SEC, next - 1)) };
  });
  const resets = nodes.filter((n) => n.kind === "kickoff").map((n) => n.t);
  const count = Math.ceil(duration / STEP) + 1;
  /** @type {Record<string, Float32Array>} */
  const track = Object.fromEntries(ids.map((id) => [id, new Float32Array(count * 2)]));
  /** @type {Record<string, { x: number, y: number, vx: number, vy: number, next: number }>} */
  const now = {};
  const line = (/** @type {Side} */ side, /** @type {number} */ k) => ({ x: KICKOFF[k % 3].x * attackDir(side), y: KICKOFF[k % 3].y, vx: 0, vy: 0 });
  rosters.forEach((team, side) => team.forEach((id, k) => (now[id] = { ...line(/** @type {Side} */ (side), k), next: 0 })));
  let resetIndex = 0;
  let downIndex = 0;
  let challengeIndex = 0;
  /** Le défenseur le mieux placé y va, s'il n'a rien d'autre à faire à ce moment-là. */
  const send = (/** @type {Challenge} */ c, /** @type {number} */ t) => {
    const goal = { x: -attackDir(c.side) * 0.93, y: 0 };
    const near = (/** @type {string} */ id) => dist(now[id], c.keeper ? goal : c);
    const able = rosters[c.side].filter((id) => !touches[id].some((n) => n.t > t - 0.2 && n.t < c.t + 0.7)
      && !downs.some((d) => (d.id === id || d.by === id) && d.t < c.t + 0.3 && d.until > t - 0.2)
      && !challenges.some((o) => o !== c && o.id === id && Math.abs(o.t - c.t) < 0.7)
      && near(id) < (c.t - t) * SPEED.max * 0.8);
    c.id = able.sort((p, q) => near(p) - near(q))[0] ?? null;
  };

  for (let i = 0; i < count; i++) {
    const t = i * STEP;
    while (resetIndex < resets.length && resets[resetIndex] <= t) {
      rosters.forEach((team, side) => team.forEach((id, k) => Object.assign(now[id], line(/** @type {Side} */ (side), k))));
      resetIndex++;
    }
    while (downIndex < downs.length && downs[downIndex].until < t) downIndex++;
    while (challengeIndex < challenges.length && challenges[challengeIndex].t - CHALLENGE_LEAD <= t) {
      const c = challenges[challengeIndex++];
      if (c.t > t) send(c, t);
    }
    const m = moveAt(t);
    const u = clamp((t - m.t0) / Math.max(0.01, m.t1 - m.t0), 0, 1);
    const b = { x: mix(m.a.x, m.b.x, u), y: mix(m.a.y, m.b.y, u) };
    const attacking = (u > 0.5 && m.b.id ? sideOf[m.b.id] : m.side) ?? null;
    const waiting = m.a.kind === "kickoff" && t < m.a.t + KICKOFF_SEC;
    for (const side of /** @type {Side[]} */ ([0, 1])) {
      const dir = attackDir(side);
      // Rotation : le premier au ballon, le deuxième en soutien, le dernier couvre.
      const busy = [m.from, m.to];
      const order = rosters[side].filter((id) => !(attacking === side && busy.includes(id)))
        .sort((p, q) => dist(now[p], b) - dist(now[q], b));
      const spots = attacking === side
        ? [{ x: b.x - dir * 0.22, y: b.y > 0 ? -0.4 : 0.4 }, { x: b.x - dir * 0.55, y: b.y * -0.25 }, { x: b.x - dir * 0.7, y: 0 }]
        : [{ x: b.x - dir * 0.17, y: b.y * 0.8 }, { x: mix(b.x, -dir * 0.92, 0.5), y: b.y * 0.35 + 0.12 }, { x: mix(b.x, -dir * 0.93, 0.86), y: b.y * 0.22 }];
      for (const id of rosters[side]) {
        const p = now[id];
        const list = touches[id];
        while (p.next < list.length && list[p.next].t < t - 1e-6) p.next++;
        const down = downs.slice(downIndex, downIndex + 8).find((d) => d.id === id && t > d.t && t <= d.until);
        if (down) {
          Object.assign(p, { x: -dir * 0.9, y: (rosters[side].indexOf(id) - 1) * 0.35, vx: 0, vy: 0 });
          track[id].set([p.x, p.y], i * 2);
          continue;
        }
        const want = spots[Math.max(0, order.indexOf(id))] ?? spots[2];
        /** @type {{ x: number, y: number, t: number } | null} */
        let date = list[p.next] ? { x: list[p.next].x - dir * REACH, y: list[p.next].y, t: list[p.next].t } : null;
        const hit = downs.slice(downIndex, downIndex + 8).find((d) => d.by === id && d.t >= t && d.t - t < 1.3);
        if (hit && (!date || date.t > hit.t)) date = { x: now[hit.id].x, y: now[hit.id].y, t: hit.t };
        const duel = challenges.slice(Math.max(0, challengeIndex - 8), challengeIndex).find((c) => c.id === id && c.t >= t);
        if (duel && (!date || date.t > duel.t)) date = duel;
        if (date && resets[resetIndex] !== undefined && date.t > resets[resetIndex]) date = null; // après le prochain engagement
        const left = date ? date.t - t : 0;
        let vx = 0;
        let vy = 0;
        let grip = 3;
        if (date && left <= clamp(dist(p, date) / SPEED.cruise, 0.5, 3)) {
          vx = (date.x - p.x) / Math.max(STEP, left);
          vy = (date.y - p.y) / Math.max(STEP, left);
          grip = left < 0.6 ? 10 : 6;
        } else if (!waiting) {
          vx = (clamp(want.x, -0.95, 0.95) - p.x) * 1.1;
          vy = (clamp(want.y, -0.84, 0.84) - p.y) * 1.1;
          for (const other of ids) {
            const d = dist(p, now[other]);
            if (other !== id && d < 0.2 && d > 0) {
              vx += ((p.x - now[other].x) / d) * (0.2 - d) * 6;
              vy += ((p.y - now[other].y) / d) * (0.2 - d) * 6;
            }
          }
          const v = Math.hypot(vx, vy);
          if (v > SPEED.cruise) [vx, vy] = [(vx / v) * SPEED.cruise, (vy / v) * SPEED.cruise];
        }
        const v = Math.hypot(vx, vy);
        if (v > SPEED.max) [vx, vy] = [(vx / v) * SPEED.max, (vy / v) * SPEED.max];
        track[id].set([p.x, p.y], i * 2);
        const k = Math.min(1, grip * STEP);
        p.vx += (vx - p.vx) * k;
        p.vy += (vy - p.vy) * k;
        p.x = clamp(p.x + p.vx * STEP, -0.97, 0.97);
        p.y = clamp(p.y + p.vy * STEP, -0.88, 0.88);
      }
    }
  }

  /** @type {Record<string, { t: number, z: number }[]>} */
  const jumps = Object.fromEntries(ids.map((id) => [id, [...touches[id], ...challenges.filter((c) => c.id === id)].filter((n) => n.z).sort((p, q) => p.t - q.t)]));
  /** Hauteur d'un joueur : il saute avant sa touche en l'air ou son duel, puis retombe. */
  const heightAt = (/** @type {string} */ id, /** @type {number} */ t) => {
    let z = 0;
    for (const n of jumps[id]) {
      if (n.t > t + 0.8) break;
      if (n.t < t - 0.9) continue;
      const u = t <= n.t ? (n.t - t) / (0.3 + n.z * 0.6) : (t - n.t) / (0.35 + n.z * 0.7);
      if (u < 1) z = Math.max(z, n.z * (1 - u * u));
    }
    return z;
  };

  const playerAt = (/** @type {string} */ id, /** @type {number} */ t) => {
    const f = clamp(t / STEP, 0, count - 1);
    const i = Math.min(count - 2, Math.floor(f + 1e-6));
    const u = clamp(f - i, 0, 1);
    const d = track[id];
    const [x0, y0, x1, y1] = [d[i * 2], d[i * 2 + 1], d[i * 2 + 2], d[i * 2 + 3]];
    const jump = Math.hypot(x1 - x0, y1 - y0) > SPEED.max * STEP * 1.6; // remise en jeu ou réapparition : pas de glissade
    const v = jump ? (u > 0.01 ? 1 : 0) : u;
    return { x: mix(x0, x1, v), y: mix(y0, y1, v), z: heightAt(id, t), dead: downs.some((q) => q.id === id && t > q.t && t < q.until) };
  };

  const ballAt = (/** @type {number} */ t) => {
    const m = moveAt(t);
    if (m.kind === "reset") return t < m.t1 ? m.a : m.b;
    const u = clamp((t - m.t0) / Math.max(0.01, m.t1 - m.t0), 0, 1);
    if (m.kind === "carry" && m.from) {
      // Le ballon reste devant la voiture qui le conduit, et passe exactement par les deux touches.
      const [p, p0, p1] = [playerAt(m.from, t), playerAt(m.from, m.t0), playerAt(m.from, m.t1)];
      return { x: clamp(p.x + mix(m.a.x - p0.x, m.b.x - p1.x, u), -0.98, 0.98), y: clamp(p.y + mix(m.a.y - p0.y, m.b.y - p1.y, u), -0.9, 0.9), z: p.z };
    }
    if (m.a.kind === "kickoff") return m.a;
    return alongMove(m, travel(u));
  };

  return { moves, challenges: challenges.filter((c) => c.id), chances, playerAt, ballAt, moveAt };
}

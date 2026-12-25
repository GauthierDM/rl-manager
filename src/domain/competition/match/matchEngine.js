// @ts-check
// Moteur de match : simule une manche de Rocket League sous forme de timeline.
// Pur (aucun accès à state ni au DOM) : le vainqueur est décidé avant, par les ratings (season/series.js),
// le moteur raconte une manche cohérente avec ce résultat et avec les stats des joueurs.
import { pickByWeight, randInt } from "../../../shared/random.js";
import { TACTICS } from "../../rules/matchRules.js";

/** @typedef {import("../../../shared/random.js").Rng} Rng */
/**
 * @typedef {{ id: string, name: string, stats: Record<string, number>, r: number }} EnginePlayer
 * @typedef {"pro" | "academie" | "amateur"} DemoLevel
 * @typedef {{ id: string, players: EnginePlayer[], level?: DemoLevel }} EngineTeam
 * @typedef {"goal" | "save" | "shot" | "demo" | "overtime" | "end"} GameEventType
 * @typedef {{
 *   t: number, type: GameEventType, side: 0 | 1, playerId?: string, assistId?: string | null,
 *   victimId?: string, scoreA?: number, scoreB?: number
 * }} GameEvent
 * @typedef {{ t: number, x: number, y: number }} BallKey
 * @typedef {{ goals: number, assists: number, saves: number, shots: number, demos: number, score: number }} PlayerLine
 * @typedef {{
 *   aWins: boolean, scoreA: number, scoreB: number, overtime: boolean, duration: number,
 *   events: GameEvent[], ball: BallKey[] | null, lines: Record<string, PlayerLine>,
 *   rosters: [string[], string[]], mvpId: string
 * }} GameReport
 */

/** Durée réglementaire d'une manche, en secondes. */
export const REGULATION_SEC = 300;
/** Points du tableau de score RL par action. */
export const SCORE_POINTS = { goal: 100, assist: 50, save: 50, shot: 20, demo: 15 };
/** Réglages de la distribution des scores (calés sur les moyennes RLCS : ~3 buts pour le vainqueur). */
const SCORE_TUNING = { winnerMean: 2.9, gapEffect: 0.08, spread: 1.3, maxGoals: 7, overtimeBase: 0.2, assistChance: 0.7 };
/** Pas de temps minimal entre deux buts (replay + coup d'envoi). */
const KICKOFF_GAP = 7;

const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => Math.min(hi, Math.max(lo, v));
/** Loi normale approchée (somme de 3 uniformes). */
const normal = (/** @type {Rng} */ rng, /** @type {number} */ mean, /** @type {number} */ sd) =>
  mean + (rng() + rng() + rng() - 1.5) * 2 * sd;

/**
 * Score final. gap = note moyenne du vainqueur - note du perdant (négatif en cas de surprise).
 * En prolongation, la réglementaire finit à égalité et le vainqueur marque le but en or.
 */
export function drawScore(/** @type {Rng} */ rng, /** @type {number} */ gap) {
  const t = SCORE_TUNING;
  const overtime = rng() < t.overtimeBase * Math.exp(-Math.abs(gap) / 10);
  const winner = clamp(Math.round(normal(rng, t.winnerMean + gap * t.gapEffect, t.spread)), 1, t.maxGoals);
  if (overtime) return { winner, loser: winner - 1, overtime };
  let loser = randInt(rng, 0, winner - 1);
  if (gap > 4 && loser > 0 && rng() < 0.4) loser--; // une équipe nettement meilleure encaisse moins
  return { winner, loser, overtime };
}

/** n instants triés dans [from, to], espacés d'au moins gap secondes. */
function spacedTimes(/** @type {Rng} */ rng, /** @type {number} */ n, /** @type {number} */ from, /** @type {number} */ to, /** @type {number} */ gap) {
  const free = Math.max(0, to - from - gap * Math.max(0, n - 1));
  const raw = Array.from({ length: n }, () => rng() * free).sort((x, y) => x - y);
  return raw.map((v, i) => Math.round((from + v + i * gap) * 10) / 10);
}

// Poids des actions : élevés à une puissance pour que les meilleurs joueurs ressortent nettement.
const attackWeight = (/** @type {EnginePlayer} */ p) => Math.pow((p.stats.attack + p.stats.mechanics) / 2 + (p.r - 70) * 0.5, 3);
const playmakingWeight = (/** @type {EnginePlayer} */ p) => Math.pow((p.stats.gameSpeed + p.stats.mental) / 2, 3);
const saveWeight = (/** @type {EnginePlayer} */ p) => Math.pow((p.stats.goalkeeping + p.stats.defense) / 2, 3);

/**
 * Démos par équipe et par manche de 5 minutes, d'après les replays : pros récents 9,2 par manche (4,6 par équipe),
 * C3 / GC1 7,6 (3,8 par équipe). Amateurs (tier 2/3) : un peu moins que les académies.
 */
export const DEMOS_PER_TEAM = { pro: 4.6, academie: 3.8, amateur: 3.4 };
/** Dispersion des démos d'une manche à l'autre (loi gamma-Poisson : plus large qu'une Poisson). */
const DEMO_SHAPE = 6;

/** Style personnel du joueur (stable d'une manche à l'autre) : quelques démolisseurs, beaucoup de joueurs discrets. */
function demoStyle(/** @type {string} */ id) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  const u = ((h >>> 0) % 10000) / 10000;
  return Math.exp(1.1 * (u - 0.5) * 2); // de 0,33 à 3
}

/** Poids d'un joueur pour les démos : joueurs rapides et offensifs plutôt que gardiens, puis style personnel. */
const demoWeight = (/** @type {EnginePlayer} */ p) =>
  Math.exp(((p.stats.gameSpeed + p.stats.attack) / 2 - (p.stats.goalkeeping + p.stats.defense) / 2) / 8) * demoStyle(p.id);

/** Nombre de démos d'une équipe : loi gamma-Poisson de moyenne mean. */
function drawDemos(/** @type {Rng} */ rng, /** @type {number} */ mean) {
  let gamma = 0;
  for (let i = 0; i < DEMO_SHAPE; i++) gamma -= Math.log(1 - rng());
  const lambda = (mean * gamma) / DEMO_SHAPE;
  let count = 0;
  let product = rng();
  const limit = Math.exp(-lambda);
  while (product > limit && count < 40) {
    count++;
    product *= rng();
  }
  return count;
}

/**
 * Simule une manche.
 * level : niveau par défaut des deux équipes pour les démos (une équipe peut avoir le sien).
 * @param {{ teams: [EngineTeam, EngineTeam], aWins: boolean, avgA: number, avgB: number, withBall?: boolean, level?: DemoLevel, demolisher?: string | null }} input
 *   demolisher : joueur désigné pour démolir (consigne de l'utilisateur)
 * @param {Rng} [rng]
 * @returns {GameReport}
 */
export function simulateGame({ teams, aWins, avgA, avgB, withBall = false, level = "pro", demolisher = null }, rng = Math.random) {
  const winSide = aWins ? 0 : 1;
  const gap = aWins ? avgA - avgB : avgB - avgA;
  const { winner, loser, overtime } = drawScore(rng, gap);

  // Ordre des buts : mélange des buts réglementaires, puis le but en or éventuel.
  /** @type {(0 | 1)[]} */
  const sides = [...Array(overtime ? winner - 1 : winner).fill(winSide), ...Array(loser).fill(1 - winSide)];
  for (let i = sides.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [sides[i], sides[j]] = [sides[j], sides[i]];
  }
  const times = spacedTimes(rng, sides.length, 6, REGULATION_SEC - 1, KICKOFF_GAP);
  const otLength = overtime ? Math.round(clamp(-Math.log(1 - rng()) * 80, 5, 600)) : 0;
  if (overtime) {
    sides.push(/** @type {0 | 1} */ (winSide));
    times.push(REGULATION_SEC + otLength);
  }
  const duration = REGULATION_SEC + otLength;

  /** @type {Record<string, PlayerLine>} */
  const lines = {};
  for (const team of teams) for (const p of team.players) lines[p.id] = { goals: 0, assists: 0, saves: 0, shots: 0, demos: 0, score: 0 };
  const credit = (/** @type {string} */ id, /** @type {keyof typeof SCORE_POINTS} */ action) => {
    const key = /** @type {"goals" | "assists" | "saves" | "shots" | "demos"} */ (action === "goal" ? "goals" : `${action}s`);
    lines[id][key]++;
    lines[id].score += SCORE_POINTS[action];
  };

  /** @type {GameEvent[]} */
  const events = [];
  const score = [0, 0];
  sides.forEach((side, i) => {
    const team = teams[side];
    const scorer = pickByWeight(rng, team.players, attackWeight);
    const mates = team.players.filter((p) => p.id !== scorer.id);
    const assist = mates.length && rng() < SCORE_TUNING.assistChance ? pickByWeight(rng, mates, playmakingWeight) : null;
    score[side]++;
    credit(scorer.id, "goal");
    credit(scorer.id, "shot");
    if (assist) credit(assist.id, "assist");
    if (overtime && i === sides.length - 1) events.push({ t: REGULATION_SEC, type: "overtime", side });
    events.push({ t: times[i], type: "goal", side, playerId: scorer.id, assistId: assist?.id ?? null, scoreA: score[0], scoreB: score[1] });
  });

  // Arrêts : plus nombreux face à une équipe offensive. Chaque arrêt est aussi un tir adverse.
  const goalTimes = events.filter((e) => e.type === "goal").map((e) => e.t);
  const busy = (/** @type {number} */ t) => goalTimes.some((g) => t > g - 4 && t < g + KICKOFF_GAP);
  const freeTime = () => {
    for (let k = 0; k < 20; k++) {
      const t = Math.round(rng() * (duration - 4) * 10) / 10 + 2;
      if (!busy(t)) return t;
    }
    return Math.round(rng() * duration * 10) / 10;
  };
  for (const side of /** @type {(0 | 1)[]} */ ([0, 1])) {
    const defenders = teams[side];
    const attackers = teams[1 - side];
    const pressure = (side === 0 ? avgB - avgA : avgA - avgB) / 6;
    const saves = clamp(Math.round(normal(rng, 2.5 + pressure, 1.4)), 0, 9);
    for (let i = 0; i < saves; i++) {
      const saver = pickByWeight(rng, defenders.players, saveWeight);
      const shooter = pickByWeight(rng, attackers.players, attackWeight);
      credit(saver.id, "save");
      credit(shooter.id, "shot");
      events.push({ t: freeTime(), type: "save", side, playerId: saver.id, victimId: shooter.id });
    }
    const misses = randInt(rng, 1, 4);
    for (let i = 0; i < misses; i++) {
      const shooter = pickByWeight(rng, attackers.players, attackWeight);
      credit(shooter.id, "shot");
      events.push({ t: freeTime(), type: "shot", side: /** @type {0 | 1} */ (1 - side), playerId: shooter.id });
    }
  }

  // Démos : nombre selon le niveau de l'équipe (prolongation au prorata), réparties selon le profil des joueurs.
  for (const side of /** @type {(0 | 1)[]} */ ([0, 1])) {
    const victims = teams[1 - side].players;
    if (!teams[side].players.length || !victims.length) continue;
    const mean = DEMOS_PER_TEAM[teams[side].level ?? level] * (duration / REGULATION_SEC);
    const demos = drawDemos(rng, mean);
    for (let i = 0; i < demos; i++) {
      const attacker = pickByWeight(rng, teams[side].players, (p) => demoWeight(p) * (p.id === demolisher ? TACTICS.demoFactor : 1));
      const victim = victims[Math.floor(rng() * victims.length)];
      credit(attacker.id, "demo");
      events.push({ t: freeTime(), type: "demo", side, playerId: attacker.id, victimId: victim.id });
    }
  }

  events.push({ t: duration, type: "end", side: /** @type {0 | 1} */ (winSide), scoreA: score[0], scoreB: score[1] });
  events.sort((x, y) => x.t - y.t || (x.type === "overtime" ? -1 : 0));

  const winners = teams[winSide].players;
  const mvpId = winners.reduce((best, p) => (lines[p.id].score > lines[best.id].score ? p : best), winners[0]).id;

  return {
    aWins,
    scoreA: score[0],
    scoreB: score[1],
    overtime,
    duration,
    events,
    ball: withBall ? ballTrack(rng, events, duration, avgA - avgB) : null,
    lines,
    rosters: [teams[0].players.map((p) => p.id), teams[1].players.map((p) => p.id)],
    mvpId,
  };
}

/** Sens d'attaque : l'équipe A attaque vers x = +1, l'équipe B vers x = -1. */
export const attackDir = (/** @type {0 | 1} */ side) => (side === 0 ? 1 : -1);

/**
 * Trajectoire du ballon (images clés) pour l'affichage en direct.
 * Le ballon erre entre les actions, avec une dérive vers le camp de l'équipe la plus faible,
 * puis rejoint la cage au moment des buts, des arrêts et des tirs.
 * @param {Rng} rng
 * @param {GameEvent[]} events
 * @param {number} duration
 * @param {number} edgeA avance de l'équipe A en note moyenne
 * @returns {BallKey[]}
 */
export function ballTrack(rng, events, duration, edgeA) {
  const drift = clamp(edgeA / 40, -0.12, 0.12);
  /** @type {{ from: number, to: number }[]} */
  const reserved = [];
  /** @type {BallKey[]} */
  const anchors = [{ t: 0, x: 0, y: 0 }];
  const y = () => (rng() - 0.5) * 0.5;

  for (const e of events) {
    const dir = attackDir(e.side);
    if (e.type === "goal") {
      const gy = y() * 0.5;
      anchors.push({ t: e.t - 5, x: dir * 0.35, y: y() * 1.6 }, { t: e.t - 2.5, x: dir * 0.72, y: gy * 2 }, { t: e.t, x: dir * 1.04, y: gy });
      anchors.push({ t: e.t + 0.05, x: 0, y: 0 }, { t: e.t + 1.5, x: 0, y: 0 }); // coup d'envoi
      reserved.push({ from: e.t - 6, to: e.t + 2 });
    } else if (e.type === "save") {
      // side = équipe qui défend : le ballon arrive devant sa cage puis est dégagé.
      const own = -dir;
      anchors.push({ t: e.t - 2, x: own * 0.6, y: y() * 1.4 }, { t: e.t, x: own * 0.9, y: y() }, { t: e.t + 2, x: own * 0.45, y: y() * 1.8 });
      reserved.push({ from: e.t - 3, to: e.t + 2.5 });
    } else if (e.type === "shot") {
      anchors.push({ t: e.t - 1.5, x: dir * 0.65, y: y() }, { t: e.t, x: dir * 0.98, y: (rng() < 0.5 ? -1 : 1) * (0.35 + rng() * 0.3) });
      reserved.push({ from: e.t - 2.5, to: e.t + 0.5 });
    } else if (e.type === "overtime") {
      anchors.push({ t: e.t, x: 0, y: 0 }, { t: e.t + 1.5, x: 0, y: 0 });
      reserved.push({ from: e.t - 1, to: e.t + 2 });
    }
  }

  // Errance : marche aléatoire toutes les 2,5 à 4,5 s, hors des fenêtres réservées aux actions.
  let x = 0;
  for (let t = 2; t < duration; t += 2.5 + rng() * 2) {
    x = clamp(x + (rng() - 0.5) * 0.7 + drift, -0.8, 0.8);
    if (!reserved.some((r) => t > r.from && t < r.to)) anchors.push({ t, x, y: (rng() - 0.5) * 1.5 });
  }
  anchors.push({ t: duration, x: anchors.at(-1)?.x ?? 0, y: 0 });
  return anchors
    .filter((k) => k.t >= 0 && k.t <= duration)
    .sort((p, q) => p.t - q.t)
    .map((k) => ({ t: Math.round(k.t * 100) / 100, x: Math.round(clamp(k.x, -1.05, 1.05) * 1000) / 1000, y: Math.round(clamp(k.y, -0.9, 0.9) * 1000) / 1000 }));
}

/**
 * Temps morts d'une série : une équipe qui perd deux manches de suite demande un temps mort
 * avant la manche suivante (une fois par série). Pour l'équipe de l'utilisateur, le coach le demande à sa place s'il ne
 * l'a pas fait (app/liveSeason.js).
 * @param {{ aWins: boolean }[]} games
 * @returns {{ beforeGame: number, side: 0 | 1 }[]}
 */
export function seriesTimeouts(games) {
  /** @type {{ beforeGame: number, side: 0 | 1 }[]} */
  const out = [];
  const used = [false, false];
  for (let i = 2; i < games.length; i++) {
    const lost = (/** @type {0 | 1} */ side) => [games[i - 1], games[i - 2]].every((g) => g.aWins === (side === 1));
    for (const side of /** @type {(0 | 1)[]} */ ([0, 1])) {
      if (!used[side] && lost(side)) {
        used[side] = true;
        out.push({ beforeGame: i, side });
      }
    }
  }
  return out;
}

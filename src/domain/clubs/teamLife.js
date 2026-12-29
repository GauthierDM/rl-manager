// @ts-check
// Vie de l'équipe (docs/design.md, section 15) : entraînement et fatigue, entente du trio, capitaine, discussions, promesses,
// forme du moment. Seule l'équipe de l'utilisateur est concernée, sauf la forme, notée pour tous les joueurs.
// État : career.teamLife = { captainId, chemistry, promises, talked } ; sur le joueur : fatigue, training, recent.
import { TEAM_LIFE, TRAINING_STATS } from "../rules/teamLifeRules.js";
import { MAX_RATING } from "../rules/playerRules.js";
import { NATIONALITY_LANGUAGES } from "../players/languages.js";
import { nationalityOf } from "../players/nationality.js";
import { ovrOf } from "../players/players.js";
import { moraleOf } from "../players/morale.js";
import { traitOf } from "../players/personality.js";

/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {Player & { fatigue?: number, training?: { load: string, focus: string | null }, recent?: number[], morale?: number, injury?: any }} LifePlayer */
/** @typedef {{ playerId: string, kind: "starter" | "major", season: number, left: number, missed: number, split?: number }} Promise_ */
/**
 * @typedef {{ captainId: string | null, chemistry: { key: string, events: number } | null, promises: Promise_[], talked: string[] }} TeamLife
 *   talked : joueurs déjà vus depuis le dernier événement
 */

const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => Math.max(lo, Math.min(hi, v));
const life = (/** @type {Player} */ p) => /** @type {LifePlayer} */ (p);

/** @returns {TeamLife} */
export const teamLifeOf = (/** @type {any} */ career) => (career.teamLife ??= { captainId: null, chemistry: null, promises: [], talked: [] });

/**
 * Capitaine obligatoire avant de jouer (Gauthier, 29/12/2026). Seules les carrières créées depuis (captainRequired) sont
 * concernées : une partie en cours n'est jamais bloquée.
 */
export const needsCaptain = (/** @type {any} */ career, /** @type {{ playerIds: string[] }} */ team) =>
  Boolean(career.captainRequired) && !team.playerIds.includes(career.teamLife?.captainId);

// ---------- Entraînement et fatigue ----------

export const fatigueOf = (/** @type {Player} */ p) => life(p).fatigue ?? 0;
export const trainingOf = (/** @type {Player} */ p) => life(p).training ?? { load: "normal", focus: null };

/** Malus de note de match d'un joueur fatigué. */
export function fatigueMalus(/** @type {Player} */ p) {
  const F = TEAM_LIFE.fatigue;
  return (Math.max(0, fatigueOf(p) - F.from) / (100 - F.from)) * F.maxMalus;
}

/** Règle l'entraînement d'un joueur de l'utilisateur. */
export function setTraining(/** @type {Player} */ p, /** @type {{ load?: string, focus?: string | null }} */ change) {
  const next = { ...trainingOf(p), ...change };
  if (!(next.load in TEAM_LIFE.loads) || (next.focus && !TRAINING_STATS.includes(next.focus))) return { error: "Unknown training." };
  life(p).training = next;
  return null;
}

/** Une semaine d'entraînement : fatigue, progrès éventuel, burn-out. Renvoie ce qui s'est passé. */
function train(/** @type {LifePlayer} */ p, /** @type {number} */ games, /** @type {() => number} */ rng, { gainFactor = 1, recovery = 0, burnoutFactor = 1, extraFatigue = 0 } = {}) {
  const F = TEAM_LIFE.fatigue;
  const { load, focus } = trainingOf(p);
  const L = TEAM_LIFE.loads[load] ?? TEAM_LIFE.loads.normal;
  p.fatigue = Math.round(clamp(fatigueOf(p) + games * F.perGame + L.fatigue - recovery + extraFatigue, 0, 100));
  const gained = Boolean(focus) && rng() < L.gain * gainFactor && (focus === "pressure" || ovrOf(p) < p.potential) && p.stats[focus ?? ""] < MAX_RATING;
  if (gained && focus) p.stats[focus] += 1;
  if (p.fatigue >= F.burnoutFrom && !p.injury && rng() < F.burnoutChance * burnoutFactor) {
    p.injury = { eventsLeft: F.burnoutEvents, illness: true, burnout: true };
    p.fatigue = 40;
    return { gained: gained ? focus : null, burnout: true };
  }
  return { gained: gained ? focus : null, burnout: false };
}

// ---------- Entente ----------

/** Langues parlées par un joueur. */
export const languagesOf = (/** @type {Player} */ p) => NATIONALITY_LANGUAGES[nationalityOf(/** @type {any} */ (p))] ?? [];

/** Langues communes à tous les joueurs, l'anglais compris si tous le parlent. */
export const sharedLanguages = (/** @type {Player[]} */ players) =>
  players.length ? languagesOf(players[0]).filter((l) => players.every((p) => languagesOf(p).includes(l))) : [];

/** Affinité de deux joueurs, de −1 (rivaux) à 1 (amis) : toujours la même pour une paire, meilleure avec une langue commune. */
export function affinity(/** @type {Player} */ a, /** @type {Player} */ b) {
  let h = 2166136261;
  for (const c of [a.id, b.id].sort().join("|")) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const base = (((h >>> 0) % 1000) / 1000) * 1.6 - 0.8;
  return clamp(base + (sharedLanguages([a, b]).length ? 0.2 : -0.1), -1, 1);
}

/** Paires d'un trio, avec leur affinité. */
export const pairsOf = (/** @type {Player[]} */ trio) =>
  trio.flatMap((a, i) => trio.slice(i + 1).map((b) => ({ a, b, value: affinity(a, b) })));

const trioKey = (/** @type {string[]} */ ids) => [...ids].sort().join("|");

/** Événements d'entente d'un trio : un changement de joueur en fait perdre une bonne partie. */
export function chemistryEvents(/** @type {TeamLife} */ team, /** @type {string[]} */ lineup) {
  const C = TEAM_LIFE.chemistry;
  if (!team.chemistry) return C.start;
  if (team.chemistry.key === trioKey(lineup)) return team.chemistry.events;
  const before = new Set(team.chemistry.key.split("|"));
  return Math.floor(team.chemistry.events * C.keepPerMate * lineup.filter((id) => before.has(id)).length);
}

/** Entente du trio en points de note d'équipe. */
export function chemistryBonus(/** @type {TeamLife} */ team, /** @type {Player[]} */ trio) {
  const C = TEAM_LIFE.chemistry;
  const time = C.min + (C.max - C.min) * (Math.min(C.full, chemistryEvents(team, trio.map((p) => p.id))) / C.full);
  const pairs = pairsOf(trio);
  return time + (pairs.reduce((s, x) => s + x.value, 0) / Math.max(1, pairs.length)) * C.affinity;
}

// ---------- Capitaine et moral ----------

export const captainBonus = (/** @type {Player | undefined} */ p, /** @type {number} */ pressure) =>
  p ? clamp((p.stats.mental - TEAM_LIFE.captain.from) / TEAM_LIFE.captain.per, -TEAM_LIFE.captain.max, TEAM_LIFE.captain.max) * (pressure > 0 ? 2 : 1) : 0;

/**
 * Points de note de l'équipe de l'utilisateur : entente, capitaine sur le terrain, moral du trio (0 pour les autres équipes).
 * @param {any} career
 * @param {string} teamId
 * @param {Player[]} trio
 * @param {number} pressure
 */
export function teamLifeBonus(career, teamId, trio, pressure) {
  if (!career || career.userTeamId !== teamId || !trio.length) return 0;
  const team = teamLifeOf(career);
  // Entente mesurée par rapport à celle d'un trio ordinaire : une équipe qui n'y touche pas joue comme avant.
  const morale = (trio.reduce((s, p) => s + moraleOf(p), 0) / trio.length - 50) / 50;
  return chemistryBonus(team, trio) + captainBonus(trio.find((p) => p.id === team.captainId), pressure) + morale * TEAM_LIFE.morale.max;
}

// ---------- Discussions et promesses ----------

const addMorale = (/** @type {Player} */ p, /** @type {number} */ delta) => {
  life(p).morale = Math.round(clamp(moraleOf(p) + delta, 0, 100));
};

/**
 * Discussion avec un joueur : le rassurer, le féliciter, le recadrer, lui promettre une place ou un Major.
 * @param {any} career
 * @param {Player} p
 * @param {"reassure" | "praise" | "scold" | "promiseStarter" | "promiseMajor"} kind
 * @param {() => number} [rng]
 * @returns {{ error: string } | { result: string, delta: number }}
 */
export function talkTo(career, p, kind, rng = Math.random) {
  const team = teamLifeOf(career);
  if (team.talked.includes(p.id)) return { error: "You already talked to him since the last event." };
  const T = TEAM_LIFE.talks;
  const before = moraleOf(p);
  let result = "He feels better.";
  if (kind === "reassure" || kind === "praise") {
    // Féliciter un joueur en méforme sonne faux ; rassurer un joueur au sommet ne sert à rien.
    const note = life(p).recent?.at(-1);
    if (kind === "praise" && note != null && note < 5.5) {
      addMorale(p, -3);
      result = "He knows he played badly: it sounds fake.";
    } else if (before >= T.coldAbove) result = "He was already in high spirits.";
    else addMorale(p, T[kind]);
  } else if (kind === "scold") {
    const good = rng() < T.scold.goodChance[traitOf(p)];
    addMorale(p, good ? T.scold.good : T.scold.bad);
    result = good ? "He takes it well and wants to react." : "He takes it badly.";
  } else {
    const promise = kind === "promiseStarter" ? "starter" : "major";
    if (team.promises.some((x) => x.playerId === p.id)) return { error: "You already made him a promise." };
    addMorale(p, TEAM_LIFE.promises.made);
    team.promises.push({ playerId: p.id, kind: promise, season: career.season, left: TEAM_LIFE.promises.starterEvents, missed: 0 });
    result = promise === "starter" ? "He counts on it: he must start the next {n} events." : "He counts on it: the team must reach the next Major.";
  }
  team.talked.push(p.id);
  return { result, delta: moraleOf(p) - before };
}

/** Promesses arrivées à échéance après un événement. */
function settlePromises(/** @type {any} */ career, /** @type {{ playerIds: string[], id: string }} */ team, /** @type {Record<string, Player>} */ players, /** @type {{ kind: string, field: string[] | null, starters: Set<string> }} */ event) {
  const P = TEAM_LIFE.promises;
  const lifeState = teamLifeOf(career);
  /** @type {{ playerId: string, kind: string, kept: boolean }[]} */
  const settled = [];
  lifeState.promises = lifeState.promises.filter((promise) => {
    const p = players[promise.playerId];
    if (!p || !team.playerIds.includes(p.id)) return false; // parti : la promesse n'a plus d'objet
    /** @type {boolean | null} */
    let kept = null;
    if (promise.kind === "starter" && event.kind !== "window") {
      // Blessé : l'événement ne compte pas.
      if (life(p).injury && !event.starters.has(p.id)) return true;
      if (!event.starters.has(p.id)) promise.missed++;
      promise.left--;
      if (promise.missed > P.maxMissed) kept = false;
      else if (promise.left <= 0) kept = true;
    } else if (promise.kind === "major" && event.kind === "major") kept = Boolean(event.field?.includes(team.id));
    if (kept === null) return true;
    addMorale(p, kept ? P.kept : P.broken);
    if (!kept) for (const id of team.playerIds) if (id !== p.id && players[id]) addMorale(players[id], P.brokenTeam);
    settled.push({ playerId: p.id, kind: promise.kind, kept });
    return false;
  });
  return settled;
}

// ---------- Après un événement ----------

/** Note de chaque joueur sur l'événement qui vient de finir : sa forme du moment. */
export function recordForm(/** @type {Record<string, Player>} */ players, /** @type {Record<string, any>} */ after, /** @type {Record<string, any>} */ before) {
  for (const [id, s] of Object.entries(after)) {
    const games = s.games - (before[id]?.games ?? 0);
    const p = players[id];
    if (!p || games <= 0) continue;
    const note = (s.score - (before[id]?.score ?? 0)) / games;
    life(p).recent = [...(life(p).recent ?? []), Math.round(note * 10) / 10].slice(-TEAM_LIFE.recent);
  }
}

/**
 * Après un événement (ou la fenêtre entre les splits) : entraînement, fatigue, entente, promesses.
 * @param {any} career
 * @param {{ teams: { id: string, playerIds: string[] }[], players: Record<string, Player> }} world
 * @param {{ kind: string, field: string[] | null, games: Record<string, number>, lineup: string[] }} event games : manches jouées par joueur
 * @param {{ rng?: () => number, gainFactor?: number, recovery?: number, burnoutFactor?: number, extraFatigue?: number, moraleGain?: number }} [options]
 *   effets du bureau du club (clubOffice.js) : installations, stage, préparateur mental
 * @returns {{ gains: { playerId: string, stat: string }[], burnouts: string[], promises: { playerId: string, kind: string, kept: boolean }[] }}
 */
export function afterEvent(career, { teams, players }, event, { rng = Math.random, moraleGain = 0, ...effects } = {}) {
  const team = teams.find((t) => t.id === career.userTeamId);
  /** @type {{ gains: { playerId: string, stat: string }[], burnouts: string[], promises: any[] }} */
  const report = { gains: [], burnouts: [], promises: [] };
  if (!team) return report;
  const own = new Set(team.playerIds);
  // Joueur parti : sa fatigue et son programme restent à l'ancien club.
  for (const p of Object.values(players)) if (!own.has(p.id) && life(p).fatigue != null) { delete life(p).fatigue; delete life(p).training; }
  const state = teamLifeOf(career);
  state.talked = [];
  if (event.kind === "window") {
    for (const id of team.playerIds) if (players[id]) life(players[id]).fatigue = Math.max(0, fatigueOf(players[id]) - TEAM_LIFE.fatigue.window);
    return report;
  }
  for (const id of team.playerIds) {
    const p = players[id];
    if (!p) continue;
    const { gained, burnout } = train(life(p), event.games[id] ?? 0, rng, effects);
    if (moraleGain) addMorale(p, moraleGain);
    if (gained) report.gains.push({ playerId: id, stat: gained });
    if (burnout) report.burnouts.push(id);
  }
  const events = chemistryEvents(state, event.lineup);
  state.chemistry = { key: trioKey(event.lineup), events: Math.min(TEAM_LIFE.chemistry.full, events + 1) };
  report.promises = settlePromises(career, team, players, { ...event, starters: new Set(event.lineup) });
  if (state.captainId && !own.has(state.captainId)) state.captainId = null;
  return report;
}

/** Intersaison : tout le monde se repose. */
export function restEveryone(/** @type {Record<string, Player>} */ players) {
  for (const p of Object.values(players)) if (life(p).fatigue != null) life(p).fatigue = 0;
}

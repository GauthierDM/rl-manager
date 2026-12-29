// @ts-check
// Tournois hors circuit, à l'intersaison (docs/design.md, section 21) : 1v1, 2v2, Coupe d'été sur invitation, et Coupe des
// nations une saison sur deux. Ni points ni moral en jeu, mais de l'argent, des supporters et un peu de fatigue.
// État : career.offCircuit = { season, events }. Un tournoi pas joué avant la saison se joue sans l'utilisateur.
import { ovrOf, isOrg } from "../players/players.js";
import { nationalityOf } from "../players/nationality.js";
import { teamRating, lineupIds } from "../clubs/lineup.js";
import { isInjured } from "../players/injuries.js";
import { nationTeams, openQualification, playKnockout, playMatchday, playQualification, playSeries, startFinals } from "./nationsCup.js";

/** @typedef {"solo" | "duo" | "summer" | "nations"} EventId */
/** @typedef {{ key: string, name: string, playerIds: string[], teamId: string | null, rating: number, mine: boolean, coached?: boolean }} Entry */
/** @typedef {{ round: number, a: number, b: number, sa: number, sb: number }} CupMatch a, b : rang dans entries */
/** @typedef {{ id: EventId, done: boolean, entries: Omit<Entry, "rating">[], matches: CupMatch[], ranking: number[], prize: number, alive?: number[] }} CupEvent alive : Coupe des nations en cours, jouée tour par tour (national.js) */

/** spread : hasard ajouté à la note de chaque manche ; prizes : par place ($K). */
export const OFF_CIRCUIT = /** @type {Record<EventId, { size: number, bestOf: number, spread: number, prizes: number[], fans: number, fatigue: number, picks: number }>} */ ({
  solo: { size: 16, bestOf: 5, spread: 14, prizes: [20, 10, 5, 5], fans: 2, fatigue: 6, picks: 1 },
  duo: { size: 16, bestOf: 5, spread: 9, prizes: [40, 20, 10, 10], fans: 2, fatigue: 6, picks: 2 },
  summer: { size: 8, bestOf: 7, spread: 5, prizes: [150, 80, 40, 40], fans: 4, fatigue: 10, picks: 0 },
  nations: { size: 48, bestOf: 5, spread: 6, prizes: [], fans: 0, fatigue: 5, picks: 0 },
});
const mean = (/** @type {number[]} */ l) => l.reduce((s, x) => s + x, 0) / Math.max(1, l.length);
/** Niveau en 1v1 et 2v2 : la technique d'abord, puis l'attaque et les arrêts. */
export const soloRating = (/** @type {any} */ p) => p.stats.mechanics * 0.5 + p.stats.attack * 0.25 + p.stats.goalkeeping * 0.25;

/** Ouvre les tournois de l'intersaison. */
export function openOffCircuit(/** @type {any} */ career, /** @type {string[]} */ worldsRanking) {
  const ids = /** @type {EventId[]} */ (["solo", "duo", "summer", ...(career.season % 2 === 0 ? ["nations"] : [])]);
  career.offCircuit = { season: career.season, invited: worldsRanking.slice(0, 12), events: ids.map((id) => ({ id, done: false, entries: [], matches: [], ranking: [], prize: 0 })) };
}

/** L'utilisateur peut-il engager son équipe ? Coupe d'été : invité s'il était dans les 12 premiers des Worlds ou s'il est populaire. */
export const isInvited = (/** @type {any} */ career, /** @type {any} */ team) =>
  isOrg(team) && (career.offCircuit?.invited.includes(team.id) || (career.office?.fans ?? 0) >= 60);

/** Tous les pays qui ont 3 joueurs valides, avec leurs 3 meilleurs, les plus forts d'abord. */
export function nationEntries(/** @type {{ players: Record<string, any> }} */ { players }) {
  /** @type {Record<string, any[]>} */
  const by = {};
  for (const p of Object.values(players)) if (p.role !== "coach" && p.teamId && !isInjured(p)) (by[nationalityOf(p) ?? ""] ??= []).push(p);
  return Object.entries(by).filter(([code, l]) => code && l.length >= 3).map(([code, l]) => {
    const trio = l.sort((a, b) => ovrOf(b) - ovrOf(a)).slice(0, 3);
    return /** @type {Entry} */ ({ key: code, name: code, playerIds: trio.map((p) => p.id), teamId: null, rating: mean(trio.map(ovrOf)), mine: false });
  }).sort((a, b) => b.rating - a.rating);
}

/** @returns {Entry[]} */
function entriesOf(/** @type {EventId} */ id, /** @type {{ teams: any[], players: Record<string, any> }} */ { teams, players }, /** @type {any} */ career, /** @type {string[]} */ picks) {
  const { size } = OFF_CIRCUIT[id];
  const user = teams.find((t) => t.id === career.userTeamId);
  const free = Object.values(players).filter((p) => p.role !== "coach" && p.teamId && p.teamId !== user.id && !isInjured(p));
  const top = (/** @type {Entry[]} */ list, /** @type {Entry | null} */ mine) => [...(mine ? [mine] : []), ...list.sort((a, b) => b.rating - a.rating)].slice(0, size);
  if (id === "summer") {
    const make = (/** @type {any} */ t) => ({ key: t.id, name: t.name, playerIds: lineupIds(t, players), teamId: t.id, rating: teamRating(t, players), mine: t.id === user.id });
    return top(teams.filter((t) => t.id !== user.id && isOrg(t)).map(make), picks.length ? make(user) : null);
  }
  const make = (/** @type {any[]} */ l, mine = false) => ({ key: l.map((p) => p.id).join("+"), name: l.map((p) => p.name).join(" & "), playerIds: l.map((p) => p.id), teamId: l[0].teamId, rating: mean(l.map(soloRating)), mine });
  const mine = picks.length ? make(picks.map((x) => players[x]), true) : null;
  if (id === "solo") return top(free.map((p) => make([p])), mine);
  const duos = teams.filter((t) => t.id !== user.id).map((t) => free.filter((p) => p.teamId === t.id).sort((a, b) => soloRating(b) - soloRating(a)).slice(0, 2)).filter((l) => l.length === 2);
  return top(duos.map((l) => make(l)), mine);
}

/**
 * Joue un tournoi. picks : joueurs engagés (1v1 : un, 2v2 : deux, Coupe d'été : toute liste non vide), [] pour ne pas y aller.
 * @param {any} career
 * @param {{ teams: any[], players: Record<string, any> }} world
 * @param {EventId} id
 * @param {string[]} picks
 * @param {() => number} [rng]
 * @returns {{ error: string } | CupEvent}
 */
export function playOffCircuit(career, world, id, picks = [], rng = Math.random) {
  const event = /** @type {CupEvent | undefined} */ (career.offCircuit?.events.find((/** @type {CupEvent} */ e) => e.id === id));
  if (!event || event.done || event.alive) return { error: "This tournament is over." };
  const rule = OFF_CIRCUIT[id];
  const user = world.teams.find((t) => t.id === career.userTeamId);
  if (rule.picks && picks.length) {
    if (picks.length !== rule.picks || new Set(picks).size !== picks.length || picks.some((x) => !user.playerIds.includes(x) || isInjured(world.players[x]))) return { error: "Choose available players of your team." };
  }
  if (id === "summer" && picks.length && !isInvited(career, user)) return { error: "Your team is not invited." };
  if (id === "nations") return playNations(career, world, event, user, rng);
  const entries = entriesOf(id, world, career, picks);
  /** @type {CupMatch[]} */
  const matches = [];
  // Tableau : 1 contre dernier, et ainsi de suite ; les perdants sont classés par tour, le mieux noté devant.
  let alive = entries.map((_, i) => i).sort((a, b) => entries[b].rating - entries[a].rating);
  /** @type {number[]} */
  let ranking = [];
  for (let round = 1; alive.length > 1; round++) {
    const res = playRound(alive, entries, rule, round, rng);
    matches.push(...res.matches);
    ranking = [...res.losers, ...ranking];
    alive = res.alive;
  }
  event.ranking = [...alive, ...ranking];
  event.matches = matches;
  event.entries = entries.map(({ rating, ...e }) => e);
  finishCup(career, world, event, entries);
  return event;
}

/** Coupe des nations jouée sans le manager : les 48 qualifiés, groupes puis tableau. */
function playNations(/** @type {any} */ career, /** @type {{ teams: any[], players: Record<string, any> }} */ world, /** @type {any} */ event, /** @type {any} */ user, /** @type {() => number} */ rng) {
  const season = career.offCircuit.season;
  if (career.nations?.season !== season) career.nations = openQualification(world, season);
  while (!career.nations.field) playQualification(career.nations, rng);
  const field = nationTeams(world).filter((t) => career.nations.field.includes(t.key)).map((t) => ({ ...t, mine: t.playerIds.some((x) => user.playerIds.includes(x)) }));
  startFinals(event, field);
  while (event.day < 5) playMatchday(event, rng);
  while (event.alive) playKnockout(event, rng);
  finishCup(career, world, event);
  return /** @type {CupEvent} */ (event);
}

/** Un tour du tableau : 1 contre dernier, retiré au sort à chaque tour, les perdants rendus le mieux noté devant. */
function playRound(/** @type {number[]} */ seeded, /** @type {{ rating?: number }[]} */ entries, /** @type {{ bestOf: number, spread: number }} */ rule, /** @type {number} */ round, /** @type {() => number} */ rng) {
  const rating = (/** @type {number} */ i) => entries[i].rating ?? 0;
  const alive = [...seeded];
  /** @type {CupMatch[]} */
  const matches = [];
  /** @type {number[]} */
  const winners = [];
  /** @type {number[]} */
  const losers = [];
  const byes = alive.length % 2 ? [/** @type {number} */ (alive.shift())] : [];
  for (let i = 0; i < alive.length / 2; i++) {
    const [a, b] = [alive[i], alive[alive.length - 1 - i]];
    const [sa, sb] = playSeries(rating(a), rating(b), rule.bestOf, rule.spread, rng);
    matches.push({ round, a, b, sa, sb });
    winners.push(sa > sb ? a : b);
    losers.push(sa > sb ? b : a);
  }
  return { matches, losers: losers.sort((x, y) => rating(y) - rating(x)), alive: [...byes, ...winners].sort((x, y) => rating(y) - rating(x)) };
}

/** Tournoi terminé : récompenses et fatigue des joueurs de l'utilisateur. */
export function finishCup(/** @type {any} */ career, /** @type {{ teams: any[], players: Record<string, any> }} */ world, /** @type {any} */ event, /** @type {any[]} */ entries = event.entries) {
  const id = /** @type {EventId} */ (event.id);
  const rule = OFF_CIRCUIT[id];
  const user = world.teams.find((t) => t.id === career.userTeamId);
  event.done = true;
  // Le remplaçant de la sélection se fatigue comme les titulaires.
  const bench = id === "nations" && career.national?.season === career.season ? career.national.picks.slice(3) : [];
  /** @type {Set<string>} */
  const tired = new Set();
  event.ranking.forEach((/** @type {number} */ i, /** @type {number} */ place) => {
    const e = entries[i];
    const prize = rule.prizes[place] ?? 0;
    if (prize && e.teamId) {
      const org = isOrg(world.teams.find((t) => t.id === e.teamId));
      if (org) career.budgets[e.teamId] = (career.budgets[e.teamId] ?? 0) + prize * 0.2;
      for (const pid of e.playerIds) world.players[pid].careerEarnings = (world.players[pid].careerEarnings ?? 0) + (prize * (org ? 0.8 : 1)) / e.playerIds.length;
    }
    if (!e.mine) return;
    if (id !== "nations") event.prize = prize;
    if (career.office && place < 4) career.office.fans = Math.min(100, career.office.fans + Math.round(rule.fans / (place + 1)));
    for (const pid of [...e.playerIds, ...(e.coached ? bench : [])]) if (user.playerIds.includes(pid)) tired.add(pid);
  });
  for (const pid of tired) world.players[pid].fatigue = Math.min(100, (world.players[pid].fatigue ?? 0) + rule.fatigue);
}

/** Début de saison : les tournois pas encore joués se jouent sans l'utilisateur. */
export function closeOffCircuit(/** @type {any} */ career, /** @type {{ teams: any[], players: Record<string, any> }} */ world, rng = Math.random) {
  for (const e of career.offCircuit?.events ?? []) if (!e.done && !e.alive) playOffCircuit(career, world, e.id, [], rng);
}

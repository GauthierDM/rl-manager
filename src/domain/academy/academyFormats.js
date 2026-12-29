// @ts-check
// Formats du circuit académique (Gauthier, 28/12/2026), dans l'esprit des RLCS :
// Open d'une zone (groupes, puis demi-finales et finale), Major à 8 (tableau), Mondial à 16 (4 rondes suisses, puis tableau de 8).
// Fonctions pures : playSeries(a, b, bestOf) rend { winnerId, scoreA, scoreB }.
import { BO, byDiff, standingsOf } from "../competition/tournament/core.js";
import { SwissStage } from "../competition/tournament/swiss.js";

/** @typedef {(a: string, b: string, bestOf: number) => { winnerId: string, scoreA: number, scoreB: number }} PlaySeries */
/** @typedef {{ round: string, a: string, b: string, scoreA: number, scoreB: number }} CircuitMatch round : « g0 »… (groupe), « s1 »… (ronde suisse), « qf », « sf » ou « final » */
/** @typedef {{ ranking: string[], matches: CircuitMatch[], groups: string[][] }} CircuitResultData groups : équipes de chaque groupe, de la première à la dernière */

/** Au-delà de ce nombre d'équipes, un Open passe à 4 groupes et ajoute des quarts. */
export const TWO_GROUPS_MAX = 10;
export const WORLDS_SIZE = 16;
const WORLDS_ROUNDS = 4;

const recorder = (/** @type {PlaySeries} */ playSeries) => {
  /** @type {CircuitMatch[]} */
  const matches = [];
  /** Joue une série, la note, et rend [vainqueur, perdant]. */
  const play = (/** @type {string} */ round, /** @type {string} */ a, /** @type {string} */ b, /** @type {number} */ bestOf) => {
    const { winnerId, scoreA, scoreB } = playSeries(a, b, bestOf);
    matches.push({ round, a, b, scoreA, scoreB });
    return winnerId === a ? [a, b] : [b, a];
  };
  return { matches, play };
};

/** Les séries d'un groupe vues par le classement des tournois RLCS. */
const asDone = (/** @type {CircuitMatch[]} */ matches) =>
  matches.map((m) => ({ done: true, teamA: m.a, teamB: m.b, scoreA: m.scoreA, scoreB: m.scoreB, winnerId: m.scoreA > m.scoreB ? m.a : m.b }));

/** Tableau à partir des affiches du premier tour : rend le classement de ceux qui l'ont joué. */
function knockout(/** @type {ReturnType<typeof recorder>} */ { matches, play }, /** @type {string[][]} */ pairs, /** @type {number} */ bestOf) {
  /** @type {string[]} */
  const out = [];
  let round = pairs;
  for (;;) {
    const name = round.length === 4 ? "qf" : round.length === 2 ? "sf" : "final";
    const results = round.map(([a, b]) => play(name, a, b, bestOf));
    out.unshift(...byDiff(results.map(([, loser]) => loser), asDone(matches)));
    if (results.length === 1) return [results[0][0], ...out];
    const next = [];
    for (let i = 0; i < results.length; i += 2) next.push([results[i][0], results[i + 1][0]]);
    round = next;
  }
}

/** Open d'une zone. seeds : équipes de la mieux à la moins bien classée. @returns {CircuitResultData} */
export function playAcademyOpen(/** @type {string[]} */ seeds, /** @type {PlaySeries} */ playSeries) {
  const rec = recorder(playSeries);
  const count = seeds.length > TWO_GROUPS_MAX ? 4 : 2;
  /** @type {string[][]} */
  const groups = Array.from({ length: count }, () => []);
  // Serpentin : 1er et 4e d'un côté, 2e et 3e de l'autre.
  seeds.forEach((id, i) => groups[Math.floor(i / count) % 2 ? count - 1 - (i % count) : i % count].push(id));
  const tables = groups.map((ids, g) => {
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) rec.play(`g${g}`, ids[i], ids[j], BO.group);
    return standingsOf(ids, asDone(rec.matches.filter((m) => m.round === `g${g}`)));
  });
  const at = (/** @type {number} */ g, /** @type {number} */ place) => tables[g][place - 1].id;
  const pairs = count === 2 ? [[at(0, 1), at(1, 2)], [at(1, 1), at(0, 2)]] : [[at(0, 1), at(1, 2)], [at(2, 1), at(3, 2)], [at(1, 1), at(0, 2)], [at(3, 1), at(2, 2)]];
  const top = knockout(rec, pairs, BO.group);
  const out = tables.flatMap((table) => table.slice(2).map((/** @type {any} */ r, /** @type {number} */ i) => ({ ...r, i })));
  out.sort((x, y) => x.i - y.i || y.w - x.w || y.gw - y.gl - (x.gw - x.gl));
  return { ranking: [...top, ...out.map((r) => r.id)], matches: rec.matches, groups: tables.map((table) => table.map((/** @type {{ id: string }} */ r) => r.id)) };
}

/** Major à 8. firsts, seconds : les deux qualifiées de chaque zone, dans l'ordre des points. Pas de quart entre deux équipes de la même zone. */
export function playAcademyMajor(/** @type {string[]} */ firsts, /** @type {string[]} */ seconds, /** @type {Record<string, string>} */ zoneOf, /** @type {PlaySeries} */ playSeries) {
  const rec = recorder(playSeries);
  const rivals = [...seconds].reverse();
  firsts.forEach((id, i) => {
    if (zoneOf[id] !== zoneOf[rivals[i]]) return;
    const j = (i + 1) % rivals.length;
    [rivals[i], rivals[j]] = [rivals[j], rivals[i]];
  });
  const pairs = [0, 3, 1, 2].map((i) => [firsts[i], rivals[i]]);
  return /** @type {CircuitResultData} */ ({ ranking: knockout(rec, pairs, BO.playoffs), matches: rec.matches, groups: [] });
}

/** Mondial à 16 : la suisse de la Coupe Challengers en plus court, puis le tableau. */
export function playAcademyWorlds(/** @type {string[]} */ seeds, /** @type {Record<string, string>} */ zoneOf, /** @type {PlaySeries} */ playSeries) {
  const rec = recorder(playSeries);
  const swiss = new SwissStage("academy-worlds", seeds, undefined, { regionOf: /** @type {any} */ (zoneOf), rounds: WORLDS_ROUNDS, through: 8 });
  swiss.play(playSeries);
  for (const m of swiss.bracket.matches) rec.matches.push({ round: `s${m.round}`, a: /** @type {any} */ (m.teamA), b: /** @type {any} */ (m.teamB), scoreA: m.scoreA, scoreB: m.scoreB });
  const s = swiss.ranking;
  const top = knockout(rec, [[s[0], s[7]], [s[3], s[4]], [s[1], s[6]], [s[2], s[5]]], BO.playoffs);
  return /** @type {CircuitResultData} */ ({ ranking: [...top, ...swiss.eliminated], matches: rec.matches, groups: [s] });
}

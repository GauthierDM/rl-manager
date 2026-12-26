import { OpenStage, MajorStage, OpenQualifier } from "../tournament/engine.js";
import { OPEN_POINTS, MAJOR_POINTS } from "./config.js";

// Adaptateurs : format du moteur -> format attendu par l'affichage des Opens.
function toMatch(m) {
  return { a: m.teamA, b: m.teamB, scoreA: m.scoreA, scoreB: m.scoreB, winner: m.winnerId };
}

function toRounds(matches) {
  if (!matches.length) return [];
  const count = Math.max(...matches.map((m) => m.round));
  const rounds = Array.from({ length: count }, () => []);
  for (const m of matches) rounds[m.round - 1].push(toMatch(m));
  return rounds;
}

// Match compact des qualifs : [équipe A, équipe B, score A, score B] (le vainqueur a le plus grand score).
const compact = (m) => [m.teamA, m.teamB, m.scoreA, m.scoreB];

/** Version des formats : règlement RLCS 2026 complet (26/12/2026). Absent des tournois joués avant. */
export const RULES = 2026;

/**
 * Tournoi régional : qualifs (double élimination, phase suisse), 2 groupes GSL de 8, playoffs à 8.
 * teams dans l'ordre des têtes de série ; 16 équipes : sans qualifs. detail : garde les matchs des qualifs.
 */
function simulateRegional(teams, playSeries, name, detail) {
  let seeds = teams.map((t) => t.id);
  let qualifier = null;
  if (teams.length > 16) {
    const q = new OpenQualifier(name, seeds).play(playSeries);
    seeds = q.qualified;
    qualifier = {
      size: teams.length,
      qualified: q.qualified,
      eliminated: q.eliminated,
      ...(detail && {
        bracket: q.bracket.matches.map((m) => [m.id, ...compact(m)]),
        // Phase suisse : [groupe (0 = A, 1 = B), ronde, équipe A, équipe B, score A, score B].
        swissMatches: q.swiss.flatMap((s, g) => s.bracket.matches.map((m) => [g, m.round, ...compact(m)])),
      }),
    };
  }
  const stage = new OpenStage(name, seeds).play(playSeries).toData();
  return {
    ...(qualifier && { qualifier }),
    ranking: stage.ranking,
    groups: stage.groups,
    hybrid: true, // 5-6 et 7-8 séparés (placeRange.js) ; absent des Opens d'avant le 26/12/2026
    rules: RULES,
    playoffRounds: toRounds(stage.brackets[0].matches),
  };
}

const pointsOf = (ranking, table) => Object.fromEntries(ranking.map((id, i) => [id, table[i] ?? 0]));

/** Open. Les points ne vont qu'aux 16 équipes sorties des qualifs. */
export function simulateOpen(teams, playSeries, name, { detail = true, split = 1 } = {}) {
  const res = simulateRegional(teams, playSeries, name, detail);
  return { ...res, points: pointsOf(res.ranking, OPEN_POINTS[split]) };
}

/**
 * LCQ d'une région : le format complet d'un Open (2.2.6), le vainqueur va aux Worlds.
 * Une équipe amateur ne va pas aux Worlds : si elle gagne, la place revient à la mieux classée des autres.
 */
export function simulateLcq(region, teams, playSeries, name, { detail = true } = {}) {
  const res = simulateRegional(teams, playSeries, name, detail);
  const amateur = new Set(teams.filter((t) => t.amateur).map((t) => t.id));
  return { region, ...res, winnerId: [...res.ranking, ...(res.qualifier?.eliminated ?? [])].find((id) => !amateur.has(id)) };
}

/** Major. teams dans l'ordre des têtes de série. Au Major 2, 3 équipes par groupe vont en playoffs. */
export function simulateMajor(teams, playSeries, split = 1) {
  const regionOf = Object.fromEntries(teams.map((t) => [t.id, t.region]));
  const stage = new MajorStage("Major", teams.map((t) => t.id), regionOf, { perGroup: split === 2 ? 3 : 2 }).play(playSeries).toData();
  return { ranking: stage.ranking, points: pointsOf(stage.ranking, MAJOR_POINTS[split]), stage };
}

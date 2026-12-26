import { OpenStage, MajorStage, OpenQualifier } from "../tournament/engine.js";
import { OPEN_POINTS, MAJOR_BASE_POINTS, MAJOR_MULTIPLIER } from "./config.js";

const byRating = (x, y) => y.rating - x.rating;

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

// Open régional : 16 équipes. 2 groupes GSL de 8 -> top 8 -> playoffs (avant le 04/12/2026 : phase suisse, swissMatches).
// Avec 64 équipes, les qualifs ouvertes désignent d'abord les 16 de l'Open (qualifier, détail des matchs si detail).
// Les points ne vont qu'aux 16 équipes de l'Open.
export function simulateOpen(teams, playSeries, name, { detail = true, direct = false } = {}) {
  let field = teams;
  let qualifier = null;
  if (teams.length > 16) {
    const q = new OpenQualifier(name, [...teams].sort(byRating).map((t) => t.id)).play(playSeries);
    const byId = Object.fromEntries(teams.map((t) => [t.id, t]));
    field = q.qualified.map((id) => byId[id]);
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
  const seeds = [...field].sort(byRating).map((t) => t.id);
  const stage = new OpenStage(name, seeds, undefined, { direct }).play(playSeries).toData();
  return {
    ...(qualifier && { qualifier }),
    ranking: stage.ranking,
    points: Object.fromEntries(stage.ranking.map((id, i) => [id, (direct && i >= 4 && i < 8 ? 4 : OPEN_POINTS[i]) ?? 0])),
    groups: stage.groups,
    // Playoffs à double élimination : 5-6 et 7-8 séparés (placeRange.js). Absent des Opens d'avant le 26/12/2026.
    ...(!direct && { hybrid: true }),
    playoffRounds: toRounds(stage.brackets[0].matches),
  };
}

// Major : 4 groupes de 4 + playoffs double élimination. Points = Open x MAJOR_MULTIPLIER.
export function simulateMajor(teams, playSeries) {
  const seeds = [...teams].sort(byRating).map((t) => t.id);
  const regionOf = Object.fromEntries(teams.map((t) => [t.id, t.region]));
  const stage = new MajorStage("Major", seeds, regionOf).play(playSeries).toData();
  return {
    ranking: stage.ranking,
    points: Object.fromEntries(stage.ranking.map((id, i) => [id, (MAJOR_BASE_POINTS[i] ?? 0) * MAJOR_MULTIPLIER])),
    stage,
  };
}
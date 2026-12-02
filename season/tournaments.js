import { OpenStage, MajorStage } from "../tournament/engine.js";
import { OPEN_POINTS, MAJOR_MULTIPLIER } from "./config.js";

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

function toSwissMatches(matches) {
  return matches.map((m) => ({ round: m.round, ...toMatch(m) }));
}

// Open régional : 16 équipes. Swiss -> top 8 -> playoffs.
export function simulateOpen(teams, playSeries, name) {
  const seeds = [...teams].sort(byRating).map((t) => t.id);
  const stage = new OpenStage(name, seeds).play(playSeries).toData();
  return {
    ranking: stage.ranking,
    points: Object.fromEntries(stage.ranking.map((id, i) => [id, OPEN_POINTS[i] ?? 0])),
    swissMatches: toSwissMatches(stage.brackets[0].matches),
    playoffRounds: toRounds(stage.brackets[1].matches),
  };
}

// Major : 4 groupes de 4 + playoffs double élimination. Points = Open x MAJOR_MULTIPLIER.
export function simulateMajor(teams, playSeries) {
  const seeds = [...teams].sort(byRating).map((t) => t.id);
  const regionOf = Object.fromEntries(teams.map((t) => [t.id, t.region]));
  const stage = new MajorStage("Major", seeds, regionOf).play(playSeries).toData();
  return {
    ranking: stage.ranking,
    points: Object.fromEntries(stage.ranking.map((id, i) => [id, (OPEN_POINTS[i] ?? 0) * MAJOR_MULTIPLIER])),
    stage,
  };
}
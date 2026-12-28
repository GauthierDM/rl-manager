import { Bracket, BO, byDiff, shuffle } from "../core.js";
import { SwissStage } from "../swiss.js";

/** Utopia Cup (Gauthier, 28/12/2026) : une suisse de 32, 5 rondes pour tout le monde, les 8 premières en élimination directe. */
export const CHALLENGERS_SIZE = 32;
export const CHALLENGERS_ROUNDS = 5;
export const CHALLENGERS_THROUGH = 8;
/** Tirages essayés pour séparer les régions en ronde 1. */
const DRAWS = 200;

/** Ronde 1 tirée au sort : une équipe de la première moitié contre une de la seconde, pas de la même région si possible. */
function drawFirstRound(teamIds, regionOf) {
  const half = teamIds.length / 2, top = teamIds.slice(0, half);
  let best = teamIds.slice(half), fewest = Infinity;
  for (let i = 0; i < DRAWS && fewest > 0; i++) {
    const low = shuffle(teamIds.slice(half));
    const same = top.filter((id, k) => regionOf[id] === regionOf[low[k]]).length;
    if (same < fewest) [best, fewest] = [low, same];
  }
  return top.map((id, k) => [id, best[k]]);
}

export class ChallengersStage {
  /** @param {string} name @param {string[]} teamIds de la meilleure à la moins bonne @param {Record<string, string>} regionOf */
  constructor(name, teamIds, regionOf) {
    if (teamIds.length !== CHALLENGERS_SIZE) throw new Error(`${name} needs ${CHALLENGERS_SIZE} teams, got ${teamIds.length}`);
    this.name = name;
    this.swiss = new SwissStage(`${name}-swiss`, teamIds, (round) => `Swiss, round ${round}`, { regionOf, rounds: CHALLENGERS_ROUNDS, through: CHALLENGERS_THROUGH, firstRound: () => drawFirstRound(teamIds, regionOf) });
    this.playoffs = new Bracket(`${name}-playoffs`, "elimination");
  }

  play(playSeries, onMatch) {
    this.swiss.play(playSeries, onMatch);
    const b = this.playoffs, bo = BO.playoffs;
    b.add("qf1", "Quarter-final 1", 1, bo, "S1", "S8");
    b.add("qf2", "Quarter-final 2", 1, bo, "S4", "S5");
    b.add("qf3", "Quarter-final 3", 1, bo, "S2", "S7");
    b.add("qf4", "Quarter-final 4", 1, bo, "S3", "S6");
    b.add("sf1", "Semi-final 1", 2, bo, "W:qf1", "W:qf2");
    b.add("sf2", "Semi-final 2", 2, bo, "W:qf3", "W:qf4");
    b.add("final", "Final", 3, bo, "W:sf1", "W:sf2");
    b.play(Object.fromEntries(this.swiss.qualified.map((id, i) => [`S${i + 1}`, id])), playSeries, onMatch);
    return this;
  }

  get ranking() {
    const b = this.playoffs, all = [...this.swiss.bracket.matches, ...b.matches];
    const lost = (/** @type {string[]} */ ids) => byDiff(ids.map((id) => b.get(id).loserId), all);
    return [b.get("final").winnerId, b.get("final").loserId, ...lost(["sf1", "sf2"]), ...lost(["qf1", "qf2", "qf3", "qf4"]), ...this.swiss.eliminated];
  }

  toData() {
    return { swiss: this.swiss.toData(), playoffs: this.playoffs.toData() };
  }
}

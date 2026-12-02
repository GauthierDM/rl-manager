import { Bracket, LETTERS, drawBracketKeys } from "../core.js";
import { SwissStage } from "../swiss.js";
import { GslGroup } from "../groups.js";
import { addTop8, addLcqPlayoffs, DRAWS } from "./playoffs.js";

// LCQ régional : 8 équipes, Top 8 à élimination directe, 1 vainqueur.
export class LcqRegional {
  constructor(region, teamIds, rng = Math.random) {
    if (teamIds.length !== 8) throw new Error(`LCQ ${region} needs 8 teams, got ${teamIds.length}`);
    this.region = region;
    this.rng = rng;
    this.teamIds = teamIds;
    this.bracket = new Bracket(`lcq-${region}`, "elimination");
    this.winnerId = null;
  }

  play(playSeries, onMatch) {
    addTop8(this.bracket);
    // Chapeaux : les 4 premiers aux points de la saison contre les 4 suivants, places tirées au sort.
    const seeded = Object.fromEntries(this.teamIds.map((id, i) => [`S${i + 1}`, id]));
    const keys = drawBracketKeys(seeded, DRAWS.top8.pots, { rng: this.rng });
    this.bracket.play(keys, playSeries, onMatch);
    this.winnerId = this.bracket.get("final").winnerId;
    return this;
  }

  toData() {
    return { region: this.region, winnerId: this.winnerId, bracket: this.bracket.toData() };
  }
}

// LCQ mondial (non utilisé en saison) : 2 Swiss de 16, 2 GSL de 8, playoffs.
export class LcqStage {
  constructor(teamIds) {
    if (teamIds.length !== 32) throw new Error(`LCQ needs 32 teams, got ${teamIds.length}`);
    this.teamIds = teamIds;
    this.swiss = [];
    this.gsl = [];
    this.playoffs = new Bracket("lcq-playoffs", "elimination");
    this.winnerId = null;
  }

  play(playSeries, onMatch) {
    const halves = [
      this.teamIds.filter((_, i) => i % 4 === 0 || i % 4 === 3),
      this.teamIds.filter((_, i) => i % 4 === 1 || i % 4 === 2),
    ];
    this.swiss = halves.map((ids, i) => new SwissStage(`lcq-swiss-${LETTERS[i]}`, ids).play(playSeries, onMatch));
    this.gsl = this.swiss.map((s, i) => new GslGroup(LETTERS[i], s.qualified).play(playSeries, onMatch));

    const keys = {};
    this.gsl.forEach((g, i) => g.ranking().forEach((id, j) => (keys[`${LETTERS[i]}${j + 1}`] = id)));
    addLcqPlayoffs(this.playoffs);
    this.playoffs.play(keys, playSeries, onMatch);
    this.winnerId = this.playoffs.get("gf").winnerId;
    return this;
  }

  toData() {
    return {
      winnerId: this.winnerId,
      swiss: this.swiss.map((s) => s.toData()),
      gsl: this.gsl.map((g) => g.toData()),
      playoffs: this.playoffs.toData(),
    };
  }
}
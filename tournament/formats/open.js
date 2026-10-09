import { Bracket } from "../core.js";
import { SwissStage } from "../swiss.js";
import { addTop8 } from "./playoffs.js";

// Open : 16 équipes, Swiss, puis Top 8.
export class OpenStage {
  constructor(name, teamIds) {
    if (teamIds.length !== 16) throw new Error(`${name} needs 16 teams, got ${teamIds.length}`);
    this.name = name;
    this.teamIds = teamIds;
    this.swiss = null;
    this.playoffs = new Bracket(`${name}-playoffs`, "elimination");
  }

  play(playSeries, onMatch) {
    this.swiss = new SwissStage(`${this.name}-swiss`, this.teamIds).play(playSeries, onMatch);
    addTop8(this.playoffs);
    const keys = Object.fromEntries(this.swiss.qualified.map((id, i) => [`S${i + 1}`, id]));
    this.playoffs.play(keys, playSeries, onMatch);
    return this;
  }

  get ranking() {
    const po = this.playoffs;
    const lost = (id) => po.get(id).loserId;
    return [
      po.get("final").winnerId,
      po.get("final").loserId,
      lost("sf1"),
      lost("sf2"),
      lost("qf1"),
      lost("qf2"),
      lost("qf3"),
      lost("qf4"),
      ...this.swiss.eliminated,
    ];
  }

  toData() {
    return {
      name: this.name,
      ranking: this.ranking,
      championId: this.playoffs.get("final").winnerId,
      brackets: [this.swiss.bracket.toData(), this.playoffs.toData()],
    };
  }
}
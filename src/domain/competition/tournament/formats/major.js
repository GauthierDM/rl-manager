import { Bracket, LETTERS, drawGroups, byDiff, playoffKeys } from "../core.js";
import { Group4 } from "../groups.js";
import { addMajorPlayoffs, DRAWS } from "./playoffs.js";

// Major : 4 groupes de 4, puis playoffs à 8.
export class MajorStage {
  constructor(name, seeds, regionOf = null, rng = Math.random) {
    if (seeds.length !== 16) throw new Error(`${name} needs 16 teams, got ${seeds.length}`);
    this.name = name;
    this.seeds = seeds;
    this.groups = [];
    this.regionOf = regionOf; // { id: région } : tirage sans doublon de région
    this.rng = rng;
    this.drawClashes = [];
    this.playoffs = new Bracket(`${name}-playoffs`, "elimination");
  }

  play(playSeries, onMatch) {
    const draw = drawGroups(this.seeds, this.regionOf, this.rng);
    this.drawClashes = draw.clashes;
    this.groups = draw.groups.map((ids, i) => new Group4(LETTERS[i], ids).play(playSeries, onMatch));
    addMajorPlayoffs(this.playoffs);
    this.playoffs.play(playoffKeys(this.groups, DRAWS.major, this.rng), playSeries, onMatch);
    return this;
  }

  get ranking() {
    const po = this.playoffs;
    const all = [...this.groups.flatMap((g) => g.matches), ...po.matches];
    const lost = (id) => po.get(id).loserId;
    return [
      po.get("gf").winnerId,
      po.get("gf").loserId,
      ...byDiff(["sf1", "sf2"].map(lost), all),
      ...byDiff(["lqf1", "lqf2"].map(lost), all),
      ...byDiff(["lr1a", "lr1b"].map(lost), all),
      ...byDiff(this.groups.map((g) => g.standings[2].id), all),
      ...byDiff(this.groups.map((g) => g.standings[3].id), all),
    ];
  }

  toData() {
    return {
      name: this.name,
      groups: this.groups.map((g) => g.toData()),
      drawClashes: this.drawClashes,
      playoffs: this.playoffs.toData(),
      ranking: this.ranking,
    };
  }
}
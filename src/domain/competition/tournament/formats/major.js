import { Bracket, LETTERS, drawGroups, byDiff, groupKeys } from "../core.js";
import { Group4 } from "../groups.js";
import { addMajorPlayoffs, addTwelvePlayoffs } from "./playoffs.js";

// Major : 4 groupes de 4, puis playoffs : à 8 au Major 1 (2 par groupe), à 12 au Major 2 (3 par groupe).
// seeds : têtes de série 1 à 16 (season/regionSlots.js), placées en serpentin sans deux équipes d'une région si possible.
export class MajorStage {
  constructor(name, seeds, regionOf = null, { perGroup = 2 } = {}) {
    if (seeds.length !== 16) throw new Error(`${name} needs 16 teams, got ${seeds.length}`);
    this.name = name;
    this.seeds = seeds;
    this.groups = [];
    this.regionOf = regionOf; // { id: région } : tirage sans doublon de région
    this.perGroup = perGroup;
    this.drawClashes = [];
    this.playoffs = new Bracket(`${name}-playoffs`, "elimination");
  }

  play(playSeries, onMatch) {
    const draw = drawGroups(this.seeds, this.regionOf);
    this.drawClashes = draw.clashes;
    this.groups = draw.groups.map((ids, i) => new Group4(LETTERS[i], ids).play(playSeries, onMatch));
    (this.perGroup === 3 ? addTwelvePlayoffs : addMajorPlayoffs)(this.playoffs);
    this.playoffs.play(groupKeys(this.groups), playSeries, onMatch);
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
      ...(this.perGroup === 3
        ? [...byDiff(["lr2a", "lr2b"].map(lost), all), ...byDiff(["lr1a", "lr1b", "lr1c", "lr1d"].map(lost), all)]
        : [...byDiff(["lr1a", "lr1b"].map(lost), all), ...byDiff(this.groups.map((g) => g.standings[2].id), all)]),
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
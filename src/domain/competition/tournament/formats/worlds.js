import { Bracket, LETTERS, drawGroups, byDiff, playoffKeys, shuffle } from "../core.js";
import { Group4 } from "../groups.js";
import { addPlayIn, addWorldsPlayoffs, DRAWS } from "./playoffs.js";

// Worlds : play-in de 8, puis 4 groupes de 4, puis playoffs à 8.
export class WorldsStage {
  constructor(name, directSeeds, playInSeeds, regionOf = null, rng = Math.random) {
    if (directSeeds.length !== 12) throw new Error(`${name} needs 12 direct teams, got ${directSeeds.length}`);
    if (playInSeeds.length !== 8) throw new Error(`${name} needs 8 play-in teams, got ${playInSeeds.length}`);
    this.name = name;
    this.directSeeds = directSeeds;
    this.playInSeeds = playInSeeds;
    this.playIn = new Bracket(`${name}-playin`, "elimination");
    this.playInQualifiers = [];
    this.groups = [];
    this.regionOf = regionOf; // { id: région } : tirage sans doublon de région
    this.rng = rng;
    this.drawClashes = [];
    this.playoffs = new Bracket(`${name}-playoffs`, "elimination");
  }

  play(playSeries, onMatch) {
    addPlayIn(this.playIn);
    // Tirage du play-in : une des 4 meilleures équipes (seeds 13-16) contre une des 4 suivantes, au hasard.
    const [high, low] = [shuffle(this.playInSeeds.slice(0, 4), this.rng), shuffle(this.playInSeeds.slice(4), this.rng)];
    const playInKeys = Object.fromEntries(high.flatMap((id, i) => [[`P${2 * i + 1}`, id], [`P${2 * i + 2}`, low[i]]]));
    this.playIn.play(playInKeys, playSeries, onMatch);
    this.playInQualifiers = ["pus1", "pus2", "pls1", "pls2"].map((id) => this.playIn.get(id).winnerId);

    const seeds = [...this.directSeeds, ...this.playInQualifiers];
    const draw = drawGroups(seeds, this.regionOf, this.rng);
    this.drawClashes = draw.clashes;
    this.groups = draw.groups.map((ids, i) => new Group4(LETTERS[i], ids).play(playSeries, onMatch));
    addWorldsPlayoffs(this.playoffs);
    this.playoffs.play(playoffKeys(this.groups, DRAWS.worlds, this.rng), playSeries, onMatch);
    return this;
  }

  get ranking() {
    const po = this.playoffs;
    const pi = this.playIn;
    const all = [...this.groups.flatMap((g) => g.matches), ...po.matches, ...pi.matches];
    const lost = (id) => po.get(id).loserId;
    const piLost = (id) => pi.get(id).loserId;
    return [
      po.get("gf").winnerId,
      po.get("gf").loserId,
      ...byDiff(["sf1", "sf2"].map(lost), all),
      ...byDiff(["lqf1", "lqf2"].map(lost), all),
      ...byDiff(["lr2a", "lr2b"].map(lost), all),
      ...byDiff(["lr1a", "lr1b", "lr1c", "lr1d"].map(lost), all),
      ...byDiff(this.groups.map((g) => g.standings[3].id), all),
      ...byDiff(["pls1", "pls2"].map(piLost), all),
      ...byDiff(["pl1", "pl2"].map(piLost), all),
    ];
  }

  toData() {
    return {
      name: this.name,
      playIn: this.playIn.toData(),
      playInQualifiers: this.playInQualifiers,
      groups: this.groups.map((g) => g.toData()),
      drawClashes: this.drawClashes,
      playoffs: this.playoffs.toData(),
      ranking: this.ranking,
    };
  }
}
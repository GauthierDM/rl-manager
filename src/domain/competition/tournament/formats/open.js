import { Bracket, LETTERS, drawBracketKeys, byDiff } from "../core.js";
import { GslGroup } from "../groups.js";
import { seedOrder } from "./qualifier.js";
import { addTop8, DRAWS } from "./playoffs.js";

// Open : 16 équipes en 2 groupes GSL de 8, comme les Opens RLCS 2026 (Gauthier 04/12/2026 ; avant : phase suisse,
// puis 4 groupes de 4 le même jour). Les 4 premiers de chaque groupe vont en Top 8.
// Groupes en serpentin selon la note (1, 4, 5, 8... dans A ; 2, 3, 6, 7... dans B), tableau 1 contre 8 dans chaque groupe.
export class OpenStage {
  constructor(name, teamIds, rng = Math.random) {
    if (teamIds.length !== 16) throw new Error(`${name} needs 16 teams, got ${teamIds.length}`);
    this.name = name;
    this.rng = rng;
    this.teamIds = teamIds;
    /** @type {GslGroup[]} */
    this.groups = [];
    this.playoffs = new Bracket(`${name}-playoffs`, "elimination");
  }

  play(playSeries, onMatch) {
    const halves = [
      this.teamIds.filter((_, i) => i % 4 === 0 || i % 4 === 3),
      this.teamIds.filter((_, i) => i % 4 === 1 || i % 4 === 2),
    ];
    const order = seedOrder(8);
    this.groups = halves.map((ids, i) => {
      const id = LETTERS[i];
      return new GslGroup(id, order.map((s) => ids[s - 1]), { prefix: `${id}-`, label: `Group ${id} · ` }).play(playSeries, onMatch);
    });
    addTop8(this.playoffs);
    // Top 8 : un des 4 premiers (1er et 2e de chaque groupe) contre un 3e ou 4e de l'autre groupe.
    const groupOf = Object.fromEntries(this.groups.flatMap((g) => g.teamIds.map((id) => [id, g.id])));
    const [a, b] = this.groups.map((g) => g.ranking());
    const seeded = { S1: a[0], S2: b[0], S3: a[1], S4: b[1], S5: a[2], S6: b[2], S7: a[3], S8: b[3] };
    const keys = drawBracketKeys(seeded, DRAWS.top8.pots, {
      pairs: DRAWS.top8.pairs, clash: (x, y) => groupOf[x] === groupOf[y], rng: this.rng,
    });
    this.playoffs.play(keys, playSeries, onMatch);
    return this;
  }

  get ranking() {
    const po = this.playoffs;
    const lost = (id) => po.get(id).loserId;
    const all = [...this.groups.flatMap((g) => g.matches), ...po.matches];
    const [round2, round1] = [0, 1].map((k) => this.groups.flatMap((g) => g.eliminated()[k]));
    return [
      po.get("final").winnerId,
      po.get("final").loserId,
      lost("sf1"),
      lost("sf2"),
      lost("qf1"),
      lost("qf2"),
      lost("qf3"),
      lost("qf4"),
      // 9-12 : sortis au Lower tour 2 des groupes ; 13-16 : au Lower tour 1, départagés à l'écart de manches.
      ...byDiff(round2, all),
      ...byDiff(round1, all),
    ];
  }

  toData() {
    return {
      name: this.name,
      ranking: this.ranking,
      championId: this.playoffs.get("final").winnerId,
      groups: this.groups.map((g) => ({ id: g.id, matches: g.matches, standings: g.orderedStandings })),
      brackets: [this.playoffs.toData()],
    };
  }
}

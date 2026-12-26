import { Bracket, LETTERS, byDiff } from "../core.js";
import { GslGroup } from "../groups.js";
import { seedOrder } from "./qualifier.js";
import { addOpenPlayoffs } from "./playoffs.js";

// Fin d'un Open ou d'un LCQ (règlement RLCS 2026, 2.2.2) : 16 équipes en 2 groupes GSL de 8, les 4 premiers de chaque
// groupe vont en playoffs. teamIds dans l'ordre de la phase suisse ; serpentin (1, 4, 5, 8... dans A), 1 contre 8 dans le groupe.
export class OpenStage {
  constructor(name, teamIds) {
    if (teamIds.length !== 16) throw new Error(`${name} needs 16 teams, got ${teamIds.length}`);
    this.name = name;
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
    const seeds = Object.fromEntries(this.teamIds.map((id, i) => [id, i]));
    this.groups = halves.map((ids, i) => {
      const id = LETTERS[i];
      return new GslGroup(id, order.map((s) => ids[s - 1]), { prefix: `${id}-`, label: `Group ${id} · `, seeds }).play(playSeries, onMatch);
    });
    const [a, b] = this.groups.map((g) => g.ranking());
    addOpenPlayoffs(this.playoffs);
    this.playoffs.play({ S1: a[0], S2: b[0], S3: a[1], S4: b[1], S5: a[2], S6: b[2], S7: a[3], S8: b[3] }, playSeries, onMatch);
    return this;
  }

  get ranking() {
    const po = this.playoffs;
    const all = [...this.groups.flatMap((g) => g.matches), ...po.matches];
    const lost = (/** @type {string[]} */ ...ids) => byDiff(ids.map((id) => po.get(id).loserId), all);
    const [round2, round1] = [0, 1].map((k) => this.groups.flatMap((g) => g.eliminated()[k]));
    return [
      po.get("gf").winnerId,
      ...lost("gf"),
      ...lost("sf1", "sf2"),
      ...lost("lqf1", "lqf2"), // 5-6
      ...lost("lr1a", "lr1b"), // 7-8
      ...byDiff(round2, all), // 9-12 : sortis au Lower tour 2 des groupes
      ...byDiff(round1, all), // 13-16 : au Lower tour 1
    ];
  }

  toData() {
    return {
      name: this.name,
      ranking: this.ranking,
      championId: this.ranking[0],
      groups: this.groups.map((g) => ({ id: g.id, matches: g.matches, standings: g.orderedStandings })),
      brackets: [this.playoffs.toData()],
    };
  }
}

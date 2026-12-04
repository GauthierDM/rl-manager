import { Bracket, LETTERS, drawGroups, drawBracketKeys, byDiff } from "../core.js";
import { Gsl4Group } from "../groups.js";
import { addTop8, DRAWS } from "./playoffs.js";

// Open : 16 équipes en 4 groupes GSL de 4 (comme les groupes des Opens RLCS, Gauthier 04/12/2026 ; avant : phase suisse),
// les 2 premiers de chaque groupe en Top 8. Groupes tirés par chapeaux selon la note (serpentin, ordre tiré au sort).
export class OpenStage {
  constructor(name, teamIds, rng = Math.random) {
    if (teamIds.length !== 16) throw new Error(`${name} needs 16 teams, got ${teamIds.length}`);
    this.name = name;
    this.rng = rng;
    this.teamIds = teamIds;
    /** @type {Gsl4Group[]} */
    this.groups = [];
    this.playoffs = new Bracket(`${name}-playoffs`, "elimination");
  }

  play(playSeries, onMatch) {
    const { groups } = drawGroups(this.teamIds, null, this.rng);
    this.groups = groups.map((ids, i) => new Gsl4Group(LETTERS[i], ids).play(playSeries, onMatch));
    addTop8(this.playoffs);
    // Tirage du Top 8 : un premier de groupe contre un deuxième d'un autre groupe.
    const groupOf = Object.fromEntries(this.groups.flatMap((g) => g.teamIds.map((id) => [id, g.id])));
    const seeded = {};
    this.groups.forEach((g, i) => {
      const [first, second] = g.ranking();
      seeded[`S${i + 1}`] = first;
      seeded[`S${i + 5}`] = second;
    });
    const keys = drawBracketKeys(seeded, DRAWS.top8.pots, {
      pairs: DRAWS.top8.pairs, clash: (a, b) => groupOf[a] === groupOf[b], rng: this.rng,
    });
    this.playoffs.play(keys, playSeries, onMatch);
    return this;
  }

  get ranking() {
    const po = this.playoffs;
    const lost = (id) => po.get(id).loserId;
    const all = [...this.groups.flatMap((g) => g.matches), ...po.matches];
    return [
      po.get("final").winnerId,
      po.get("final").loserId,
      lost("sf1"),
      lost("sf2"),
      lost("qf1"),
      lost("qf2"),
      lost("qf3"),
      lost("qf4"),
      // 9-12 : troisièmes de groupe ; 13-16 : quatrièmes, départagés à l'écart de manches.
      ...byDiff(this.groups.map((g) => g.ranking()[2]), all),
      ...byDiff(this.groups.map((g) => g.ranking()[3]), all),
    ];
  }

  toData() {
    return {
      name: this.name,
      ranking: this.ranking,
      championId: this.playoffs.get("final").winnerId,
      groups: this.groups.map((g) => g.toData()),
      brackets: [this.playoffs.toData()],
    };
  }
}

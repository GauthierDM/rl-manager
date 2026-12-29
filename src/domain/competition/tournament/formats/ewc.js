import { Bracket, BO, LETTERS, byDiff } from "../core.js";
import { GslGroup } from "../groups.js";
import { seedOrder } from "./qualifier.js";

/** Esports World Cup (Gauthier, 29/12/2026) : 15 invitées et le vainqueur d'un LCQ à 8, deux groupes de 8, puis élimination directe et petite finale. */
export const EWC_INVITED = 15;
export const EWC_LCQ = 8;

export class EwcStage {
  /** @param {string} name @param {string[]} invited @param {string[]} lcq les deux de la meilleure équipe à la moins bonne */
  constructor(name, invited, lcq) {
    if (invited.length !== EWC_INVITED || lcq.length !== EWC_LCQ) throw new Error(`${name} needs ${EWC_INVITED} + ${EWC_LCQ} teams, got ${invited.length} + ${lcq.length}`);
    this.name = name;
    this.invited = invited;
    this.lcqTeams = lcq;
    this.lcq = new Bracket(`${name}-lcq`, "elimination");
    /** @type {GslGroup[]} */
    this.groups = [];
    this.playoffs = new Bracket(`${name}-playoffs`, "elimination");
  }

  play(playSeries, onMatch) {
    this.playLcq(playSeries, onMatch);
    const seeds = this.field;
    const rank = Object.fromEntries(seeds.map((id, i) => [id, i]));
    // Serpentin (1, 4, 5, 8... dans A), 1 contre 8 dans le groupe.
    this.groups = [[0, 3], [1, 2]].map((lanes, g) => {
      const ids = seeds.filter((_, i) => lanes.includes(i % 4)), id = LETTERS[g];
      return new GslGroup(id, seedOrder(8).map((s) => ids[s - 1]), { prefix: `${id}-`, label: `Group ${id} · `, seeds: rank }).play(playSeries, onMatch);
    });
    const places = Object.fromEntries(this.groups.flatMap((g) => g.ranking().map((id, i) => [`${g.id}${i + 1}`, id])));
    const b = this.playoffs, bo = BO.playoffs;
    b.add("qf1", "Quarter-final 1", 1, bo, "A1", "B4");
    b.add("qf2", "Quarter-final 2", 1, bo, "B2", "A3");
    b.add("qf3", "Quarter-final 3", 1, bo, "B1", "A4");
    b.add("qf4", "Quarter-final 4", 1, bo, "A2", "B3");
    b.add("sf1", "Semi-final 1", 2, bo, "W:qf1", "W:qf2");
    b.add("sf2", "Semi-final 2", 2, bo, "W:qf3", "W:qf4");
    b.add("third", "Third place", 3, bo, "L:sf1", "L:sf2");
    b.add("final", "Final", 4, bo, "W:sf1", "W:sf2");
    b.play(places, playSeries, onMatch);
    return this;
  }

  playLcq(playSeries, onMatch) {
    const b = this.lcq, bo = BO.qualifier;
    const [s1, s2, s3, s4, s5, s6, s7, s8] = seedOrder(EWC_LCQ).map((s) => `S${s}`);
    b.add("eq1", "LCQ · Quarter-final 1", 1, bo, s1, s2);
    b.add("eq2", "LCQ · Quarter-final 2", 1, bo, s3, s4);
    b.add("eq3", "LCQ · Quarter-final 3", 1, bo, s5, s6);
    b.add("eq4", "LCQ · Quarter-final 4", 1, bo, s7, s8);
    b.add("es1", "LCQ · Semi-final 1", 2, bo, "W:eq1", "W:eq2");
    b.add("es2", "LCQ · Semi-final 2", 2, bo, "W:eq3", "W:eq4");
    b.add("ef", "LCQ · Final", 3, bo, "W:es1", "W:es2");
    b.play(Object.fromEntries(this.lcqTeams.map((id, i) => [`S${i + 1}`, id])), playSeries, onMatch);
  }

  /** Les 16 équipes du tournoi : les invitées, puis le vainqueur du LCQ. */
  get field() {
    return [...this.invited, this.lcq.get("ef").winnerId];
  }

  get ranking() {
    const b = this.playoffs, all = [...this.groups.flatMap((g) => g.matches), ...b.matches];
    const [round2, round1] = [0, 1].map((k) => this.groups.flatMap((g) => g.eliminated()[k]));
    return [
      b.get("final").winnerId, b.get("final").loserId, b.get("third").winnerId, b.get("third").loserId,
      ...byDiff(["qf1", "qf2", "qf3", "qf4"].map((id) => b.get(id).loserId), all), // 5-8
      ...byDiff(round2, all), // 9-12
      ...byDiff(round1, all), // 13-16
    ];
  }

  toData() {
    return { lcq: this.lcq.toData(), groups: this.groups.map((g) => ({ id: g.id, matches: g.matches, standings: g.orderedStandings })), playoffs: this.playoffs.toData() };
  }
}

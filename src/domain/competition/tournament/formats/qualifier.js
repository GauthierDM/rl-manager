import { Bracket, BO, LETTERS } from "../core.js";
import { SwissStage } from "../swiss.js";

// Qualifs ouvertes d'un Open (Gauthier 04/12/2026, sur le modèle des qualifs RLCS) : 64 équipes, 16 places pour l'Open.
// 1. Double élimination jusqu'à 32 : 2 victoires avant 2 défaites. Upper tour 1 (32 matchs), Upper tour 2
//    (16 vainqueurs qualifiés), Lower tour 1 (perdants du tour 1), Lower tour 2 (contre les perdants de l'Upper tour 2,
//    16 vainqueurs qualifiés).
// 2. Phase suisse : 2 groupes de 16 (comme les Opens RLCS 2026), 3 victoires pour aller à l'Open, 3 défaites pour sortir.
// Tableau par seeds (note) : 1 contre 64, et les 2 meilleurs seeds ne se croisent pas avant la phase suisse.
export const QUALIFIER_SIZE = 64;

/** Ordre des seeds dans un tableau de n places : [1, n, n/2+1, n/2, ...] (1 et 2 dans deux moitiés opposées). */
export function seedOrder(/** @type {number} */ n) {
  let order = [1];
  while (order.length < n) {
    const size = order.length * 2;
    order = order.flatMap((s) => [s, size + 1 - s]);
  }
  return order;
}

export class OpenQualifier {
  /** @param {string} name @param {string[]} teamIds 64 équipes, de la meilleure à la plus faible */
  constructor(name, teamIds, rng = Math.random) {
    if (teamIds.length !== QUALIFIER_SIZE) throw new Error(`${name} needs ${QUALIFIER_SIZE} teams, got ${teamIds.length}`);
    this.name = name;
    this.rng = rng;
    this.teamIds = teamIds;
    this.bracket = new Bracket(`${name}-qualifier`, "double-elimination");
    /** @type {SwissStage[]} */
    this.swiss = [];
  }

  play(playSeries, onMatch) {
    const b = this.bracket;
    const bo = BO.qualifier;
    const order = seedOrder(QUALIFIER_SIZE);
    const half = QUALIFIER_SIZE / 2;
    const quarter = QUALIFIER_SIZE / 4;
    for (let k = 1; k <= half; k++) b.add(`u1-${k}`, "Qualifier · Upper round 1", 1, bo, `S${order[2 * k - 2]}`, `S${order[2 * k - 1]}`);
    for (let k = 1; k <= quarter; k++) b.add(`u2-${k}`, "Qualifier · Upper round 2", 2, bo, `W:u1-${2 * k - 1}`, `W:u1-${2 * k}`);
    for (let k = 1; k <= quarter; k++) b.add(`l1-${k}`, "Qualifier · Lower round 1", 2, bo, `L:u1-${2 * k - 1}`, `L:u1-${2 * k}`);
    // Lower tour 2 : perdant de l'autre moitié du tableau, pour ne pas rejouer un match du tour 1.
    for (let k = 1; k <= quarter; k++) b.add(`l2-${k}`, "Qualifier · Lower round 2", 3, bo, `W:l1-${k}`, `L:u2-${quarter + 1 - k}`);
    const keys = Object.fromEntries(this.teamIds.map((id, i) => [`S${i + 1}`, id]));
    b.play(keys, playSeries, onMatch);

    const seed = Object.fromEntries(this.teamIds.map((id, i) => [id, i]));
    const bySeed = (/** @type {string} */ x, /** @type {string} */ y) => seed[x] - seed[y];
    const winners = (/** @type {string} */ prefix) => b.matches.filter((m) => m.id.startsWith(prefix)).map((m) => m.winnerId).sort(bySeed);
    // Phase suisse : qualifiés de l'Upper d'abord, puis ceux du Lower, chacun dans l'ordre des seeds ;
    // répartis en serpentin dans les deux groupes de 16.
    const field = [...winners("u2-"), ...winners("l2-")];
    const halves = [field.filter((_, i) => i % 4 === 0 || i % 4 === 3), field.filter((_, i) => i % 4 === 1 || i % 4 === 2)];
    this.swiss = halves.map((ids, i) =>
      new SwissStage(`${this.name}-${LETTERS[i]}-swiss`, ids, this.rng, (round) => `Qualifier · Swiss ${LETTERS[i]}, round ${round}`).play(playSeries, onMatch),
    );
    return this;
  }

  /** Les 16 équipes qualifiées pour l'Open, dans l'ordre de la phase suisse. */
  get qualified() {
    return this.swiss.flatMap((s) => s.qualified);
  }

  /** Bilans des deux groupes suisses mélangés, du meilleur au moins bon. */
  get swissStandings() {
    return this.swiss.flatMap((s) => s.standings).sort((x, y) => y.w - x.w || (y.gw - y.gl) - (x.gw - x.gl));
  }

  /** Places 17 à 64 : éliminés de la phase suisse, puis du Lower tour 2, puis du Lower tour 1. */
  get eliminated() {
    const losers = (/** @type {string} */ prefix) => this.bracket.matches.filter((m) => m.id.startsWith(prefix)).map((m) => m.loserId);
    const out = new Set(this.swiss.flatMap((s) => s.eliminated));
    return [...this.swissStandings.map((r) => r.id).filter((id) => out.has(id)), ...losers("l2-"), ...losers("l1-")];
  }

  toData() {
    return {
      teamIds: this.teamIds,
      bracket: this.bracket.matches,
      swiss: this.swiss.map((s) => s.toData()),
      qualified: this.qualified,
      eliminated: this.eliminated,
    };
  }
}

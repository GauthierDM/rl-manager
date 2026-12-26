import { Bracket, BO, LETTERS } from "../core.js";
import { SwissStage, bySwissPlace } from "../swiss.js";

// Qualifs d'un Open ou d'un LCQ (règlement RLCS 2026, 2.2.2) : 16 places pour les groupes.
// 1. Double élimination (64 équipes) : 2 défaites et c'est fini. Opens 1 et 4, LCQ : il en reste 32.
//    Opens 2, 3, 5 et 6 : il en reste 24 (un Lower tour 3 de plus), rejointes par les 8 têtes de série exemptées.
// 2. Phase suisse : 2 groupes de 16, 3 victoires pour passer, 3 défaites pour sortir.
// Tableau par seeds : 1 contre 64, et les 2 meilleurs seeds ne se croisent pas avant la phase suisse.
export const QUALIFIER_SIZE = 64;
/** Têtes de série qui commencent en phase suisse aux Opens 2, 3, 5 et 6. */
export const PROTECTED_SEEDS = 8;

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
  /** @param {string} name @param {string[]} teamIds 64 équipes, ou 72 dont 8 exemptées du tableau, dans l'ordre des têtes de série */
  constructor(name, teamIds) {
    const extra = teamIds.length - QUALIFIER_SIZE;
    if (extra !== 0 && extra !== PROTECTED_SEEDS) throw new Error(`${name} needs ${QUALIFIER_SIZE} or ${QUALIFIER_SIZE + PROTECTED_SEEDS} teams, got ${teamIds.length}`);
    this.name = name;
    this.teamIds = teamIds;
    this.exempt = teamIds.slice(0, extra);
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
    if (this.exempt.length) for (let k = 1; k <= quarter / 2; k++) b.add(`l3-${k}`, "Qualifier · Lower round 3", 4, bo, `W:l2-${k}`, `W:l2-${quarter + 1 - k}`);
    const keys = Object.fromEntries(this.teamIds.slice(this.exempt.length).map((id, i) => [`S${i + 1}`, id]));
    b.play(keys, playSeries, onMatch);

    const seed = Object.fromEntries(this.teamIds.map((id, i) => [id, i]));
    const bySeed = (/** @type {string} */ x, /** @type {string} */ y) => seed[x] - seed[y];
    const winners = (/** @type {string} */ prefix) => b.matches.filter((m) => m.id.startsWith(prefix)).map((m) => m.winnerId).sort(bySeed);
    // Têtes de série de la phase suisse : place dans le tableau, puis seed ; serpentin dans les deux groupes.
    const field = [...this.exempt, ...winners("u2-"), ...winners(this.exempt.length ? "l3-" : "l2-")];
    const halves = [field.filter((_, i) => i % 4 === 0 || i % 4 === 3), field.filter((_, i) => i % 4 === 1 || i % 4 === 2)];
    this.swiss = halves.map((ids, i) =>
      new SwissStage(`${this.name}-${LETTERS[i]}-swiss`, ids, (round) => `Qualifier · Swiss ${LETTERS[i]}, round ${round}`).play(playSeries, onMatch),
    );
    return this;
  }

  /** Les 16 équipes qualifiées pour l'Open, dans l'ordre de la phase suisse. */
  get qualified() {
    return this.swissPlacings.slice(0, 16).map((r) => r.id);
  }

  /** Les deux groupes suisses mélangés, du meilleur au moins bon. */
  get swissPlacings() {
    return this.swiss.flatMap((s) => s.placings).sort(bySwissPlace);
  }

  /** Places 17 et plus : éliminés de la phase suisse, puis du Lower, du dernier tour au premier. */
  get eliminated() {
    const losers = (/** @type {string} */ prefix) => this.bracket.matches.filter((m) => m.id.startsWith(prefix)).map((m) => m.loserId);
    return [...this.swissPlacings.slice(16).map((r) => r.id), ...losers("l3-"), ...losers("l2-"), ...losers("l1-")];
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

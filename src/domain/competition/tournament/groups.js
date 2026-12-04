import { Match, Bracket, BO, standingsOf } from "./core.js";

// Groupe de 4 (Major, Worlds) : 3 rondes Bo3.
export class Group4 {
  constructor(id, teamIds) {
    this.id = id;
    this.teamIds = teamIds;
    this.matches = [];
  }

  get standings() {
    return standingsOf(this.teamIds, this.matches);
  }

  pick(filter) {
    return this.standings.filter(filter).sort((x, y) => x.seed - y.seed);
  }

  pair(a, b, round, playSeries, onMatch) {
    const m = new Match({ id: `${this.id}-${this.matches.length + 1}`, label: `Group ${this.id} · Round ${round}`, round, bestOf: BO.group });
    m.play(a, b, playSeries);
    this.matches.push(m);
    onMatch?.(m);
  }

  play(playSeries, onMatch) {
    const t = this.teamIds;
    this.pair(t[0], t[1], 1, playSeries, onMatch);
    this.pair(t[2], t[3], 1, playSeries, onMatch);

    const winners = this.pick((r) => r.w === 1);
    const losers = this.pick((r) => r.l === 1);
    this.pair(winners[0].id, winners[1].id, 2, playSeries, onMatch);
    this.pair(losers[0].id, losers[1].id, 2, playSeries, onMatch);

    // Ronde 3 : chacun affronte le seul adversaire qu'il n'a pas encore joué (round robin strict).
    // Avant, on opposait 2-0 contre 0-2 et 1-1 contre 1-1, ce qui pouvait rejouer un match de la ronde 1.
    const [lead, ...rest] = this.standings.map((r) => r.id);
    const opp = rest.find((id) => !this.hasPlayed(lead, id));
    const others = rest.filter((id) => id !== opp);
    this.pair(lead, opp, 3, playSeries, onMatch);
    this.pair(others[0], others[1], 3, playSeries, onMatch);
    return this;
  }

  hasPlayed(a, b) {
    return this.matches.some((m) => (m.teamA === a && m.teamB === b) || (m.teamA === b && m.teamB === a));
  }

  toData() {
    return { id: this.id, matches: this.matches, standings: this.standings };
  }
}

// Groupe GSL à 8 (LCQ, Open) : double élimination sans grande finale.
// prefix : début des ids des matchs (deux groupes dans un même Open), label : début des intitulés.
export class GslGroup {
  constructor(id, teamIds, { prefix = "", label = "" } = {}) {
    if (teamIds.length !== 8) throw new Error(`GSL group ${id} needs 8 teams, got ${teamIds.length}`);
    this.id = id;
    this.teamIds = teamIds;
    this.prefix = prefix;
    this.label = label;
    this.bracket = new Bracket(`gsl-${id}`, "gsl-group");
  }

  play(playSeries, onMatch) {
    const keys = Object.fromEntries(this.teamIds.map((t, i) => [`S${i + 1}`, t]));
    const b = this.bracket;
    const g = BO.gsl;
    const p = this.prefix;
    const add = (/** @type {string} */ id, /** @type {string} */ label, /** @type {number} */ round, /** @type {number} */ bo, /** @type {string} */ ra, /** @type {string} */ rb) =>
      b.add(`${p}${id}`, `${this.label}${label}`, round, bo, ra.replace(/^([WL]:)/, `$1${p}`), rb.replace(/^([WL]:)/, `$1${p}`));
    add("u1", "Upper round 1", 1, g.regular, "S1", "S2");
    add("u2", "Upper round 1", 1, g.regular, "S3", "S4");
    add("u3", "Upper round 1", 1, g.regular, "S5", "S6");
    add("u4", "Upper round 1", 1, g.regular, "S7", "S8");
    add("l1a", "Lower round 1 (a)", 1, g.regular, "L:u1", "L:u2");
    add("l1b", "Lower round 1 (b)", 1, g.regular, "L:u3", "L:u4");
    add("us1", "Upper semi 1", 2, g.regular, "W:u1", "W:u2");
    add("us2", "Upper semi 2", 2, g.regular, "W:u3", "W:u4");
    add("l2a", "Lower round 2 (a)", 2, g.regular, "L:us1", "W:l1a");
    add("l2b", "Lower round 2 (b)", 2, g.regular, "L:us2", "W:l1b");
    add("uf", "Upper final", 3, g.upperFinal, "W:us1", "W:us2");
    add("l3", "Lower round 3 (qualifier)", 3, g.qualifier, "W:l2a", "W:l2b");
    b.play(keys, playSeries, onMatch);
    return this;
  }

  // Places 1 à 4 : upper final gagnant, perdant, qualifier gagnant, perdant.
  ranking() {
    const at = (/** @type {string} */ id) => this.bracket.get(`${this.prefix}${id}`);
    return [at("uf").winnerId, at("uf").loserId, at("l3").winnerId, at("l3").loserId];
  }

  /** Éliminés : perdants du Lower tour 2 (5e-6e), puis du Lower tour 1 (7e-8e). */
  eliminated() {
    const at = (/** @type {string} */ id) => this.bracket.get(`${this.prefix}${id}`);
    return [[at("l2a").loserId, at("l2b").loserId], [at("l1a").loserId, at("l1b").loserId]];
  }

  get standings() {
    return standingsOf(this.teamIds, this.bracket.matches);
  }

  /** Bilans rangés selon les places du groupe (qualifiés, puis éliminés au tour 2, puis au tour 1). */
  get orderedStandings() {
    const rows = this.standings;
    const order = [...this.ranking(), ...this.eliminated().flat()];
    return order.map((id) => rows.find((r) => r.id === id));
  }

  get matches() {
    return this.bracket.matches;
  }

  toData() {
    return { id: this.id, matches: this.bracket.matches, standings: this.standings };
  }
}

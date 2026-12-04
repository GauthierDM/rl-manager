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

// Groupe GSL à 8 (LCQ) : double élimination sans grande finale.
export class GslGroup {
  constructor(id, teamIds) {
    if (teamIds.length !== 8) throw new Error(`GSL group ${id} needs 8 teams, got ${teamIds.length}`);
    this.id = id;
    this.teamIds = teamIds;
    this.bracket = new Bracket(`gsl-${id}`, "gsl-group");
  }

  play(playSeries, onMatch) {
    const keys = Object.fromEntries(this.teamIds.map((t, i) => [`S${i + 1}`, t]));
    const b = this.bracket;
    const g = BO.gsl;
    b.add("u1", "Upper round 1", 1, g.regular, "S1", "S2");
    b.add("u2", "Upper round 1", 1, g.regular, "S3", "S4");
    b.add("u3", "Upper round 1", 1, g.regular, "S5", "S6");
    b.add("u4", "Upper round 1", 1, g.regular, "S7", "S8");
    b.add("l1a", "Lower round 1 (a)", 1, g.regular, "L:u1", "L:u2");
    b.add("l1b", "Lower round 1 (b)", 1, g.regular, "L:u3", "L:u4");
    b.add("us1", "Upper semi 1", 2, g.regular, "W:u1", "W:u2");
    b.add("us2", "Upper semi 2", 2, g.regular, "W:u3", "W:u4");
    b.add("l2a", "Lower round 2 (a)", 2, g.regular, "L:us1", "W:l1a");
    b.add("l2b", "Lower round 2 (b)", 2, g.regular, "L:us2", "W:l1b");
    b.add("uf", "Upper final", 3, g.upperFinal, "W:us1", "W:us2");
    b.add("l3", "Lower round 3 (qualifier)", 3, g.qualifier, "W:l2a", "W:l2b");
    b.play(keys, playSeries, onMatch);
    return this;
  }

  // Places 1 à 4 : upper final gagnant, perdant, qualifier gagnant, perdant.
  ranking() {
    const b = this.bracket;
    return [b.get("uf").winnerId, b.get("uf").loserId, b.get("l3").winnerId, b.get("l3").loserId];
  }

  get standings() {
    return standingsOf(this.teamIds, this.bracket.matches);
  }

  toData() {
    return { id: this.id, matches: this.bracket.matches, standings: this.standings };
  }
}
// Groupe GSL à 4 (Open, Gauthier 04/12/2026, comme les groupes des Opens RLCS) : double élimination.
// Ouvertures S1-S4 et S2-S3, match des vainqueurs (1er), match d'élimination (4e), décisif (2e et 3e).
export class Gsl4Group {
  constructor(id, teamIds) {
    if (teamIds.length !== 4) throw new Error(`GSL group ${id} needs 4 teams, got ${teamIds.length}`);
    this.id = id;
    this.teamIds = teamIds;
    this.bracket = new Bracket(`gsl4-${id}`, "gsl-group");
  }

  play(playSeries, onMatch) {
    const keys = Object.fromEntries(this.teamIds.map((t, i) => [`S${i + 1}`, t]));
    const b = this.bracket;
    const g = BO.gsl;
    b.add(`${this.id}-o1`, `Group ${this.id} · Opening`, 1, g.regular, "S1", "S4");
    b.add(`${this.id}-o2`, `Group ${this.id} · Opening`, 1, g.regular, "S2", "S3");
    b.add(`${this.id}-win`, `Group ${this.id} · Winners' match`, 2, g.regular, `W:${this.id}-o1`, `W:${this.id}-o2`);
    b.add(`${this.id}-elim`, `Group ${this.id} · Elimination match`, 2, g.regular, `L:${this.id}-o1`, `L:${this.id}-o2`);
    b.add(`${this.id}-dec`, `Group ${this.id} · Decider`, 3, g.regular, `L:${this.id}-win`, `W:${this.id}-elim`);
    b.play(keys, playSeries, onMatch);
    return this;
  }

  /** Places 1 à 4 : vainqueur du match des vainqueurs, du décisif, perdant du décisif, perdant de l'élimination. */
  ranking() {
    const b = this.bracket;
    const at = (/** @type {string} */ m) => b.get(`${this.id}-${m}`);
    return [at("win").winnerId, at("dec").winnerId, at("dec").loserId, at("elim").loserId];
  }

  /** Bilans (victoires, défaites, écart), rangés selon les places du groupe. */
  get standings() {
    const rows = standingsOf(this.teamIds, this.bracket.matches);
    const order = this.ranking();
    return order.map((id) => rows.find((r) => r.id === id));
  }

  get matches() {
    return this.bracket.matches;
  }

  toData() {
    return { id: this.id, matches: this.bracket.matches, standings: this.standings };
  }
}

import { Bracket, Match, BO, shuffle } from "./core.js";

// Appariement dans un bilan donné, sans revanche si possible.
function pairWithin(list, allowRematch) {
  if (list.length === 0) return [];
  const [first, ...rest] = list;
  for (let i = 0; i < rest.length; i++) {
    const other = rest[i];
    if (!allowRematch && first.met.has(other.id)) continue;
    const tail = pairWithin(rest.filter((_, j) => j !== i), allowRematch);
    if (tail) return [[first, other], ...tail];
  }
  return null;
}

// Cahier des charges (section 1) : tirage 100 % aléatoire entre équipes au même bilan, sans revanche si possible.
function pairSwissRound(active, rng) {
  const buckets = new Map();
  for (const r of active) {
    const key = `${r.w}-${r.l}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)?.push(r);
  }
  const pairs = [];
  const ordered = [...buckets.values()].sort((x, y) => y[0].w - x[0].w);
  for (const list of ordered) {
    const drawn = shuffle(list, rng);
    pairs.push(...(pairWithin(drawn, false) ?? pairWithin(drawn, true) ?? []));
  }
  return pairs;
}

export class SwissStage {
  constructor(id, teamIds, rng = Math.random) {
    if (teamIds.length !== 16) throw new Error(`${id} needs 16 teams, got ${teamIds.length}`);
    this.id = id;
    this.rng = rng;
    this.teamIds = teamIds;
    this.bracket = new Bracket(id, "swiss");
    this.ranking = [];
    this.qualified = [];
    this.eliminated = [];
  }

  play(playSeries, onMatch) {
    const rec = this.teamIds.map((id, i) => ({ id, seed: i + 1, w: 0, l: 0, met: new Set() }));
    let active = rec;
    let round = 0;
    while (active.length > 0) {
      round++;
      const pairs = pairSwissRound(active, this.rng);
      if (pairs.length === 0) break;
      pairs.forEach(([a, b], i) => {
        const m = new Match({ id: `${this.id}-r${round}-${i + 1}`, label: `Round ${round}`, round, bestOf: BO.swiss });
        m.play(a.id, b.id, playSeries);
        this.bracket.matches.push(m);
        onMatch?.(m);
        a.met.add(b.id);
        b.met.add(a.id);
        if (m.winnerId === a.id) {
          a.w++;
          b.l++;
        } else {
          b.w++;
          a.l++;
        }
      });
      active = active.filter((r) => r.w < 3 && r.l < 3);
    }
    this.ranking = this.standings.map((r) => r.id);
    this.qualified = this.ranking.slice(0, 8);
    this.eliminated = this.ranking.slice(8);
    return this;
  }

  get standings() {
    return standingsOfSwiss(this.teamIds, this.bracket.matches);
  }

  toData() {
    return { id: this.id, matches: this.bracket.matches, standings: this.standings };
  }
}

import { standingsOf as standingsOfSwiss } from "./core.js";

/** Vrai si a et b se sont déjà affrontés dans ces matchs. */
export const haveMet = (matches, a, b) => matches.some((m) => (m.teamA === a && m.teamB === b) || (m.teamA === b && m.teamB === a));
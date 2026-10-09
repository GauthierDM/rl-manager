// Briques communes à tous les formats : matchs, arbres de slots, classements.

export const BO = {
  swiss: 3,
  group: 3,
  open: { qf: 5, sf: 5, final: 7 },
  gsl: { regular: 3, upperFinal: 5, qualifier: 3 },
  major: { upperQf: 7, lowerR1: 7, lowerQf: 5, semi: 7, grand: 7 },
  worlds: { upperQf: 5, lowerR1: 5, lowerR2: 5, lowerQf: 5, semi: 7, grand: 7 },
  playIn: { upperQf: 5, upperSemi: 5, lowerQf: 5, lowerSemi: 5 },
  lcq: { upperQf: 5, lowerR1: 5, lowerQf: 5, semi: 5, grand: 7 },
};

export const LETTERS = ["A", "B", "C", "D"];

export class Match {
  constructor({ id, label, round, bestOf }) {
    this.id = id;
    this.label = label;
    this.round = round;
    this.bestOf = bestOf;
    this.teamA = null;
    this.teamB = null;
    this.scoreA = 0;
    this.scoreB = 0;
    this.winnerId = null;
    this.loserId = null;
  }

  get done() {
    return this.winnerId !== null;
  }

  // Joue la série et enregistre le résultat sur le match.
  play(teamA, teamB, playSeries) {
    const r = playSeries(teamA, teamB, this.bestOf, this);
    if (r.winnerId !== teamA && r.winnerId !== teamB) {
      throw new Error(`Unknown winner in ${this.id}`);
    }
    this.teamA = teamA;
    this.teamB = teamB;
    this.scoreA = r.scoreA;
    this.scoreB = r.scoreB;
    this.winnerId = r.winnerId;
    this.loserId = r.winnerId === teamA ? teamB : teamA;
    return this;
  }
}

export class Bracket {
  constructor(id, kind) {
    this.id = id;
    this.kind = kind;
    this.matches = [];
    this.refs = new Map();
  }

  add(id, label, round, bestOf, refA, refB) {
    this.matches.push(new Match({ id, label, round, bestOf }));
    this.refs.set(id, [refA, refB]);
  }

  get(id) {
    const m = this.matches.find((x) => x.id === id);
    if (!m) throw new Error(`Unknown match ${id} in ${this.id}`);
    return m;
  }

  resolve(ref, keys) {
    if (ref.startsWith("W:") || ref.startsWith("L:")) {
      const m = this.get(ref.slice(2));
      const teamId = ref[0] === "W" ? m.winnerId : m.loserId;
      if (!teamId) throw new Error(`${ref} is not played yet`);
      return teamId;
    }
    if (!(ref in keys)) throw new Error(`Unknown slot ${ref} in ${this.id}`);
    return keys[ref];
  }

  play(keys, playSeries, onMatch) {
    for (const m of this.matches) {
      const [ra, rb] = this.refs.get(m.id);
      m.play(this.resolve(ra, keys), this.resolve(rb, keys), playSeries);
      onMatch?.(m);
    }
    return this;
  }

  toData() {
    return { id: this.id, kind: this.kind, matches: this.matches };
  }
}

// Classement d'un groupe : victoires, différentiel de manches, seed.
export function standingsOf(teamIds, matches) {
  const rows = teamIds.map((id, i) => ({ id, seed: i + 1, w: 0, l: 0, gw: 0, gl: 0 }));
  const byId = new Map(rows.map((r) => [r.id, r]));
  for (const m of matches) {
    if (!m.done) continue;
    const a = byId.get(m.teamA);
    const b = byId.get(m.teamB);
    if (!a || !b) continue;
    a.gw += m.scoreA;
    a.gl += m.scoreB;
    b.gw += m.scoreB;
    b.gl += m.scoreA;
    if (m.winnerId === m.teamA) {
      a.w++;
      b.l++;
    } else {
      b.w++;
      a.l++;
    }
  }
  return rows.sort((x, y) => y.w - x.w || (y.gw - y.gl) - (x.gw - x.gl) || x.seed - y.seed);
}

export function gameDiffOf(teamId, matches) {
  let diff = 0;
  for (const m of matches) {
    if (!m.done) continue;
    if (m.teamA === teamId) diff += m.scoreA - m.scoreB;
    else if (m.teamB === teamId) diff += m.scoreB - m.scoreA;
  }
  return diff;
}

// Trie des équipes par différentiel de manches sur l'ensemble des matchs donnés.
export const byDiff = (ids, matches) => [...ids].sort((a, b) => gameDiffOf(b, matches) - gameDiffOf(a, matches));

// Répartition en serpentin : seeds[0] = seed 1.
export function serpentineGroups(seeds) {
  const idx = [
    [0, 7, 8, 15],
    [1, 6, 9, 14],
    [2, 5, 10, 13],
    [3, 4, 11, 12],
  ];
  return idx.map((row) => row.map((i) => seeds[i]));
}

// Clés A1..D4 : place de chaque équipe dans les groupes.
export function groupKeys(groups) {
  const keys = {};
  for (const g of groups) g.standings.forEach((r, i) => (keys[`${g.id}${i + 1}`] = r.id));
  return keys;
}
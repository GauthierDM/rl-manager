// Briques communes à tous les formats : matchs, arbres de slots, classements.

export const BO = {
  swiss: 3,
  group: 3,
  open: { qf: 5, sf: 5, final: 7, upperQf: 5, lowerR1: 5, lowerQf: 5, semi: 5, grand: 7 },
  gsl: { regular: 3, upperFinal: 5, qualifier: 3 },
  qualifier: 3,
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

/** Copie mélangée (Fisher-Yates). */
export function shuffle(list, rng = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Tirage au sort d'un arbre de playoffs. Les équipes de chaque chapeau (liste de clés, ex. ["A1", "B1", "C1", "D1"])
 * sont mélangées entre les places de ce chapeau : aucun chemin figé, seuls les chapeaux comptent.
 * pairs : affiches du premier tour ([clé, clé]) ; clash(a, b) vrai si deux équipes ne doivent pas s'y croiser
 * (même groupe, déjà affrontées...). On retire au plus `tries` fois, puis on garde le tirage le moins mauvais.
 * @param {Record<string, string>} keys clé -> équipe avant tirage
 * @param {string[][]} pots
 * @param {{ pairs?: string[][], clash?: (a: string, b: string) => boolean, rng?: () => number, tries?: number }} [options]
 * @returns {Record<string, string>}
 */
export function drawBracketKeys(keys, pots, { pairs = [], clash = () => false, rng = Math.random, tries = 60 } = {}) {
  let best = keys;
  let bestCost = Infinity;
  for (let k = 0; k < tries && bestCost > 0; k++) {
    const drawn = { ...keys };
    for (const pot of pots) shuffle(pot.map((key) => keys[key]), rng).forEach((id, i) => (drawn[pot[i]] = id));
    const cost = pairs.filter(([a, b]) => clash(drawn[a], drawn[b])).length;
    if (cost < bestCost) {
      best = drawn;
      bestCost = cost;
    }
  }
  return best;
}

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

const PERMS_4 = (() => {
  const out = [];
  const build = (left, acc) => (left.length ? left.forEach((x, i) => build([...left.slice(0, i), ...left.slice(i + 1)], [...acc, x])) : out.push(acc));
  build([0, 1, 2, 3], []);
  return out; // l'identité (= serpentin) en premier
})();

// Paires de même région inévitables : n équipes réparties au mieux dans `groups` groupes.
function minSameRegionPairs(regions, groups) {
  const counts = {};
  for (const r of regions) counts[r] = (counts[r] ?? 0) + 1;
  let pairs = 0;
  for (const n of Object.values(counts)) {
    const q = Math.floor(n / groups);
    const rem = n % groups;
    pairs += rem * ((q + 1) * q) / 2 + (groups - rem) * (q * (q - 1)) / 2;
  }
  return pairs;
}

/**
 * Tirage des 4 groupes : chapeaux du serpentin (seeds 1-4, 5-8, 9-12, 13-16), une équipe de chaque
 * chapeau par groupe, sans deux équipes de la même région dans un groupe. Si c'est impossible
 * (une région a plus d'équipes que de groupes), le nombre de paires de même région est minimisé.
 * Sans rng : à coût égal, on garde le placement le plus proche du serpentin (tests).
 * Avec rng : chaque chapeau est tiré au sort, seule la contrainte de région reste (en jeu).
 * regionOf : { id: région } ou fonction id -> région. Renvoie { groups, clashes : [{ group, region, teams }] }.
 */
export function drawGroups(seeds, regionOf = null, rng = null) {
  const base = serpentineGroups(seeds);
  if (!regionOf && !rng) return { groups: base, clashes: [] };
  const regionFn = !regionOf ? () => null : typeof regionOf === "function" ? regionOf : (id) => regionOf[id];
  const region = (id) => regionFn(id) ?? `?${id}`; // région inconnue : jamais en conflit
  // Avec rng : ordre de chaque chapeau et ordre d'essai des placements tirés au sort,
  // donc un tirage au hasard parmi les meilleurs (même contrainte de région).
  const pots = [0, 1, 2, 3].map((k) => base.map((g) => g[k])).map((pot) => (rng ? shuffle(pot, rng) : pot));
  const perms = rng ? shuffle(PERMS_4, rng) : PERMS_4;
  const floor = minSameRegionPairs(seeds.map(region), base.length);
  const groups = base.map(() => []);
  let best = base;
  let bestCost = Infinity;
  const search = (k, cost) => {
    if (cost >= bestCost) return;
    if (k === pots.length) {
      bestCost = cost;
      best = groups.map((g) => [...g]);
      return;
    }
    for (const p of perms) {
      let add = 0;
      p.forEach((from, g) => {
        const r = region(pots[k][from]);
        for (const id of groups[g]) if (region(id) === r) add++;
      });
      p.forEach((from, g) => groups[g].push(pots[k][from]));
      search(k + 1, cost + add);
      for (const g of groups) g.pop();
      if (bestCost <= floor) return;
    }
  };
  search(0, 0);
  const clashes = [];
  best.forEach((ids, i) => {
    const byRegion = {};
    for (const id of ids) (byRegion[region(id)] ??= []).push(id);
    for (const [r, teams] of Object.entries(byRegion)) if (teams.length > 1) clashes.push({ group: LETTERS[i], region: r, teams });
  });
  return { groups: best, clashes };
}

// Clés A1..D4 : place de chaque équipe dans les groupes.
export function groupKeys(groups) {
  const keys = {};
  for (const g of groups) g.standings.forEach((r, i) => (keys[`${g.id}${i + 1}`] = r.id));
  return keys;
}

/**
 * Places de playoffs après les groupes, tirées au sort par chapeau (1ers, 2es, 3es) :
 * deux équipes du même groupe ne se recroisent pas au premier tour si on peut l'éviter.
 * draw : { pots, pairs } (formats/playoffs.js, DRAWS).
 */
export function playoffKeys(groups, draw, rng = Math.random) {
  const keys = groupKeys(groups);
  const groupOf = {};
  for (const g of groups) for (const id of g.teamIds) groupOf[id] = g.id;
  return drawBracketKeys(keys, draw.pots, { pairs: draw.pairs, clash: (a, b) => groupOf[a] === groupOf[b], rng });
}

import { Bracket, Match, BO, standingsOf } from "./core.js";

/** Somme des victoires des adversaires déjà rencontrés (score Buchholz, règlement 2.1). */
const buchholz = (r, byId) => [...r.met].reduce((sum, id) => sum + byId[id].w, 0);

// Appariement dans un bilan donné, du mieux au moins bien placé : le premier contre le dernier, sans revanche si possible.
// regionOf : au plus `same` matchs entre deux équipes d'une même région.
function pairWithin(list, allowRematch, regionOf = null, same = 0) {
  if (list.length === 0) return [];
  const [first, ...rest] = list;
  for (let i = rest.length - 1; i >= 0; i--) {
    const other = rest[i];
    if (!allowRematch && first.met.has(other.id)) continue;
    const left = same - Number(regionOf !== null && regionOf[first.id] === regionOf[other.id]);
    if (left < 0) continue;
    const tail = pairWithin(rest.filter((_, j) => j !== i), allowRematch, regionOf, left);
    if (tail) return [[first, other], ...tail];
  }
  return null;
}

// Règlement RLCS 2026 : équipes au même bilan, rangées au score Buchholz puis à la tête de série.
function pairSwissRound(active, byId, regionOf) {
  const buckets = new Map();
  for (const r of active) {
    const key = `${r.w}-${r.l}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)?.push(r);
  }
  const pairs = [];
  const ordered = [...buckets.values()].sort((x, y) => y[0].w - x[0].w);
  let floating = []; // nombre impair au même bilan : la dernière joue avec le bilan suivant
  for (const list of ordered) {
    const sorted = [...floating, ...[...list].sort((x, y) => buchholz(y, byId) - buchholz(x, byId) || x.seed - y.seed)];
    floating = sorted.length % 2 ? [sorted.pop()] : [];
    let found = null;
    // Le moins possible de matchs entre équipes d'une même région, sans revanche.
    if (regionOf) for (let same = 0; !found && same <= sorted.length / 2; same++) found = pairWithin(sorted, false, regionOf, same);
    pairs.push(...(found ?? pairWithin(sorted, false) ?? pairWithin(sorted, true) ?? []));
  }
  return pairs;
}

// Groupe suisse de 16 : 3 victoires pour passer, 3 défaites pour sortir, la moitié des équipes passe.
// Options : regionOf ({ id: région }) évite les matchs entre équipes d'une même région ; avec rounds, tout le monde joue ce nombre de
// rondes et les `through` premières passent ; firstRound tire les affiches de la ronde 1. teamIds : dans l'ordre des têtes de série. label(round) : intitulé des matchs.
export class SwissStage {
  constructor(id, teamIds, label = (/** @type {number} */ round) => `Round ${round}`, { regionOf = null, rounds = 0, through = teamIds.length / 2, firstRound = null } = {}) {
    if (!rounds && teamIds.length !== 16) throw new Error(`${id} needs 16 teams, got ${teamIds.length}`);
    this.id = id;
    this.label = label;
    this.regionOf = regionOf;
    this.rounds = rounds;
    this.through = through;
    this.firstRound = firstRound;
    this.teamIds = teamIds;
    this.bracket = new Bracket(id, "swiss");
    /** Du meilleur au moins bon : { id, seed, w, l, buchholz }. */
    this.placings = [];
    this.ranking = [];
    this.qualified = [];
    this.eliminated = [];
  }

  play(playSeries, onMatch) {
    const rec = this.teamIds.map((id, i) => ({ id, seed: i + 1, w: 0, l: 0, met: new Set() }));
    const byId = Object.fromEntries(rec.map((r) => [r.id, r]));
    let active = rec;
    let round = 0;
    while (active.length > 0) {
      round++;
      const pairs = round === 1 && this.firstRound ? this.firstRound().map((ids) => ids.map((id) => byId[id])) : pairSwissRound(active, byId, this.regionOf);
      if (pairs.length === 0) break;
      pairs.forEach(([a, b], i) => {
        const m = new Match({ id: `${this.id}-r${round}-${i + 1}`, label: this.label(round), round, bestOf: BO.swiss });
        m.play(a.id, b.id, playSeries);
        this.bracket.matches.push(m);
        onMatch?.(m);
        a.met.add(b.id);
        b.met.add(a.id);
        const [won, lost] = m.winnerId === a.id ? [a, b] : [b, a];
        won.w++;
        lost.l++;
      });
      active = this.rounds ? (round < this.rounds ? active : []) : active.filter((r) => r.w < 3 && r.l < 3);
    }
    this.placings = rec.map((r) => ({ id: r.id, seed: r.seed, w: r.w, l: r.l, buchholz: buchholz(r, byId) })).sort(bySwissPlace);
    this.ranking = this.placings.map((r) => r.id);
    this.qualified = this.ranking.slice(0, this.through);
    this.eliminated = this.ranking.slice(this.through);
    return this;
  }

  get standings() {
    return standingsOf(this.teamIds, this.bracket.matches);
  }

  toData() {
    return { id: this.id, matches: this.bracket.matches, standings: this.standings };
  }
}

/** Place en phase suisse : victoires, défaites, Buchholz, tête de série (2.3.1.3). */
export const bySwissPlace = (x, y) => y.w - x.w || x.l - y.l || y.buchholz - x.buchholz || x.seed - y.seed;

// Résolveur de série pour le moteur de tournois.
// Le moteur appelle (idA, idB, bestOf) et attend { winnerId, scoreA, scoreB }.

// Même formule que la V2 : écart de rating / 8.
const winChance = (ra, rb) => 1 / (1 + Math.exp(-(ra - rb) / 8));

export function makeSeriesResolver(teamById, pressure, rate, onGame) {
  return (aId, bId, bo) => {
    const a = teamById[aId];
    const b = teamById[bId];
    const need = Math.floor(bo / 2) + 1;
    let wa = 0;
    let wb = 0;
    while (wa < need && wb < need) {
      const ra = rate ? rate(a, pressure) : { avg: a.rating, ratings: null };
      const rb = rate ? rate(b, pressure) : { avg: b.rating, ratings: null };
      const aWins = Math.random() < winChance(ra.avg, rb.avg);
      if (aWins) wa++;
      else wb++;
      onGame?.({ a, b, aWins, pressure, ra, rb });
    }
    return { winnerId: wa > wb ? aId : bId, scoreA: wa, scoreB: wb };
  };
}
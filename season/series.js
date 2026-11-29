// Résolveur de série pour le moteur de tournois.
// Le moteur appelle (idA, idB, bestOf, match) et attend { winnerId, scoreA, scoreB }.

// Même formule que la V2 : écart de rating / 8.
export const winChance = (ra, rb) => 1 / (1 + Math.exp(-(ra - rb) / 8));

// onGame(game) peut renvoyer un compte rendu de manche : il est collecté et passé à onSeries.
// onSeries({ a, b, bestOf, match, scoreA, scoreB, winnerId, games, pressure }) est appelé à la fin de chaque série.
export function makeSeriesResolver(teamById, pressure, rate, onGame, onSeries) {
  return (aId, bId, bo, match) => {
    const a = teamById[aId];
    const b = teamById[bId];
    const need = Math.floor(bo / 2) + 1;
    const games = [];
    let wa = 0;
    let wb = 0;
    while (wa < need && wb < need) {
      const ra = rate ? rate(a, pressure) : { avg: a.rating, ratings: null };
      const rb = rate ? rate(b, pressure) : { avg: b.rating, ratings: null };
      const aWins = Math.random() < winChance(ra.avg, rb.avg);
      if (aWins) wa++;
      else wb++;
      games.push(onGame?.({ a, b, aWins, pressure, ra, rb }) ?? null);
    }
    const result = { winnerId: wa > wb ? aId : bId, scoreA: wa, scoreB: wb };
    onSeries?.({ a, b, bestOf: bo, match, games, pressure, ...result });
    return result;
  };
}

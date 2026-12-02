// Résolveur de série pour le moteur de tournois.
import { UPSETS } from "./config.js";

const withForm = (r, bonus) => (bonus ? { ...r, avg: r.avg + bonus, hot: true } : r);

// Le moteur appelle (idA, idB, bestOf, match) et attend { winnerId, scoreA, scoreB }.

// Même formule que la V2 : écart de rating / 8.
export const winChance = (ra, rb) => 1 / (1 + Math.exp(-(ra - rb) / 8));

/**
 * Forme de l'événement : quelques équipes hors du top de l'événement sont « en état de grâce » (exploits rares).
 * @param {{ id: string, rating: number }[]} field équipes de l'événement
 * @returns {Record<string, number>} bonus de note par équipe (absent = 0)
 */
export function drawEventForm(field, rng = Math.random, cfg = UPSETS) {
  const form = {};
  [...field]
    .sort((a, b) => b.rating - a.rating)
    .slice(cfg.protectedTop)
    .forEach((t) => {
      if (rng() < cfg.hotChance) form[t.id] = cfg.boost.min + rng() * (cfg.boost.max - cfg.boost.min);
    });
  return form;
}

// onGame(game) peut renvoyer un compte rendu de manche : il est collecté et passé à onSeries.
// onSeries({ a, b, bestOf, match, scoreA, scoreB, winnerId, games, pressure }) est appelé à la fin de chaque série.
// form : bonus de l'événement par équipe (drawEventForm), ajouté à la note de chaque manche.
export function makeSeriesResolver(teamById, pressure, rate, onGame, onSeries, form = {}) {
  return (aId, bId, bo, match) => {
    const a = teamById[aId];
    const b = teamById[bId];
    const need = Math.floor(bo / 2) + 1;
    const games = [];
    let wa = 0;
    let wb = 0;
    while (wa < need && wb < need) {
      const ra = withForm(rate ? rate(a, pressure) : { avg: a.rating, ratings: null }, form[aId]);
      const rb = withForm(rate ? rate(b, pressure) : { avg: b.rating, ratings: null }, form[bId]);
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

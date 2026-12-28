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

/**
 * Ce que l'état de grâce apporte, en chiffres affichables (ui/season/zoneModal.js).
 * chance : chances de gagner une manche contre une équipe de même niveau, en %.
 */
export function zoneEffect(rating, boost) {
  const [before, after] = [Math.round(rating), Math.round(rating + boost)];
  return { before, after, gain: after - before, chance: Math.round(100 * winChance(rating + boost, rating)) };
}

// onGame(game) peut renvoyer un compte rendu de manche : il est collecté et passé à onSeries.
// onSeries({ a, b, bestOf, match, scoreA, scoreB, winnerId, games, pressure }) est appelé à la fin de chaque série.
// direct : série suivie par l'utilisateur (app/liveSeason.js) ; null pour les autres. Il rend les manches déjà vues (stored),
// puis ajuste chaque manche à venir avec les choix de l'utilisateur (adjust). onStored les recompte dans les stats.
// form : bonus de l'événement par équipe (drawEventForm), ajouté à la note de chaque manche.
export function makeSeriesResolver(teamById, pressure, rate, onGame, onSeries, form = {}, direct = null) {
  return (aId, bId, bo, match) => {
    const a = teamById[aId];
    const b = teamById[bId];
    const need = Math.floor(bo / 2) + 1;
    const games = [];
    let wa = 0;
    let wb = 0;
    const director = direct?.({ a, b, bestOf: bo, match, rate }) ?? null;
    for (const g of director?.stored ?? []) {
      director.onStored(g, a, b);
      if (g.aWins) wa++;
      else wb++;
      games.push(g);
    }
    while (wa < need && wb < need) {
      const play = () => {
        const base = director?.rate(games) ?? null;
        const ra = withForm(base?.ra ?? (rate ? rate(a, pressure) : { avg: a.rating, ratings: null }), form[aId]);
        const rb = withForm(base?.rb ?? (rate ? rate(b, pressure) : { avg: b.rating, ratings: null }), form[bId]);
        const aWins = Math.random() < winChance(ra.avg, rb.avg);
        return { aWins, report: onGame?.({ a, b, aWins, pressure, ra, rb, demolisher: base?.demolisher ?? null }) ?? null };
      };
      const { aWins, report } = director ? director.isolate(games.length, play) : play();
      if (aWins) wa++;
      else wb++;
      games.push(report);
    }
    const result = { winnerId: wa > wb ? aId : bId, scoreA: wa, scoreB: wb };
    onSeries?.({ a, b, bestOf: bo, match, games, pressure, ...result });
    return result;
  };
}

import { state } from "../core/state.js";
import { overall } from "../data/loader.js";

// Tire un élément au hasard, avec une probabilité proportionnelle à weight(x).
export function pickWeighted(list, weight) {
  const total = list.reduce((s, x) => s + weight(x), 0);
  let r = Math.random() * total;
  for (const x of list) {
    r -= weight(x);
    if (r <= 0) return x;
  }
  return list[list.length - 1];
}

// Note d'un joueur pour une manche : OVR + effet de pression + forme aléatoire.
export function gameRating(p, pressure) {
  const form = (Math.random() + Math.random() + Math.random() - 1.5) * 4;
  const pressureEffect = ((p.stats.pressure - 50) / 50) * pressure * 3;
  return overall(p) + pressureEffect + form;
}

// Appelé par rlcs.js à chaque manche : moyenne de l'équipe et note de chaque joueur.
export function rateTeam(team, pressure) {
  const ratings = team.playerIds.map((id) => ({ id, r: gameRating(state.players[id], pressure) }));
  const avg = ratings.reduce((s, x) => s + x.r, 0) / ratings.length;
  return { avg, ratings };
}
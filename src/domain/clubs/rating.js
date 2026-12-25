import { state } from "../../app/state.js";
import { ovrOf as overall } from "../players/players.js";
import { lineupIds } from "./lineup.js";
import { coachModifier } from "./coachInfluence.js";
import { missingPositionsMalus, outOfPositionMalus } from "../players/positions.js";
import { moraleMalus } from "./clubs.js";
import { injuryMalus } from "../players/injuries.js";
import { unhappyMalus } from "../players/morale.js";
import { difficultyBonus } from "../career/challenges.js";
import { officeBonus } from "./clubOffice.js";
import { fatigueMalus, teamLifeBonus } from "./teamLife.js";
import { adaptationMalus } from "../players/adaptation.js";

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

// Note d'un joueur pour une manche : OVR + effet de pression + forme aléatoire (moins le malus s'il joue blessé,
// et celui d'un joueur pas encore adapté à la région de son équipe, sim/adaptation.js).
export function gameRating(p, pressure, region = null) {
  const form = (Math.random() + Math.random() + Math.random() - 1.5) * 4;
  const pressureEffect = ((p.stats.pressure - 50) / 50) * pressure * 3;
  return overall(p) - outOfPositionMalus(p) - injuryMalus(p) - fatigueMalus(p) - adaptationMalus(p, region) + pressureEffect + form;
}

// Appelé à chaque manche : moyenne des titulaires + effet du coach + équilibre des postes, et note de chaque joueur.
// Le coach et les postes non couverts agissent sur la force collective (avg), pas sur les notes individuelles.
// lineup : trio imposé (changement de joueur pendant une série, app/liveSeason.js) ; sinon celui de l'effectif.
export function rateTeam(team, pressure, lineup = lineupIds(team, state.players)) {
  const ratings = lineup.map((id) => ({ id, r: gameRating(state.players[id], pressure, team.region) }));
  const coach = coachModifier(team, state.players, pressure, lineup);
  // Le malus hors poste est déjà dans chaque note : seul le malus des postes non couverts s'ajoute ici.
  const balance = missingPositionsMalus(lineup.map((id) => state.players[id]));
  // Retards de salaires ou bootcamp annulé (événements financiers) : l'équipe joue un peu moins bien.
  // Joueurs dont la demande de départ a été refusée (sim/morale.js) : ils traînent des pieds.
  const avg = ratings.reduce((s, x) => s + x.r, 0) / ratings.length + coach - balance - moraleMalus(team) - unhappyMalus(team, state.players)
    + teamLifeBonus(state.career, team.id, lineup.map((id) => state.players[id]), pressure) // entente, capitaine, moral (équipe de l'utilisateur)
    + officeBonus(state.career, team.id, pressure) // stage, suivi mental
    + difficultyBonus(state.career, team.id);
  return { avg, ratings, coach };
}

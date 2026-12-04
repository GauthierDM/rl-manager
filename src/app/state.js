// État partagé de l'application. Les autres modules lisent et écrivent state.x,
// sans réaffecter de variable importée.
export const state = {
  players: {},
  teams: [],
  formerTeams: [], // équipes dont une nouvelle structure a repris le roster : plus en jeu, mais leur nom et leur palmarès restent
  user: null,
  career: null,
  seasonStats: {},
  viewerPages: null,
  viewerIndex: 0,
};

import { amateurTeam } from "../domain/competition/season/amateurs.js";

// Une équipe en jeu, une ancienne équipe (historique, palmarès) ou une équipe amateur des qualifs ouvertes.
export const teamById = (id) => state.teams.find((t) => t.id === id) ?? state.formerTeams.find((t) => t.id === id) ?? amateurTeam(id) ?? undefined;
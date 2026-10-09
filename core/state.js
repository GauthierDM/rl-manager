// État partagé de l'application. Les autres modules lisent et écrivent state.x,
// sans réaffecter de variable importée.
export const state = {
  players: {},
  teams: [],
  user: null,
  career: null,
  seasonStats: {},
  viewerPages: null,
  viewerIndex: 0,
};

export const teamById = (id) => state.teams.find((t) => t.id === id);
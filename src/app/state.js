// État partagé de l'application. Les autres modules lisent et écrivent state.x,
// sans réaffecter de variable importée.
/** @typedef {import("../domain/players/players.js").Player} Player */
/** @typedef {import("../domain/market/offseason.js").Team} Team */

/**
 * career et user : null hors carrière et hors compte. career reste en any : sa forme est celle de la sauvegarde
 * (docs/design.md), chaque module en décrit la partie qu'il utilise.
 * @type {{ players: Record<string, Player>, teams: Team[], formerTeams: Team[], user: any, career: any,
 *   seasonStats: Record<string, any>, viewerPages: any, viewerIndex: number }}
 */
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
export const teamById = (/** @type {string | null | undefined} */ id) => state.teams.find((t) => t.id === id) ?? state.formerTeams.find((t) => t.id === id) ?? amateurTeam(id) ?? undefined;
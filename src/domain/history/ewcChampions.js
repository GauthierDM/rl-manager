// @ts-check
// Vainqueurs réels de l'Esports World Cup sur Rocket League, relevés le 29/12/2026 hors Liquipedia
// (esportsworldcup.com, Arab News, SPA, DAZN, Insider Gaming, Esports.gg, Wikipedia).
// Gamers8 (2022 et 2023), l'ancêtre de la compétition, portait un autre nom : non compté.
// Données de référence en lecture seule, comme data/worldChampions.js.

/**
 * @typedef {object} EwcChampionship
 * @property {number} year
 * @property {string} location  Ville.
 * @property {string} org       Nom de l'organisation.
 * @property {string} runnerUp  Finaliste.
 * @property {string[]} players Joueurs titulaires sacrés.
 * @property {string} coach
 */

/** @type {readonly EwcChampionship[]} Du plus ancien au plus récent. */
export const REAL_EWC_CHAMPIONS = Object.freeze([
  { year: 2024, location: "Riyadh", org: "Team BDS", runnerUp: "Team Falcons", players: ["M0nkey M00n", "dralii", "ExoTiiK"], coach: "Kassio" },
  { year: 2025, location: "Riyadh", org: "Karmine Corp", runnerUp: "Geekay Esports", players: ["Vatira", "Atow", "dralii"], coach: "Ferra" },
  { year: 2026, location: "Paris", org: "Team Falcons", runnerUp: "Spacestation Gaming", players: ["Rw9", "Kiileerrz", "dralii"], coach: "d7oom-24" },
]);

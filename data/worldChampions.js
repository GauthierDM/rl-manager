// @ts-check
// Palmarès réel des RLCS World Championships (format 3v3), relevé sur Liquipedia le 28/11/2026.
// Données de référence en lecture seule : le jeu ne les modifie jamais.
// Les titres gagnés pendant une carrière vont dans la sauvegarde (career.titles et career.history, voir sim/career.js).
// RLCS Season 9 (2020) : Worlds annulés (COVID-19). RLCS X (2020-21) : pas de championnat du monde.

/**
 * @typedef {object} WorldChampionship
 * @property {string} season    Nom de la saison RLCS.
 * @property {number} year      Année de la finale.
 * @property {string} location  Ville de la finale.
 * @property {string} team      Nom de l'équipe au moment du titre.
 * @property {string} org       Nom actuel de l'organisation, pour regrouper les titres (et les relier aux équipes du jeu).
 * @property {string} runnerUp  Finaliste.
 * @property {string[]} players Joueurs titulaires sacrés.
 * @property {string} [coach]   Coach, s'il y en avait un.
 */

/** @type {readonly WorldChampionship[]} Du plus ancien au plus récent. */
export const REAL_WORLD_CHAMPIONS = Object.freeze([
  { season: "Season 1", year: 2016, location: "Los Angeles", team: "iBUYPOWER Cosmic", org: "iBUYPOWER", runnerUp: "FlipSid3 Tactics", players: ["Kronovi", "Lachinio", "0ver Zer0"] },
  { season: "Season 2", year: 2016, location: "Amsterdam", team: "FlipSid3 Tactics", org: "FlipSid3 Tactics", runnerUp: "Mock-It eSports EU", players: ["Markydooda", "kuxir97", "gReazymeister"] },
  { season: "Season 3", year: 2017, location: "Los Angeles", team: "Northern Gaming", org: "Northern Gaming", runnerUp: "Mock-It eSports EU", players: ["remkoe", "Deevo", "Turbopolsa"] },
  { season: "Season 4", year: 2017, location: "Washington D.C.", team: "Gale Force eSports", org: "Gale Force eSports", runnerUp: "Method", players: ["Kaydop", "Turbopolsa", "ViolentPanda"] },
  { season: "Season 5", year: 2018, location: "London", team: "Dignitas", org: "Dignitas", runnerUp: "NRG Esports", players: ["ViolentPanda", "Kaydop", "Turbopolsa"] },
  { season: "Season 6", year: 2018, location: "Las Vegas", team: "Cloud9", org: "Cloud9", runnerUp: "Dignitas", players: ["SquishyMuffinz", "Torment", "Gimmick"] },
  { season: "Season 7", year: 2019, location: "Newark", team: "Renault Vitality", org: "Team Vitality", runnerUp: "G2 Esports", players: ["Fairy Peak!", "Scrub Killa", "Kaydop"], coach: "Gregan" },
  { season: "Season 8", year: 2019, location: "Madrid", team: "NRG Esports", org: "NRG", runnerUp: "Renault Vitality", players: ["GarrettG", "jstn.", "Turbopolsa"], coach: "Sizz" },
  { season: "2021-22", year: 2022, location: "Fort Worth", team: "Team BDS", org: "Team BDS", runnerUp: "G2 Esports", players: ["M0nkey M00n", "Extra", "Seikoo"], coach: "Mew" },
  { season: "2022-23", year: 2023, location: "Düsseldorf", team: "Team Vitality", org: "Team Vitality", runnerUp: "Team BDS", players: ["Alpha54", "Radosin", "zen"], coach: "Ferra" },
  { season: "2024", year: 2024, location: "Fort Worth", team: "Team BDS", org: "Team BDS", runnerUp: "G2 Stride", players: ["M0nkey M00n", "dralii", "ExoTiiK"], coach: "Kassio" },
  { season: "2025", year: 2025, location: "Lyon", team: "NRG", org: "NRG", runnerUp: "Team Falcons", players: ["Atomic", "BeastMode", "Daniel"], coach: "Satthew" },
  { season: "2026", year: 2026, location: "Fort Worth", team: "Team Falcons", org: "Team Falcons", runnerUp: "Spacestation Gaming", players: ["Rw9", "Kiileerrz", "dralii"], coach: "d7oom-24" },
]);

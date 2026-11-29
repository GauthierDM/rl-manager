// @ts-check
// Vainqueurs réels des Majors RLCS internationaux (format 3v3), de 2021-22 à 2026 (comme data/worldChampions.js),
// relevés sur Liquipedia le 29/11/2026 (page S-Tier Tournaments + pages de chaque Major pour les rosters).
// Données de référence en lecture seule : le jeu ne les modifie jamais.
// Les Majors gagnés pendant une carrière vont dans la sauvegarde (career.titles et career.history, voir sim/career.js).
// Non comptés : les « Majors » régionaux de RLCS X (2020-21, EU et NA séparés) et les Majors 1v1 de 2025.

/**
 * @typedef {object} MajorChampionship
 * @property {string} season    Saison RLCS.
 * @property {string} event     Nom du Major.
 * @property {number} year      Année de la finale.
 * @property {string} location  Ville.
 * @property {string} team      Nom de l'équipe au moment du titre.
 * @property {string} org       Nom de l'organisation, pour regrouper les titres (et les relier aux équipes du jeu).
 * @property {string} runnerUp  Finaliste.
 * @property {string[]} players Joueurs titulaires sacrés (pseudos tels qu'écrits dans data/teams.json quand le joueur y est).
 * @property {string} [coach]   Coach principal.
 */

/** @type {readonly MajorChampionship[]} Du plus ancien au plus récent. */
export const REAL_MAJOR_CHAMPIONS = Object.freeze([
  { season: "2021-22", event: "Fall Major", year: 2021, location: "Stockholm", team: "Team BDS", org: "Team BDS", runnerUp: "NRG", players: ["MaRc_By_8.", "M0nkey M00n", "Extra"], coach: "Kael" },
  { season: "2021-22", event: "Winter Major", year: 2022, location: "Los Angeles", team: "G2 Esports", org: "G2 Esports", runnerUp: "Team Queso", players: ["JKnaps", "Chicago", "Atomic"], coach: "Satthew" },
  { season: "2021-22", event: "Spring Major", year: 2022, location: "London", team: "Moist Esports", org: "Moist Esports", runnerUp: "Team Falcons", players: ["Joyo", "Vatira", "rise"], coach: "noah" },
  { season: "2022-23", event: "Fall Major", year: 2022, location: "Rotterdam", team: "Gen.G Mobil1 Racing", org: "Gen.G Mobil1 Racing", runnerUp: "Moist Esports", players: ["ApparentlyJack", "Chronic", "noly"], coach: "Allushin" },
  { season: "2022-23", event: "Winter Major", year: 2023, location: "San Diego", team: "Karmine Corp", org: "Karmine Corp", runnerUp: "FaZe Clan", players: ["itachi", "Vatira", "ExoTiiK"], coach: "Eversax" },
  { season: "2022-23", event: "Spring Major", year: 2023, location: "Boston", team: "Team Vitality", org: "Team Vitality", runnerUp: "Team BDS", players: ["Alpha54", "Radosin", "zen"], coach: "Ferra" },
  { season: "2024", event: "Major 1", year: 2024, location: "Copenhagen", team: "Gentle Mates Alpine", org: "Gentle Mates", runnerUp: "G2 Esports", players: ["juicy", "itachi", "Seikoo"], coach: "Eversax" },
  { season: "2024", event: "Major 2", year: 2024, location: "London", team: "G2 Stride", org: "G2 Esports", runnerUp: "Team Falcons", players: ["Atomic", "Daniel", "BeastMode"], coach: "Satthew" },
  { season: "2025", event: "Birmingham Major", year: 2025, location: "Birmingham", team: "Karmine Corp", org: "Karmine Corp", runnerUp: "The Ultimates", players: ["Vatira", "Atow", "dralii"], coach: "Ferra" },
  { season: "2025", event: "Raleigh Major", year: 2025, location: "Raleigh", team: "Team Falcons", org: "Team Falcons", runnerUp: "Dignitas", players: ["trk511", "Rw9", "Kiileerrz"], coach: "d7oom-24" },
  { season: "2026", event: "Boston Major", year: 2026, location: "Boston", team: "Gentle Mates", org: "Gentle Mates", runnerUp: "Team Vitality", players: ["archie", "nass", "Oski"], coach: "Snaski" },
  { season: "2026", event: "Paris Major", year: 2026, location: "Nanterre", team: "Karmine Corp", org: "Karmine Corp", runnerUp: "Twisted Minds", players: ["Vatira", "Atow", "juicy"], coach: "Extra" },
]);

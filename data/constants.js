// Régions, ordre d'affichage et budgets de départ.
export const REGIONS = ["EU", "NA", "SAM", "OCE", "APAC", "MENA", "SSA"];
export const REGION_ORDER = ["EU", "NA", "MENA", "SAM", "OCE", "APAC", "SSA"];
export const REGION_LEVEL = { EU: 72, NA: 68, SAM: 64, OCE: 62, APAC: 58, MENA: 60, SSA: 58 };
export const REGION_BUDGET = { EU: 1000, NA: 900, SAM: 700, OCE: 600, APAC: 600, MENA: 700, SSA: 600 };

// Économie.
export const PRIZES = [300, 150, 100, 75, 50, 40, 30, 20];
export const SPONSOR_RATE = 0.3;

// Affichage.
export const PLACE_MEDALS = ["🏆", "🥈", "🥉", "🥉"];

// Statistiques des joueurs et leur poids dans la note globale.
export const STATS = ["mechanics", "gameSpeed", "attack", "defense", "goalkeeping", "mental", "pressure"];
export const STAT_WEIGHTS = { mechanics: 0.2, gameSpeed: 0.15, attack: 0.2, defense: 0.15, goalkeeping: 0.1, mental: 0.2 };

// Couleurs par identifiant d'équipe. Ajouter les nouvelles équipes ici.
export const TEAM_COLORS = {
  "karmine-corp": "#1e6fd9",
  "team-vitality": "#f5c518",
  "ninjas-in-pyjamas": "#2e9e4f",
  "team-falcons": "#1f8a3b",
  nrg: "#f07c1e",
};
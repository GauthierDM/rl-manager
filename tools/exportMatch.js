// Exporte des manches simulées par le moteur du jeu vers le prototype 3D (rl-manager-3d), au format « match JSON v1 ».
// Usage :
//   node tools/exportMatch.js                                  -> 3 matchs d'exemple (dont un en prolongation)
//   node tools/exportMatch.js <idA> <idB> [graine] [--overtime] [--academie] -> un match (graine cherchée si --overtime ;
//   --academie : le simulateur 3D prend le calibrage des replays C3 / GC1 au lieu des pros)
//   node tools/exportMatch.js --plays <fichier.json...>         -> (re)tire le type d'action des buts de matchs déjà exportés
// Chaque but reçoit un champ « play » (type d'action), tiré selon les stats du buteur et du passeur et le niveau (GOAL_PLAYS).
// Les données sont chargées comme dans les tests (sans DOM ni Supabase). Math.random est remplacé par un
// générateur à graine pendant l'export, pour que les notes de manche (rateTeam) soient reproductibles.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { state } from "../src/app/state.js";
import { buildBaseData } from "../src/infra/persistence/loader.js";
import { rateTeam } from "../src/domain/clubs/rating.js";
import { winChance } from "../src/domain/competition/season/series.js";
import { simulateGame } from "../src/domain/competition/match/matchEngine.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const outputDir = path.resolve(here, "..", "..", "rl-manager-3d", "data", "matches");
const DEFAULT_COLORS = ["#2f7fff", "#ff8a1f"];
const MAX_SEED_SEARCH = 5000;

/**
 * Catalogue des types d'action d'un but, par rareté. Poids réglables : base = poids relatif d'un buteur moyen en pro ;
 * assist = seulement quand il y a un passeur ; mechanics = exposant appliqué au facteur technique (buteur et passeur) ;
 * academy = facteur appliqué au niveau académie.
 * Poids revus le 12/12/2026 d'après 63 buts pros des replays (data/clips de rl-manager-3d), avec prudence (petit échantillon) :
 * environ 40 % de buts au sol et 40 % en aérien ; anciens poids dans rl-manager-3d/JOURNAL.md.
 */
const GOAL_PLAYS = [
  // Courants.
  { play: "groundShot", rarity: "courant", base: 16, mechanics: 0, academy: 1.1 },
  { play: "aerial", rarity: "courant", base: 23, mechanics: 1, academy: 0.9 },
  { play: "passingPlay", rarity: "courant", base: 8.6, assist: true, mechanics: 0, academy: 0.9 },
  { play: "pullback", rarity: "courant", base: 4.3, assist: true, mechanics: 0, academy: 1 },
  { play: "redirect", rarity: "courant", base: 10, assist: true, mechanics: 1, academy: 0.9 },
  { play: "counter", rarity: "courant", base: 4.3, mechanics: 0, academy: 1.1 },
  // Peu courants.
  { play: "doubleTap", rarity: "peu courant", base: 6, mechanics: 2, academy: 0.8 },
  { play: "flipReset", rarity: "peu courant", base: 2.5, mechanics: 3, academy: 0.7 },
  { play: "airDribble", rarity: "peu courant", base: 4, mechanics: 2, academy: 0.8 },
  { play: "ceiling", rarity: "peu courant", base: 1, mechanics: 2, academy: 0.7 },
  { play: "demoGoal", rarity: "peu courant", base: 1.5, mechanics: 0, academy: 1 },
  { play: "pinch", rarity: "peu courant", base: 1, mechanics: 1, academy: 1 },
  // Rares.
  { play: "doubleFlipReset", rarity: "rare", base: 0.15, mechanics: 4, academy: 0.5 },
  { play: "psycho", rarity: "rare", base: 0.1, mechanics: 4, academy: 0.5 },
  { play: "musty", rarity: "rare", base: 0.2, mechanics: 3, academy: 0.6 },
  { play: "pancake", rarity: "rare", base: 0.15, mechanics: 3, academy: 0.6 },
  // Très rares.
  { play: "tripleFlipReset", rarity: "très rare", base: 0.01, mechanics: 5, academy: 0.3 },
  { play: "tripleTap", rarity: "très rare", base: 0.02, mechanics: 4, academy: 0.4 },
];

/** Facteur technique d'un joueur : 1 pour 80 en mécanique, plus haut au-dessus, plus bas en dessous. */
const mechanicsFactor = (player) => Math.max(0.2, (player?.stats?.mechanics ?? 80) / 80);

/** Tire le type d'action d'un but. */
function drawGoalPlay(rng, scorer, assister, level) {
  const technique = assister ? (2 * mechanicsFactor(scorer) + mechanicsFactor(assister)) / 3 : mechanicsFactor(scorer);
  const candidates = GOAL_PLAYS.filter((entry) => !entry.assist || assister);
  const weights = candidates.map((entry) => entry.base * technique ** entry.mechanics * (level === "academie" ? entry.academy : 1));
  let roll = rng() * weights.reduce((sum, weight) => sum + weight, 0);
  for (let index = 0; index < candidates.length; index++) {
    roll -= weights[index];
    if (roll <= 0) return candidates[index].play;
  }
  return candidates[0].play;
}

/** Ajoute « play » à chaque but. Tirage à part (graine du match), pour ne pas changer la manche elle-même. */
function assignGoalPlays(match) {
  const rng = seededRng((match.seed ^ 0x5eed9a11) >>> 0);
  const players = new Map(match.teams.flatMap((team) => team.players).map((player) => [player.id, player]));
  for (const event of match.events) {
    if (event.type !== "goal") continue;
    event.play = drawGoalPlay(rng, players.get(event.playerId), event.assistId ? players.get(event.assistId) : null, match.level);
  }
  return match;
}

const readJson = (file) => JSON.parse(readFileSync(path.join(here, "..", "data", file), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));

/** Générateur pseudo-aléatoire à graine (mulberry32). */
function seededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Exécute fn avec Math.random remplacé par rng (rateTeam et ses dépendances tirent avec Math.random). */
function withRandom(rng, fn) {
  const original = Math.random;
  Math.random = rng;
  try {
    return fn();
  } finally {
    Math.random = original;
  }
}

const roundStats = (stats) => Object.fromEntries(Object.entries(stats).map(([key, value]) => [key, Math.round(value * 10) / 10]));

const teamOf = (id) => {
  const team = state.teams.find((t) => t.id === id);
  if (!team) throw new Error(`Équipe inconnue : ${id}`);
  return team;
};

/** Simule une manche comme la saison : notes de manche (rateTeam), vainqueur (winChance), puis moteur de match. */
function simulate(teamA, teamB, seed, level = "pro") {
  const rng = seededRng(seed);
  return withRandom(rng, () => {
    const ra = rateTeam(teamA, 0);
    const rb = rateTeam(teamB, 0);
    const aWins = rng() < winChance(ra.avg, rb.avg);
    const engineTeam = (team, rate) => ({
      id: team.id,
      players: rate.ratings.map(({ id, r }) => ({ id, name: state.players[id].name, stats: state.players[id].stats, r })),
    });
    const report = simulateGame({ teams: [engineTeam(teamA, ra), engineTeam(teamB, rb)], aWins, avgA: ra.avg, avgB: rb.avg, withBall: true, level }, rng);
    return { report, ratings: [ra, rb] };
  });
}

function toMatchJson(teamA, teamB, seed, { report, ratings }, level) {
  const teams = [teamA, teamB].map((team, side) => ({
    id: team.id,
    name: team.name,
    color: team.color ?? DEFAULT_COLORS[side],
    rating: Math.round(ratings[side].avg * 10) / 10,
    players: report.rosters[side].map((id) => ({ id, name: state.players[id].name, stats: roundStats(state.players[id].stats) })),
  }));
  return assignGoalPlays({
    version: 1,
    seed,
    level,
    duration: report.duration,
    overtime: report.overtime,
    scoreA: report.scoreA,
    scoreB: report.scoreB,
    // Ballon : x dans [-1,05 ; 1,05] le long du terrain (l'équipe A attaque vers +x, |x| > 1 = dans la cage),
    // y dans [-0,9 ; 0,9] en largeur. teams[0] = équipe A.
    teams,
    events: report.events,
    ballKeys: report.ball,
    lines: report.lines,
    mvpId: report.mvpId,
  });
}

function exportMatch(idA, idB, seed, requireOvertime = false, level = "pro") {
  const teamA = teamOf(idA);
  const teamB = teamOf(idB);
  let chosenSeed = seed;
  let result = simulate(teamA, teamB, chosenSeed, level);
  for (let attempt = 0; requireOvertime && !result.report.overtime && attempt < MAX_SEED_SEARCH; attempt++) {
    chosenSeed++;
    result = simulate(teamA, teamB, chosenSeed, level);
  }
  if (requireOvertime && !result.report.overtime) throw new Error("Aucune prolongation trouvée.");

  const match = toMatchJson(teamA, teamB, chosenSeed, result, level);
  const date = new Date().toISOString().slice(0, 10);
  const fileName = `${date}-${teamA.id}-vs-${teamB.id}-${chosenSeed}.json`;
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(path.join(outputDir, fileName), `${JSON.stringify(match, null, 2)}\n`);
  const suffix = match.overtime ? " (prolongation)" : "";
  console.log(`${fileName} : ${teamA.name} ${match.scoreA} - ${match.scoreB} ${teamB.name}${suffix}, graine ${chosenSeed}`);
}

const args = process.argv.slice(2);
const flags = new Set(args.filter((arg) => arg.startsWith("--")));
const positional = args.filter((arg) => !arg.startsWith("--"));

if (flags.has("--plays")) {
  for (const file of positional) {
    const match = assignGoalPlays(JSON.parse(readFileSync(file, "utf8")));
    writeFileSync(file, `${JSON.stringify(match, null, 2)}
`);
    const plays = match.events.filter((event) => event.type === "goal").map((event) => event.play);
    console.log(`${path.basename(file)} : ${plays.join(", ") || "aucun but"}`);
  }
} else if (positional.length >= 2) {
  exportMatch(positional[0], positional[1], Number(positional[2] ?? 1), flags.has("--overtime"), flags.has("--academie") ? "academie" : "pro");
} else {
  const best = [...state.teams].sort((a, b) => b.rating - a.rating);
  exportMatch(best[0].id, best[1].id, 1);
  exportMatch(best[2].id, best[3].id, 7);
  exportMatch(best[0].id, best[2].id, 1, true);
}

// @ts-check
// Défis et succès (docs/design.md, section 19). État : career.scenario = { id, status, endSeason }, career.achievements = { clé: saison }.
import { ACHIEVEMENTS, DIFFICULTY, SCENARIOS } from "../rules/careerRules.js";
import { isOrg, structureRevenue } from "../players/players.js";
import { isHomeClub } from "../players/personality.js";
import { squadOf } from "../clubs/lineup.js";

/** @typedef {import("../market/offseason.js").Team} Team */
/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {{ id: string, status: "running" | "won" | "lost", endSeason: number }} Scenario */

/** Points de note de l'équipe de l'utilisateur selon la difficulté (0 pour les autres). */
export const difficultyBonus = (/** @type {any} */ career, /** @type {string} */ teamId) =>
  (career?.userTeamId === teamId ? DIFFICULTY[career.settings?.difficulty ?? "normal"]?.rating ?? 0 : 0);

/** Début de carrière : trésorerie selon la difficulté, situation de départ du défi. */
export function startChallenge(/** @type {any} */ career, /** @type {Team} */ team, /** @type {string | null} */ scenarioId) {
  const level = DIFFICULTY[career.settings?.difficulty ?? "normal"] ?? DIFFICULTY.normal;
  if (isOrg(team)) career.budgets[team.id] = Math.round((career.budgets[team.id] ?? 0) * level.budget);
  const scenario = scenarioId ? SCENARIOS[scenarioId] : null;
  if (!scenario || !scenarioId) return;
  career.scenario = { id: scenarioId, status: "running", endSeason: scenario.seasons };
  if (scenarioId === "debt") career.budgets[team.id] = -Math.round(structureRevenue(team));
}

/** Les trois titulaires ont-ils été formés au club ? */
const homegrownTrio = (/** @type {Team} */ team, /** @type {Record<string, Player>} */ players) => {
  const starters = squadOf(team, players).starters.map((id) => players[id]);
  return starters.length === 3 && starters.every((p) => p && isHomeClub(p, team.id));
};

const won = (/** @type {any} */ event, /** @type {string} */ id) => event?.ranking?.[0] === id;

/** Gagne un succès. Renvoie vrai si c'est la première fois. */
function earn(/** @type {any} */ career, /** @type {string} */ key) {
  const all = (career.achievements ??= {});
  if (all[key] || !(key in ACHIEVEMENTS)) return false;
  all[key] = career.season;
  (career.freshAchievements ??= []).push(key);
  return true;
}

/**
 * Succès et défi après un événement de la saison.
 * @param {any} career
 * @param {{ run: any, team: Team, players: Record<string, Player>, comeback?: boolean }} ctx run : saison en cours
 */
export function checkAfterEvent(career, { run, team, players, comeback = false }) {
  const id = team.id;
  const opens = run.splits.flatMap((/** @type {any} */ s) => s.opens);
  const majors = run.splits.map((/** @type {any} */ s) => s.major).filter(Boolean);
  const anyOpen = opens.some((/** @type {any} */ o) => won(o, id));
  const anyMajor = majors.some((/** @type {any} */ m) => won(m, id));
  const worlds = won(run.worlds, id);
  const playedMajor = majors.some((/** @type {any} */ m) => m.field?.includes(id));
  if (anyOpen) earn(career, "firstOpen");
  if (anyMajor) earn(career, "firstMajor");
  if (worlds) earn(career, "worldChampion");
  if (worlds && majors.length === 2 && majors.every((/** @type {any} */ m) => won(m, id))) earn(career, "goldenRoad");
  if (!isOrg(team) && (anyOpen || playedMajor)) earn(career, "noOrg");
  if (anyMajor && !career.spentThisSeason) earn(career, "noSpending");
  if ((anyOpen || anyMajor || worlds) && homegrownTrio(team, players)) earn(career, "homegrownTrio");
  if (comeback) earn(career, "comeback");
  if ((career.office?.fans ?? 0) >= 90) earn(career, "fansLove");
  const s = /** @type {Scenario | undefined} */ (career.scenario);
  if (s?.status !== "running") return;
  if ((s.id === "worlds3" && worlds) || (s.id === "noTransfer" && anyMajor && !career.everSpent) || (s.id === "homegrown" && playedMajor && homegrownTrio(team, players))) s.status = "won";
}

/**
 * Succès et défi en fin de saison (budget soldé, historique rangé).
 * @param {any} career
 * @param {{ team: Team, legends: number }} ctx
 */
export function checkSeasonEnd(career, { team, legends }) {
  const budget = career.budgets[team.id] ?? 0;
  const mine = (/** @type {any} */ h) => (h.userTeamId ?? team.id) === h.champion;
  if (career.history.filter(mine).length >= 3) earn(career, "dynasty");
  if (legends) earn(career, "legend");
  if (budget > 5000) earn(career, "rich");
  if (career.wasInDebt && budget > 0) earn(career, "survivor");
  career.wasInDebt = budget < 0;
  if (career.season >= 10) earn(career, "tenSeasons");
  career.spentThisSeason = false;
  const s = /** @type {Scenario | undefined} */ (career.scenario);
  if (s?.status !== "running") return;
  if (s.id === "debt" && budget > 0) s.status = "won";
  else if (career.season >= s.endSeason) s.status = "lost";
}

/** Indemnité payée par l'utilisateur : compte pour les défis « sans acheter ». */
export function noteSpending(/** @type {any} */ career, /** @type {number} */ amount) {
  if (!career || amount <= 0) return;
  career.spentThisSeason = true;
  career.everSpent = true;
}

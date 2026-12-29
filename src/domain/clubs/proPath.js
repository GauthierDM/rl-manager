// @ts-check
// Le chemin du passage pro (Gauthier, 28/12/2026 ; docs/design.md, section 16) : amateur, semi-pro, puis org.
// À chaque étape, des objectifs obligatoires et d'autres au choix. Un objectif atteint le reste.
// État : career.myTeam.path, voir ProPath. Règles : PRO_PATH (rules/economy.js).
import { MY_TEAM_PRO, PRO_PATH } from "../rules/economy.js";
import { isOrg, ovrOf, regionLevel } from "../players/players.js";
import { sendMessage } from "../career/inbox.js";
import { playedRuns } from "./reputation.js";

/** @typedef {import("../market/offseason.js").Team} Team */
/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {{ teams: Team[], players: Record<string, Player> }} World */
/** @typedef {"opensPlayed" | "beatPro" | "sameTrio" | "bestOrgless" | "savings" | "openTop8" | "cash" | "openTop4" | "majorPlayed" | "aheadOfPros" | "growth" | "rankedToPro" | "keptWanted" | "beatFormer"} GoalId */
/**
 * @typedef {object} ProPath
 * @property {"amateur" | "semiPro"} stage
 * @property {number} [semiSince]                    Saison du passage en semi-pro.
 * @property {Partial<Record<GoalId, number>>} done  Objectifs atteints, et la saison.
 * @property {Record<string, number>} from           Niveau de chaque joueur à son arrivée dans l'équipe.
 * @property {{ season: number, ids: string, broken: boolean }} [trio] Trio du premier tournoi de la saison.
 */
/** @typedef {{ id: GoalId, value: number, target: number, done: boolean, money: boolean }} Goal */
/** @typedef {{ id: "amateur" | "semiPro", required: Goal[], choices: Goal[], need: number, met: boolean }} Stage need : objectifs au choix à atteindre */

const freshPath = () => /** @type {ProPath} */ ({ stage: "amateur", done: {}, from: {} });
/** Chemin de l'équipe amateur de l'utilisateur ; une ancienne sauvegarde repart du début, ses résultats passés comptent. */
export const pathOf = (/** @type {any} */ career) => /** @type {ProPath} */ (career.myTeam?.path ?? freshPath());

/** Objectifs jugés seulement en fin de saison : avant, on montre où l'équipe en est. */
const AT_SEASON_END = new Set(["sameTrio", "bestOrgless", "aheadOfPros"]);
const MONEY = new Set(["savings", "cash"]);

/** Points de la saison de l'équipe et des autres équipes de sa région. */
function regionTotals(/** @type {any} */ run, /** @type {Team} */ team, /** @type {World} */ world) {
  const points = (/** @type {Team} */ t) => run?.totals?.[t.id] ?? 0;
  const rivals = world.teams.filter((t) => t.region === team.region && t.id !== team.id);
  return { mine: points(team), rivals: rivals.map((t) => ({ org: isOrg(t), points: points(t) })) };
}

/** Où en est l'équipe sur chaque objectif, sans compter ceux déjà notés. */
function valuesOf(/** @type {any} */ career, /** @type {Team} */ team, /** @type {World} */ world, /** @type {number} */ cashNeeded) {
  const path = pathOf(career), trio = path.trio, runs = playedRuns(career, career.myTeam.season), now = runs.findLast((r) => r.season === career.season);
  const opens = runs.map((r) => (r.splits ?? []).flatMap((/** @type {any} */ s) => s.opens ?? []).map((/** @type {any} */ o) => (o.ranking ?? []).indexOf(team.id) + 1).filter(Boolean));
  const topOpens = (/** @type {number} */ place) => opens.flat().filter((x) => x <= place).length;
  const beaten = new Set([...runs.map((r) => r.rivals), career.seasonRivals?.season >= career.myTeam.season ? career.seasonRivals.by : null]
    .flatMap((by) => Object.entries(by ?? {}).filter(([, r]) => /** @type {any} */ (r).w > 0).map(([id]) => id)));
  const former = formerClub(career);
  const totals = regionTotals(now, team, world);
  const roster = team.playerIds.map((id) => world.players[id]).filter((p) => p && path.from[p.id] != null);
  const pro = regionLevel(team.region);
  const cash = Math.max(0, Math.round(career.budgets[team.id] ?? 0));
  /** @type {Record<GoalId, { value: number, target: number }>} */
  const values = {
    opensPlayed: { value: Math.max(0, ...opens.map((x) => x.length)), target: PRO_PATH.opensPlayed },
    beatPro: { value: world.teams.filter((t) => isOrg(t) && beaten.has(t.id)).length, target: 1 },
    sameTrio: { value: trio && trio.season === career.season && !trio.broken ? 1 : 0, target: 1 },
    bestOrgless: { value: totals.mine > 0 && totals.rivals.every((t) => t.org || t.points < totals.mine) ? 1 : 0, target: 1 },
    savings: { value: cash, target: PRO_PATH.savings },
    openTop8: { value: topOpens(8), target: MY_TEAM_PRO.openPlayoffs },
    cash: { value: cash, target: cashNeeded },
    openTop4: { value: topOpens(4), target: 1 },
    majorPlayed: { value: runs.flatMap((r) => r.splits ?? []).filter((/** @type {any} */ s) => s.major?.ranking?.includes(team.id)).length, target: 1 },
    aheadOfPros: { value: totals.rivals.filter((t) => t.org && t.points < totals.mine).length, target: PRO_PATH.prosBehind },
    growth: { value: Math.max(0, ...roster.map((p) => Math.round(ovrOf(p)) - path.from[p.id])), target: PRO_PATH.growth },
    rankedToPro: { value: roster.filter((p) => /** @type {any} */ (p).ranked && path.from[p.id] < pro && Math.round(ovrOf(p)) >= pro).length, target: 1 },
    keptWanted: { value: 0, target: 1 },
    beatFormer: { value: former && beaten.has(former) ? 1 : 0, target: 1 },
  };
  return values;
}

/** Club que l'utilisateur a quitté pour cette équipe, ou null. */
export const formerClub = (/** @type {any} */ career) => /** @type {string | null} */ (career.myTeam?.cause === "restart" ? career.jobs?.at(-1)?.teamId ?? null : null);

/**
 * Les deux étapes avant de devenir une org, et chacun de leurs objectifs.
 * @param {any} career
 * @param {Team} team
 * @param {World} world
 * @param {number} cashNeeded  argent à avoir pour passer pro
 * @returns {{ stage: "amateur" | "semiPro", stages: Stage[], ready: boolean }}
 */
export function proPath(career, team, world, cashNeeded) {
  const path = pathOf(career), values = valuesOf(career, team, world, cashNeeded);
  const goal = (/** @type {GoalId} */ id) => {
    const { value, target } = values[id];
    // L'argent peut être dépensé : la caisse du passage pro se juge au moment de passer.
    const done = id === "cash" ? value >= target : path.done[id] != null || (!AT_SEASON_END.has(id) && value >= target);
    return { id, value: done ? target : Math.min(value, target), target, done, money: MONEY.has(id) };
  };
  // Sans ancien club à battre, ou sans club qui vient chercher ses joueurs, l'objectif n'existe pas.
  const exists = (/** @type {GoalId} */ id) => (id === "beatFormer" ? Boolean(formerClub(career)) : id !== "keptWanted" || Boolean(career.myTeam.cause));
  const stages = /** @type {const} */ (["amateur", "semiPro"]).map((id) => {
    const rules = PRO_PATH.stages[id];
    const required = /** @type {GoalId[]} */ (rules.required).map(goal), choices = /** @type {GoalId[]} */ (rules.choices).filter(exists).map(goal);
    return { id, required, choices, need: rules.need, met: required.every((g) => g.done) && choices.filter((g) => g.done).length >= rules.need };
  });
  return { stage: path.stage, stages, ready: path.stage === "semiPro" && stages[1].met };
}

/**
 * Après un tournoi, et en fin de saison (ended) : note les objectifs atteints et fait passer l'équipe en semi-pro.
 * @param {any} career
 * @param {Team} team
 * @param {World} world
 * @param {{ cashNeeded: number, lineup?: string[], ended?: boolean }} step lineup : trio aligné pendant le tournoi
 */
export function trackProPath(career, team, world, { cashNeeded, lineup, ended = false }) {
  const path = (career.myTeam.path ??= freshPath());
  for (const id of team.playerIds) if (world.players[id]) path.from[id] ??= Math.round(ovrOf(world.players[id]));
  if (lineup) {
    const ids = [...lineup].sort().join(" ");
    if (path.trio?.season !== career.season) path.trio = { season: career.season, ids, broken: false };
    else if (path.trio.ids !== ids) path.trio.broken = true;
  }
  const values = valuesOf(career, team, world, cashNeeded);
  for (const [id, { value, target }] of Object.entries(values)) {
    if (id !== "cash" && value >= target && (ended || !AT_SEASON_END.has(id))) path.done[id] ??= career.season;
  }
  if (path.stage === "amateur" && proPath(career, team, world, cashNeeded).stages[0].met) {
    path.stage = "semiPro";
    path.semiSince = career.season;
    sendMessage(career, { from: "sponsor", step: ended ? "Off-season" : "Pro path", params: { amount: PRO_PATH.sponsor }, key: "You are now semi-pro: a local sponsor pays you {amount}K per season. Next step: become an org.", tab: "office" });
  }
}

/** Un club pro voulait ce joueur, il est resté. */
export function noteKeptPlayer(/** @type {any} */ career) {
  (career.myTeam.path ??= freshPath()).done.keptWanted ??= career.season;
}

/** Sponsor local de la saison : seulement une équipe semi-pro. */
export const localSponsor = (/** @type {any} */ career) => (career.myTeam?.status === "ranked" && career.myTeam.path?.stage === "semiPro" ? PRO_PATH.sponsor : 0);

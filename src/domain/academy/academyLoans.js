// @ts-check
// Prêt d'un jeune de l'académie (Gauthier, 28/12/2026) : il part une saison chez les pros, dans un club où il serait titulaire, qui
// paie tout son salaire. Il garde sa place à l'académie et y revient à la fin de la saison (market/loans.js, returnToAcademy).
import { state } from "../../app/state.js";
import { ACADEMY } from "../rules/economy.js";
import { PRO_MIN_AGE, ROSTER } from "../rules/playerRules.js";
import { ovrOf } from "../players/players.js";
import { loanRefusal, loanedOut, startLoan, weakestStarter } from "../market/loans.js";
import { keepSalaryOf } from "./academyShared.js";
import { academyOf, academyPrices, academyRegion, academySize, inOutpost, liveWorld } from "./academyCore.js";

/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {{ teamId: string, name: string, region: string, minor: boolean, gain: number }} YouthHost gain : OVR de plus que le titulaire remplacé */

/** Jeunes de l'académie de l'utilisateur prêtés en ce moment. */
export const loanedKids = () => (state.career ? loanedOut(state.players, state.career.userTeamId).filter((p) => p.loan?.academy && Boolean(p.loan.academy.outpost) === inOutpost()) : []);

/** Places libres à l'académie : un jeune prêté garde la sienne. */
export const academyRoom = () => Math.max(0, academySize() - (academyOf()?.players.length ?? 0) - (inOutpost() ? 0 : loanedKids().length));

/** Salaire que paie le club d'accueil : celui de l'académie, ou celui qu'il faudrait payer pour le garder. */
export const youthLoanSalary = (/** @type {Player} */ p) => Math.max(p.contract?.salary ?? 0, keepSalaryOf(p));

/** Pourquoi ce jeune ne peut pas être prêté, ou null. */
export function youthLoanBlocker(/** @type {Player} */ p) {
  if (p.age < PRO_MIN_AGE) return `Too young to play with the pros (${PRO_MIN_AGE} minimum).`;
  return p.age > ACADEMY.maxAge ? "He can no longer stay in the academy." : null;
}

/**
 * Clubs où il serait titulaire et qui peuvent payer son salaire : les régions mineures d'abord (celles qui paient l'académie moins
 * cher, academyPricing.js), puis ceux à qui il apporte le plus. Un jeune de l'antenne ne part que dans sa région.
 * @param {Player} p
 * @returns {YouthHost[]}
 */
export function youthLoanHosts(p) {
  if (youthLoanBlocker(p)) return [];
  const { userTeamId, budgets = {}, market } = state.career;
  const world = liveWorld();
  const salary = youthLoanSalary(p);
  const prices = academyPrices();
  const busy = market?.window === "worlds" ? market.worldsField ?? [] : [];
  return state.teams
    .filter((t) => (!inOutpost() || t.region === academyRegion()) && t.id !== userTeamId && !busy.includes(t.id) && !loanRefusal(/** @type {any} */ (world), p, /** @type {any} */ (t), budgets, salary))
    .map((t) => {
      const gain = Math.round(ovrOf(p) - weakestStarter(/** @type {any} */ (t), state.players));
      // Roster incomplet : il joue forcément, même plus faible que les autres.
      return { teamId: t.id, name: t.name, region: t.region, minor: (prices[t.region]?.founding ?? 1) < 1, gain: t.playerIds.length < ROSTER.starters ? Math.max(1, gain) : gain };
    })
    .filter((h) => h.gain > 0)
    .sort((a, b) => Number(b.minor) - Number(a.minor) || b.gain - a.gain);
}

/** Prête un jeune à ce club jusqu'à la fin de la saison. */
export function loanKid(/** @type {string} */ id, /** @type {string} */ hostId) {
  const academy = academyOf();
  const p = academy?.players.find((x) => x.id === id);
  if (!academy || !p) return { error: "Unknown academy player." };
  const blocker = youthLoanBlocker(p);
  if (blocker) return { error: blocker };
  const host = youthLoanHosts(p).some((h) => h.teamId === hostId) && state.teams.find((t) => t.id === hostId);
  if (!host) return { error: "This club would not take him on loan right now." };
  const { userTeamId, season } = state.career;
  const academySalary = p.contract.salary;
  academy.players = academy.players.filter((x) => x !== p);
  p.contract = { teamId: userTeamId, salary: youthLoanSalary(p), seasonsLeft: 1 };
  state.players[p.id] = p;
  startLoan(/** @type {any} */ (liveWorld()), p, /** @type {any} */ (host), season);
  Object.assign(/** @type {any} */ (p).loan, { fromTeamId: userTeamId, academy: { salary: academySalary, ...(inOutpost() ? { outpost: true } : {}) } });
  return {};
}

// @ts-check
// Dernier jour du mercato, heure par heure (docs/design.md, section 18) : offres surprises pour ses joueurs, bonnes affaires
// valables une heure. Facultatif, une fois par fenêtre. État : market.deadline = { hour, news, bargain }.
import { DEADLINE } from "../rules/dealRules.js";
import { AI_OFFERS } from "../rules/economy.js";
import { ovrOf, isOrg } from "../players/players.js";
import { lineupIds } from "../clubs/lineup.js";
import { pickByWeight } from "../../shared/random.js";
import { isOnLoan } from "./loans.js";
import { teamOf, transferFee } from "./marketShared.js";
import { drawRumours } from "./scouting.js";

/** @typedef {import("./transfers.js").Market} Market */
/** @typedef {import("./offseason.js").World} World */
/**
 * @typedef {{ hour: number, bargain: { playerId: string, factor: number } | null,
 *   news: { hour: number, key: string, params: Record<string, string>, playerId?: string }[] }} Deadline
 */

/** Le dernier jour peut-il commencer (fenêtre de l'utilisateur ouverte, pas encore joué) ? */
export const canStartDeadline = (/** @type {any} */ market) => Boolean(market) && market.phase !== 3 && market.window !== "worlds" && !market.deadline;

/** Heure suivante, ou fin de la journée : null une fois minuit passé. */
export function advanceDeadline(/** @type {World} */ world, /** @type {any} */ market, /** @type {Record<string, number>} */ budgets, rng = Math.random) {
  const D = DEADLINE;
  /** @type {Deadline} */
  const day = (market.deadline ??= { hour: -1, bargain: null, news: [] });
  if (day.hour >= D.hours.length) return null;
  // Les offres de l'heure passée ne tiennent plus.
  for (const o of market.offers) if (o.deadline && o.status === "pending") o.status = "refused";
  day.bargain = null;
  day.hour++;
  if (day.hour >= D.hours.length) return day;
  const hour = D.hours[day.hour];
  const say = (/** @type {string} */ key, /** @type {Record<string, string>} */ params, /** @type {string | undefined} */ playerId = undefined) => day.news.unshift({ hour, key, params, ...(playerId ? { playerId } : {}) });
  const user = teamOf(world, market.userTeamId);
  let quiet = true;

  if (isOrg(user) && market.window !== "preseason" && rng() < D.offerChance) {
    const p = user.playerIds.map((id) => world.players[id]).filter((x) => x && !isOnLoan(x) && x.contract.seasonsLeft > 0 && !market.offers.some((/** @type {any} */ o) => o.playerId === x.id && o.status === "pending"))
      .sort(() => rng() - 0.5)[0];
    if (p) {
      const fee = Math.round(transferFee(p) * (D.offerMarkup[0] + rng() * (D.offerMarkup[1] - D.offerMarkup[0])));
      const weakest = (/** @type {any} */ t) => Math.min(...lineupIds(t, world.players).map((id) => ovrOf(world.players[id])));
      const buyers = world.teams.filter((t) => t.id !== user.id && isOrg(t) && (budgets[t.id] ?? 0) >= fee && ovrOf(p) - weakest(t) >= AI_OFFERS.minUpgrade);
      if (buyers.length) {
        const buyer = pickByWeight(rng, buyers, (t) => Math.sqrt(budgets[t.id] ?? 0));
        market.offers.push({ id: `deadline-${market.season}-${market.window}-${day.hour}`, playerId: p.id, toTeamId: buyer.id, fee, salaryLeft: 0, total: fee, status: "pending", deadline: true });
        say("{club} makes a last-minute offer for {player}. It stands for one hour.", { club: buyer.name, player: p.name }, p.id);
        quiet = false;
      }
    }
  }
  if (rng() < D.bargainChance) {
    const targets = world.teams.filter((t) => t.id !== user.id && isOrg(t)).flatMap((t) => t.playerIds.map((id) => world.players[id]))
      .filter((p) => p && p.role !== "coach" && !isOnLoan(p) && !(/** @type {any} */ (p).preContract) && ovrOf(p) >= ovrOf(world.players[lineupIds(user, world.players).at(-1) ?? ""] ?? p) - 3);
    const p = targets[Math.floor(rng() * targets.length)];
    if (p) {
      day.bargain = { playerId: p.id, factor: D.bargainFactor };
      say("{club} needs cash: {player} is {pct} % cheaper for one hour.", { club: p.teamName, player: p.name, pct: String(Math.round(100 * (1 - D.bargainFactor))) }, p.id);
      quiet = false;
    }
  }
  if (quiet) {
    const [r] = drawRumours(world, rng, 1);
    if (r) say(r.key, r.params, r.playerId);
  }
  return day;
}

/** Rabais du moment sur un joueur (1 = aucun). */
export const bargainFactor = (/** @type {any} */ market, /** @type {string} */ playerId) => (market?.deadline?.bargain?.playerId === playerId ? market.deadline.bargain.factor : 1);

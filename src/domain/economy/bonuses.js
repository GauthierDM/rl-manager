// @ts-check
// Primes de performance exceptionnelle (cahier des charges, point 14), rangées dans career.bonuses.
// Après un exploit de l'équipe de l'utilisateur (Perfect, Perfect Split, Golden Road...), une prime lui est proposée.
// Versée : moral (bonus de note d'équipe, voir moraleMalus dans sim/clubs.js) et fidélité (prolongation moins chère,
// voir renewalDemand dans sim/transfers.js). Règles et montants : PERFORMANCE_BONUSES (data/economy.js).
import { state } from "../../app/state.js";
import { PERFORMANCE_BONUSES, BONUS_LIMITS } from "../rules/economy.js";
import { isOrg } from "../players/players.js";
import { clubOf } from "../clubs/clubs.js";

/**
 * @typedef {{
 *   id: string, kind: keyof typeof PERFORMANCE_BONUSES, event: string, season: number,
 *   members: string[], amount: number, status: "pending" | "paid" | "declined" | "expired"
 * }} Bonus
 */

/** Exploits aux Worlds : le moral joue sur la saison suivante. */
const AT_WORLDS = ["perfectWorlds", "goldenRoad"];

const userTeam = () => state.teams.find((t) => t.id === state.career?.userTeamId);
const membersOf = (/** @type {any} */ team) => [...team.playerIds, team.coachId].filter(Boolean);

/** Toutes les séries d'un événement : objets { teamA, teamB, winnerId } (moteur) ou { a, b, winner } (Opens). */
function seriesOf(/** @type {any} */ node, /** @type {{ a: string, b: string, w: string }[]} */ out = [], seen = new Set()) {
  if (!node || typeof node !== "object" || seen.has(node)) return out;
  seen.add(node);
  const a = node.teamA ?? node.a;
  const b = node.teamB ?? node.b;
  const w = node.winnerId ?? node.winner;
  if (typeof a === "string" && typeof b === "string" && typeof w === "string") out.push({ a, b, w });
  for (const v of Object.values(node)) if (v && typeof v === "object") seriesOf(v, out, seen);
  return out;
}

const won = (/** @type {any} */ event, /** @type {string} */ id) => event?.ranking?.[0] === id;
/** Événement gagné sans perdre une seule série. */
const flawless = (/** @type {any} */ event, /** @type {string} */ id) =>
  won(event, id) && !seriesOf(event).some((s) => (s.a === id || s.b === id) && s.w !== id);

/** Primes proposées encore sans réponse. */
export const pendingBonuses = () => /** @type {Bonus[]} */ (state.career?.bonuses ?? []).filter((b) => b.status === "pending");

/** Toutes les primes de la carrière, les plus récentes d'abord. */
export const allBonuses = () => [.../** @type {Bonus[]} */ (state.career?.bonuses ?? [])].reverse();

/**
 * Cherche les exploits de l'équipe de l'utilisateur dans la saison (en cours ou terminée) et propose une prime
 * pour chacun, une seule fois. Renvoie les nouvelles primes proposées.
 * @param {any} run saison en cours (career.currentRun.run) ou résultat de fin de saison
 * @param {number} season
 */
export function detectFeats(run, season) {
  const team = userTeam();
  if (!run || !team || !isOrg(team)) return [];
  const id = team.id;
  const list = (state.career.bonuses ??= []);
  /** @type {Bonus[]} */
  const added = [];
  const offer = (/** @type {Bonus["kind"]} */ kind, /** @type {string} */ event) => {
    const key = `${season}|${kind}|${event}`;
    if (list.some((/** @type {any} */ b) => b.id === key)) return;
    const members = membersOf(team);
    const bonus = { id: key, kind, event, season, members, amount: PERFORMANCE_BONUSES[kind].perMember * members.length, status: /** @type {const} */ ("pending") };
    list.push(bonus);
    added.push(bonus);
  };
  for (const split of run.splits ?? []) {
    const opens = (split.opens ?? []).filter((/** @type {any} */ o) => o.region === team.region && o.ranking?.length);
    // Un Open parfait seul ne vaut pas de prime (trop fréquent pour un favori de région mineure) : il compte pour le Perfect Split.
    const major = split.major?.ranking?.length ? split.major : null;
    if (major && flawless(major, id)) offer("perfectMajor", major.name);
    if (major && opens.length === 3 && opens.every((/** @type {any} */ o) => won(o, id)) && won(major, id)) {
      const perfect = opens.every((/** @type {any} */ o) => flawless(o, id)) && flawless(major, id);
      offer(perfect ? "perfectSplit" : "splitSweep", `Split ${split.split}`);
    }
  }
  const worlds = run.worlds?.ranking?.length ? run.worlds : null;
  if (worlds && flawless(worlds, id)) offer("perfectWorlds", worlds.name ?? "World Championship");
  const majors = (run.splits ?? []).map((/** @type {any} */ s) => s.major);
  if (worlds && won(worlds, id) && majors.length === 2 && majors.every((/** @type {any} */ m) => won(m, id))) offer("goldenRoad", `Season ${season}`);
  return added;
}

/** Verse une prime : budget, gains des joueurs, moral de l'équipe et fidélité des joueurs encore dans l'effectif. */
export function payBonus(/** @type {string} */ bonusId) {
  const career = /** @type {any} */ (state.career);
  const bonus = pendingBonuses().find((b) => b.id === bonusId);
  const team = userTeam();
  if (!bonus || !team) return { error: "This bonus is no longer available." };
  const rule = PERFORMANCE_BONUSES[bonus.kind];
  const still = bonus.members.filter((m) => membersOf(team).includes(m));
  const amount = rule.perMember * still.length;
  if ((career.budgets[team.id] ?? 0) < amount) return { error: "Not enough money to pay this bonus." };
  career.budgets[team.id] -= amount;
  bonus.amount = amount;
  bonus.status = "paid";
  const club = /** @type {any} */ (clubOf(team));
  (club.moraleBoosts ??= []).push({ bonus: rule.morale, season: bonus.season + (AT_WORLDS.includes(bonus.kind) ? 1 : 0) });
  for (const m of still) {
    const p = /** @type {any} */ (state.players[m]);
    if (!p) continue;
    p.careerEarnings = (p.careerEarnings ?? 0) + rule.perMember;
    if (p.role === "coach") continue;
    p.loyalty = {
      discount: Math.min(BONUS_LIMITS.maxLoyalty, (p.loyalty?.discount ?? 0) + rule.loyalty),
      until: career.season + BONUS_LIMITS.loyaltySeasons,
    };
  }
  return {};
}

/** Refuse une prime : aucun effet. */
export function declineBonus(/** @type {string} */ bonusId) {
  const bonus = pendingBonuses().find((b) => b.id === bonusId);
  if (bonus) bonus.status = "declined";
  return {};
}

/** Nouvelle saison : les primes oubliées expirent après une saison, la fidélité et le moral passés s'effacent. */
export function expireBonuses(/** @type {number} */ season) {
  for (const b of pendingBonuses()) if (b.season < season - 1) b.status = "expired";
  for (const p of /** @type {any[]} */ (Object.values(state.players))) if (p.loyalty && p.loyalty.until < season) delete p.loyalty;
  for (const club of /** @type {any[]} */ (Object.values(state.career?.clubs ?? {}))) {
    if (club.moraleBoosts) club.moraleBoosts = club.moraleBoosts.filter((/** @type {any} */ b) => b.season >= season);
  }
}

/** Moral apporté par les primes versées pour la saison en cours (pour l'affichage). */
export function bonusMorale(/** @type {any} */ team) {
  const boosts = state.career?.clubs?.[team.id]?.moraleBoosts ?? [];
  const sum = boosts.filter((/** @type {any} */ b) => b.season === state.career.season).reduce((/** @type {number} */ s, /** @type {any} */ b) => s + b.bonus, 0);
  return Math.min(BONUS_LIMITS.maxMorale, sum);
}

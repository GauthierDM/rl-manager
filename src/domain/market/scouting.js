// @ts-check
// Recruteurs (docs/design.md, section 18) : le potentiel d'un joueur peu connu est une fourchette, plus étroite avec du
// travail (staff, observations, essai). Joueurs suivis et rumeurs. État : career.scouting, career.watchlist, career.rumours.
import { SCOUTING, TRIAL } from "../rules/dealRules.js";
import { ovrOf, isOrg } from "../players/players.js";
import { hasStaff, bookMoney } from "../clubs/clubOffice.js";
import { isListed } from "../players/morale.js";
import { traitOf } from "../players/personality.js";

/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {{ lo: number, hi: number, exact: boolean }} Range */
/** @typedef {{ left: number, reports: Record<string, number>, trials: { key: string, ids: string[] } }} Scouting */
/** @typedef {{ key: string, params: Record<string, string>, playerId: string }} Rumour key : texte à traduire */

const hash = (/** @type {string} */ s) => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) / 2 ** 32;
};

/** @returns {Scouting} */
export const scoutingOf = (/** @type {any} */ career) => (career.scouting ??= { left: SCOUTING.reportsPerEvent, reports: {}, trials: { key: "", ids: [] } });

/**
 * Potentiel connu d'un joueur : exact pour les siens et les joueurs établis, sinon une fourchette qui contient la vraie valeur.
 * @param {any} career
 * @param {Player & { academyJoin?: any }} p
 * @param {string | null} [region] région du club de l'utilisateur
 * @returns {Range}
 */
export function knownPotential(career, p, region = null) {
  const pot = Math.round(p.potential ?? 0);
  const exact = { lo: pot, hi: pot, exact: true };
  if (!career || p.role === "coach" || p.potential == null) return exact;
  const own = p.teamId === career.userTeamId || p.contract?.teamId === career.userTeamId || [career.academy, career.outpost].some((a) => a?.players.some((/** @type {Player} */ x) => x.id === p.id));
  const reports = career.scouting?.reports[p.id] ?? 0;
  if (own || (p.proYears ?? 0) >= SCOUTING.knownAfter || reports >= SCOUTING.exactAfter) return exact;
  const S = SCOUTING;
  let width = p.age <= S.youngAge ? S.width.young : S.width.adult;
  width *= (region && p.region !== region ? S.abroad : 1) * (hasStaff(career, "scout") ? S.scoutFactor : 1) * S.reportFactor ** reports;
  width = Math.round(width * (S.difficulty[career.settings?.difficulty ?? "normal"] ?? 1) * (1 - 0.6 * ((p.proYears ?? 0) / S.knownAfter)));
  if (width < 2) return exact;
  // La vraie valeur n'est pas toujours au milieu : place fixe dans la fourchette, propre au joueur.
  const lo = Math.max(Math.round(ovrOf(p)), pot - Math.round(width * hash(`${p.id}:scout`)));
  return { lo: Math.min(lo, pot), hi: Math.min(99, Math.max(pot, lo + width)), exact: false };
}

/** Potentiel lu par l'utilisateur, en un nombre (milieu de la fourchette) : tris et comparaisons. */
export const estimatedPotential = (/** @type {any} */ career, /** @type {Player} */ p, /** @type {string | null} */ region = null) => {
  const r = knownPotential(career, p, region);
  return (r.lo + r.hi) / 2;
};

/** Envoie le recruteur observer un joueur : fourchette plus étroite. */
export function scoutPlayer(/** @type {any} */ career, /** @type {Player} */ p) {
  if (!hasStaff(career, "scout")) return { error: "Hire a scout first (Office tab)." };
  const s = scoutingOf(career);
  if (knownPotential(career, p).exact) return { error: "You already know this player well." };
  if (s.left <= 0) return { error: "Your scout is busy until the next event." };
  s.left--;
  s.reports[p.id] = (s.reports[p.id] ?? 0) + 1;
  return null;
}

/** Après un événement : le recruteur est de nouveau disponible. */
export const refreshScouts = (/** @type {any} */ career) => void (scoutingOf(career).left = SCOUTING.reportsPerEvent);

/**
 * Période d'essai d'un joueur libre, sur un petit tournoi : note de l'essai, potentiel et personnalité connus.
 * @returns {{ error: string } | { note: number, trait: string }}
 */
export function tryOut(/** @type {any} */ career, /** @type {Player} */ p, /** @type {{ org: boolean }} */ team, rng = Math.random) {
  const s = scoutingOf(career);
  const key = `${career.season}:${career.market?.window}`;
  if (s.trials.key !== key) s.trials = { key, ids: [] };
  if (p.teamId) return { error: "Only a free player can come for a trial." };
  if (s.trials.ids.includes(p.id)) return { error: "He already did his trial." };
  if (s.trials.ids.length >= TRIAL.perWindow) return { error: "No more trials during this window." };
  if (team.org && (career.budgets[career.userTeamId] ?? 0) < TRIAL.cost) return { error: "Not enough budget." };
  if (team.org) bookMoney(career, "scouting", -TRIAL.cost);
  s.trials.ids.push(p.id);
  s.reports[p.id] = SCOUTING.exactAfter;
  const note = Math.max(3, Math.min(9.5, 6 + (ovrOf(p) - 72) * 0.08 + (rng() + rng() - 1) * 1.6));
  return { note: Math.round(note * 10) / 10, trait: traitOf(p) };
}

// ---------- Joueurs suivis ----------

export const isWatched = (/** @type {any} */ career, /** @type {string} */ id) => Boolean(career?.watchlist?.some((/** @type {any} */ w) => w.id === id));

/** Ce qui rend un joueur suivi intéressant en ce moment. */
export function watchTags(/** @type {any} */ p) {
  if (!p) return ["gone"];
  return [
    !p.teamId && "free", p.contract?.seasonsLeft === 1 && p.teamId && "ending", isListed(p) && "listed", p.wantsOut && "wantsOut",
    p.injury?.eventsLeft > 0 && "injured", p.preContract && "preContract",
  ].filter(Boolean).map(String);
}

export function toggleWatch(/** @type {any} */ career, /** @type {any} */ p) {
  career.watchlist ??= [];
  if (isWatched(career, p.id)) career.watchlist = career.watchlist.filter((/** @type {any} */ w) => w.id !== p.id);
  else career.watchlist.push({ id: p.id, name: p.name, teamId: p.teamId ?? null, tags: watchTags(p) });
}

/**
 * Nouvelles des joueurs suivis depuis la dernière lecture : nouveau club, contrat, blessure, mise en vente.
 * @param {any} career
 * @param {(id: string) => any} find joueur actif ou libre, sinon undefined
 * @param {boolean} [read] vrai : l'état lu devient la référence
 * @returns {{ id: string, name: string, tags: string[], fresh: string[], teamId: string | null, moved: boolean }[]}
 */
export function watchNews(career, find, read = false) {
  return (career.watchlist ?? []).map((/** @type {any} */ w) => {
    const p = find(w.id);
    const tags = watchTags(p);
    const teamId = p?.teamId ?? null;
    const row = { id: w.id, name: w.name, tags, fresh: tags.filter((x) => !w.tags.includes(x)), teamId, moved: Boolean(p) && teamId !== w.teamId };
    if (read) Object.assign(w, { tags, teamId });
    return row;
  });
}

// ---------- Rumeurs ----------

/**
 * Rumeurs de la fenêtre : certaines sont vraies (joueur qui veut partir, joueur en vente), d'autres inventées. Rien ne les distingue.
 * @param {{ teams: any[], players: Record<string, any> }} world
 * @param {() => number} [rng]
 * @returns {Rumour[]}
 */
export function drawRumours(world, rng = Math.random, count = 5) {
  const pick = (/** @type {any[]} */ list) => list[Math.floor(rng() * list.length)];
  const orgs = world.teams.filter(isOrg);
  const all = orgs.flatMap((t) => t.playerIds.map((/** @type {string} */ id) => world.players[id])).filter((p) => p && p.role !== "coach" && ovrOf(p) >= 74);
  const real = all.filter((p) => p.wantsOut || isListed(p));
  /** @type {Rumour[]} */
  const out = [];
  for (let i = 0; i < count && all.length; i++) {
    const honest = real.length > 0 && rng() < 0.5;
    const p = pick(honest ? real : all);
    if (out.some((r) => r.playerId === p.id)) continue;
    const club = pick(orgs.filter((t) => t.id !== p.teamId)).name;
    const kind = honest ? pick(["{player} is said to be looking for a new club.", "{club} would let {player} go for the right price."]) : pick([
      "{player} is said to be looking for a new club.", "{club} would let {player} go for the right price.", "{other} is keeping a close eye on {player}.", "Tension between {player} and his coach?", "{other} is preparing a huge offer for {player}.",
    ]);
    out.push({ key: kind, params: { player: p.name, club: p.teamName, other: club }, playerId: p.id });
  }
  return out;
}

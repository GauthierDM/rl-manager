// @ts-check
// Récap de l'académie d'un club (fenêtre « Academy info » de la fiche équipe) : lecture seule de l'état.
// Titres du circuit académique, jeunes promus et ce qu'ils deviennent (club actuel, OVR, saison en cours).
// Données : career.academyRecords (sim/academyRecords.js). Affichage : ui/academyRecapModal.js.
import { state } from "../../app/state.js";
import { findPerson } from "../history/people.js";
import { ovrOf } from "../players/players.js";
import { academyOf, aiAcademies } from "./academy.js";
import { academyRecordsOf as recordsOfCareer, backfillAiPromotions, countTitles, departuresOf } from "./academyRecords.js";

/** @typedef {import("./academyRecords.js").AcademyTitle} AcademyTitle */
/** @typedef {"club" | "coach" | "free" | "retired" | "unknown"} AlumnusStatus */
/**
 * @typedef {{
 *   id: string, name: string, promotedSeason: number, promotedAge: number | null, promotedOvr: number | null,
 *   status: AlumnusStatus, teamId: string | null, age: number | null, ovr: number | null,
 *   stats: { games: number, goals: number, saves: number, mvps: number, score: number } | null
 * }} PromotedAlumnus
 * @typedef {{
 *   teamId: string, isUser: boolean, active: boolean, founded: number | null, region: string | null, players: number,
 *   titles: { open: number, major: number, worlds: number, total: number }, titleList: AcademyTitle[],
 *   promoted: PromotedAlumnus[]
 * }} AcademyRecap
 */

/** Bilan des académies, avec les promotions IA des anciennes sauvegardes retrouvées une fois (02/12/2026). */
export function academyRecordsOf(/** @type {any} */ career) {
  if (!career.academyRecordsAiFixed) {
    backfillAiPromotions(career, [...Object.values(state.players ?? {}), ...(career.prospects ?? [])], aiAcademies());
  }
  return recordsOfCareer(career);
}

/** Académie actuelle d'une équipe (utilisateur ou IA), ou null. */
export function academyOfTeam(/** @type {string} */ teamId) {
  return teamId === state.career?.userTeamId ? academyOf() : aiAcademies()[teamId] ?? null;
}

/** Vrai si la fenêtre a quelque chose à montrer : académie ouverte, ou bilan d'une académie fermée. */
export function hasAcademyRecap(/** @type {string} */ teamId) {
  if (!state.career) return false;
  if (academyOfTeam(teamId)) return true;
  const rec = academyRecordsOf(state.career)[teamId];
  return Boolean(rec && (rec.titles.length || rec.seasons?.length || departuresOf(rec)));
}

/** Où en est un ancien jeune aujourd'hui. */
function currentOf(/** @type {string} */ id) {
  const found = findPerson(id);
  if (!found) return { status: /** @type {AlumnusStatus} */ ("unknown"), teamId: null, person: null };
  if (found.retired) return { status: /** @type {AlumnusStatus} */ ("retired"), teamId: null, person: found.person };
  const asPlayer = state.teams.find((t) => t.playerIds.includes(id));
  if (asPlayer) return { status: /** @type {AlumnusStatus} */ ("club"), teamId: asPlayer.id, person: found.person };
  const asCoach = state.teams.find((t) => t.coachId === id);
  if (asCoach) return { status: /** @type {AlumnusStatus} */ ("coach"), teamId: asCoach.id, person: found.person };
  return { status: /** @type {AlumnusStatus} */ (found.person.role === "coach" ? "coach" : "free"), teamId: null, person: found.person };
}

/**
 * Récap de l'académie d'une équipe.
 * @param {string} teamId
 * @param {Record<string, any>} seasonStats stats de la saison affichée (en cours, sinon la dernière jouée), par id de joueur
 * @returns {AcademyRecap}
 */
export function academyRecap(teamId, seasonStats = {}) {
  const academy = academyOfTeam(teamId);
  const rec = state.career ? academyRecordsOf(state.career)[teamId] : undefined;
  const titleList = [...(rec?.titles ?? [])].sort((a, b) => b.season - a.season);
  // Plus récents d'abord ; un jeune promu deux fois (libéré puis repris) n'apparaît qu'une fois, à sa dernière promotion.
  const seen = new Set();
  const promoted = [...(rec?.promoted ?? [])]
    .reverse()
    .filter((x) => {
      if (seen.has(x.id)) return false;
      seen.add(x.id);
      return true;
    })
    .map((x) => {
      const now = currentOf(x.id);
      const p = now.person;
      const s = seasonStats[x.id];
      const plays = now.status === "club" || now.status === "free";
      return {
        id: x.id, name: p?.name ?? x.name, promotedSeason: x.season, promotedAge: x.age ?? null, promotedOvr: x.ovr ?? null,
        status: now.status, teamId: now.teamId, age: p?.age ?? null,
        ovr: plays && p?.stats ? Math.round(ovrOf(p)) : null,
        stats: s?.games ? { games: s.games, goals: s.goals ?? 0, saves: s.saves ?? 0, mvps: s.mvps ?? 0, score: s.score ?? 0 } : null,
      };
    });
  return {
    teamId, isUser: teamId === state.career?.userTeamId, active: Boolean(academy),
    founded: academy?.founded ?? null, region: academy?.region ?? null, players: academy?.players.length ?? 0,
    titles: countTitles(titleList), titleList, promoted,
  };
}

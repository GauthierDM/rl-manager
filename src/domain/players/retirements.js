// @ts-check
// Récap des retraites d'une intersaison (lecture seule) : joueurs et coachs qui arrêtent, et ce qu'ils deviennent.
// Les retraites elles-mêmes sont tirées dans sim/offseason.js (joueurs, coachs en poste) et sim/coaches.js (coachs libres) ;
// ce module ne fait que rassembler le rapport de l'intersaison (career.history[].offseason) et l'état actuel du monde,
// pour la pop-up d'adieu du club de l'utilisateur (ui/retirementModal.js) et le récap de toutes les retraites (ui/retirementBoard.js).
import { RETIRED_TO_COACH } from "../rules/playerRules.js";

/** @typedef {import("../market/offseason.js").RetiredEntry} RetiredEntry */
/** @typedef {import("./players.js").Player} Player */

/**
 * Ce que devient un retraité :
 * - "retired" : retraite complète ;
 * - "coachHired" : reconverti coach et engagé par un club (fateTeamId) ;
 * - "coachFree" : reconverti coach, libre (recrutable dans le mercato) ;
 * - "coach" : reconverti coach, sorti des coachs libres gardés en mémoire.
 * - "trainee" : aspirant, il passe son diplôme dans une académie avant de pouvoir prendre une équipe première.
 * @typedef {"retired" | "coachHired" | "coachFree" | "coach" | "trainee"} RetireeFate
 */

/**
 * @typedef {{
 *   id: string, name: string, nationality?: string, kind: "player" | "coach",
 *   age: number, ovr: number | null, proYears: number | null, coaching: number | null,
 *   teamId: string | null, teamName: string, region: string,
 *   fate: RetireeFate, fateTeamId: string | null, legend: boolean, mine: boolean,
 * }} Retiree mine : quittait le club de l'utilisateur ; legend : joueur d'au moins RETIRED_TO_COACH.legendOvr d'OVR
 */

/**
 * @typedef {{
 *   season: number, players: Retiree[], coaches: Retiree[],
 * }} RetirementRecap
 */

/**
 * @typedef {{
 *   retired: string[], newCoaches?: string[], retiredCoaches?: string[], retiredFreeCoaches?: string[]
 * }} OffseasonRetirements partie du rapport d'intersaison utilisée ici (anciennes sauvegardes : champs facultatifs)
 */

/**
 * Ce que devient un joueur retraité, d'après l'état actuel du monde (il peut avoir été engagé comme coach depuis).
 * @param {string} id
 * @param {RetiredEntry} entry
 * @param {{ becameCoach: boolean, players: Record<string, Player>, coachPool: Player[] }} world
 * @returns {{ fate: RetireeFate, fateTeamId: string | null }}
 */
export function playerFate(id, entry, { becameCoach, players, coachPool }) {
  if (!becameCoach) return { fate: "retired", fateTeamId: null };
  const active = players[id];
  if (active?.role === "coach" && active.teamId) return { fate: "coachHired", fateTeamId: active.teamId };
  const free = coachPool.find((c) => c.id === id);
  if (free) return { fate: /** @type {any} */ (free).trainee ? "trainee" : "coachFree", fateTeamId: null };
  // Reconverti puis retiré une seconde fois (coach âgé) : retraite complète.
  if (entry.coachRetired && !active) return { fate: "retired", fateTeamId: null };
  return { fate: "coach", fateTeamId: null };
}

/**
 * Récap des retraites de l'intersaison décrite par `offseason`.
 * @param {{
 *   season: number, offseason: OffseasonRetirements | undefined, retired: Record<string, RetiredEntry>,
 *   players: Record<string, Player>, coachPool: Player[], userTeamId: string | null,
 * }} input
 * @returns {RetirementRecap}
 */
export function retirementRecap({ season, offseason, retired, players, coachPool, userTeamId }) {
  const newCoaches = new Set(offseason?.newCoaches ?? []);
  /** @param {string} id @param {"player" | "coach"} kind @returns {Retiree | null} */
  const toRetiree = (id, kind) => {
    const entry = retired[id];
    if (!entry) return null;
    const asPlayer = kind === "player";
    const { fate, fateTeamId } = asPlayer
      ? playerFate(id, entry, { becameCoach: newCoaches.has(id), players, coachPool })
      : { fate: /** @type {RetireeFate} */ ("retired"), fateTeamId: null };
    const ovr = asPlayer ? entry.ovr ?? null : null;
    return {
      id, name: entry.name, nationality: entry.nationality, kind,
      age: entry.age, ovr, proYears: entry.proYears ?? null, coaching: asPlayer ? null : entry.coaching ?? null,
      teamId: entry.teamId ?? null, teamName: entry.teamName ?? "", region: entry.region ?? "",
      fate, fateTeamId, legend: ovr != null && ovr >= RETIRED_TO_COACH.legendOvr,
      mine: !!userTeamId && entry.teamId === userTeamId,
    };
  };
  const byOvr = (/** @type {Retiree} */ a, /** @type {Retiree} */ b) => (b.ovr ?? 0) - (a.ovr ?? 0) || a.name.localeCompare(b.name);
  const retiredPlayers = (offseason?.retired ?? []).map((id) => toRetiree(id, "player")).filter(isRetiree).sort(byOvr);
  // Coach libre qui arrête : il n'avait plus de club, son dernier club de joueur n'est pas « le club de l'utilisateur ».
  const freeCoaches = (offseason?.retiredFreeCoaches ?? []).map((id) => toRetiree(id, "coach")).filter(isRetiree).map((r) => ({ ...r, mine: false, teamId: null, teamName: "" }));
  const coaches = [...(offseason?.retiredCoaches ?? []).map((id) => toRetiree(id, "coach")).filter(isRetiree), ...freeCoaches]
    .sort((a, b) => b.age - a.age || a.name.localeCompare(b.name));
  return { season, players: retiredPlayers, coaches };
}

/** @type {(r: Retiree | null) => r is Retiree} */
const isRetiree = (r) => r != null;

/** Retraites du club de l'utilisateur (pop-up d'adieu) : joueurs d'abord, les légendes en tête, puis le coach. */
export const userRetirements = (/** @type {RetirementRecap} */ recap) => [...recap.players.filter((r) => r.mine), ...recap.coaches.filter((r) => r.mine)];

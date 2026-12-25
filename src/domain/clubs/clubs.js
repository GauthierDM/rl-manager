// @ts-check
// État des clubs dans la carrière (career.clubs) : mentalité de recrutement, revenus modifiés par les événements
// financiers, moral de l'équipe, pause de la structure, reconstruction demandée au prochain mercato.
import { state } from "../../app/state.js";
import { ORG_STYLE, CONTENDER_REVENUE, YOUTH_PROJECT_ROSTER, BONUS_LIMITS } from "../rules/economy.js";
import { structureRevenue, isOrg } from "../players/players.js";
import { lineupIds } from "./lineup.js";

/** @typedef {"superTeam" | "contender" | "youthProject" | "underdog"} RecruitingStyle */
/** @typedef {import("../market/offseason.js").Team} Team */
/** @typedef {import("../players/players.js").Player} Player */
/**
 * @typedef {{
 *   style: RecruitingStyle,
 *   revenueFactor: number,
 *   tempRevenue?: { factor: number, until: number } | null,
 *   styleRestore?: { style: RecruitingStyle, until: number } | null,
 *   morale?: { malus: number, season: number } | null,
 *   pausedSeason?: number | null,
 *   rebuild?: "sponsor" | "mega" | null,
 *   targetTop3?: boolean,
 *   earned?: { base: RecruitingStyle, style: RecruitingStyle } | null,
 *   withdrawal?: { name: string, region: string } | null
 * }} Club
 *   tempRevenue : facteur de revenus jusqu'à la saison until incluse ; styleRestore : mentalité rendue après until ;
 *   morale : malus de note d'équipe pendant la saison season ; pausedSeason : saison jouée sans org ;
 *   rebuild : renfort (sponsor) ou reconstruction (mega) demandé au prochain mercato ;
 *   earned : mentalité gagnée par le niveau réel (sim/ambition.js), base = mentalité d'origine rendue quand le niveau baisse ;
 *   targetTop3 : nouvelle org riche, sa première recrue vient du top 3 de la région (sim/aiMarket.js) ;
 *   withdrawal : retrait d'un an en cours (sim/clubEvents.js) : nom de l'org, rendu à son retour.
 */

/**
 * Mentalité de départ : imposée (ORG_STYLE), projet jeune si le trio compte un vétéran et deux jeunes,
 * sinon selon les revenus.
 * @param {Team} team
 * @param {Record<string, Player>} players
 * @returns {RecruitingStyle}
 */
export function initialStyle(team, players) {
  const fixed = /** @type {Record<string, RecruitingStyle>} */ (ORG_STYLE)[team.id];
  if (fixed) return fixed;
  const ages = lineupIds(team, players).map((id) => players[id]?.age ?? 0);
  const { veteranAge, youngAge } = YOUTH_PROJECT_ROSTER;
  if (ages.filter((a) => a >= veteranAge).length === 1 && ages.filter((a) => a <= youngAge).length === 2) return "youthProject";
  return structureRevenue(team) >= CONTENDER_REVENUE ? "contender" : "underdog";
}

/**
 * Club d'une org dans la carrière (créé à la première lecture). Hors carrière (choix de l'équipe),
 * un club calculé à la volée, non enregistré.
 * @param {Team} team
 * @returns {Club}
 */
export function clubOf(team) {
  const fresh = () => /** @type {Club} */ ({ style: initialStyle(team, state.players), revenueFactor: 1 });
  if (!state.career) return fresh();
  const clubs = (state.career.clubs ??= {});
  return (clubs[team.id] ??= fresh());
}

/** Club déjà enregistré dans la carrière, sans en créer (null sinon). */
export const existingClub = (/** @type {Team} */ team) => state.career?.clubs?.[team.id] ?? null;

/** Crée le club de chaque org au début de la carrière (mentalités calculées sur les rosters de départ). */
export function initClubs(/** @type {Team[]} */ teams) {
  for (const team of teams.filter(isOrg)) clubOf(team);
}

/** Revenus de structure de la saison, événements financiers compris (0 sans org ou pendant une pause). */
export function clubRevenue(/** @type {Team} */ team, season = state.career?.season ?? 1) {
  if (!isOrg(team)) return 0;
  const club = clubOf(team);
  const temp = club.tempRevenue && season <= club.tempRevenue.until ? club.tempRevenue.factor : 1;
  return Math.round(structureRevenue(team) * club.revenueFactor * temp);
}

/** Malus de note d'équipe (retards de salaires, bootcamp annulé) pour la saison en cours. */
export function moraleMalus(/** @type {Team} */ team) {
  const club = /** @type {any} */ (state.career?.clubs?.[team.id]);
  const morale = club?.morale;
  const malus = morale && morale.season === state.career.season ? morale.malus : 0;
  // Primes de performance versées (sim/bonuses.js) : le moral remonte, le malus peut devenir un bonus.
  const boost = (club?.moraleBoosts ?? []).filter((/** @type {any} */ b) => b.season === state.career.season).reduce((/** @type {number} */ s, /** @type {any} */ b) => s + b.bonus, 0);
  return malus - Math.min(BONUS_LIMITS.maxMorale, boost);
}

/**
 * Renomme une équipe pour la carrière (career.teamNames, réappliqué au chargement par data/careerStore.js) et met à jour
 * le nom d'équipe de ses joueurs et de son coach. name null : rend le nom d'origine (base).
 * @param {Team} team
 * @param {string | null} name
 * @param {Record<string, Player>} players
 * @param {string} [base] nom d'origine, quand name est null
 */
export function renameTeam(team, name, players, base = team.name) {
  const names = state.career ? (state.career.teamNames ??= {}) : null;
  if (name) {
    team.name = name;
    if (names) names[team.id] = name;
  } else {
    team.name = base;
    if (names) delete names[team.id];
  }
  for (const id of [...team.playerIds, team.coachId].filter(Boolean)) {
    const p = players[id ?? ""];
    if (p) p.teamName = team.name;
  }
}

/** Nouvelle saison : fin des effets temporaires (revenus, mentalité). */
export function expireClubEffects(/** @type {number} */ season) {
  for (const club of Object.values(state.career?.clubs ?? {})) {
    if (club.tempRevenue && season > club.tempRevenue.until) club.tempRevenue = null;
    if (club.styleRestore && season > club.styleRestore.until) {
      club.style = club.styleRestore.style;
      club.styleRestore = null;
    }
  }
}

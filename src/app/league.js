// @ts-check
// Ligue des partenaires dans la carrière (career.league) : licences de départ, cachets versés et licences qui changent de mains en fin
// de saison. Règles : domain/competition/season/partnerLeague.js.
import { state } from "./state.js";
import { isOrg } from "../domain/players/players.js";
import { clubRevenue } from "../domain/clubs/clubs.js";
import { LEAGUE } from "../domain/rules/leagueRules.js";
import { fillLicences, fixedFee, leagueFees } from "../domain/competition/season/partnerLeague.js";

/** @typedef {import("../domain/competition/season/partnerLeague.js").Fee} Fee */
/** @typedef {import("../domain/competition/season/partnerLeague.js").PlayedTie} PlayedTie */
/** @typedef {{ partners: string[], parachute: Record<string, number> }} League parachute : aide due cette saison aux clubs relégués à la fin de la précédente */
/** @typedef {{ partners: string[], fees: Record<string, Fee>, ties: PlayedTie[] }} LeagueSeason saison de ligue terminée, gardée dans l'historique */

export const leagueOrgs = () => state.teams.filter(isOrg);

/**
 * Ligue de la carrière. Partie commencée avant la ligue (29/12/2026) : les licences vont aux meilleurs clubs de la dernière saison de
 * chaque région, sans changer une saison en cours ; sans saison jouée, aux vrais partenaires de 2027.
 * @returns {League}
 */
export function leagueOf(/** @type {any} */ career) {
  return (career.league ??= { partners: fillLicences(career.history?.length ? [] : LEAGUE.founders, career.history?.at(-1) ?? null, leagueOrgs()), parachute: {} });
}

/** Des clubs ont disparu ou changé d'org : leurs licences changent de mains. */
export function repairLicences(/** @type {any} */ career) {
  const league = leagueOf(career);
  league.partners = fillLicences(league.partners, career.history?.at(-1) ?? null, leagueOrgs());
}

/**
 * Fin de saison : verse les cachets, puis applique les barrages. Le relégué garde la moitié de sa part fixe la saison suivante.
 * @param {any} career
 * @param {any} result saison terminée (seasonRunner.js, seasonResult)
 * @param {(teamId: string, amount: number) => void} pay
 * @returns {LeagueSeason}
 */
export function closeLeague(career, result, pay) {
  const league = leagueOf(career), orgs = leagueOrgs();
  const partners = league.partners, ties = /** @type {PlayedTie[]} */ (result.promotion?.ties ?? []);
  const fees = leagueFees(result, orgs, { ...league, revenueOf: clubRevenue });
  for (const [id, fee] of Object.entries(fees)) pay(id, fee.total);
  league.parachute = {};
  for (const tie of ties.filter((x) => x.winnerId === x.challenger)) {
    const down = orgs.find((t) => t.id === tie.partner);
    league.partners = league.partners.map((id) => (id === tie.partner ? tie.challenger : id));
    if (down) league.parachute[down.id] = Math.round(fixedFee(down.region, clubRevenue(down)) * LEAGUE.parachute);
  }
  return { partners, fees, ties };
}

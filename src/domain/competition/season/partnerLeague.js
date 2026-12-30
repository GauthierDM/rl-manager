// @ts-check
// Ligue des partenaires, règles pures (réglages LEAGUE, rules/leagueRules.js) : aucun match de plus pendant la saison, le classement
// se lit dans les points déjà marqués. Après les Worlds, les derniers partenaires défendent leur licence en BO7 (seasonRunner.js).
import { LEAGUE } from "../../rules/leagueRules.js";
import { CHALLENGERS, REGION_REVIEW } from "./config.js";

/** @typedef {{ id: string, region: string, rating?: number }} LeagueTeam */
/** @typedef {{ id: string, points: number, partner: boolean }} LeagueRow */
/** @typedef {{ region: string, partner: string, challenger: string }} Tie partner : le partenaire qui défend sa licence */
/** @typedef {Tie & { winnerId: string, scoreA: number, scoreB: number }} PlayedTie scoreA : manches du partenaire */
/** @typedef {{ fixed: number, ranking: number, aid: number, total: number }} Fee aid : aide de la saison qui suit une relégation */
/** @typedef {{ partners: LeagueRow[], others: LeagueRow[], ties: Tie[] }} RegionTable ties : barrages si la saison s'arrêtait là, du partenaire le plus faible au plus fort */

/**
 * Points de ligue d'un club : Opens, Majors, Worlds, et un tiers de l'Utopia Cup.
 * @param {any} season saison en cours (run) ou terminée (career.history)
 * @param {string} id
 */
export function leaguePoints(season, id) {
  const worlds = season?.worlds?.ranking?.indexOf(id) ?? -1, cup = season?.challengers?.ranking?.indexOf(id) ?? -1;
  return (season?.totals?.[id] ?? 0) + (worlds < 0 ? 0 : REGION_REVIEW.worldsPoints[worlds] ?? 0) + (cup < 0 ? 0 : Math.round((CHALLENGERS.points[cup] ?? 0) * LEAGUE.cupShare));
}

/**
 * Classement de ligue d'une région, et ses barrages : la dernière licence contre le meilleur club sans licence, l'avant-dernière
 * contre le suivant, et ainsi de suite tant que le club sans licence a plus de points.
 * @param {any} season
 * @param {string} region
 * @param {LeagueTeam[]} orgs clubs qui ont une org : une équipe amateur ne peut pas prendre de licence
 * @param {string[]} partners
 * @returns {RegionTable}
 */
export function regionTable(season, region, orgs, partners) {
  const rating = Object.fromEntries(orgs.map((t) => [t.id, t.rating ?? 0]));
  const rows = orgs.filter((t) => t.region === region)
    .map((t) => ({ id: t.id, points: leaguePoints(season, t.id), partner: partners.includes(t.id) }))
    .sort((a, b) => b.points - a.points || rating[b.id] - rating[a.id]);
  const held = rows.filter((r) => r.partner), others = rows.filter((r) => !r.partner);
  const weakest = [...held].reverse(); // les points montent d'un côté et baissent de l'autre : après le premier refus, plus aucun barrage
  const ties = others.slice(0, held.length).flatMap((o, i) => (o.points > weakest[i].points ? [{ region, partner: weakest[i].id, challenger: o.id }] : []));
  return { partners: held, others, ties };
}

/** Barrages de toutes les régions. @returns {Tie[]} */
export const leagueTies = (/** @type {any} */ season, /** @type {LeagueTeam[]} */ orgs, /** @type {string[]} */ partners) =>
  Object.keys(LEAGUE.licences).flatMap((r) => regionTable(season, r, orgs, partners).ties);

const isSmall = (/** @type {string} */ region) => LEAGUE.small.regions.includes(region);
const payIn = (/** @type {string} */ region, /** @type {number} */ amount) => Math.round(amount * (isSmall(region) ? LEAGUE.small.pay : 1));

/** Part fixe d'un partenaire selon les revenus de son club : les riches n'en ont pas. */
export function fixedFee(/** @type {string} */ region, /** @type {number} */ revenue) {
  const scale = isSmall(region) ? LEAGUE.small.revenue : 1;
  return payIn(region, LEAGUE.fixed.find((f) => revenue >= f.revenue * scale)?.amount ?? 0);
}

/** Part de classement de la place i (0 = premier) parmi n clubs classés. */
export function rankingFee(/** @type {string} */ region, /** @type {number} */ i, /** @type {number} */ n) {
  return payIn(region, LEAGUE.ranking.find((r) => (i + 0.5) / n <= r.upTo)?.amount ?? 0);
}

/**
 * Cachets de la saison, par club. Les clubs sans un sou n'y sont pas.
 * @param {any} season
 * @param {LeagueTeam[]} orgs
 * @param {{ partners: string[], parachute?: Record<string, number>, revenueOf: (t: any) => number }} league
 * @returns {Record<string, Fee>}
 */
export function leagueFees(season, orgs, { partners, parachute = {}, revenueOf }) {
  /** @type {Record<string, Fee>} */
  const fees = {};
  for (const region of new Set(orgs.map((t) => t.region))) {
    const table = regionTable(season, region, orgs, partners);
    const ranked = [...table.partners, ...table.others].filter((r) => r.points >= LEAGUE.minPoints).sort((a, b) => b.points - a.points);
    for (const team of orgs.filter((t) => t.region === region)) {
      const i = ranked.findIndex((r) => r.id === team.id), partner = partners.includes(team.id);
      const fixed = partner ? fixedFee(region, revenueOf(team)) : 0, ranking = i < 0 ? 0 : rankingFee(region, i, ranked.length), aid = partner ? 0 : parachute[team.id] ?? 0;
      if (fixed + ranking + aid > 0) fees[team.id] = { fixed, ranking, aid, total: fixed + ranking + aid };
    }
  }
  return fees;
}

/**
 * Une licence n'est jamais vide : celle d'un club sans org va à la structure qui a repris son équipe, sinon au meilleur club sans
 * licence de sa région. Une région à qui il manque des licences les donne aussi à ses meilleurs clubs.
 * @param {string[]} partners
 * @param {any} season dernière saison jouée, ou null
 * @param {(LeagueTeam & { formerTeamId?: string })[]} orgs
 * @returns {string[]}
 */
export function fillLicences(partners, season, orgs) {
  const heirs = partners.map((id) => (orgs.some((t) => t.id === id) ? id : orgs.find((t) => t.formerTeamId === id)?.id));
  const kept = [...new Set(heirs.filter((id) => id !== undefined))];
  return Object.entries(LEAGUE.licences).flatMap(([region, count]) => {
    const { partners: held, others } = regionTable(season, region, orgs, kept);
    return [...held, ...others].slice(0, count).map((r) => r.id);
  });
}

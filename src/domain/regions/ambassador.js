// @ts-check
// Ambassadeur payé par l'utilisateur (docs/design.md, section 24 ; AMBASSADOR, rules/regionRules.js) : il fait connaître le jeu
// dans un pays, qui a plus de chances de lancer un âge d'or pendant 3 ans. Une fois par saison, à tout moment.
import { AMBASSADOR, COUNTRY_STRENGTH } from "../rules/regionRules.js";
import { isOrg } from "../players/players.js";
import { activeSparks, addSpark, countriesOf, countryStrength, regionOfCountry } from "./countries.js";

/** @typedef {import("./countries.js").Spark} Spark */

/** Pays possibles : ceux qui ont une vraie scène, les plus forts d'abord, ceux de `region` en tête. */
export function ambassadorCountries(/** @type {any} */ career, /** @type {string} */ region) {
  const extra = Object.values(career.extraNationalities ?? {}).flatMap((/** @type {any} */ list) => list.map((/** @type {[string, number]} */ [code]) => code));
  const sparks = activeSparks(career, career.season + 1);
  return [...new Set([...Object.keys(COUNTRY_STRENGTH), ...extra])]
    .map((country) => ({ country, region: regionOfCountry(country, career) ?? "", strength: countryStrength(country, sparks) }))
    .filter((c) => countriesOf(c.region, career).includes(c.country))
    .sort((a, b) => Number(b.region === region) - Number(a.region === region) || b.strength - a.strength);
}

/** Ambassadeur envoyé cette saison, ou null. */
export const ambassadorNow = (/** @type {any} */ career) => /** @type {{ season: number, country: string } | null} */ (career?.ambassador?.season === career?.season ? career?.ambassador ?? null : null);

/**
 * Envoie un ambassadeur. Il compte à partir de la prochaine intersaison.
 * @param {any} career budget et déclics modifiés
 * @param {{ org?: boolean, name: string }} team club de l'utilisateur
 * @param {string} country
 * @returns {{ error?: string }}
 */
export function sendAmbassador(career, team, country) {
  if (!isOrg(team)) return { error: "A team without an org cannot pay for an ambassador." };
  if (ambassadorNow(career)) return { error: "You have already sent an ambassador this season." };
  if (!ambassadorCountries(career, "").some((c) => c.country === country)) return { error: "Unknown country." };
  if ((career.budgets[career.userTeamId] ?? 0) < AMBASSADOR.cost) return { error: "You do not have enough money to pay for an ambassador." };
  career.budgets[career.userTeamId] -= AMBASSADOR.cost;
  career.ambassador = { season: career.season, country };
  addSpark(career, { season: career.season + 1, country, kind: "ambassador", params: { club: team.name } });
  return {};
}

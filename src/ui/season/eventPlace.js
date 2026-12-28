// @ts-check
// Nom d'un tournoi avec sa ville : « Major 1 · São Paulo » (domain/regions/majorCities.js). La Coupe Challengers
// prend celui de son gros sponsor de l'année. Les autres tournois gardent leur nom.
import { state } from "../../app/state.js";
import { esc } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { majorCity } from "../../domain/regions/majorCities.js";
import { CHALLENGERS_NAME } from "../../domain/competition/season/seasonRunner.js";
import { cupSponsorOf } from "../../domain/competition/season/cupMoney.js";
import { flagHTML } from "../components/flag.js";

const cityOf = (/** @type {string} */ name, /** @type {number} */ season) => {
  const split = /^Major (\d)$/.exec(name)?.[1];
  return split ? majorCity(state.career, season, Number(split)) : null;
};

/** Texte seul. */
export function placedName(/** @type {string} */ name, season = state.career?.season ?? 0) {
  const city = cityOf(name, season);
  const sponsor = name === CHALLENGERS_NAME ? cupSponsorOf(state.career, season) : null;
  return city ? `${tr(name)} · ${t(city.city)}` : sponsor ? `${tr(name)} · ${sponsor.brands.join(" & ")}` : tr(name);
}

/** Avec le drapeau du pays hôte (HTML échappé). */
export function placedNameHTML(/** @type {string} */ name, season = state.career?.season ?? 0) {
  const city = cityOf(name, season);
  return `${esc(placedName(name, season))}${city ? ` ${flagHTML(city.country)}` : ""}`;
}

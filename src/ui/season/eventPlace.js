// @ts-check
// Nom d'un tournoi avec sa ville : « Major 1 · São Paulo » (domain/regions/majorCities.js), « Worlds · Lyon, LDLC Arena » (worldsCities.js). L'Utopia Cup
// prend celui de son gros sponsor de l'année. Les autres tournois gardent leur nom.
import { state } from "../../app/state.js";
import { esc } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { majorCity } from "../../domain/regions/majorCities.js";
import { worldsVenue } from "../../domain/regions/worldsCities.js";
import { ewcVenue } from "../../domain/regions/ewcCities.js";
import { CHALLENGERS_NAME, EWC_NAME, WORLDS_NAME } from "../../domain/competition/season/seasonRunner.js";
import { cupSponsorOf } from "../../domain/competition/season/cupMoney.js";
import { flagHTML } from "../components/flag.js";

/** @returns {{ city: string, country: string, arena?: string } | null} */
const cityOf = (/** @type {string} */ name, /** @type {number} */ season) => {
  if (/^World/.test(name)) return worldsVenue(state.career, season);
  if (name === EWC_NAME) {
    const venue = ewcVenue(state.career, season);
    return venue && { city: venue.city, country: venue.country }; // la ville seule : le nom est déjà long
  }
  const split = /^Major (\d)$/.exec(name)?.[1];
  return split ? majorCity(state.career, season, Number(split)) : null;
};

/** « Lyon, LDLC Arena », ou la ville seule pour un Major. */
export const placeText = (/** @type {{ city: string, arena?: string }} */ { city, arena }) => `${tr(city)}${arena ? `, ${arena}` : ""}`;

/** Texte seul. */
export function placedName(/** @type {string} */ name, season = state.career?.season ?? 0) {
  const city = cityOf(name, season);
  const label = city && name === WORLDS_NAME ? t("Worlds") : tr(name); // « Championnat du monde » est trop long avec la salle
  const sponsor = name === CHALLENGERS_NAME ? cupSponsorOf(state.career, season) : null;
  return city ? `${label} · ${placeText(city)}` : sponsor ? `${tr(name)} · ${sponsor.brands.join(" & ")}` : tr(name);
}

/** Avec le drapeau du pays hôte (HTML échappé). */
export function placedNameHTML(/** @type {string} */ name, season = state.career?.season ?? 0) {
  const city = cityOf(name, season);
  return `${esc(placedName(name, season))}${city ? ` ${flagHTML(city.country)}` : ""}`;
}

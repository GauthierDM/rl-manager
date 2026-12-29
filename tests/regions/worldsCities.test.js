// @ts-check
// Ville et salle des Worlds (docs/design.md, section 24). Lancer : node --import ./tests/seed.js tests/regions/worldsCities.test.js
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { seededRng } from "../../src/shared/random.js";
import { ARENAS, WORLDS_HOSTS } from "../../src/domain/rules/regionRules.js";
import { REAL_WORLD_CHAMPIONS } from "../../src/domain/history/worldChampions.js";
import { ensureMajorCities, majorCitiesOffseason } from "../../src/domain/regions/majorCities.js";
import { ensureWorldsVenues, worldsVenue, worldsVenueOffseason } from "../../src/domain/regions/worldsCities.js";
import { FR } from "../../src/shared/i18n/locales/fr.js";
import { placedName, placedNameHTML } from "../../src/ui/season/eventPlace.js";

const { rest, countryWeight } = WORLDS_HOSTS, venues = ARENAS;
const countryOf = (/** @type {string} */ city) => venues.find((v) => v.city === city)?.country;

// 1. Quarante saisons, plusieurs carrières : annoncé une saison à l'avance, jamais changé, jamais une ville trop récente ni celle d'un Major.
/** @type {Record<string, number>} */ const visits = {};
const firsts = new Set();
for (let seed = 1; seed <= 60; seed++) {
  const rng = seededRng(seed), career = /** @type {any} */ ({ season: 1 });
  ensureMajorCities(career, rng);
  ensureWorldsVenues(career);
  assert.ok(worldsVenue(career, 1) && worldsVenue(career, 2) && !worldsVenue(career, 3), "la saison en cours et la suivante");
  firsts.add(worldsVenue(career, 1)?.city);
  assert.ok(!["Lyon", "Fort Worth", "Düsseldorf"].includes(worldsVenue(career, 1)?.city ?? ""), "2027 : pas une ville des derniers vrais Worlds");
  for (; career.season <= 40; career.season++) {
    const next = structuredClone(worldsVenue(career, career.season + 1));
    majorCitiesOffseason(career, [], () => null, rng);
    const [news] = worldsVenueOffseason(career);
    assert.deepEqual(worldsVenue(career, career.season + 1), next, "un lieu annoncé ne change plus");
    assert.equal(news.params?.season, career.season + 2);
    const now = worldsVenue(career, career.season)?.city ?? "";
    visits[countryOf(now) ?? "?"] = (visits[countryOf(now) ?? "?"] ?? 0) + 1;
    assert.ok(!career.majorCities[career.season].some((/** @type {any} */ c) => c.city === now), "pas la ville d'un Major de la même saison");
    for (let i = 1; i < rest && career.season - i > 0; i++) assert.notEqual(worldsVenue(career, career.season - i)?.city, now);
    if (career.season > 1) assert.notEqual(worldsVenue(career, career.season - 1)?.country, worldsVenue(career, career.season)?.country, "le pays change");
  }
}
assert.ok(firsts.size >= 5, "d'une carrière à l'autre, le premier lieu change");
assert.ok([...new Set(venues.map((v) => v.country))].every((c) => visits[c] > 0), `chaque pays passe un jour : ${JSON.stringify(visits)}`);
// Rythme des vrais Worlds pour les États-Unis, puis ordre de Gauthier : France, puis Brésil et Angleterre, puis Arabie saoudite, puis tous les autres.
assert.ok(visits.us > 0.4 * 2400 && visits.us < 0.5 * 2400, `les États-Unis environ une année sur deux : ${visits.us}`);
assert.ok(visits.fr > Math.max(visits.br, visits["gb-eng"]), JSON.stringify(visits));
assert.ok(Math.min(visits.br, visits["gb-eng"]) > visits.sa);
assert.ok(Object.keys(visits).every((c) => c in countryWeight || visits[c] < visits.sa));

// 2. Ancienne sauvegarde : les saisons jouées ont un lieu, le même à chaque chargement, sans toucher au hasard du jeu.
const old = () => /** @type {any} */ ({ season: 12, majorCities: { 12: [{ city: "Paris" }, { city: "Tokyo" }], 13: [{ city: "Boston" }, { city: "Cairo" }] } });
const [a, b] = [old(), old()], random = Math.random;
Math.random = () => assert.fail("le hasard du jeu ne sert pas ici");
ensureWorldsVenues(a);
ensureWorldsVenues(b);
Math.random = random;
assert.deepEqual(a.worldsVenues, b.worldsVenues);
assert.equal(Object.keys(a.worldsVenues).length, 13);

// 3. Affichage : ville et salle à côté des Worlds ; sans lieu, le nom seul.
state.career = /** @type {any} */ ({ season: 5, worldsVenues: { 5: venues.find((v) => v.city === "Lyon") } });
assert.equal(placedName("World Championship"), "Worlds · Lyon, LDLC Arena");
assert.equal(placedName("Worlds", 5), "Worlds · Lyon, LDLC Arena");
assert.match(placedNameHTML("Worlds", 5), /flags\/fr\.svg/);
assert.equal(placedName("World Championship", 1), "World Championship");
assert.equal(worldsVenue({}, 1), null);

// 4. Données : villes uniques et traduites, tous les vrais Worlds ont leur salle.
assert.equal(new Set(venues.map((v) => v.city)).size, venues.length);
assert.deepEqual(venues.filter((v) => !(v.city in FR)).map((v) => v.city), [], "villes sans traduction");
assert.ok(REAL_WORLD_CHAMPIONS.every((c) => c.arena && c.country));
const flags = new URL("../../assets/flags/", import.meta.url);
if (existsSync(flags)) for (const { country } of [...venues, ...REAL_WORLD_CHAMPIONS]) assert.ok(existsSync(new URL(`${country}.svg`, flags)), `drapeau ${country}`);
console.log("OK : chaque Worlds a sa ville et sa salle.", visits);

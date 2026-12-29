// @ts-check
// Ville de l'Esports World Cup (docs/design.md, section 12). Lancer : node --import ./tests/seed.js tests/regions/ewcCities.test.js
import assert from "node:assert/strict";
import { state } from "../../src/app/state.js";
import { seededRng } from "../../src/shared/random.js";
import { ensureMajorCities, majorCitiesOffseason } from "../../src/domain/regions/majorCities.js";
import { worldsVenue, worldsVenueOffseason } from "../../src/domain/regions/worldsCities.js";
import { ensureEwcVenues, ewcVenue, ewcVenueOffseason } from "../../src/domain/regions/ewcCities.js";
import { placedName } from "../../src/ui/season/eventPlace.js";

// 1. Quarante saisons, plusieurs carrières : annoncée une saison à l'avance, jamais une ville des 8 dernières saisons, ni celle des Worlds ou d'un Major.
const cities = new Set();
for (let seed = 1; seed <= 40; seed++) {
  const rng = seededRng(seed), career = /** @type {any} */ ({ season: 1 });
  ensureMajorCities(career, rng);
  ensureEwcVenues(career);
  assert.ok(ewcVenue(career, 1) && ewcVenue(career, 2) && !ewcVenue(career, 3), "la saison en cours et la suivante");
  for (; career.season <= 40; career.season++) {
    const season = career.season, next = structuredClone(ewcVenue(career, season + 1));
    majorCitiesOffseason(career, [], () => null, rng);
    worldsVenueOffseason(career);
    const [news] = ewcVenueOffseason(career);
    assert.deepEqual([news.kind, news.params?.season], ["ewcCity", season + 2]);
    assert.deepEqual(ewcVenue(career, season + 1), next, "une ville annoncée ne change plus");
    const city = ewcVenue(career, season)?.city ?? "";
    cities.add(city);
    if (season <= 6) assert.notEqual(city, "Riyadh", "vraies éditions de 2024 et 2025 à Riyad");
    if (season <= 7) assert.notEqual(city, "Paris", "vraie édition de 2026 à Paris");
    assert.notEqual(city, worldsVenue(career, season)?.city, "pas la ville des Worlds de la saison");
    assert.ok(!career.majorCities[season].some((/** @type {any} */ c) => c.city === city), "ni celle d'un Major");
    for (let i = 1; i < 8 && season > i; i++) assert.notEqual(ewcVenue(career, season - i)?.city, city, "pas revue avant 8 saisons");
  }
}
assert.ok(cities.has("Riyadh") && cities.has("Paris") && cities.size > 15, "elle tourne, Riyad et Paris comprises");

// 2. Ancienne sauvegarde : toujours les mêmes villes, sans toucher au hasard du jeu.
const old = () => /** @type {any} */ ({ season: 6, majorCities: { 6: [{ city: "Paris" }, { city: "Tokyo" }] } });
const [a, b] = [old(), old()], random = Math.random;
Math.random = () => assert.fail("le hasard du jeu ne sert pas ici");
ensureEwcVenues(a);
ensureEwcVenues(b);
Math.random = random;
assert.deepEqual(a.ewcVenues, b.ewcVenues);

// 3. Affichage : la ville à côté du nom.
state.career = /** @type {any} */ ({ season: 5, ewcVenues: { 5: { city: "Riyadh", arena: "Kingdom Arena", country: "sa" } } });
assert.equal(placedName("Esports World Cup"), "Esports World Cup · Riyadh");
assert.equal(placedName("Esports World Cup", 1), "Esports World Cup");
console.log("OK : l'Esports World Cup change de ville.");

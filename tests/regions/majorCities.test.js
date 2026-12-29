// @ts-check
// Villes des Majors (docs/design.md, section 24). Lancer : node --import ./tests/seed.js tests/regions/majorCities.test.js
import assert from "node:assert/strict";
import { state } from "../../src/app/state.js";
import { seededRng } from "../../src/shared/random.js";
import { HOST, MAJOR_CITIES, NEW_COUNTRIES, SPARKS } from "../../src/domain/rules/regionRules.js";
import { REGION_NATIONALITIES } from "../../src/domain/players/nationalities.js";
import { regionLanguages } from "../../src/domain/players/adaptation.js";
import { createNormalRegen } from "../../src/domain/players/regens.js";
import { activeSparks, countriesOf, countryStrength } from "../../src/domain/regions/countries.js";
import { ensureMajorCities, majorCity, majorCitiesOffseason } from "../../src/domain/regions/majorCities.js";
import { refreshNationalityPull } from "../../src/domain/regions/goldenAges.js";
import { FR } from "../../src/shared/i18n/locales/fr.js";
import { placedName, placedNameHTML } from "../../src/ui/season/eventPlace.js";

const rng = seededRng(3);
const career = /** @type {any} */ ({ season: 1 });
ensureMajorCities(career, rng);
assert.ok(career.majorCities[1] && career.majorCities[2] && !career.majorCities[3], "la saison en cours et la suivante");

// 1. Trente saisons : un Major chez les habitués, l'autre dans toutes les autres régions, jamais deux fois de suite le même pays.
const noMajor = [{ major: null }, { major: null }];
/** @type {Record<string, number>} */ const visits = {};
for (; career.season <= 30; career.season++) {
  const next = structuredClone(career.majorCities[career.season + 1]);
  const [news] = majorCitiesOffseason(career, noMajor, () => null, rng);
  assert.deepEqual(career.majorCities[career.season + 1], next, "une ville annoncée ne change plus");
  assert.equal(news.params?.season, career.season + 2, "annoncée une saison à l'avance");
  const now = career.majorCities[career.season], home = now.filter((/** @type {any} */ c) => MAJOR_CITIES.home.some((h) => h.city === c.city));
  assert.equal(home.length, 1);
  assert.ok(!now.some((/** @type {any} */ c) => (career.majorCities[career.season - 1] ?? []).some((/** @type {any} */ x) => x.country === c.country)), `saison ${career.season} : pays répété`);
  const away = now.find((/** @type {any} */ c) => c !== home[0]);
  visits[away.region] = (visits[away.region] ?? 0) + 1;
}
assert.ok(["MENA", "SAM", "OCE", "APAC", "SSA"].every((r) => visits[r] >= 3), JSON.stringify(visits));

// 2. Le pays hôte gagne un déclic de 3 ans, doublé par une demi-finale, et plus de nouveaux joueurs.
const host = /** @type {any} */ ({ season: 5, majorCities: { 5: [MAJOR_CITIES.tour.find((c) => c.city === "Dakar"), MAJOR_CITIES.home.find((c) => c.city === "London")] } });
majorCitiesOffseason(host, [{ major: { ranking: ["a", "b", "c", "d", "e"] } }, { major: { ranking: ["a", "b", "c", "d", "e"] } }], (id) => (id === "d" ? "sn" : id === "e" ? "gb-eng" : null), rng);
assert.equal(countryStrength("sn", activeSparks(host, 6)), 2 + SPARKS.points.major * HOST.semiFactor);
assert.equal(countryStrength("gb-eng", activeSparks(host, 8)), 51 + SPARKS.points.major, "5e place : pas de demi-finale");
assert.equal(activeSparks(host, 9).length, 0);
state.career = host;
const share = (/** @type {string} */ region, /** @type {string} */ country) => Array.from({ length: 2000 }, (_, i) => createNormalRegen(rng, `x${i}`, region).nationality).filter((n) => n === country).length / 2000;
const before = share("SSA", "sn");
refreshNationalityPull(host, 6);
assert.ok(share("SSA", "sn") > before + HOST.regenShare, "deux fois plus fort avec la demi-finale");

// 3. Shanghai : la Chine entre dans l'APAC de cette carrière, sans toucher aux règles ni aux langues de la région.
const languages = [...regionLanguages("APAC")];
const china = state.career = /** @type {any} */ ({ season: 5, majorCities: { 5: [MAJOR_CITIES.home[0], MAJOR_CITIES.tour.find((c) => c.city === "Shanghai")] } });
assert.ok(!countriesOf("APAC", china).includes("cn"));
majorCitiesOffseason(china, [{ major: { ranking: [] } }, { major: { ranking: [] } }], () => null, rng);
assert.ok(countriesOf("APAC", china).includes("cn"));
refreshNationalityPull(china, 30); // bien après le Major : il reste le petit poids permanent
assert.ok(Math.abs(share("APAC", "cn") - NEW_COUNTRIES.cn) < 0.02);
assert.ok(!REGION_NATIONALITIES.APAC.some(([code]) => code === "cn"));
assert.deepEqual([...regionLanguages("APAC")], languages);

// 4. Affichage : la ville suit le nom du Major, les autres tournois ne changent pas, et une vieille saison sans ville non plus.
assert.equal(placedName("Major 2", 5), "Major 2 · Shanghai, Mercedes-Benz Arena");
assert.match(placedNameHTML("Major 2", 5), /flags\/cn\.svg/);
assert.equal(placedName("Major 2", 1), "Major 2");
assert.equal(placedName("Open 2 (EU)", 5), "Open 2 (EU)");
assert.ok([...MAJOR_CITIES.home, ...MAJOR_CITIES.tour].every((c) => c.city in FR), "villes traduites");
assert.equal(placedName("Major 1", 5), `Major 1 · ${MAJOR_CITIES.home[0].city}, ${MAJOR_CITIES.home[0].arena}`);
assert.equal(majorCity({}, 1, 1), null);
console.log("OK : chaque Major a sa ville.");

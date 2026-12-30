// @ts-check
// Run with: & "C:\Program Files\nodejs\node.exe" sim/testNationality.js
// Drapeaux : nationalités réelles des joueurs de teams.json, régens plausibles, orgs, anciennes sauvegardes.
import { amateurIds, amateurTeam } from "../../src/domain/competition/season/amateurs.js";
import { REAL_AMATEUR_NAMES } from "../../src/domain/competition/season/amateurNames.js";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { PLAYER_NATIONALITY, ORG_NATIONALITY, REGION_NATIONALITIES } from "../../src/domain/players/nationalities.js";
import { NEW_ORGS } from "../../src/domain/rules/economy.js";
import { nationalityOf, drawNationality, ensureNationality, teamNationality, orgNationalityByName, nationalityByName } from "../../src/domain/players/nationality.js";
import { NATIONALITY_LANGUAGES } from "../../src/domain/players/languages.js";
import { regionLanguages } from "../../src/domain/players/adaptation.js";
import { REAL_WORLD_CHAMPIONS } from "../../src/domain/history/worldChampions.js";
import * as majors from "../../src/domain/history/majorChampions.js";
import { createNormalRegen } from "../../src/domain/players/regens.js";
import { createCoach } from "../../src/domain/clubs/coaches.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
const hasFlag = (/** @type {string} */ code) => existsSync(new URL(`../../assets/flags/${code}.svg`, import.meta.url));
buildBaseData(readJson("teams.json"), readJson("stats.json"));

// Joueurs et coachs réels : nationalité Liquipedia, drapeau présent.
const p = (/** @type {string} */ id) => state.players[id];
assert.equal(p("eu-atow").nationality, "be", "Atow est belge");
assert.equal(p("eu-vatira").nationality, "fr", "Vatira est français");
assert.equal(p("eu-coach-ferra").nationality, "fr", "Ferra est français");
for (const pl of Object.values(state.players)) {
  assert.ok(PLAYER_NATIONALITY[pl.id], `nationalité connue pour ${pl.name}`);
  assert.ok(hasFlag(pl.nationality ?? ""), `drapeau de ${pl.name} (${pl.nationality})`);
}

// Orgs : pays du siège ; G2 européenne ; nouvelles orgs toutes couvertes.
const team = (/** @type {string} */ id) => state.teams.find((x) => x.id === id);
assert.equal(teamNationality(/** @type {any} */ (team("gentle-mates")), state.players), "fr");
assert.equal(teamNationality(/** @type {any} */ (team("ikkaku")), {}), "fr", "Ikkaku : français même si son effectif change");
assert.equal(teamNationality(/** @type {any} */ (team("rmh-ez")), state.players), "eu", "RMH EZ : trois nationalités, drapeau européen");
assert.equal(ORG_NATIONALITY.g2, "eu", "G2 : drapeau européen");
for (const org of NEW_ORGS.orgs) assert.ok(ORG_NATIONALITY[org.key], `nationalité de la nouvelle org ${org.name}`);
for (const code of Object.values(ORG_NATIONALITY)) assert.ok(hasFlag(code), `drapeau d'org ${code}`);
for (const t of state.teams) if (t.org) assert.ok(ORG_NATIONALITY[t.id], `nationalité de l'org ${t.name}`);

// Pays possibles de chaque région : drapeau, langue, poids entier positif, aucun doublon.
for (const [region, pool] of Object.entries(REGION_NATIONALITIES)) {
  assert.equal(new Set(pool.map(([c]) => c)).size, pool.length, `${region} : pays en double`);
  for (const [code, weight] of pool) {
    assert.ok(hasFlag(code), `${region} : drapeau de ${code}`);
    assert.ok(NATIONALITY_LANGUAGES[code]?.length, `${region} : langue de ${code}`);
    assert.ok(Number.isInteger(weight) && weight > 0, `${region} : poids de ${code}`);
  }
}

// Langues de région : un pays rare (moins de 1,5 % des joueurs) n'ajoute pas la sienne, sinon le malus d'adaptation disparaît.
const REGION_LANGUAGES = {
  EU: "da de en es fi fr hu it nl no pl pt sv", NA: "en es fr", MENA: "ar fr", SAM: "es pt", OCE: "en",
  APAC: "en hi id ja ko ms th tl zh", SSA: "en fr pt",
};
for (const [region, expected] of Object.entries(REGION_LANGUAGES)) {
  assert.equal([...regionLanguages(region)].sort().join(" "), expected, `langues parlées en ${region}`);
}

// Régens et coachs générés : nationalité plausible de leur région, stable pour un même id.
for (const [region, pool] of Object.entries(REGION_NATIONALITIES)) {
  const codes = new Set(pool.map(([c]) => c));
  for (let i = 0; i < 200; i++) {
    const regen = createNormalRegen(Math.random, `regen-${region}-${i}`, region);
    assert.ok(codes.has(regen.nationality ?? ""), `régen ${region} : ${regen.nationality}`);
    assert.ok(hasFlag(regen.nationality ?? ""));
  }
  const coach = createCoach(Math.random, `coach-${region}`, region, 60);
  assert.ok(codes.has(coach.nationality ?? ""), `coach généré ${region}`);
}
assert.equal(drawNationality("x-1", "SAM"), drawNationality("x-1", "SAM"), "tirage déterministe");
const sam = Array.from({ length: 4000 }, (_, i) => drawNationality(`sam-${i}`, "SAM"));
assert.ok(sam.filter((c) => c === "br").length / sam.length > 0.5, "SAM : majorité de Brésiliens");

// Joueur déjà créé : sa nationalité enregistrée ne change pas, même si le tirage de sa région donne autre chose.
const kept = Array.from({ length: 50 }, (_, i) => ({ id: `kept-${i}`, region: "SSA", nationality: "zw" }));
ensureNationality(kept);
assert.ok(kept.every((x) => x.nationality === "zw" && nationalityOf(x) === "zw"), "nationalité enregistrée gardée");

// Ancienne sauvegarde sans nationalité : fixée une fois, ne change plus si le joueur change de région.
const old = /** @type {any} */ ({ id: "p-old-7", region: "OCE" });
ensureNationality([old]);
const first = old.nationality;
old.region = "EU";
assert.equal(nationalityOf(old), first, "nationalité gardée après un transfert");

// Palmarès réel (Most titled organizations, World champions) : chaque org et chaque joueur a un drapeau.
const titles = [...REAL_WORLD_CHAMPIONS, .../** @type {any[]} */ (Object.values(majors).find(Array.isArray))];
const inGame = (/** @type {string} */ name) => state.teams.find((x) => x.name.toLowerCase() === name.toLowerCase());
for (const c of titles) {
  for (const org of [c.org, c.team, c.runnerUp]) {
    const code = inGame(org) ? teamNationality(/** @type {any} */ (inGame(org)), state.players) : orgNationalityByName(org);
    assert.ok(code && hasFlag(code), `drapeau de l'org ${org}`);
  }
  for (const name of [...c.players, ...(c.coach ? [c.coach] : [])]) {
    const code = nationalityByName(name, state.players);
    assert.ok(code && hasFlag(code), `drapeau de ${name}`);
  }
}
assert.equal(orgNationalityByName("Team BDS"), "ch", "Team BDS : siège en Suisse");
assert.equal(nationalityByName("Kaydop", state.players), "fr");

// Équipes amateurs : toutes ont un drapeau, le vrai quand on le connaît.
for (const region of Object.keys(REAL_AMATEUR_NAMES)) {
  for (const team of amateurIds(region).map((id) => /** @type {any} */ (amateurTeam(id)))) {
    assert.ok(hasFlag(/** @type {string} */ (teamNationality(team, state.players))), `drapeau de ${team.name}`);
  }
}
const amateur = (/** @type {string} */ name, /** @type {string} */ region) => teamNationality(/** @type {any} */ ({ id: "am-x", name, region, amateur: true }), {});
assert.deepEqual([amateur("UCAM", "EU"), amateur("Ungentium", "EU")], ["es", "eu"]);

console.log("OK nationalités");

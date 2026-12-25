// @ts-check
// Run with: & "C:\Program Files\nodejs\node.exe" sim/testPseudos.js
// Pseudos des régens (sim/pseudos.js + lib/pseudoGenerator) : style Pro, 3-8 caractères, uniques, jamais un vrai joueur
// ni un champion réel, y compris avec le rng constant des tests.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { REAL_WORLD_CHAMPIONS } from "../../src/domain/history/worldChampions.js";
import { createNormalRegen, createCrack, createReplacement } from "../../src/domain/players/regens.js";
import { reservePeople } from "../../src/domain/players/pseudos.js";
import { pseudoKey } from "../../src/lib/pseudoGenerator/index.js";
import { STAR_PSEUDOS } from "../../src/domain/rules/playerRules.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));

const realKeys = new Set(Object.values(state.players).map((p) => pseudoKey(p.name)));
const championKeys = new Set(REAL_WORLD_CHAMPIONS.flatMap((c) => c.players).map(pseudoKey));
const regions = ["EU", "NA", "SAM", "MENA", "OCE", "APAC", "SSA"];
const makers = [createNormalRegen, createCrack, createReplacement];
const regens = Array.from({ length: 3000 }, (_, i) => makers[i % 3](Math.random, `pseudo-${i}`, regions[i % regions.length]));

// Pseudos réservés aux pépites (STAR_PSEUDOS, Gauthier 04/12/2026) : donnés tels quels aux régens à 95+ de potentiel.
const starKeys = new Set(STAR_PSEUDOS.names.map((s) => pseudoKey(s.name)));
const stars = regens.filter((r) => starKeys.has(pseudoKey(r.name)));
assert.ok(stars.every((r) => r.potential >= STAR_PSEUDOS.minPotential), "pseudo réservé : seulement à 95+ de potentiel");
for (const r of stars) {
  const star = STAR_PSEUDOS.names.find((s) => s.name === r.name);
  assert.ok(star?.region === r.region && star.nationality === r.nationality, `${r.name} : sa région et sa nationalité`);
}
assert.ok(stars.length <= STAR_PSEUDOS.names.length, "chaque pseudo réservé ne sert qu'une fois");
for (const r of regens.filter((x) => !starKeys.has(pseudoKey(x.name)))) {
  assert.ok(/^[A-Za-z0-9]{3,8}$/.test(r.name), `style Pro : ${r.name}`);
  assert.ok(!realKeys.has(pseudoKey(r.name)), `${r.name} n'est pas un vrai joueur`);
  assert.ok(!championKeys.has(pseudoKey(r.name)), `${r.name} n'est pas un champion réel`);
}
assert.equal(new Set(regens.map((r) => pseudoKey(r.name))).size, regens.length, "aucun doublon entre régens");

// Sauvegarde rechargée : ses pseudos (dont retraités) sont réservés.
reservePeople([{ name: "Zzyxxa" }], { old: { name: "Qwopz" } });
const after = Array.from({ length: 2000 }, (_, i) => createNormalRegen(Math.random, `after-${i}`, "EU").name.toLowerCase());
assert.ok(!after.includes("zzyxxa") && !after.includes("qwopz"), "pseudos de la sauvegarde réservés");

// rng constant (comme dans sim/test.js) : pas de boucle infinie, pseudos toujours uniques.
const fixed = Array.from({ length: 300 }, (_, i) => createNormalRegen(() => 0.5, `fixed-${i}`, "EU").name);
assert.equal(new Set(fixed.map(pseudoKey)).size, fixed.length, "rng constant : pseudos uniques");

// Variété : pas un seul style dominant.
const firstLetters = new Set(regens.map((r) => r.name[0].toLowerCase()));
assert.ok(firstLetters.size >= 20, `variété des initiales (${firstLetters.size})`);

console.log("Pseudos : OK —", regens.slice(0, 15).map((r) => r.name).join(", "));

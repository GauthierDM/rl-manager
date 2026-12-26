// @ts-check
// Couleurs des équipes dans un bracket : jamais deux pareilles, chacune garde la sienne quand elle est libre.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { bracketColors } from "../../src/ui/components/teamColor.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
const hue = (/** @type {string} */ c) => Number(/ ([\d.]+)\)$/.exec(c)?.[1]);
const apart = (/** @type {string} */ a, /** @type {string} */ b) => Math.min(Math.abs(hue(a) - hue(b)), 360 - Math.abs(hue(a) - hue(b)));

const duo = bracketColors(["karmine-corp", "geekay-esports"], "karmine-corp");
assert.ok(apart(duo["karmine-corp"], duo["geekay-esports"]) > 25, "Karmine Corp et Geekay, deux clubs bleus");
assert.ok(hue(duo["karmine-corp"]) > 240 && hue(duo["karmine-corp"]) < 275, "Karmine Corp reste bleue");
const pinks = bracketColors(["gentle-mates", "twisted-minds"]);
assert.ok(hue(pinks["gentle-mates"]) > 330 && apart(pinks["gentle-mates"], pinks["twisted-minds"]) > 20, "Gentle Mates rose, Twisted Minds d'un autre rose");

for (let k = 0; k < 300; k++) {
  const ids = [...state.teams].sort(() => Math.random() - 0.5).slice(0, 12).map((t) => t.id);
  const colors = bracketColors(ids, ids[0]);
  const list = Object.values(colors), vivid = list.filter((c) => !c.includes("0.012"));
  assert.equal(new Set(list).size, 12, "12 couleurs différentes");
  for (const a of vivid) for (const b of vivid) assert.ok(a === b || apart(a, b) > 15, `trop proches : ${a} et ${b}`);
  assert.deepEqual(bracketColors([...ids].reverse(), ids[0]), colors, "mêmes couleurs quel que soit l'ordre des matchs");
}
console.log("OK : couleurs des équipes dans un bracket.");

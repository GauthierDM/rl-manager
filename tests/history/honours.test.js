// @ts-check
// Run with: & "C:\Program Files\nodejs\node.exe" sim/testHonours.js
// Palmarès des orgs : Worlds, Majors et Régionales (anciennes Régionales + Opens), réels + carrière.
import assert from "node:assert/strict";
import { championOrgs, worldsOf, majorsOf, regionalsOf } from "../../src/domain/history/honours.js";
import { REAL_REGIONAL_CHAMPIONS } from "../../src/domain/history/regionalChampions.js";
import { REAL_WORLD_CHAMPIONS } from "../../src/domain/history/worldChampions.js";
import { REAL_MAJOR_CHAMPIONS } from "../../src/domain/history/majorChampions.js";
import { REAL_EWC_CHAMPIONS } from "../../src/domain/history/ewcChampions.js";

const REGIONS = new Set(["EU", "NA", "OCE", "SAM", "MENA", "APAC", "SSA"]);
const label = (/** @type {number} */ n) => String(2026 + n);

// Données réelles : régions connues, années dans l'ordre, pas de doublon d'événement.
assert.ok(REAL_REGIONAL_CHAMPIONS.length > 300, "toutes les Régionales réelles");
for (const c of REAL_REGIONAL_CHAMPIONS) assert.ok(REGIONS.has(c.region), `région de ${c.event}`);
assert.equal(new Set(REAL_REGIONAL_CHAMPIONS.map((c) => c.event)).size, REAL_REGIONAL_CHAMPIONS.length, "pas de doublon");
assert.ok(REAL_REGIONAL_CHAMPIONS.every((c, i, a) => i === 0 || a[i - 1].year <= c.year), "ordre chronologique");

// Sans carrière : total = Worlds + Majors + Régionales réels ; anciennes Régionales et Opens fusionnés.
const real = championOrgs([], (id) => id, label);
const byName = (/** @type {string} */ org) => real.find((o) => o.org.toLowerCase() === org.toLowerCase());
const sum = real.reduce((n, o) => n + o.total, 0);
assert.equal(sum, REAL_WORLD_CHAMPIONS.length + REAL_MAJOR_CHAMPIONS.length + REAL_REGIONAL_CHAMPIONS.length + REAL_EWC_CHAMPIONS.length, "chaque titre réel compté une fois");
for (const c of REAL_EWC_CHAMPIONS) assert.ok((byName(c.org)?.ewc ?? 0) >= 1, `EWC ${c.year} comptée pour ${c.org}`);
const nrg = /** @type {any} */ (byName("NRG"));
assert.equal(worldsOf(nrg), 2, "NRG : 2 Worlds");
assert.ok(nrg.realRegionals >= 10, "NRG : Régionales de la ligue fermée (NRG eSports, The General NRG) + Opens");
assert.equal(nrg.total, worldsOf(nrg) + majorsOf(nrg) + regionalsOf(nrg));
assert.ok(byName("Team Vitality")?.realRegionals, "Renault Vitality regroupé avec Team Vitality");
assert.ok(!byName("FURIA Esports") && byName("FURIA")?.realRegionals, "FURIA Esports regroupé avec FURIA");
assert.equal(byName("Endpoint")?.realRegionals, 2, "Endpoint CeX → Endpoint");

// Tri façon tableau des médailles : Worlds, puis Majors, puis Régionales.
for (let i = 1; i < real.length; i++) {
  const [a, b] = [real[i - 1], real[i]];
  const key = (/** @type {any} */ o) => [worldsOf(o), majorsOf(o), regionalsOf(o)];
  const [ka, kb] = [key(a), key(b)];
  const cmp = ka[0] - kb[0] || ka[1] - kb[1] || ka[2] - kb[2];
  assert.ok(cmp >= 0, `${a.org} avant ${b.org}`);
}

// Carrière : Opens et Majors comptés dès qu'ils sont joués, Worlds à l'archivage.
const names = /** @type {Record<string, string>} */ ({ kc: "Karmine Corp", pwr: "PWR" });
const run = {
  season: 1,
  splits: [
    { opens: [{ ranking: ["kc", "pwr"] }, { ranking: ["pwr"] }, { ranking: [] }], major: { ranking: ["kc"], winnerName: "Karmine Corp" } },
    { opens: [{ ranking: ["kc"] }], major: null },
  ],
};
const live = championOrgs([], (id) => names[id] ?? id, label, run);
const kcLive = /** @type {any} */ (live.find((o) => o.org === "Karmine Corp"));
const kcReal = /** @type {any} */ (real.find((o) => o.org === "Karmine Corp"));
assert.equal(kcLive.regionals, 2, "2 Opens de carrière");
assert.equal(kcLive.majors, 1, "1 Major de carrière");
assert.equal(kcLive.total, kcReal.total + 3);
assert.equal(kcLive.last, "2027", "dernier titre : saison de carrière");
assert.equal(/** @type {any} */ (live.find((o) => o.org === "PWR")).regionals, 1);
const archived = championOrgs([{ ...run, champion: "kc", championSquad: { name: "Karmine Corp" } }], (id) => names[id] ?? id, label);
const kcArch = /** @type {any} */ (archived.find((o) => o.org === "Karmine Corp"));
assert.equal(kcArch.career, 1, "Worlds de carrière");
assert.equal(worldsOf(kcArch), worldsOf(kcReal) + 1);

console.log("OK palmarès");

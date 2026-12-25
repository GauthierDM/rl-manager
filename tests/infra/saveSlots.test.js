// @ts-check
// Carrières rangées, copies automatiques, fichiers de sauvegarde, format plus récent. Lancer : node tests/infra/saveSlots.test.js
import assert from "node:assert/strict";
import { createSaveSlots, AUTO_SLOTS } from "../../src/infra/persistence/saveSlots.js";
import { toSaveFile, fromSaveFile, checkFormat, NewerSaveError, SAVE_FORMAT } from "../../src/infra/persistence/saveFile.js";
import { createCareerSync } from "../../src/infra/supabase/careerSync.js";

const memory = () => {
  /** @type {Map<string, any>} */
  const rows = new Map();
  return {
    rows,
    list: async () => [...rows.values()].map((r) => r.info),
    get: async (/** @type {string} */ s) => structuredClone(rows.get(s)?.payload ?? null),
    put: async (/** @type {any} */ info, /** @type {any} */ payload) => void rows.set(info.slot, structuredClone({ info, payload })),
    remove: async (/** @type {string} */ s) => void rows.delete(s),
  };
};
const failing = (/** @type {any} */ error) => {
  const fail = async () => { throw error; };
  return /** @type {any} */ ({ list: fail, get: fail, put: fail, remove: fail });
};
const career = (over = {}) => /** @type {any} */ ({ season: 4, userTeamId: "a", manager: "G", players: { p: { id: "p" } }, history: [{ season: 1, archived: true }, { season: 3 }], ...over });

// Rangement en ligne : historique complet au retour, trois copies automatiques au plus.
const remote = memory();
const slots = createSaveSlots({ remote, local: memory() });
const mine = career();
await slots.store(mine, "Team A");
assert.ok(mine.slotId);
const [info] = await slots.list();
assert.deepEqual([info.kind, info.team, info.season], ["career", "Team A", 4]);
assert.deepEqual((await slots.open(info.slot)).history, mine.history);
for (let s = 5; s < 11; s++) await slots.backup(career({ season: s, slotId: mine.slotId }), "Team A");
const autos = (await slots.list()).filter((x) => x.kind === "auto");
assert.equal(autos.length, AUTO_SLOTS);
assert.deepEqual(autos.map((x) => x.season).sort((a, b) => a - b), [8, 9, 10]);
await slots.remove(info.slot);
assert.equal((await slots.list()).length, AUTO_SLOTS);
await assert.rejects(() => slots.open("career:nope"));

// Table absente : ce navigateur prend le relais. Panne réseau : l'erreur remonte, rien n'est rangé ailleurs en silence.
const local = memory();
const fallback = createSaveSlots({ remote: failing({ code: "PGRST205" }), local });
await fallback.store(career(), "Team A");
assert.equal(fallback.where(), "browser");
assert.equal(local.rows.size, 1);
const offline = createSaveSlots({ remote: failing(new Error("offline")), local: memory() });
await assert.rejects(() => offline.store(career(), "Team A"), /offline/);

// Fichier.
const text = await toSaveFile(career());
const back = await fromSaveFile(text);
assert.deepEqual(back.history, career().history);
await assert.rejects(() => fromSaveFile("{"), /not a RL Manager save/);
await assert.rejects(() => fromSaveFile("{\"kind\":\"other\"}"), /not a RL Manager save/);
await assert.rejects(() => fromSaveFile(text.replace(`"saveFormat":${SAVE_FORMAT}`, `"saveFormat":${SAVE_FORMAT + 1}`)), NewerSaveError);
assert.throws(() => checkFormat({ saveFormat: SAVE_FORMAT + 1 }));
assert.equal(checkFormat(null), null);

// Sauvegarde en ligne écrite par une version plus récente : chargement refusé, donc jamais écrasée.
const sync = createCareerSync({
  remote: { read: async () => ({ userTeamId: "a", saveFormat: SAVE_FORMAT + 1 }), readMeta: async () => null, replace: async () => assert.fail("écrasée"), overwrite: async () => assert.fail("écrasée") },
  local: { get: async () => null, put: async () => {} }, getCareer: () => ({}),
});
await assert.rejects(() => sync.load(async () => "cloud"), NewerSaveError);
sync.request();
console.log("OK : carrières rangées.");

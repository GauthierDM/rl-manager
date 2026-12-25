// @ts-check
// Synchronisation de la carrière (infra/supabase/careerSync.js) et vieilles saisons compressées (historyPack.js).
// Lancer : node tests/infra/careerSync.test.js
import assert from "node:assert/strict";
import { createCareerSync } from "../../src/infra/supabase/careerSync.js";
import { packCareer, unpackCareer } from "../../src/infra/persistence/historyPack.js";

console.error = () => {}; // les échecs simulés ne remplissent pas la sortie
const never = async () => assert.fail("aucun choix à demander");

/** Faux Supabase : une ligne, pannes à la demande. */
function fakeRemote(/** @type {any} */ row = null) {
  const remote = {
    row, down: false, loseAnswer: false, writes: 0,
    async read() {
      if (remote.down) throw new Error("réseau");
      return structuredClone(remote.row);
    },
    async readMeta() {
      return remote.row ? remote.row.saveMeta ?? null : undefined;
    },
    async replace(/** @type {any} */ payload, /** @type {string | null} */ baseId) {
      if (remote.down) throw new Error("réseau");
      if (!remote.row || (remote.row.saveMeta?.id ?? null) !== baseId) return false;
      return remote.store(payload), true;
    },
    async overwrite(/** @type {any} */ payload) {
      if (remote.down) throw new Error("réseau");
      remote.store(payload);
    },
    store(/** @type {any} */ payload) {
      remote.row = structuredClone(payload);
      remote.writes++;
      if (remote.loseAnswer) {
        remote.loseAnswer = false;
        throw new Error("réponse perdue");
      }
    },
  };
  return remote;
}
function fakeLocal() {
  const local = { copy: /** @type {any} */ (null), get: async () => local.copy, put: async (/** @type {any} */ c) => void (local.copy = structuredClone(c)) };
  return local;
}
/** Un onglet : sa carrière en mémoire et sa synchronisation. */
function tab(/** @type {any} */ remote, /** @type {any} */ local = fakeLocal()) {
  const me = { career: /** @type {any} */ (null), status: "", sync: /** @type {any} */ (null) };
  me.sync = createCareerSync({ remote, local, getCareer: () => me.career, onStatus: (s) => (me.status = s), delays: [5] });
  return me;
}
const save = async (/** @type {any} */ t) => (t.sync.request(), t.sync.flush());

// 1. Chargement en panne : une erreur, jamais « aucune carrière », et rien ne peut partir en ligne.
{
  const remote = fakeRemote({ userTeamId: "a", season: 9 });
  remote.down = true;
  const t = tab(remote);
  await assert.rejects(t.sync.load(never));
  remote.down = false;
  await save(t);
  assert.equal(remote.writes, 0, "pas de sauvegarde avant un chargement réussi");
  assert.equal(remote.row.season, 9);
}
// 2. Ancienne sauvegarde (sans numéro) : lue telle quelle, puis remplacée normalement.
{
  const remote = fakeRemote({ userTeamId: "a", season: 3, history: [{ season: 1 }, { season: 2 }] });
  const t = tab(remote);
  const { career, fromLocal } = await t.sync.load(never);
  assert.deepEqual([career.season, career.history.length, fromLocal], [3, 2, false]);
  t.career = { ...career, season: 4 };
  t.sync.open();
  assert.ok(await save(t));
  assert.equal(remote.row.season, 4);
  assert.ok(remote.row.saveMeta.id);
}
// 3. Première sauvegarde (aucune ligne) et réseau coupé : nouvel essai tout seul.
{
  const remote = fakeRemote();
  const t = tab(remote);
  assert.equal((await t.sync.load(never)).career, null);
  t.sync.open();
  t.career = { userTeamId: "a", season: 1 };
  remote.down = true;
  t.sync.request();
  await new Promise((r) => setTimeout(r, 30));
  assert.ok(t.sync.busy(), "toujours pas enregistré");
  remote.down = false;
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(remote.row.season, 1, "parti sans clic");
  assert.equal(t.status, "saved");
}
// 4. Réponse perdue : l'envoi était arrivé, l'essai suivant n'est pas un conflit.
{
  const remote = fakeRemote({ userTeamId: "a", season: 1 });
  const t = tab(remote);
  t.career = (await t.sync.load(never)).career;
  t.sync.open();
  remote.loseAnswer = true;
  await save(t);
  assert.ok(await t.sync.flush());
  assert.equal(t.status, "saved");
}
// 5. Deux appareils : le second est bloqué, puis garde sa version s'il le demande.
{
  const remote = fakeRemote({ userTeamId: "a", season: 1 });
  const [one, two] = [tab(remote), tab(remote)];
  for (const t of [one, two]) {
    t.career = (await t.sync.load(never)).career;
    t.sync.open();
  }
  one.career.season = 2;
  assert.ok(await save(one));
  two.career.season = 7;
  await save(two);
  assert.equal(two.status, "blocked");
  assert.equal(remote.row.season, 2, "la partie de l'autre appareil n'est pas écrasée");
  two.sync.overwrite();
  assert.ok(await two.sync.flush());
  assert.equal(remote.row.season, 7);
}
// 6. Copie du navigateur jamais envoyée : reprise au chargement ; si la version en ligne a changé, l'utilisateur choisit.
{
  const remote = fakeRemote({ userTeamId: "a", season: 1 });
  const local = fakeLocal();
  const t = tab(remote, local);
  t.career = (await t.sync.load(never)).career;
  t.sync.open();
  remote.down = true;
  t.career.season = 2;
  t.sync.request();
  await new Promise((r) => setTimeout(r, 10));
  const copy = structuredClone(local.copy);
  const again = fakeRemote({ userTeamId: "a", season: 1 });
  const back = await tab(again, { ...local, get: async () => copy }).sync.load(never);
  assert.deepEqual([back.career.season, back.fromLocal], [2, true]);
  const moved = fakeRemote({ userTeamId: "a", season: 5, saveMeta: { id: "x", writer: "w", at: "" } });
  for (const [choice, season] of /** @type {const} */ ([["cloud", 5], ["local", 2]])) {
    assert.equal((await tab(moved, { ...local, get: async () => copy }).sync.load(async () => choice)).career.season, season);
  }
  remote.down = false;
  await t.sync.flush();
}
// 7. Vieilles saisons compressées : aller-retour exact, dernière saison en clair, plus petit.
{
  const old = Array.from({ length: 10 }, (_, i) => ({ season: i + 1, archived: true, players: Object.fromEntries(Array.from({ length: 200 }, (_, k) => [`p${k}`, { games: k, name: "é✓" }])) }));
  const career = { userTeamId: "a", season: 12, history: [...old, { season: 11, splits: [] }] };
  const packed = await packCareer(career);
  assert.equal(packed.history.length, 1);
  assert.ok(JSON.stringify(packed).length < JSON.stringify(career).length / 5);
  assert.deepEqual(await unpackCareer(JSON.parse(JSON.stringify(packed))), career);
  assert.equal(career.history.length, 11, "la carrière en mémoire garde tout");
}
console.log("OK : synchronisation de la carrière.");

// Hors connexion : la copie du navigateur se joue, puis part en ligne si personne d'autre n'a joué entre-temps.
{
  const meta = { id: "v1", writer: "w", at: "" };
  let online = false;
  /** @type {any} */
  let cloud = { userTeamId: "a", season: 1, saveMeta: meta };
  const make = (/** @type {any} */ copy, isOffline = () => true) => createCareerSync({
    remote: {
      read: async () => { if (!online) throw new Error("Failed to fetch"); return cloud; },
      readMeta: async () => cloud.saveMeta,
      replace: async (p, base) => { if (!online) throw new Error("Failed to fetch"); if (cloud.saveMeta.id !== base) return false; cloud = p; return true; },
      overwrite: async (p) => void (cloud = p),
    },
    local: { get: async () => copy, put: async () => {} }, getCareer: () => ({ userTeamId: "a", season: 2 }), isOffline, delays: [5],
  });
  const copy = { baseId: null, synced: true, payload: { userTeamId: "a", season: 1, saveMeta: meta } };
  const sync = make(copy);
  const loaded = await sync.load(async () => "cloud");
  assert.equal(loaded.career.season, 1);
  assert.equal(loaded.fromLocal, false);
  sync.open();
  online = true;
  sync.request();
  assert.equal(await sync.flush(), true);
  assert.equal(cloud.season, 2, "envoyée au retour du réseau");
  online = false;
  await assert.rejects(() => make(null).load(async () => "cloud"), /fetch/, "aucune copie : écran de panne");
  await assert.rejects(() => make(copy, () => false).load(async () => "cloud"), /fetch/, "erreur du serveur : pas de jeu sur une copie");
}
console.log("OK : jeu hors connexion.");

// @ts-check
// Run with: & "C:\Program Files\nodejs\node.exe" sim/testAcademyLineup.js
// Titulaires et banc de l'académie au circuit académique (demande de Gauthier, 01/12/2026) : automatique par défaut,
// choix manuel gardé dans la sauvegarde, complément automatique quand un titulaire choisi est appelé, promu ou parti.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { ovrOf, statsForOvr } from "../../src/domain/players/players.js";
import { ACADEMY } from "../../src/domain/rules/economy.js";
import { createNormalRegen } from "../../src/domain/players/regens.js";
import {
  foundAcademy, academyOf, setAcademyRole, resetAcademyRoles, academyRoles, userAcademyLineup, callUpFromAcademy,
  endAcademyCallUps, releaseFromAcademy, academyAfterStep, aiAcademies,
} from "../../src/domain/academy/academy.js";
import { academyLineup } from "../../src/domain/academy/academyCircuit.js";
import { SEASON_STEPS } from "../../src/domain/competition/season/seasonRunner.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
const userId = "karmine-corp";
state.career = /** @type {any} */ ({
  season: 1, userTeamId: userId, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
  worlds: {}, history: [], seenSeason: true, prospects: [], retired: {},
});
snapshotWorld(state.career);
state.career.budgets[userId] = ACADEMY.foundingCost + 1000;
assert.deepEqual(foundAcademy(), {});
const academy = /** @type {import("../../src/domain/academy/academyShared.js").Academy} */ (academyOf());

// 5 jeunes d'OVR connus (40, 38, 36, 34, 32) : en automatique, les 3 meilleurs jouent.
const kids = [40, 38, 36, 34, 32].map((ovr, i) => {
  const p = createNormalRegen(Math.random, `k-${i}`, "EU");
  p.age = 15;
  p.stats = statsForOvr(Math.random, ovr, p.age);
  p.contract = /** @type {any} */ ({ teamId: null, salary: 5, seasonsLeft: 0 });
  return p;
});
academy.players.push(...kids);
const byOvr = [...kids].sort((a, b) => ovrOf(b) - ovrOf(a)).map((p) => p.id);
const top3 = byOvr.slice(0, 3);
assert.deepEqual(userAcademyLineup().starterIds.sort(), [...top3].sort(), "auto : les 3 meilleurs");
assert.ok(userAcademyLineup().auto);

// 1. Choix manuel : les deux plus faibles titulaires, le meilleur sur le banc.
const [best, , , weak1, weak2] = byOvr;
assert.deepEqual(setAcademyRole(weak1, "starter"), {});
assert.deepEqual(setAcademyRole(weak2, "starter"), {});
assert.deepEqual(setAcademyRole(best, "bench"), {});
let lineup = userAcademyLineup();
assert.ok(!lineup.auto, "mode manuel");
assert.ok(lineup.starterIds.includes(weak1) && lineup.starterIds.includes(weak2), "titulaires choisis alignés");
assert.ok(!lineup.starterIds.includes(best), "le jeune mis sur le banc ne joue pas");
assert.equal(lineup.starterIds.length, 3, "3e place complétée automatiquement (meilleur des jeunes en auto)");
assert.equal(lineup.starterIds.find((id) => id !== weak1 && id !== weak2), byOvr[1]);

// 2. Pas plus de 3 titulaires choisis ; un rôle inconnu ou un jeune inconnu est refusé.
assert.deepEqual(setAcademyRole(byOvr[1], "starter"), {});
assert.match(String(setAcademyRole(byOvr[2], "starter").error), /3 starters/);
assert.ok(setAcademyRole(byOvr[2], "captain").error);
assert.ok(setAcademyRole("nobody", "bench").error);

// 3. Sauvegarde : les choix vivent dans career.academy (JSON) et y survivent.
const saved = JSON.parse(JSON.stringify(state.career.academy.roles));
assert.deepEqual(saved, { [weak1]: "starter", [weak2]: "starter", [best]: "bench", [byOvr[1]]: "starter" });

// 4. Le circuit utilise ces choix : le jeune sur le banc n'a pas de place notée au carnet, les titulaires oui.
state.career.aiAcademies = { "gentle-mates": { founded: 1, region: "EU", players: [kids[0], kids[1]].map((k) => ({ ...k, id: `ai-${k.id}`, academyLog: [] })), coach: null, left: [] } };
academyAfterStep(SEASON_STEPS.find((s) => s.kind === "open") ?? SEASON_STEPS[0]);
const logOf = (/** @type {string} */ id) => /** @type {any} */ (academy.players.find((p) => p.id === id))?.academyLog?.flatMap((/** @type {any} */ y) => y.opens) ?? [];
assert.equal(logOf(best).length, 0, "banc : ne joue pas l'Open académique");
assert.equal(logOf(weak1).length, 1, "titulaire choisi : joue l'Open académique");

// 5. Titulaire appelé en équipe première : complément automatique, et son choix l'attend à son retour.
const user = /** @type {any} */ (state.teams.find((t) => t.id === userId));
const hurt = state.players[user.playerIds[0]];
hurt.injury = { eventsLeft: 2 };
assert.deepEqual(callUpFromAcademy(weak1), {});
lineup = userAcademyLineup();
assert.equal(lineup.starterIds.length, 3, "un titulaire appelé : la place est complétée");
assert.ok(!lineup.starterIds.includes(weak1));
assert.equal(academyRoles()[weak1], "starter", "choix gardé pendant l'appel");
delete hurt.injury;
endAcademyCallUps();
assert.ok(userAcademyLineup().starterIds.includes(weak1), "de retour : titulaire à nouveau");

// 6. Jeune parti : son choix disparaît ; plus aucun choix -> retour en automatique.
assert.deepEqual(releaseFromAcademy(weak2), {});
assert.equal(academyRoles()[weak2], undefined, "jeune libéré : choix oublié");
assert.deepEqual(resetAcademyRoles(), {});
assert.ok(userAcademyLineup().auto && academy.roles === undefined, "retour à Auto");
for (const id of [best, weak1]) setAcademyRole(id, "bench");
for (const id of [best, weak1]) setAcademyRole(id, "");
assert.equal(academy.roles, undefined, "tous les choix remis à Auto : mode automatique");

// 7. Peu de jeunes : ceux du banc complètent ; à moins de 3, l'académie ne joue pas (le coach ne remplace personne).
const few = { id: "x", name: "X", players: [kids[0], kids[1]], coach: null, roles: /** @type {Record<string, "bench">} */ ({ [kids[0].id]: "bench" }) };
assert.equal(academyLineup(few).kids.length, 2, "un banc ne laisse pas une place vide s'il manque des jeunes");
assert.ok(!academyLineup(few).entered, "2 jeunes : pas inscrite");
assert.equal(Object.keys(aiAcademies()).length, 1);
console.log("OK");

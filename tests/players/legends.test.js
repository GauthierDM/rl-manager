// @ts-check
// Légendes du club (docs/design.md, section 8) : 2e et 3e titre mondial, une carte par joueur. Lancer : node tests/players/legends.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { newLegends } from "../../src/domain/players/legends.js";
import { ovrOf } from "../../src/domain/players/players.js";
import { legendCardHTML } from "../../src/ui/players/legendModal.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
const team = /** @type {any} */ (state.teams.find((t) => t.coachId && t.playerIds.length >= 3));
state.career = /** @type {any} */ ({ season: 2, userTeamId: team.id, retired: {} });
const [a, b, c] = team.playerIds;
/** @type {Record<string, number>} */
const titles = { [a]: 1, [b]: 2, [c]: 3, [team.coachId]: 2 };
const read = { worldTitles: (/** @type {any} */ p) => titles[p.id] ?? 0, ovr: ovrOf };

const legends = newLegends(team, state.players, read).sort((x, y) => x.titles - y.titles);
assert.deepEqual(legends.map((l) => [l.id, l.titles]), [[b, 2], [c, 3]], "2e et 3e titre, pas le premier ni le coach");
titles[b] = 4;
assert.deepEqual(newLegends(team, state.players, read).map((l) => l.id), [c], "pas de carte au 4e titre");

const stars = (/** @type {string} */ html) => html.match(/--i:/g)?.length;
assert.equal(stars(legendCardHTML(legends[0])), 2);
assert.equal(stars(legendCardHTML(legends[1])), 3);
assert.ok(legendCardHTML(legends[1]).includes("Three times world champion"));
assert.ok(!legendCardHTML(legends[0]).includes("On the day of retirement"), "un titre fêté ne suffit pas à être légende du club");
const named = { ...legends[0], titles: 0, reasons: [{ key: /** @type {const} */ ("games"), value: 1730, points: 43 }] };
assert.ok(["A new club legend", "1730 games for the club", "On the day of retirement"].every((x) => legendCardHTML(named).includes(x)));
/** @type {any} */ (state.career).retired[b] = { name: "x" };
assert.ok(legendCardHTML(legends[0]).includes("Retires as a world champion"), "départ sur un titre");
console.log("OK : légendes du club.");

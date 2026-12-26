// @ts-check
// News du monde. Lancer : node tests/career/news.test.js
import assert from "node:assert/strict";
import { CLUB_TITLE, mix, worldNews } from "../../src/domain/career/news.js";
import { seasonNews, waitingPlayers } from "../../src/domain/career/inbox.js";
import { CLUB_EVENT_TEXT } from "../../src/ui/market/clubEventText.js";
import { FR } from "../../src/shared/i18n/locales/fr.js";

const people = /** @type {any} */ ({ a: { id: "a", name: "A", ovr: 80, teamId: "t" }, b: { id: "b", name: "B", ovr: 95, teamId: "u" }, c: { id: "c", name: "C", ovr: 70, teamId: "u" } });
const team = { id: "t", region: "EU", playerIds: ["a"] };
const world = (/** @type {any} */ career, /** @type {any} */ more = {}) => worldNews({ career, team, live: false, windowOpen: true, retirees: [], personOf: (id) => people[id], starOf: (id) => (id === "t" ? "a" : undefined), teamName: (id) => id.toUpperCase(), ovrOf: (p) => p?.ovr ?? 0, ...more });

// Début de carrière : rien à raconter, aucune erreur.
assert.deepEqual(world({ history: [] }), []);

const move = (/** @type {string} */ playerId, /** @type {string} */ toTeamId, kind = "player") => ({ kind, playerId, fromTeamId: "x", toTeamId, fee: 10 });
const market = { aiTransfers: [move("c", "u"), move("b", "v"), move("b", "w"), move("inconnu", "u")], rumours: [{ key: "r1", params: {}, playerId: "b" }, { key: "r2", params: {}, playerId: "a" }] };
const history = [{ season: 1, awards: [{ kind: "seasonMvp", playerId: "b", teamId: "u" }], clubEvents: [{ kind: "sponsor", teamId: "u" }, { kind: "bankruptcy", teamId: "v" }] }];
const off = world({ market, history }, { retirees: [{ id: "c", name: "C", ovr: 70 }] });
assert.deepEqual(off.slice(0, 5).map((n) => n.kind), ["rumour", "transfer", "award", "club", "retired"], "une de chaque avant la deuxième");
assert.ok(off[0].mine, "la rumeur sur son joueur passe devant");
assert.equal(off[1].playerId, "b", "le meilleur joueur d'abord");
assert.equal(off[1].teamId, "w", "deux transferts : le dernier club");
assert.equal(off.filter((n) => n.kind === "transfer").length, 2);
assert.equal(off[3].event.kind, "bankruptcy", "un sponsor passe après");

// En saison : le dernier tournoi joué ouvre les news, les récompenses de l'an passé s'effacent.
const run = { splits: [{ opens: [{ name: "Open 1", region: "EU", ranking: ["t", "u"] }, { name: "Open 1", region: "NA", ranking: ["v", "u"] }] }] };
const live = world({ market, history, currentRun: { run, seasonStats: { a: { games: 10, score: 70, goals: 3 }, b: { games: 10, score: 60, goals: 9 }, c: { games: 1, score: 9, goals: 1 } } } }, { live: true, windowOpen: false });
assert.equal(live[0].kind, "result");
assert.equal(live[0].playerId, "a", "le meilleur joueur du vainqueur en image");
assert.deepEqual(live.filter((n) => n.kind === "form").map((n) => n.playerId), ["a", "b"], "meilleure note puis meilleur buteur, sans le remplaçant d'une manche");
assert.ok(live.every((n) => ["result", "form", "transfer"].includes(n.kind)));
assert.deepEqual(mix([[], []]), []);

// Chaque événement de club a un titre, et chaque titre une traduction.
for (const kind of Object.keys(CLUB_EVENT_TEXT).filter((k) => !k.endsWith("User"))) assert.ok(CLUB_TITLE[kind], kind);
for (const text of [...Object.values(CLUB_TITLE), ...off, ...live].flatMap((x) => (typeof x === "string" ? [x] : [x.title, x.detail])).filter((x) => x && !/^r\d$/.test(x))) assert.ok(text in FR, text);

// Intersaison : une offre et un contrat terminé font écrire les joueurs ; réglés, ils n'attendent plus.
const players = /** @type {any} */ ({ a: { id: "a", name: "A", morale: 50 }, b: { id: "b", name: "B", morale: 50 }, c: { id: "c", name: "C", morale: 50 } });
const club = { id: "t", org: true, playerIds: ["a", "b", "c"] };
const career = /** @type {any} */ ({ season: 2, userTeamId: "t", budgets: { t: 0 }, market: { offers: [{ playerId: "a", toTeamId: "u", status: "pending" }], renewals: [{ playerId: "b", status: "pending" }] } });
seasonNews(career, { team: club, goalMet: true, players, worldsPlace: 2, clubName: () => "U" });
const from = (/** @type {string} */ id) => career.inbox.find((/** @type {any} */ m) => m.playerId === id);
assert.equal(from("a").topic, "wanted");
assert.equal(from("a").params.club, "U");
assert.equal(from("b").topic, "contract");
assert.ok(!from("c").topic && from("c").key.startsWith("So close"));
assert.equal(waitingPlayers(career, club).length, 2);
career.market.offers[0].status = "refused";
career.market.renewals[0].status = "renewed";
assert.equal(waitingPlayers(career, club).length, 0);
console.log("OK : news et messages d'intersaison.");

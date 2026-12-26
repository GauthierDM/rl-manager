// @ts-check
// Messages, presse et réseaux. Lancer : node tests/career/inbox.test.js
import assert from "node:assert/strict";
import { eventNews, seasonNews, pressEffect, unreadCount, markAllRead } from "../../src/domain/career/inbox.js";
import { answerPressFreely, replyToPostFreely } from "../../src/domain/career/freeReplies.js";

const players = /** @type {any} */ ({ a: { id: "a", name: "A", morale: 60, age: 15 }, b: { id: "b", name: "B", morale: 30 }, c: { id: "c", name: "C", morale: 50, injury: { eventsLeft: 1 } } });
const team = { id: "t", name: "Team", org: true, playerIds: ["a", "b", "c"] };
const career = /** @type {any} */ ({ season: 2, userTeamId: "t", budgets: { t: 0 }, freshAchievements: ["firstOpen"] });
const base = { kind: "open", title: "Open 3", next: { kind: "major", title: "Major 1" }, place: 1, played: true, winner: "Team", team, players, star: "A", life: { burnouts: [], promises: [{ playerId: "a", kept: false }] }, injuries: ["c"], debuts: ["a"] };
eventNews(career, base, () => 0.5);
const keys = career.inbox.map((/** @type {any} */ m) => m.from);
for (const from of ["board", "player", "award", "press"]) assert.ok(keys.includes(from), from);
assert.equal(career.feed.length, 1);
const unhappy = () => career.inbox.filter((/** @type {any} */ m) => m.key.includes("unhappy")).length;
assert.equal(unhappy(), 1);

// Une seule conférence en attente ; la réponse agit une fois, jusqu'au prochain événement.
eventNews(career, { ...base, place: null, played: false, injuries: [], debuts: [] }, () => 0.1);
assert.equal(career.inbox.filter((/** @type {any} */ m) => m.question).length, 1);
assert.equal(unhappy(), 1, "prévenu une seule fois");
const press = career.inbox.find((/** @type {any} */ m) => m.question);
markAllRead(career);
assert.equal(unreadCount(career), 1, "la question reste à lire");
assert.ok(answerPressFreely(career, press.id, "   ", { team, players }));
assert.equal(answerPressFreely(career, press.id, "Les autres devraient avoir peur de nous.", { team, players }), null);
assert.equal(players.a.morale, 61);
assert.equal(pressEffect(career).theirs, 0.5);
assert.ok(answerPressFreely(career, press.id, "On reste humbles.", { team, players }));
eventNews(career, { ...base, next: null, place: 5 }, () => 0.9);
assert.deepEqual(pressEffect(career), { mine: 0, theirs: 0 });
for (let i = 0; i < 30; i++) eventNews(career, base, () => 0.5);
assert.ok(career.inbox.length <= 40 && career.feed.length <= 24);
seasonNews(career, { team, goalMet: false });
assert.ok(career.inbox[0].key.includes("missed") || career.inbox.some((/** @type {any} */ m) => m.key.includes("missed")));
assert.equal(new Set(career.inbox.map((/** @type {any} */ m) => m.id)).size, career.inbox.length);

// Réseaux : une réponse par publication du dernier événement, effet borné.
const world = { team, players };
career.office.fans = 50;
for (const id of team.playerIds) players[id].morale = 50;
const [latest, older] = career.feed;
assert.ok(replyToPostFreely(career, older.id, "Merci à tous", world), "trop tard pour un ancien événement");
assert.ok(replyToPostFreely(career, latest.id, "", world));
assert.equal(replyToPostFreely(career, latest.id, "On va tous les écraser", world, () => 0.1), null);
assert.equal(career.office.fans, 52);
assert.equal(players.a.morale, 52);
assert.ok(replyToPostFreely(career, latest.id, "Merci à tous", world), "une seule réponse");
eventNews(career, { ...base, next: null, place: 12, winner: "" }, () => 0.5);
assert.equal(replyToPostFreely(career, career.feed[0].id, "On va tous les écraser", world, () => 0.4), null);
assert.equal(career.office.fans, 50, "provoquer après une défaite passe mal");
assert.ok(replyToPostFreely({ feed: [{ author: "@old", key: "x", params: {}, likes: 1, season: 1 }] }, /** @type {any} */ (undefined), "Merci à tous", world), "anciennes publications sans réponse");
console.log("OK : messages.");

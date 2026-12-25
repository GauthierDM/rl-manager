// @ts-check
// Messages, presse et réseaux. Lancer : node tests/career/inbox.test.js
import assert from "node:assert/strict";
import { eventNews, seasonNews, answerPress, pressEffect, replyToPost, unreadCount, markAllRead, PRESS_ANSWERS } from "../../src/domain/career/inbox.js";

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
assert.ok(answerPress(career, press.id, "nope", { team, players }));
assert.equal(answerPress(career, press.id, "provoke", { team, players }), null);
assert.equal(players.a.morale, 60 + PRESS_ANSWERS.provoke.morale);
assert.equal(pressEffect(career).theirs, PRESS_ANSWERS.provoke.theirs);
assert.ok(answerPress(career, press.id, "humble", { team, players }));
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
assert.ok(replyToPost(career, older.id, "kind", world), "trop tard pour un ancien événement");
assert.ok(replyToPost(career, latest.id, "nope", world));
assert.equal(replyToPost(career, latest.id, "clash", world, () => 0.1), null);
assert.equal(career.office.fans, 52);
assert.equal(players.a.morale, 52);
assert.ok(replyToPost(career, latest.id, "kind", world), "une seule réponse");
eventNews(career, { ...base, next: null, place: 12, winner: "" }, () => 0.5);
assert.equal(replyToPost(career, career.feed[0].id, "clash", world, () => 0.4), null);
assert.equal(career.office.fans, 50, "provoquer après une défaite passe mal");
assert.ok(replyToPost({ feed: [{ author: "@old", key: "x", params: {}, likes: 1, season: 1 }] }, /** @type {any} */ (undefined), "kind", world), "anciennes publications sans réponse");
console.log("OK : messages.");

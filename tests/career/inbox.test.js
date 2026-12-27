// @ts-check
// Messages, presse et réseaux. Lancer : node tests/career/inbox.test.js
import assert from "node:assert/strict";
import { eventNews, seasonNews, pressEffect, unreadCount, markAllRead } from "../../src/domain/career/inbox.js";
import { MAIL_IDEAS, answerPressFreely, replyToMailFreely, replyToPostFreely } from "../../src/domain/career/freeReplies.js";

const players = /** @type {any} */ ({ a: { id: "a", name: "A", morale: 60, age: 15 }, b: { id: "b", name: "B", morale: 30 }, c: { id: "c", name: "C", morale: 50, injury: { eventsLeft: 1 } } });
const team = { id: "t", name: "Team", org: true, playerIds: ["a", "b", "c"] };
const career = /** @type {any} */ ({ season: 2, userTeamId: "t", budgets: { t: 0 }, freshAchievements: ["firstOpen"] });
const base = { kind: "open", title: "Open 3", next: { kind: "major", title: "Major 1" }, place: 1, played: true, winner: "Team", team, players, star: "A", life: { burnouts: [], promises: [{ playerId: "a", kept: false }] }, injuries: ["c"], debuts: ["a"] };
eventNews(career, base, () => 0.5);
const keys = career.inbox.map((/** @type {any} */ m) => m.from);
for (const from of ["board", "player", "award", "press"]) assert.ok(keys.includes(from), from);
assert.equal(career.feed.length, 1);
const unhappy = () => career.inbox.filter((/** @type {any} */ m) => m.topic === "unhappy").length;
assert.equal(unhappy(), 1);

// La question d'avant s'efface avec l'événement suivant, une nouvelle la remplace ; la réponse agit une fois, jusqu'au prochain événement.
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
assert.ok(career.inbox.some((/** @type {any} */ m) => m.answer), "une conférence à laquelle on a répondu reste lisible");
eventNews(career, base, () => 0.5);
assert.equal(career.inbox.filter((/** @type {any} */ m) => m.question && !m.answer).length, 1);
eventNews(career, { ...base, title: "Major 1", next: null, place: 5 }, () => 0.9);
assert.equal(career.inbox.filter((/** @type {any} */ m) => m.question && !m.answer).length, 0, "le Major est joué : plus de question sur le Major");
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

// Un joueur ou le conseil écrit : une réponse, avant l'événement suivant, qui change son moral ou sa confiance.
{
  const people = { a: { id: "a", name: "A", age: 20, morale: 30 }, b: { id: "b", name: "B", age: 20, morale: 60 } };
  const club = /** @type {any} */ ({ team: { id: "t", name: "T", org: true, playerIds: ["a", "b"] }, players: people });
  const box = () => /** @type {any} */ ({ season: 1, office: { confidence: 50, fans: 50, staff: [] }, inbox: [
    { id: "p", from: "player", playerId: "a", topic: "unhappy", open: true, read: false }, { id: "c", from: "board", topic: "boardAngry", open: true, read: false }] });
  const good = box();
  assert.equal(replyToMailFreely(good, "p", "Repose-toi, je compte sur toi", club, () => 0), null);
  assert.ok(people.a.morale > 30 && people.b.morale === 60, "seul le joueur concerné va mieux");
  assert.ok(replyToMailFreely(good, "p", "Merci", club), "une seule réponse");
  const before = people.a.morale;
  const bad = box();
  assert.equal(replyToMailFreely(bad, "p", "Tu es un abruti", club, () => 0), null);
  assert.ok(people.a.morale < before - 10 && people.b.morale < 60, "une insulte se sait dans le vestiaire");
  assert.equal(replyToMailFreely(bad, "c", "C'est la faute des joueurs", club, () => 0), null);
  assert.ok(bad.office.confidence < 50);
  const sorry = box();
  replyToMailFreely(sorry, "c", "Désolé, j'assume, on va travailler", club, () => 0);
  assert.ok(sorry.office.confidence > 50);
  eventNews(sorry, { ...base, debuts: [] }, () => 0.5);
  assert.ok(replyToMailFreely(sorry, "p", "Merci", club), "trop tard après l'événement suivant");
  // Chaque idée proposée est comprise.
  const { FR } = await import("../../src/shared/i18n/locales/fr.js");
  const { readReply } = await import("../../src/domain/career/replyReader.js");
  for (const idea of Object.values(MAIL_IDEAS).flat()) for (const text of [idea, /** @type {any} */ (FR)[idea]]) assert.ok(readReply(text).intents.length, text);
}

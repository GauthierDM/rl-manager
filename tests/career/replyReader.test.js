// @ts-check
// Réponses libres : ce que le jeu comprend d'une phrase, et ce qu'elle change. Lancer : node tests/career/replyReader.test.js
import assert from "node:assert/strict";
import { MAX_REPLY, cleanReply, readReply } from "../../src/domain/career/replyReader.js";
import { POST_IDEAS, PRESS_IDEAS, answerPressFreely, replyToPostFreely } from "../../src/domain/career/freeReplies.js";
import { FR } from "../../src/shared/i18n/locales/fr.js";

const cases = /** @type {[string, string | undefined][]} */ ([
  ["On va rester humbles et travailler", "humble"],
  ["On est les meilleurs, on va tout gagner !!", "confident"],
  ["On n'est pas les meilleurs, on prend match après match", "humble"],
  ["Ils devraient avoir peur de nous", "provoke"],
  ["On n'a peur de personne", "confident"],
  ["ON VA LES ÉCRASER", "provoke"],
  ["Merci à tous les supporters, on est fiers de vous", "warm"],
  ["On n'est pas fiers de nous", "sorry"],
  ["Désolé, on a été nuls aujourd'hui", "sorry"],
  ["Mes joueurs ont été nuls", "blame"],
  ["Vous êtes nuls", "provoke"],
  ["mdr on était venus pour le buffet", "joke"],
  ["Merci mais ferme ta gueule", "insult"],
  ["We are not scared of anyone", "confident"],
  ["It's my fault, sorry", "sorry"],
  ["Frère on est trop chauds", "confident"],
  ["asdf qsdf", undefined],
  ["", undefined],
]);
for (const [text, intent] of cases) assert.equal(readReply(text).intents[0], intent, text);
// Chaque idée proposée est comprise, dans les deux langues.
for (const idea of [...PRESS_IDEAS, ...Object.values(POST_IDEAS).flat()]) {
  const [en, fr] = [readReply(idea).intents[0], readReply(FR[idea]).intents[0]];
  assert.ok(en, idea);
  assert.equal(fr, en, FR[idea]);
}
assert.equal(cleanReply("  a\n\nb  "), "a b");
assert.equal(cleanReply("x".repeat(999)).length, MAX_REPLY);

const club = () => ({ team: { id: "t", org: true, playerIds: ["a"] }, players: /** @type {any} */ ({ a: { id: "a", morale: 50 } }) });
const press = (/** @type {string} */ text, mood = "before") => {
  const career = /** @type {any} */ ({ inbox: [{ id: "m", question: "?", mood }] });
  assert.equal(answerPressFreely(career, "m", text, club()), null);
  return career.inbox[0].said.effect;
};
assert.ok(press("On va tous les écraser", "bad").fans < press("On va tous les écraser").fans, "provoquer après un échec passe mal");
assert.ok(press("Désolé, c'est ma faute", "bad").fans > press("Désolé, c'est ma faute", "win").fans);
assert.ok(press("Mes joueurs sont nuls").morale < -4);
assert.ok(press("bande de connards").board < 0);
assert.deepEqual(press("asdf"), { morale: 0, fans: 0, mine: 0, theirs: 0, board: 0 });
const loud = press("ON VA LES ÉCRASER !!! ON EST LES MEILLEURS !!!");
assert.ok(loud.mine <= 0.2 && loud.theirs <= 0.5);
// Sans org : ni supporters ni conseil.
const feed = () => /** @type {any} */ ({ feed: [{ id: "p", open: true, mood: "good", likes: 100 }] });
const garage = feed();
assert.equal(replyToPostFreely(garage, "p", "lol", { ...club(), team: { id: "t", org: false, playerIds: ["a"] } }, () => 0), null);
assert.equal(garage.feed[0].reply.effect.fans, 0);
const lost = feed();
replyToPostFreely(lost, "p", "asdf", club(), () => 0);
assert.deepEqual(lost.feed[0].reply.intents, []);
console.log(`OK : réponses libres (${cases.length} phrases).`);

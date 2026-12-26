// @ts-check
// Réponses écrites librement : à la presse et sur les réseaux (docs/design.md, section 20). La lecture du texte est dans replyReader.js ;
// ici, ce qu'elle change : moral, supporters, conseil et prochain événement.
import { pickByWeight } from "../../shared/random.js";
import { moraleOf } from "../players/morale.js";
import { isOrg } from "../players/players.js";
import { officeOf } from "../clubs/clubOffice.js";
import { cleanReply, readReply } from "./replyReader.js";

/** @typedef {import("./replyReader.js").Intent} Intent */
/** @typedef {{ morale: number, fans: number, mine: number, theirs: number, board: number, player?: number }} Effect player : moral du joueur à qui on répond ; mine, theirs : note des deux équipes au prochain événement ; board : confiance du conseil */
/** @typedef {{ text: string, intents: Intent[], effect: Effect, back?: string, likes?: number }} FreeReply back : ce que répondent les supporters */
/** @typedef {{ team: any, players: Record<string, any> }} Club */
/** @typedef {"good" | "bad" | "other"} Mood */

/** Conférence de presse : effet de chaque intention. */
const PRESS = /** @type {Record<Intent, Partial<Effect>>} */ ({
  humble: { morale: 2, theirs: -0.1 },
  confident: { morale: 4, fans: 1, mine: 0.2, theirs: 0.2 },
  provoke: { morale: 1, fans: 4, mine: 0.2, theirs: 0.5 },
  warm: { morale: 3, fans: 2 },
  joke: { morale: 2, fans: 2, mine: 0.1 },
  sorry: { morale: 1, fans: 1 },
  blame: { morale: -6, fans: -1, mine: -0.1 },
  insult: { morale: -2, fans: -5, theirs: 0.4, board: -4 },
});
/** Réseaux : chance que la réponse passe, effet si elle passe, effet si elle tombe à plat. */
const SOCIAL = /** @type {Record<Intent, { good: number, win: Partial<Effect>, flop: Partial<Effect> }>} */ ({
  humble: { good: 0.9, win: { fans: 1 }, flop: {} },
  warm: { good: 0.95, win: { fans: 1, morale: 1 }, flop: {} },
  sorry: { good: 0.8, win: { fans: 1 }, flop: { fans: -1 } },
  joke: { good: 0.65, win: { fans: 2, morale: 1 }, flop: { fans: -1 } },
  confident: { good: 0.65, win: { fans: 2, morale: 1 }, flop: { fans: -1 } },
  provoke: { good: 0.5, win: { fans: 2, morale: 2 }, flop: { fans: -2, morale: -1 } },
  blame: { good: 0.3, win: { fans: 1, morale: -4 }, flop: { fans: -2, morale: -4 } },
  insult: { good: 0.1, win: { fans: 1 }, flop: { fans: -4, morale: -1, board: -2 } },
});
/** Idées de réponse proposées sous le champ, à reprendre ou à changer. */
export const PRESS_IDEAS = ["We stay humble and work.", "We can beat anyone.", "The others should be afraid of us."];
export const POST_IDEAS = /** @type {Record<Mood, string[]>} */ ({
  good: ["Thank you all, this one is for you.", "We only came for the free food.", "Screenshot this. We are not done."],
  bad: ["You deserve better. We are working on it.", "We are letting the others win, it is called manners.", "Go on, show us how it is done."],
  other: ["Well played to them, see you next time.", "We lent them our luck. We want it back.", "Enjoy the trophy while it lasts."],
});
/** Un joueur écrit : ce que chaque intention fait à son moral. */
const PLAYER = /** @type {Record<Intent, number>} */ ({ humble: 3, confident: 4, provoke: -4, warm: 6, joke: 2, sorry: 5, blame: -9, insult: -16 });
/** Le conseil écrit : ce que chaque intention fait à sa confiance. */
const BOARD = /** @type {Record<Intent, number>} */ ({ humble: 2, confident: 1, provoke: -3, warm: 1, joke: -1, sorry: 1, blame: -2, insult: -8 });
/** Selon le sujet, une intention compte plus ou moins : on ne plaisante pas avec un joueur blessé. */
const TOPIC = /** @type {Partial<Record<import("./inbox.js").Topic, Partial<Record<Intent, number>>>>} */ ({
  unhappy: { joke: -3, warm: 8, sorry: 7, humble: 2 },
  tired: { humble: -3, confident: -2, joke: -1, warm: 7 },
  injured: { joke: -2, sorry: 3, humble: 1 },
  betrayed: { sorry: 10, joke: -6, warm: 2, confident: -2, humble: 1 },
  debut: { confident: 6, joke: 4 },
  boardAngry: { sorry: 3, confident: -1, joke: -3, blame: -3 },
  boardHappy: { confident: 2, warm: 2 },
});
export const MAIL_IDEAS = /** @type {Record<import("./inbox.js").Topic, string[]>} */ ({
  unhappy: ["I count on you, you are important to this team.", "Sorry, I should have talked to you sooner.", "Work hard and your chance will come."],
  tired: ["Take care of yourself, we are with you.", "Sorry, we asked too much of you.", "Everyone is tired. Keep working."],
  injured: ["Take your time, we are all with you.", "Sorry, we should have been more careful.", "Come back soon, we need you."],
  betrayed: ["I am sorry, I did not keep my word.", "I did what was best for the team.", "Get over it."],
  thanks: ["Thank you, I am proud of you.", "A promise is a promise. Back to work.", "Now win me a title."],
  debut: ["I am proud of you, this is only the start.", "You are going to be the best.", "Stay humble and keep working."],
  contract: ["Thank you for this season, I want to keep you with us.", "You are important to this team, we will talk.", "Work first, we will see later."],
  wanted: ["I count on you, you are important to this team.", "We are going to win a title together.", "You can leave if you want."],
  boardHappy: ["Thank you for your trust.", "We are going to win even more.", "The players did all the work."],
  boardAngry: ["Sorry, I take responsibility.", "We are working hard, it will come.", "The players are to blame."],
});
/** Ce que le joueur ou le conseil répond. */
const MAIL_BACK = {
  player: { good: ["Thanks boss. I needed to hear that.", "Okay. You can count on me."], bad: ["Good to know. I will remember that.", "Seriously? Okay then."], lost: ["Sorry, I did not get that."] },
  board: { good: ["Noted. We appreciate your attitude.", "Good. Keep us informed."], bad: ["We do not like that tone.", "This will come up at the next meeting."], lost: ["Could you be clearer?"] },
};
const BACK = {
  win: ["Okay, that was a good one.", "This account is the best signing of the season.", "And that is why I support this team."],
  flop: ["Someone take the phone away from them.", "Delete this.", "Less posting, more training."],
  lost: ["I read it three times and I still don't get it.", "Is that a code?"],
};
/** Se vanter ou provoquer après un échec, s'excuser après un titre : à côté de la plaque. */
const BOAST = new Set(["confident", "provoke"]);
/** Part de la première et de la deuxième intention quand il y en a deux. */
const SHARE = [0.7, 0.5];
const LIMIT = { mine: 0.2, theirs: 0.5 };

const none = () => /** @type {Effect} */ ({ morale: 0, fans: 0, mine: 0, theirs: 0, board: 0 });
const bound = (/** @type {number} */ v) => Math.max(0, Math.min(100, v));

function apply(/** @type {any} */ career, /** @type {Club} */ { team, players }, /** @type {Effect} */ effect) {
  for (const id of team.playerIds) if (players[id]) players[id].morale = bound(moraleOf(players[id]) + effect.morale);
  if (!isOrg(team)) {
    effect.fans = effect.board = 0; // ni supporters suivis, ni conseil
    return;
  }
  const office = officeOf(career);
  office.fans = bound(office.fans + effect.fans);
  office.confidence = bound(office.confidence + effect.board);
}

/**
 * Répond à une conférence avec ses mots. L'effet sur les matchs dure jusqu'à la fin du prochain événement.
 * @param {any} career @param {string} id @param {string} written @param {Club} club
 * @returns {{ error: string } | null}
 */
export function answerPressFreely(career, id, written, club) {
  const message = (career.inbox ?? []).find((/** @type {any} */ m) => m.id === id);
  const text = cleanReply(written);
  if (!message?.question || message.answer) return { error: "This press conference is over." };
  if (!text) return { error: "Write something first." };
  const { intents, strength } = readReply(text);
  const effect = none();
  intents.forEach((k, i) => {
    const share = intents.length > 1 ? SHARE[i] : 1;
    for (const [key, v] of Object.entries(PRESS[k])) effect[/** @type {keyof Effect} */ (key)] += v * share * (strength > 1 && key !== "morale" ? 1.25 : 1);
  });
  if (message.mood === "bad" && intents.some((k) => BOAST.has(k))) effect.fans -= 4;
  if (message.mood === "bad" && intents[0] === "sorry") effect.fans += 2;
  if (message.mood === "win" && intents[0] === "sorry") effect.fans -= 1;
  for (const k of /** @type {const} */ (["morale", "fans", "board"])) effect[k] = Math.round(effect[k]);
  for (const k of /** @type {const} */ (["mine", "theirs"])) effect[k] = Math.round(100 * Math.max(-LIMIT[k], Math.min(LIMIT[k], effect[k]))) / 100;
  apply(career, club, effect);
  Object.assign(message, { answer: "free", read: true, said: /** @type {FreeReply} */ ({ text, intents, effect }) });
  career.press = { mine: effect.mine, theirs: effect.theirs };
  return null;
}

/**
 * Répond avec ses mots à un joueur ou au conseil, une fois, avant l'événement suivant. Accuser ses joueurs devant le conseil finit par se savoir.
 * @param {any} career @param {string} id @param {string} written @param {Club} club
 * @param {() => number} [rng]
 * @returns {{ error: string } | null}
 */
export function replyToMailFreely(career, id, written, club, rng = Math.random) {
  const message = (career.inbox ?? []).find((/** @type {any} */ m) => m.id === id);
  const text = cleanReply(written);
  if (!message?.open || !message.topic || message.said) return { error: "This conversation is over." };
  if (!text) return { error: "Write something first." };
  const { intents, strength } = readReply(text);
  const effect = none();
  const board = message.from === "board";
  const base = board ? BOARD : PLAYER;
  const topic = /** @type {import("./inbox.js").Topic} */ (message.topic);
  let change = 0;
  intents.forEach((k, i) => (change += (TOPIC[topic]?.[k] ?? base[k]) * (intents.length > 1 ? SHARE[i] : 1)));
  if (strength > 1 && change < 0) change *= 1.25;
  if (board) {
    effect.board = Math.round(change);
    if (intents.includes("blame")) effect.morale = -3;
  } else {
    effect.player = Math.round(change);
    if (intents[0] === "insult") effect.morale = -3;
    const p = club.players[message.playerId];
    if (p) p.morale = bound(moraleOf(p) + effect.player);
  }
  apply(career, club, effect);
  const back = MAIL_BACK[board ? "board" : "player"][!intents.length ? "lost" : change >= 0 ? "good" : "bad"];
  Object.assign(message, { read: true, said: /** @type {FreeReply} */ ({ text, intents, effect, back: pickByWeight(rng, back, () => 1) }) });
  return null;
}

/**
 * Répond avec ses mots à une publication du dernier événement, une fois.
 * @param {any} career @param {string} id @param {string} written @param {Club} club
 * @param {() => number} [rng]
 * @returns {{ error: string } | null}
 */
export function replyToPostFreely(career, id, written, club, rng = Math.random) {
  const p = (career.feed ?? []).find((/** @type {any} */ x) => x.id === id);
  const text = cleanReply(written);
  if (!p?.open || p.reply || !p.mood) return { error: "This conversation is over." };
  if (!text) return { error: "Write something first." };
  const { intents, strength } = readReply(text);
  const rule = intents.length ? SOCIAL[intents[0]] : null;
  const effect = none();
  let back = pickByWeight(rng, BACK.lost, () => 1);
  let likes = Math.round(p.likes * 0.05);
  if (rule) {
    const boast = BOAST.has(intents[0]) && p.mood === "bad" ? 0.3 : 0;
    const good = rng() < rule.good - boast - (strength > 1 && intents[0] !== "warm" ? 0.1 : 0);
    Object.assign(effect, good ? rule.win : rule.flop);
    back = pickByWeight(rng, BACK[good ? "win" : "flop"], () => 1);
    likes = Math.round(p.likes * (good ? 1.5 + rng() * 3 : 0.1 + rng() * 0.4));
  }
  apply(career, club, effect);
  p.reply = /** @type {FreeReply} */ ({ text, intents, effect, back, likes });
  return null;
}

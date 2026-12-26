// @ts-check
// Réponses écrites librement : à la presse et sur les réseaux (docs/design.md, section 20). La lecture du texte est dans replyReader.js ;
// ici, ce qu'elle change : moral, supporters, conseil et prochain événement.
import { pickByWeight } from "../../shared/random.js";
import { moraleOf } from "../players/morale.js";
import { isOrg } from "../players/players.js";
import { officeOf } from "../clubs/clubOffice.js";
import { cleanReply, readReply } from "./replyReader.js";

/** @typedef {import("./replyReader.js").Intent} Intent */
/** @typedef {{ morale: number, fans: number, mine: number, theirs: number, board: number }} Effect mine, theirs : note des deux équipes au prochain événement ; board : confiance du conseil */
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

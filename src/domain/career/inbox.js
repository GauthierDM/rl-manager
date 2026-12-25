// @ts-check
// Boîte de réception, conférences de presse et réseaux sociaux inventés (docs/design.md, section 20).
// État : career.inbox (messages), career.feed (publications), career.press (effet de la dernière conférence).
// Les textes sont des clés anglaises, traduites à l'affichage.
import { pickByWeight } from "../../shared/random.js";
import { moraleOf } from "../players/morale.js";
import { officeOf } from "../clubs/clubOffice.js";
import { ACHIEVEMENTS } from "../rules/careerRules.js";
import { isOrg } from "../players/players.js";

/** @typedef {"board" | "player" | "press" | "sponsor" | "club" | "award"} Sender */
/** @typedef {{ id: string, from: Sender, season: number, step: string, key: string, params: Record<string, string | number>, read: boolean, playerId?: string, tab?: string, question?: string, answer?: string }} Message tab : onglet où agir ; question : conférence de presse */
/** @typedef {{ author: string, key: string, params: Record<string, string | number>, likes: number, season: number, id?: string, mood?: Mood, open?: boolean, reply?: { tone: Tone, key: string, back: string, effect: { fans: number, morale: number }, likes: number } }} Post open : réponse encore possible (dernier événement) ; back : ce que répondent les supporters */
/** @typedef {"good" | "bad" | "other"} Mood */
/** @typedef {"kind" | "joke" | "clash"} Tone */

const MAX_MESSAGES = 40;
const MAX_POSTS = 24;

/** Conférences : trois réponses possibles, effet sur le moral, les supporters et le prochain événement (note des deux équipes). */
export const PRESS_ANSWERS = /** @type {Record<string, { morale: number, fans: number, mine: number, theirs: number }>} */ ({
  humble: { morale: 2, fans: 0, mine: 0, theirs: -0.1 },
  confident: { morale: 4, fans: 1, mine: 0.2, theirs: 0.2 },
  provoke: { morale: 1, fans: 4, mine: 0.2, theirs: 0.5 },
});

/** @param {any} career @param {Omit<Message, "id" | "season" | "read">} message */
export function sendMessage(career, message) {
  const list = /** @type {Message[]} */ (career.inbox ??= []);
  career.inboxSeq = (career.inboxSeq ?? 0) + 1;
  list.unshift({ ...message, id: `m${career.inboxSeq}`, season: career.season, read: false });
  list.length = Math.min(list.length, MAX_MESSAGES);
}

export const unreadCount = (/** @type {any} */ career) => (career?.inbox ?? []).filter((/** @type {Message} */ m) => !m.read).length;
export const markAllRead = (/** @type {any} */ career) => (career.inbox ?? []).forEach((/** @type {Message} */ m) => (m.read = m.read || !m.question || Boolean(m.answer)));

/** Répond à une conférence. L'effet sur les matchs dure jusqu'à la fin du prochain événement. */
export function answerPress(/** @type {any} */ career, /** @type {string} */ id, /** @type {string} */ answer, /** @type {{ team: any, players: Record<string, any> }} */ { team, players }) {
  const message = /** @type {Message | undefined} */ ((career.inbox ?? []).find((/** @type {Message} */ m) => m.id === id));
  const effect = PRESS_ANSWERS[answer];
  if (!message?.question || message.answer || !effect) return { error: "This press conference is over." };
  message.answer = answer;
  message.read = true;
  for (const pid of team.playerIds) if (players[pid]) players[pid].morale = Math.max(0, Math.min(100, moraleOf(players[pid]) + effect.morale));
  if (isOrg(team)) officeOf(career).fans = Math.max(0, Math.min(100, officeOf(career).fans + effect.fans));
  career.press = { mine: effect.mine, theirs: effect.theirs };
  return null;
}

/** Points de note de la dernière conférence, pour l'équipe de l'utilisateur et son adversaire. */
export const pressEffect = (/** @type {any} */ career) => career?.press ?? { mine: 0, theirs: 0 };

/** Succès gagnés depuis la dernière fois (challenges.js) : un message chacun. */
function awardNews(/** @type {any} */ career, /** @type {string} */ step) {
  for (const key of career.freshAchievements ?? []) sendMessage(career, { from: "award", step, key: "Achievement unlocked: {award}.", params: { award: ACHIEVEMENTS[key]?.label ?? key }, tab: "records" });
  delete career.freshAchievements;
}

const AUTHORS = ["@boost_addict", "@rl_daily", "@ceilingshot", "@KickoffKing", "@demo_enjoyer", "@flipreset_fan", "@third_man", "@freestyle_mum", "@bo7_please", "@whiffstats"];
const POSTS = {
  win: ["{team} WIN {event}!! I am not crying, you are crying.", "Told you {team} would take {event}. Nobody listens to me.", "{player} is playing a different game right now."],
  deep: ["Top 4 at {event} for {team}. This roster is cooking.", "Quietly, {team} are becoming scary."],
  out: ["{team} out of {event} already? Long week ahead.", "Not saying {team} need changes. But {team} need changes."],
  absent: ["No {team} at {event}. The timeline feels empty.", "Watching {event} without {team}, wondering what went wrong."],
  other: ["{winner} win {event}. Who stops them?", "{winner} at {event}: that final was something else."],
};

/** Publications inventées après un événement. */
function post(/** @type {any} */ career, /** @type {keyof typeof POSTS} */ kind, /** @type {Record<string, string>} */ params, /** @type {() => number} */ rng) {
  const keys = POSTS[kind];
  const feed = /** @type {Post[]} */ (career.feed ??= []);
  career.feedSeq = (career.feedSeq ?? 0) + 1;
  feed.unshift({ id: `p${career.feedSeq}`, mood: kind === "win" || kind === "deep" ? "good" : kind === "other" ? "other" : "bad", open: true, author: AUTHORS[Math.floor(rng() * AUTHORS.length)], key: keys[Math.floor(rng() * keys.length)], params, likes: Math.round(20 * 10 ** (rng() * 2.5)), season: career.season });
  feed.length = Math.min(feed.length, MAX_POSTS);
}

/** Réponses possibles à une publication, selon son humeur. */
export const REPLIES = /** @type {Record<Mood, Record<Tone, string>>} */ ({
  good: { kind: "Thank you all, this one is for you.", joke: "We only came for the free food.", clash: "Screenshot this. We are not done." },
  bad: { kind: "You deserve better. We are working on it.", joke: "We are letting the others win, it is called manners.", clash: "Go on, show us how it is done." },
  other: { kind: "Well played to them, see you next time.", joke: "We lent them our luck. We want it back.", clash: "Enjoy the trophy while it lasts." },
});
/** Effet d'une réponse quand elle passe, quand elle tombe à plat, et chance qu'elle passe. */
const REPLY_EFFECT = /** @type {Record<Tone, { good: number, win: { fans: number, morale: number }, flop: { fans: number, morale: number } }>} */ ({
  kind: { good: 1, win: { fans: 1, morale: 0 }, flop: { fans: 0, morale: 0 } },
  joke: { good: 0.65, win: { fans: 2, morale: 1 }, flop: { fans: -1, morale: 0 } },
  clash: { good: 0.5, win: { fans: 2, morale: 2 }, flop: { fans: -2, morale: -1 } },
});
const BACK = {
  win: ["Okay, that was a good one.", "This account is the best signing of the season.", "And that is why I support this team."],
  flop: ["Someone take the phone away from them.", "Delete this.", "Less posting, more training."],
};

/**
 * Répond à une publication du dernier événement, une fois. Provoquer passe mal après une défaite.
 * @param {any} career @param {string} id @param {string} tone
 * @param {{ team: any, players: Record<string, any> }} world
 * @param {() => number} [rng]
 */
export function replyToPost(career, id, tone, { team, players }, rng = Math.random) {
  const p = /** @type {Post | undefined} */ ((career.feed ?? []).find((/** @type {Post} */ x) => x.id === id));
  const rule = REPLY_EFFECT[/** @type {Tone} */ (tone)];
  if (!p?.open || p.reply || !p.mood || !rule) return { error: "This conversation is over." };
  const good = rng() < rule.good - (tone === "clash" && p.mood === "bad" ? 0.3 : 0);
  const effect = { ...(good ? rule.win : rule.flop) };
  if (isOrg(team)) officeOf(career).fans = Math.max(0, Math.min(100, officeOf(career).fans + effect.fans));
  else effect.fans = 0;
  for (const pid of team.playerIds) if (players[pid]) players[pid].morale = Math.max(0, Math.min(100, moraleOf(players[pid]) + effect.morale));
  p.reply = { tone: /** @type {Tone} */ (tone), key: REPLIES[p.mood][/** @type {Tone} */ (tone)], back: pickByWeight(rng, BACK[good ? "win" : "flop"], () => 1), effect, likes: Math.round(p.likes * (good ? 1.5 + rng() * 3 : 0.1 + rng() * 0.4)) };
  return null;
}

const QUESTIONS = {
  before: ["{event} is next. What do you expect from your team?"],
  win: ["You have just won {event}. Are you the best team in the world?"],
  bad: ["{event} did not go well. What do you say to the fans?"],
};

/**
 * Messages, presse et réseaux après un événement de l'utilisateur.
 * @param {any} career
 * @param {{ kind: string, title: string, next: { kind: string, title: string } | null, place: number | null, played: boolean, winner: string, team: any,
 *   players: Record<string, any>, star: string, life: any, injuries: string[], debuts: string[] }} ctx title, next : noms d'événements à traduire
 * @param {() => number} [rng]
 */
export function eventNews(career, ctx, rng = Math.random) {
  const { kind, title, next, place, played, winner, team, players, star, life, injuries, debuts } = ctx;
  const step = title;
  const name = (/** @type {string} */ id) => players[id]?.name ?? id;
  delete career.press; // l'effet de la conférence s'arrête avec l'événement
  const won = place === 1;
  const params = { team: team.name, event: title, player: star, winner };
  awardNews(career, step);
  for (const p of /** @type {Post[]} */ (career.feed ?? [])) delete p.open; // on ne répond qu'au dernier événement
  if (kind === "lcq" && !played) return; // déjà qualifiée ou éliminée : rien à raconter
  post(career, won ? "win" : place && place <= 4 ? "deep" : played ? "out" : "absent", params, rng);
  if (!won && winner) post(career, "other", params, rng);

  if (won) sendMessage(career, { from: "board", step, key: "Congratulations: {team} win {event}. The whole club is proud of you.", params });
  else if (!played && (kind === "major" || kind === "worlds")) sendMessage(career, { from: "board", step, key: "We are watching {event} from home. The board expects better.", params });
  for (const id of injuries) sendMessage(career, { from: "player", step, key: players[id]?.injury?.illness ? "{player} is ill and will miss the next matches." : "{player} is injured and will miss the next matches.", params: { player: name(id) }, playerId: id, tab: "roster" });
  for (const id of life?.burnouts ?? []) sendMessage(career, { from: "player", step, key: "{player} is exhausted and needs a break. Lighten his training.", params: { player: name(id) }, playerId: id, tab: "roster" });
  for (const p of life?.promises ?? []) sendMessage(career, { from: "player", step, key: p.kept ? "{player} thanks you for keeping your word." : "{player} will not forget your broken promise.", params: { player: name(p.playerId) }, playerId: p.playerId, tab: "roster" });
  for (const id of debuts) sendMessage(career, { from: "player", step, key: "First official event for {player}, {age} years old. A page of his story begins with you.", params: { player: name(id), age: players[id]?.age ?? "" }, playerId: id });
  for (const id of team.playerIds) {
    const p = players[id];
    if (p && moraleOf(p) < 38 && !p.wantsOut && !p.lowMoraleTold) {
      p.lowMoraleTold = true;
      sendMessage(career, { from: "player", step, key: "{player} is unhappy. Talk to him before he asks to leave.", params: { player: p.name }, playerId: id, tab: "roster" });
    } else if (p && moraleOf(p) >= 50) delete p.lowMoraleTold;
  }
  // Conférence : avant un grand rendez-vous, après un titre, parfois après un échec. Une seule en attente.
  if ((career.inbox ?? []).some((/** @type {Message} */ m) => m.question && !m.answer)) return;
  const big = next && ["major", "worlds"].includes(next.kind);
  const about = won && kind !== "open" ? "win" : big ? "before" : !played || (place ?? 99) > 8 ? (rng() < 0.3 ? "bad" : null) : null;
  if (!about) return;
  const question = pickByWeight(rng, QUESTIONS[about], () => 1);
  sendMessage(career, { from: "press", step, key: question, question, params: { event: about === "before" ? next?.title ?? "" : title } });
}

/** Messages d'intersaison : conseil, sponsor, offres de poste. */
export function seasonNews(/** @type {any} */ career, /** @type {{ team: any, goalMet: boolean | undefined }} */ { team, goalMet }) {
  const step = "Off-season";
  awardNews(career, step);
  if (!isOrg(team)) return;
  sendMessage(career, { from: "board", step, params: {}, tab: "office", key: goalMet === false ? "The season goal was missed. We will be watching closely." : "The season goal is reached. The board thanks you." });
  if (!career.office?.sponsor && career.office?.sponsorOffers?.length) sendMessage(career, { from: "sponsor", step, params: {}, tab: "office", key: "Three sponsors want their name on your shirt. Choose one." });
  if (career.jobOffers?.length && !career.fired) sendMessage(career, { from: "club", step, params: {}, tab: "office", key: "Another club would like to talk to you about its manager position." });
}

// @ts-check
// Boîte de réception, conférences de presse et réseaux sociaux inventés (docs/design.md, section 20).
// État : career.inbox (messages), career.feed (publications), career.press (effet de la dernière conférence).
// Les textes sont des clés anglaises, traduites à l'affichage.
import { pickByWeight } from "../../shared/random.js";
import { moraleOf } from "../players/morale.js";
import { ACHIEVEMENTS } from "../rules/careerRules.js";
import { isOrg } from "../players/players.js";

/** @typedef {"unhappy" | "tired" | "injured" | "betrayed" | "thanks" | "debut" | "contract" | "wanted" | "boardHappy" | "boardAngry"} Topic sujet d'un message auquel on peut répondre (freeReplies.js) */
/** @typedef {"board" | "player" | "press" | "sponsor" | "club" | "award" | "academy"} Sender */
/** @typedef {{ id: string, from: Sender, season: number, step: string, key: string, params: Record<string, string | number>, read: boolean, playerId?: string, tab?: string, topic?: Topic, open?: boolean, dilemma?: import("./dilemmas.js").DilemmaKind, otherId?: string, clubId?: string, choice?: string, outcome?: any, question?: string, mood?: string, answer?: string, said?: import("./freeReplies.js").FreeReply }} Message tab : onglet où agir ; question : conférence de presse ; mood : before, win ou bad ; said : réponse écrite (freeReplies.js), sinon answer d'une ancienne sauvegarde */
/** @typedef {{ author: string, key: string, params: Record<string, string | number>, likes: number, season: number, id?: string, mood?: import("./freeReplies.js").Mood, open?: boolean, reply?: import("./freeReplies.js").FreeReply }} Post open : réponse encore possible (dernier événement) */

const MAX_MESSAGES = 40;
const MAX_POSTS = 24;

/** @param {any} career @param {Omit<Message, "id" | "season" | "read">} message */
export function sendMessage(career, message) {
  const list = /** @type {Message[]} */ (career.inbox ??= []);
  career.inboxSeq = (career.inboxSeq ?? 0) + 1;
  list.unshift({ ...message, id: `m${career.inboxSeq}`, season: career.season, read: false });
  list.length = Math.min(list.length, MAX_MESSAGES);
}

export const unreadCount = (/** @type {any} */ career) => (career?.inbox ?? []).filter((/** @type {Message} */ m) => !m.read).length;
/** Son contrat ou son offre est déjà réglé au mercato : plus la peine de lui répondre pour continuer. */
const settled = (/** @type {any} */ career, /** @type {Message} */ m) => {
  const list = m.topic === "contract" ? career.market?.renewals : m.topic === "wanted" ? career.market?.offers : null;
  return Boolean(list) && !list.some((/** @type {any} */ x) => x.playerId === m.playerId && x.status === "pending");
};
/** Messages de joueurs du club qui attendent une réponse : la saison ne reprend pas sans (Gauthier, 26/12/2026). */
export const waitingPlayers = (/** @type {any} */ career, /** @type {{ playerIds: string[] }} */ team) =>
  (career?.inbox ?? []).filter((/** @type {Message} */ m) => m.from === "player" && team.playerIds.includes(m.playerId ?? "") && (m.dilemma ? !m.outcome : m.open && m.topic && !m.said) && !settled(career, m));
export const markAllRead = (/** @type {any} */ career) => (career.inbox ?? []).forEach((/** @type {Message} */ m) => (m.read = m.read || !m.question || Boolean(m.answer)));

/** On ne répond qu'aux messages reçus depuis le dernier événement. */
const closeTalks = (/** @type {any} */ career) => (career.inbox ?? []).forEach((/** @type {Message} */ m) => delete m.open);

/** Une question de presse sans réponse disparaît dès que l'événement suivant est joué (Gauthier, 27/12/2026) : elle n'a plus de sens. */
const dropOldPress = (/** @type {any} */ career) => void (career.inbox = (career.inbox ?? []).filter((/** @type {Message} */ m) => !m.question || m.answer));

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
  closeTalks(career);
  dropOldPress(career);
  awardNews(career, step);
  for (const p of /** @type {Post[]} */ (career.feed ?? [])) delete p.open; // on ne répond qu'au dernier événement
  if ((kind === "lcq" || kind === "kickoff" || kind === "ewc" || kind === "challengers") && !played) return; // déjà qualifiée, éliminée ou pas invitée : rien à raconter
  post(career, won ? "win" : place && place <= 4 ? "deep" : played ? "out" : "absent", params, rng);
  if (!won && winner) post(career, "other", params, rng);

  if (won) sendMessage(career, { from: "board", step, key: "Congratulations: {team} win {event}. The whole club is proud of you.", params, topic: "boardHappy", open: true });
  else if (!played && (kind === "major" || kind === "worlds")) sendMessage(career, { from: "board", step, key: "We are watching {event} from home. The board expects better.", params, topic: "boardAngry", open: true });
  for (const id of injuries) sendMessage(career, { from: "player", step, key: players[id]?.injury?.illness ? "I am ill, I will miss the next matches. Sorry, boss." : "I am injured, I will miss the next matches. Sorry, boss.", params: { player: name(id) }, topic: "injured", open: true, playerId: id, tab: "roster" });
  for (const id of life?.burnouts ?? []) sendMessage(career, { from: "player", step, key: "I am exhausted. I need a break, or lighter training.", params: { player: name(id) }, topic: "tired", open: true, playerId: id, tab: "roster" });
  for (const p of life?.promises ?? []) sendMessage(career, { from: "player", step, key: p.kept ? "Thanks for keeping your word. It means a lot to me." : "You made me a promise and you did not keep it.", params: { player: name(p.playerId) }, topic: p.kept ? "thanks" : "betrayed", open: true, playerId: p.playerId, tab: "roster" });
  for (const id of debuts) sendMessage(career, { from: "player", step, key: "That was my first official event! Thank you for trusting me.", params: { player: name(id), age: players[id]?.age ?? "" }, topic: "debut", open: true, playerId: id });
  for (const id of team.playerIds) {
    const p = players[id];
    if (p && moraleOf(p) < 38 && !p.wantsOut && !p.lowMoraleTold) {
      p.lowMoraleTold = true;
      sendMessage(career, { from: "player", step, key: "I am not happy here at the moment. Do you still count on me?", params: { player: p.name }, topic: "unhappy", open: true, playerId: id, tab: "roster" });
    } else if (p && moraleOf(p) >= 50) delete p.lowMoraleTold;
  }
  // Conférence : avant un grand rendez-vous, après un titre, parfois après un échec.
  const big = next && ["major", "worlds"].includes(next.kind);
  const about = won && kind !== "open" ? "win" : big ? "before" : !played || (place ?? 99) > 8 ? (rng() < 0.3 ? "bad" : null) : null;
  if (!about) return;
  const question = pickByWeight(rng, QUESTIONS[about], () => 1);
  sendMessage(career, { from: "press", step, key: question, question, mood: about, params: { event: about === "before" ? next?.title ?? "" : title } });
}

/**
 * Joueurs à l'intersaison (Gauthier, 26/12/2026) : contrat terminé, offre d'un autre club, sinon le plus fort revient sur la saison.
 * @param {any} career @param {any} team @param {Record<string, any>} players @param {number} worldsPlace 0 : pas aux Worlds @param {(id: string) => string} clubName
 */
function playersOffseason(career, team, players, worldsPlace, clubName) {
  const step = "Off-season", market = career.market;
  const mine = team.playerIds.map((/** @type {string} */ id) => players[id]).filter((/** @type {any} */ p) => p && p.role !== "coach");
  const said = new Set();
  const say = (/** @type {any} */ p, /** @type {any} */ message) => {
    said.add(p.id);
    sendMessage(career, { from: "player", step, playerId: p.id, ...message, params: { player: p.name, ...message.params } });
  };
  for (const p of mine) {
    const offer = market?.offers?.find((/** @type {any} */ o) => o.playerId === p.id && o.status === "pending");
    if (offer) say(p, { key: "{club} wants to sign me. Do you still count on me?", params: { club: clubName(offer.toTeamId) }, topic: "wanted", open: true });
    else if (market?.renewals?.some((/** @type {any} */ r) => r.playerId === p.id && r.status === "pending")) say(p, { key: "My contract is over. I would like to stay, can we talk about it?", topic: "contract", open: true });
  }
  const star = mine.filter((/** @type {any} */ p) => !said.has(p.id)).sort((/** @type {any} */ a, /** @type {any} */ b) => moraleOf(b) - moraleOf(a))[0];
  if (star) say(star, { key: worldsPlace === 1 ? "World champions! I still can't believe it. Shall we do it again?" : worldsPlace && worldsPlace <= 4 ? "So close to the title. Next year, it is ours." : "This season hurts. Next year, I want us to do much better." });
}

/** Messages d'intersaison : joueurs, conseil, sponsor, offres de poste. worldsPlace : 0 sans Worlds ; clubName : nom d'un club acheteur. */
export function seasonNews(/** @type {any} */ career, /** @type {{ team: any, goalMet: boolean | undefined, players?: Record<string, any>, worldsPlace?: number, clubName?: (id: string) => string }} */ { team, goalMet, players = {}, worldsPlace = 0, clubName = (id) => id }) {
  const step = "Off-season";
  closeTalks(career);
  dropOldPress(career);
  awardNews(career, step);
  playersOffseason(career, team, players, worldsPlace, clubName);
  if (!isOrg(team)) return;
  sendMessage(career, { from: "board", step, params: {}, tab: "office", key: goalMet === false ? "The season goal was missed. We will be watching closely." : "The season goal is reached. The board thanks you.", topic: goalMet === false ? "boardAngry" : "boardHappy", open: true });
  if (!career.office?.sponsor && career.office?.sponsorOffers?.length) sendMessage(career, { from: "sponsor", step, params: {}, tab: "office", key: "Three sponsors want their name on your shirt. Choose one." });
  if (career.jobOffers?.length && !career.fired) sendMessage(career, { from: "club", step, params: {}, tab: "office", key: "Another club would like to talk to you about its manager position." });
}

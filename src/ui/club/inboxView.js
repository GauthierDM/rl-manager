// Onglet Messages : boîte de réception, conférences de presse et réseaux inventés (domain/career/inbox.js).
import { $ } from "../../shared/dom.js";
import { teamById } from "../../app/state.js";
import { findPerson } from "../../domain/history/people.js";
import { playerNameHTML } from "../components/flag.js";
import { faceHTML } from "../components/face.js";
import { logoHTML } from "../components/logo.js";
import { isPhone, isTabbed } from "../components/fit.js";
import { esc, formatMoney } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { state } from "../../app/state.js";
import { MAIL_IDEAS, POST_IDEAS, PRESS_IDEAS } from "../../domain/career/freeReplies.js";
import { dilemmaChoices } from "../../domain/career/dilemmas.js";
import { waitingPlayers } from "../../domain/career/inbox.js";
import { liveRun } from "../../app/liveSeason.js";
import { listenReplies, replyFormHTML, replySaidHTML } from "./freeReply.js";
import { seasonYear } from "../../domain/history/honours.js";

const FROM_LABEL = { board: "Board", player: "Dressing room", press: "Press", sponsor: "Sponsor", club: "Another club", award: "Achievement", academy: "Academy" };
/** Réponses à choix des anciennes sauvegardes. */
const ANSWER_LABEL = {
  humble: "We stay humble and work.",
  confident: "We can beat anyone.",
  provoke: "The others should be afraid of us.",
};
/** Noms d'événements dans les paramètres : traduits à l'affichage. */
const local = (params) => ({ ...params, ...(params.event ? { event: params.event === "World Championship" ? t("the Worlds") : tr(params.event) } : {}), ...(params.award ? { award: t(params.award) } : {}) });

const signed = (/** @type {number} */ n) => `${n > 0 ? "+" : "−"}${Math.abs(n)}`;
/** Choix entre deux tournois : les réponses possibles, puis l'issue et ses effets. */
function dilemmaHTML(m) {
  const o = m.outcome;
  if (!o) {
    const team = teamById(state.career.userTeamId);
    return `<div class="dilemma">${dilemmaChoices(m, team, state.players).map((c) => `<button type="button" data-dilemma="${c.key}" data-id="${esc(m.id)}"><b>${esc(t(c.label, { ...c.params, ...(c.params.cost ? { cost: formatMoney(c.params.cost) } : {}) }))}</b><small>${t(c.help)}</small></button>`).join("")}</div>`;
  }
  const effects = [
    ...o.morale.map((x) => [t("{name}: morale {n}", { name: esc(findPerson(x.id)?.person?.name ?? ""), n: signed(x.n) }), x.n > 0]),
    ...(o.out ? [[t("Out for {n} event(s)", { n: o.out }), false]] : []), ...(o.fatigue ? [[t("fatigue {n}", { n: signed(o.fatigue) }), false]] : []),
    ...(o.fans ? [[t("fans {n}", { n: signed(o.fans) }), true]] : []), ...(o.cost ? [[`−${formatMoney(o.cost)}`, false]] : []),
  ];
  return `<div class="stage-said"><p class="stage-back">${esc(t(o.text, o.params))}</p>${effects.length ? `<ul class="free-effects">${effects.map(([text, good]) => `<li class="${good ? "is-up" : "is-down"}">${text}</li>`).join("")}</ul>` : ""}</div>`;
}

/** Message d'un joueur ou du conseil encore ouvert à une réponse. */
const canReply = (m) => Boolean(m.open && m.topic && !m.said);

function messageHTML(m) {
  const text = esc(t(m.key, local(m.params)));
  const press = m.question && !m.answer
    ? replyFormHTML("press", m.id, PRESS_IDEAS)
    : m.dilemma ? dilemmaHTML(m)
    : canReply(m) ? replyFormHTML("mail", m.id, MAIL_IDEAS[m.topic])
    : m.said ? `${replySaidHTML(m.said)}${m.said.back ? `<p class="post-reply">${esc(t(m.said.back))}</p>` : ""}`
    : m.answer ? `<p class="press-said">« ${t(ANSWER_LABEL[m.answer])} »</p>` : "";
  const go = m.tab ? `<button type="button" class="btn btn--quiet" data-goto-tab="${m.tab}">${t("Go there")}</button>` : "";
  return `<li class="mail${m.read ? "" : " is-new"}"><p class="flow-kicker">${t(FROM_LABEL[m.from])} · ${esc(tr(m.step))} ${seasonYear(m.season)}</p><p>${text}</p>${press}${go}</li>`;
}

function postHTML(p) {
  const r = p.reply;
  // Une réponse à choix d'une ancienne sauvegarde n'a ni texte ni lecture.
  const said = r?.text ? `<div class="post-reply">${replySaidHTML(r)}<p><b>${esc(p.author)}</b> ${esc(t(r.back))}</p></div>` : "";
  const replies = p.open && p.mood && !r ? replyFormHTML("post", p.id, POST_IDEAS[p.mood]) : "";
  return `<li class="post"><b>${esc(p.author)}</b><p>${esc(t(p.key, local(p.params)))}</p><small>♥ ${p.likes}</small>${replies}${said}</li>`;
}

/** Textes d'un message ou d'une publication, montrés aussi sur l'accueil. */
export const mailText = (m) => esc(t(m.key, local(m.params)));
export const postText = mailText;
export const senderName = (m) => t(FROM_LABEL[m.from]);

// ---------- Ordinateur : la conférence de presse au centre, le reste à droite ----------
/** Message ou publication ouvert, et nombre de messages reçus à ce moment : une nouveauté reprend la main. */
const opened = { id: "", seen: 0 };
/** Réponses en cours d'écriture, gardées quand on ouvre un autre message. @type {Record<string, string>} */
const drafts = {};
const postId = (p, i) => p.id ?? `old${i}`;
const waits = (x) => (x.dilemma ? !x.outcome : x.question ? !x.answer : x.author ? Boolean(x.open && x.mood && !x.reply) : canReply(x));

/** Portrait de qui parle : le coach devant la presse, le joueur concerné, sinon le club ou une initiale. */
function speaker(x) {
  const team = teamById(state.career.userTeamId);
  if (x.author) return { face: `<span class="initial">${esc(x.author.replace("@", "")[0].toUpperCase())}</span>`, name: esc(x.author), role: t("{n} likes", { n: x.likes }) };
  const when = `${esc(tr(x.step))} ${seasonYear(x.season)}`;
  const coach = x.from === "press" ? state.players[team.coachId] : null;
  if (coach) return { face: faceHTML(coach, "xl"), name: t("Press conference"), role: `${t("{name} speaks for the club", { name: playerNameHTML(coach) })}, ${when}` };
  const player = x.playerId ? findPerson(x.playerId)?.person : null;
  const other = x.otherId ? findPerson(x.otherId)?.person : null;
  if (player && other) return { face: `<span class="duo">${faceHTML(player, "xl")}</span><span class="duo">${faceHTML(other, "xl")}</span>`, name: `${playerNameHTML(player)}, ${playerNameHTML(other)}`, role: when };
  if (player) return { face: faceHTML(player, "xl"), name: playerNameHTML(player), role: when };
  return { face: logoHTML(team), name: t(x.from === "press" ? "Press conference" : FROM_LABEL[x.from]), role: when };
}

const textOf = (x) => esc(t(x.key, local(x.params)));

function rowHTML(x, id) {
  const player = x.playerId ? findPerson(x.playerId)?.person : null;
  const icon = player ? faceHTML(player) : `<span class="initial">${esc((x.author?.replace("@", "") ?? t(FROM_LABEL[x.from]))[0].toUpperCase())}</span>`;
  return `<li><button type="button" data-open-mail="${esc(id)}" aria-pressed="${id === opened.id}">${icon}<span><b>${x.author ? esc(x.author) : player ? esc(player.name) : t(FROM_LABEL[x.from])}${!x.author && !x.read ? ` <i class="is-new">${t("New")}</i>` : ""}</b><small>${textOf(x)}</small></span>${waits(x) ? `<em>${t("Reply")}</em>` : ""}</button></li>`;
}

function pressRoomHTML(inbox, feed) {
  const all = [...inbox.map((x) => [x.id, x]), ...feed.map((x, i) => [postId(x, i), x])];
  const mustReply = new Set(waitingPlayers(state.career, teamById(state.career.userTeamId)));
  const seen = (state.career.inboxSeq ?? 0) + (state.career.feedSeq ?? 0);
  if (opened.seen !== seen || !all.some(([id]) => id === opened.id)) Object.assign(opened, { seen, id: (all.find(([, x]) => mustReply.has(x)) ?? all.find(([, x]) => x.question && waits(x)) ?? all.find(([, x]) => waits(x)) ?? all[0])?.[0] ?? "" });
  const now = all.find(([id]) => id === opened.id)?.[1];
  if (!now) return `<p class="hint">${t("Nothing yet. The board, your players and the press write to you during the season.")}</p>`;
  const who = speaker(now);
  const said = now.author ? now.reply : now.said;
  const reply = now.dilemma ? dilemmaHTML(now) : waits(now) ? replyFormHTML(...(now.author ? ["post", now.id, POST_IDEAS[now.mood]] : now.topic ? ["mail", now.id, MAIL_IDEAS[now.topic]] : ["press", now.id, PRESS_IDEAS]))
    : said?.text ? `<div class="stage-said">${replySaidHTML(said)}${said.back ? `<p class="stage-back"><b>${now.author ? esc(now.author) : who.name}</b> ${esc(t(said.back))}</p>` : ""}</div>`
    : now.answer && ANSWER_LABEL[now.answer] ? `<div class="stage-said"><p class="press-said">« ${t(ANSWER_LABEL[now.answer])} »</p></div>` : "";
  const next = waits(now) ? null : all.find(([, x]) => mustReply.has(x)) ?? all.find(([, x]) => waits(x));
  const go = [now.tab ? `<button type="button" class="btn btn--secondary" data-goto-tab="${now.tab}">${t("Go there")}</button>` : "", next ? `<button type="button" class="btn btn--primary" data-open-mail="${esc(next[0])}">${t("Next reply: {name}", { name: next[1].author ? esc(next[1].author) : esc(findPerson(next[1].playerId)?.person?.name ?? t(FROM_LABEL[next[1].from])) })}</button>` : "", !waits(now) && !mustReply.size && liveRun() ? `<button type="button" class="btn ${next ? "btn--quiet" : "btn--primary"}" data-resume>${t("Continue season")}</button>` : ""].join("");
  const must = mustReply.size ? `<p class="stage-must" role="status">${t(mustReply.size > 1 ? "{n} players are waiting for your answer. The season resumes after that." : "A player is waiting for your answer. The season resumes after that.", { n: mustReply.size })}</p>` : "";
  const some = (/** @type {any[]} */ list) => (isPhone() ? list.slice(0, 6) : list);
  const past = waits(now) ? "" : all.filter(([id, x]) => id !== opened.id && (x.said ?? x.reply)?.text).slice(0, 3).map(([id, x]) => `<li><button type="button" data-open-mail="${esc(id)}"><small>${textOf(x)}</small><b>« ${esc((x.said ?? x.reply).text)} »</b></button></li>`).join("");
  return `<div class="press"><section class="stage">${must}<header><span class="stage-face${now.otherId ? " is-duo" : ""}">${who.face}</span><div><p><b>${who.name}</b><span>${who.role}</span></p><h2>${textOf(now)}</h2></div></header>${reply}${go ? `<div class="actions">${go}</div>` : ""}
      ${past ? `<footer><h3>${t("Your last replies")}</h3><ul>${past}</ul></footer>` : ""}</section>
    <aside class="press-side"><section><h3>${t("Messages")}</h3><ul>${some(inbox).map((x) => rowHTML(x, x.id)).join("") || `<li class="hint">${t("No message yet.")}</li>`}</ul></section><section><h3>${t("Social media")}</h3><ul>${some(feed).map((x, i) => rowHTML(x, postId(x, i))).join("") || `<li class="hint">${t("Fans react after each event.")}</li>`}</ul></section></aside></div>`;
}

/** Ouvre un message ou une publication au prochain affichage de l'onglet. */
export function openMail(id) {
  Object.assign(opened, { id, seen: (state.career.inboxSeq ?? 0) + (state.career.feedSeq ?? 0) });
}

export function renderInbox() {
  const { inbox = [], feed = [] } = state.career;
  if (isTabbed()) {
    $("inbox").innerHTML = pressRoomHTML(inbox, feed);
    const form = /** @type {any} */ ($("inbox").querySelector("form[data-free-reply]"));
    if (form && drafts[form.dataset.id]) form.elements.text.value = drafts[form.dataset.id];
    return;
  }
  const posts = feed.map(postHTML).join("");
  $("inbox").innerHTML = `<section class="panel"><h2>${t("Messages")}</h2>${inbox.length ? `<ul class="mails">${inbox.map(messageHTML).join("")}</ul>` : `<p class="hint">${t("Nothing yet. The board, your players and the press write to you during the season.")}</p>`}</section>
    <section class="panel"><h2>${t("Social media")}</h2>${posts ? `<ul class="mails">${posts}</ul>` : `<p class="hint">${t("Fans react after each event.")}</p>`}</section>`;
}

/** onAnswer(id, texte) : presse ; onReply(id, texte) : réseaux. Appliquent, sauvegardent et redessinent. */
export function initInbox(onAnswer, onReply, onMail, { onChoice, onResume }) {
  const el = $("inbox");
  listenReplies(el, { press: onAnswer, post: onReply, mail: onMail });
  el.addEventListener("input", (e) => {
    const form = e.target.closest?.("form[data-free-reply]");
    if (form) drafts[form.dataset.id] = e.target.value;
  });
  el.addEventListener("click", (e) => {
    const choice = e.target.closest?.("[data-dilemma]");
    if (choice) return onChoice(choice.dataset.id, choice.dataset.dilemma);
    if (e.target.closest?.("[data-resume]")) return onResume();
    const id = e.target.closest?.("[data-open-mail]")?.dataset.openMail;
    if (!id) return;
    opened.id = id;
    renderInbox();
    if (isPhone()) return el.querySelector(".stage")?.scrollIntoView({ block: "start" });
    el.querySelector(`.press-side [data-open-mail="${CSS.escape(id)}"]`)?.focus();
  });
}

// Onglet Messages : boîte de réception, conférences de presse et réseaux inventés (domain/career/inbox.js).
import { $ } from "../../shared/dom.js";
import { esc } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { state } from "../../app/state.js";
import { POST_IDEAS, PRESS_IDEAS } from "../../domain/career/freeReplies.js";
import { listenReplies, replyFormHTML, replySaidHTML } from "./freeReply.js";
import { seasonYear } from "../../domain/history/honours.js";

const FROM_LABEL = { board: "Board", player: "Dressing room", press: "Press", sponsor: "Sponsor", club: "Another club", award: "Achievement" };
/** Réponses à choix des anciennes sauvegardes. */
const ANSWER_LABEL = {
  humble: "We stay humble and work.",
  confident: "We can beat anyone.",
  provoke: "The others should be afraid of us.",
};
/** Noms d'événements dans les paramètres : traduits à l'affichage. */
const local = (params) => ({ ...params, ...(params.event ? { event: params.event === "World Championship" ? t("the Worlds") : tr(params.event) } : {}), ...(params.award ? { award: t(params.award) } : {}) });

function messageHTML(m) {
  const text = esc(t(m.key, local(m.params)));
  const press = m.question && !m.answer
    ? replyFormHTML("press", m.id, PRESS_IDEAS)
    : m.said ? replySaidHTML(m.said)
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

/** Dernières publications, sur l'accueil. */
export const latestPostsHTML = (n = 3) => (state.career.feed ?? []).slice(0, n).map((p) => `<li><b>${esc(p.author)}</b> ${esc(t(p.key, local(p.params)))}</li>`).join("");

export function renderInbox() {
  const { inbox = [], feed = [] } = state.career;
  const posts = feed.map(postHTML).join("");
  $("inbox").innerHTML = `<section class="panel"><h2>${t("Messages")}</h2>${inbox.length ? `<ul class="mails">${inbox.map(messageHTML).join("")}</ul>` : `<p class="hint">${t("Nothing yet. The board, your players and the press write to you during the season.")}</p>`}</section>
    <section class="panel"><h2>${t("Social media")}</h2>${posts ? `<ul class="mails">${posts}</ul>` : `<p class="hint">${t("Fans react after each event.")}</p>`}</section>`;
}

/** onAnswer(id, texte) : presse ; onReply(id, texte) : réseaux. Appliquent, sauvegardent et redessinent. */
export const initInbox = (onAnswer, onReply) => listenReplies($("inbox"), { press: onAnswer, post: onReply });

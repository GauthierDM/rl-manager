// Onglet Messages : boîte de réception, conférences de presse et réseaux inventés (domain/career/inbox.js).
import { $ } from "../../shared/dom.js";
import { esc } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { state } from "../../app/state.js";
import { REPLIES } from "../../domain/career/inbox.js";
import { seasonYear } from "../../domain/history/honours.js";

const FROM_LABEL = { board: "Board", player: "Dressing room", press: "Press", sponsor: "Sponsor", club: "Another club", award: "Achievement" };
const ANSWER_LABEL = {
  humble: "We stay humble and work.",
  confident: "We can beat anyone.",
  provoke: "The others should be afraid of us.",
};
const ANSWER_HELP = {
  humble: "Calm: a little morale, and the opponents relax.",
  confident: "Morale up, but everyone will want to beat you.",
  provoke: "The fans love it. Your opponents will be fired up.",
};
/** Noms d'événements dans les paramètres : traduits à l'affichage. */
const local = (params) => ({ ...params, ...(params.event ? { event: params.event === "World Championship" ? t("the Worlds") : tr(params.event) } : {}), ...(params.award ? { award: t(params.award) } : {}) });

function messageHTML(m) {
  const text = esc(t(m.key, local(m.params)));
  const press = m.question && !m.answer
    ? `<div class="press-answers">${Object.keys(ANSWER_LABEL).map((k) => `<button type="button" class="btn btn--secondary" data-press="${k}" data-id="${m.id}" title="${esc(t(ANSWER_HELP[k]))}">${t(ANSWER_LABEL[k])}</button>`).join("")}</div>`
    : m.answer ? `<p class="press-said">« ${t(ANSWER_LABEL[m.answer])} »</p>` : "";
  const go = m.tab ? `<button type="button" class="btn btn--quiet" data-goto-tab="${m.tab}">${t("Go there")}</button>` : "";
  return `<li class="mail${m.read ? "" : " is-new"}"><p class="flow-kicker">${t(FROM_LABEL[m.from])} · ${esc(tr(m.step))} ${seasonYear(m.season)}</p><p>${text}</p>${press}${go}</li>`;
}

const REPLY_HELP = {
  kind: "Safe: the fans like it a little.",
  joke: "Often works. When it falls flat, a few fans leave.",
  clash: "Big effect either way, and a bad idea after a defeat.",
};
const signed = (n) => `${n > 0 ? "+" : "−"}${Math.abs(n)}`;

function postHTML(p) {
  const replies = p.open && p.mood && !p.reply
    ? `<div class="press-answers" role="group" aria-label="${t("Reply")}">${Object.entries(REPLIES[p.mood]).map(([tone, key]) => `<button type="button" class="btn btn--secondary" data-reply="${tone}" data-id="${esc(p.id)}" title="${esc(t(REPLY_HELP[tone]))}">${esc(t(key))}</button>`).join("")}</div>`
    : "";
  const r = p.reply;
  const effects = r ? [r.effect.fans && t("fans {n}", { n: signed(r.effect.fans) }), r.effect.morale && t("team morale {n}", { n: signed(r.effect.morale) })].filter(Boolean) : [];
  const said = r ? `<div class="post-reply"><p><b>${t("You")}</b> ${esc(t(r.key))} <small>♥ ${r.likes}</small></p><p><b>${esc(p.author)}</b> ${esc(t(r.back))}</p>${effects.length ? `<small>${effects.join(" · ")}</small>` : ""}</div>` : "";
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

/** onAnswer(id, réponse) : presse ; onReply(id, ton) : réseaux. Appliquent, sauvegardent et redessinent. */
export function initInbox(onAnswer, onReply) {
  $("inbox").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-press]");
    if (btn) onAnswer(btn.dataset.id, btn.dataset.press);
    const reply = e.target.closest("[data-reply]");
    if (reply) onReply(reply.dataset.id, reply.dataset.reply);
  });
}

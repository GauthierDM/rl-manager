// Onglet Messages : boîte de réception, conférences de presse et réseaux inventés (domain/career/inbox.js).
import { $ } from "../../shared/dom.js";
import { esc } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { state } from "../../app/state.js";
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

export function renderInbox() {
  const { inbox = [], feed = [] } = state.career;
  const posts = feed.map((p) => `<li class="post"><b>${esc(p.author)}</b><p>${esc(t(p.key, local(p.params)))}</p><small>♥ ${p.likes}</small></li>`).join("");
  $("inbox").innerHTML = `<section class="panel"><h2>${t("Messages")}</h2>${inbox.length ? `<ul class="mails">${inbox.map(messageHTML).join("")}</ul>` : `<p class="hint">${t("Nothing yet. The board, your players and the press write to you during the season.")}</p>`}</section>
    <section class="panel"><h2>${t("Social media")}</h2>${posts ? `<ul class="mails">${posts}</ul>` : `<p class="hint">${t("Fans react after each event.")}</p>`}</section>`;
}

/** onAnswer(id, réponse) : applique, sauvegarde et redessine. */
export function initInbox(onAnswer) {
  $("inbox").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-press]");
    if (btn) onAnswer(btn.dataset.id, btn.dataset.press);
  });
}

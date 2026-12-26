// Réponse écrite librement, à la presse ou sur les réseaux : formulaire, puis ce que le jeu en a compris (domain/career/freeReplies.js).
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { MAX_REPLY } from "../../domain/career/replyReader.js";

const INTENT_LABEL = {
  humble: "Humble", confident: "Confident", provoke: "Provocative", warm: "Warm", joke: "Joking", sorry: "Apologetic", blame: "Blaming your players", insult: "Insulting",
};
const signed = (n) => `${n > 0 ? "+" : "−"}${Math.abs(n)}`;

/** Champ libre et idées de réponse, qui le remplissent. kind : "press", "post" ou "mail" ; ideas : textes anglais à traduire. */
export function replyFormHTML(kind, id, ideas) {
  const label = t(kind === "press" ? "Your answer to the press" : "Your reply");
  return `<form class="free-reply" data-free-reply="${kind}" data-id="${esc(id)}">
      <textarea name="text" rows="2" maxlength="${MAX_REPLY}" required aria-label="${label}" placeholder="${t("Write what you want…")}"></textarea>
      <button class="btn btn--primary">${t("Send")}</button>
      <div class="free-ideas"><span>${t("Ideas")}</span>${ideas.map((k) => `<button type="button" class="btn btn--quiet" data-idea>${esc(t(k))}</button>`).join("")}</div>
    </form>`;
}

/** Réponse envoyée : le texte, l'intention comprise, la réaction et l'effet. reply : FreeReply. */
export function replySaidHTML(reply) {
  const { effect: e, intents } = reply;
  const read = intents.length ? t("Understood as: {list}", { list: intents.map((k) => t(INTENT_LABEL[k])).join(", ") }) : t("Nobody quite understood.");
  // [texte, bon ou mauvais pour le club]
  const effects = [
    e.player && [t("his morale {n}", { n: signed(e.player) }), e.player > 0],
    e.morale && [t("team morale {n}", { n: signed(e.morale) }), e.morale > 0], e.fans && [t("fans {n}", { n: signed(e.fans) }), e.fans > 0], e.board && [t("board {n}", { n: signed(e.board) }), e.board > 0],
    e.mine && [t("your next event {n}", { n: signed(e.mine) }), e.mine > 0], e.theirs && [t("your opponents {n}", { n: signed(e.theirs) }), e.theirs < 0],
  ].filter(Boolean);
  return `<p class="press-said">« ${esc(reply.text)} »${reply.likes ? ` <small>♥ ${reply.likes}</small>` : ""}</p>
    <p class="free-read">${read}</p>${effects.length ? `<ul class="free-effects">${effects.map(([text, good]) => `<li class="${good ? "is-up" : "is-down"}">${text}</li>`).join("")}</ul>` : ""}`;
}

/** Branche les formulaires d'une page : une idée remplit le champ, l'envoi appelle send[kind](id, texte). */
export function listenReplies(root, send) {
  root.addEventListener("click", (e) => {
    const idea = e.target.closest("[data-idea]");
    if (!idea) return;
    const field = idea.closest("form").elements.text;
    field.value = idea.textContent;
    field.focus();
  });
  root.addEventListener("submit", (e) => {
    const form = e.target.closest("form[data-free-reply]");
    if (!form) return;
    e.preventDefault();
    send[form.dataset.freeReply](form.dataset.id, form.elements.text.value);
  });
}

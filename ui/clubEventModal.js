// Fenêtre « breaking news » façon jeu vidéo pour les événements de club de l'intersaison (sim/clubEvents.js) :
// nouvelle structure, banqueroute, gros sponsor, slot de ligue... Une file : un événement à la fois, « Suivant » passe au
// prochain. On montre les événements du club de l'utilisateur, les arrivées de nouvelles structures et les gros
// événements de sa région ; le reste reste dans « Nouvelles des clubs » de l'onglet Transfer window.
// Montrée une seule fois par intersaison (career.clubEventsSeen = saison de l'historique déjà vue).
import { esc } from "../core/format.js";
import { t } from "../core/i18n.js";
import { state, teamById } from "../core/state.js";
import { CLUB_EVENT_TEXT } from "./marketView.js";
import { teamLinkHTML } from "./teamSheet.js";

/** Nombre maximal d'événements dans la file (les autres restent dans le mercato). */
const MAX_QUEUE = 6;
/** Gros événements des autres clubs de la région qui méritent la fenêtre. */
const REGION_HEADLINES = new Set(["bankruptcy", "megaSponsor", "pause", "comeback"]);

/** Ton (couleur), icône et titre accrocheur de chaque événement. */
const LOOK = {
  sponsor: { tone: "good", icon: "coin", title: "Sponsor secured!" },
  megaSponsor: { tone: "good", icon: "bolt", title: "Mega deal!" },
  leagueSlot: { tone: "bad", icon: "drain", title: "Money goes elsewhere" },
  otherGameTransfer: { tone: "bad", icon: "drain", title: "Budget raided" },
  bootcampCancelled: { tone: "bad", icon: "tent", title: "Bootcamp cancelled" },
  salaryDelays: { tone: "bad", icon: "clock", title: "Payday is late" },
  bankruptcy: { tone: "bad", icon: "crash", title: "Bankruptcy!" },
  pause: { tone: "neutral", icon: "pause", title: "Lights out for a year" },
  comeback: { tone: "good", icon: "return", title: "They're back!" },
  newOrgYouth: { tone: "new", icon: "star", title: "A new org arrives!" },
  newOrgOpportunist: { tone: "new", icon: "star", title: "A new org arrives!" },
  newOrgGiant: { tone: "new", icon: "crown", title: "A giant lands!" },
};

const TONE_LABEL = { good: "Good news", bad: "Bad news", neutral: "Club news", new: "Breaking news" };

// Icônes en trait (24 × 24), couleur héritée (currentColor).
const ICONS = {
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2c-.5-.9-1.6-1.4-2.8-1.4-1.6 0-2.8.8-2.8 2s1.2 1.7 2.8 2.1 2.8 1 2.8 2.2-1.2 2-2.8 2c-1.3 0-2.4-.6-2.9-1.5M12 6v1.8M12 16.2V18"/>',
  bolt: '<path d="M13 2.5 5 13.5h6l-1 8 8-11h-6z"/>',
  drain: '<path d="M4 6h16M7 6v4a5 5 0 0 0 10 0V6M12 15v6M9 18l3 3 3-3"/>',
  tent: '<path d="M3 20 12 4l9 16zM12 4v16M8.5 20 12 13l3.5 7"/><path d="M2 2l20 20"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
  crash: '<path d="M3 5v14h18"/><path d="m6 8 4 4 3-2 6 7"/><path d="M19 13v4h-4"/>',
  pause: '<circle cx="12" cy="12" r="8.5"/><path d="M10 9v6M14 9v6"/>',
  return: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/>',
  crown: '<path d="m3 8 4.5 4L12 5l4.5 7L21 8l-2 11H5z"/><path d="M5 19h14"/>',
};

/** @type {HTMLDialogElement | null} */
let dialog = null;

/** Événements de la dernière intersaison à montrer, dans l'ordre : ton club, arrivées, région. */
function queuedEvents() {
  const career = state.career;
  const last = career?.history?.at(-1);
  const events = last?.clubEvents ?? [];
  if (!events.length || career.market?.window !== "postWorlds" || career.clubEventsSeen === last.season) return null;
  const userId = career.userTeamId;
  const region = teamById(userId)?.region;
  const mine = events.filter((e) => e.teamId === userId);
  const arrivals = events.filter((e) => e.kind.startsWith("newOrg") && e.teamId !== userId);
  const regional = events.filter((e) => e.teamId !== userId && !e.kind.startsWith("newOrg") && REGION_HEADLINES.has(e.kind) && teamById(e.teamId)?.region === region);
  return { season: last.season, list: [...mine, ...arrivals, ...regional].slice(0, MAX_QUEUE), total: events.length };
}

/** Texte de l'événement, avec le nom de l'équipe cliquable (fiche d'équipe). */
function eventTextHTML(e) {
  const key = e.params?.user && CLUB_EVENT_TEXT[`${e.kind}User`] ? `${e.kind}User` : e.kind;
  const mark = "\u0001team\u0001";
  const text = esc(t(CLUB_EVENT_TEXT[key] ?? "", { ...e.params, team: mark }));
  return text.replace(mark, teamLinkHTML(e.teamId, { fallback: e.teamId }));
}

function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.className = "event-dialog";
  dialog.setAttribute("aria-live", "polite");
  document.body.append(dialog);
  return dialog;
}

/** Une carte de la file. */
function cardHTML(e, index, count, rest) {
  const look = LOOK[e.kind] ?? LOOK.sponsor;
  const mine = e.teamId === state.career.userTeamId;
  const team = teamById(e.teamId);
  const kicker = mine ? t("Your club") : e.kind.startsWith("newOrg") ? t("New org on the scene") : t("News from {region}", { region: esc(team?.region ?? "") });
  const last = index === count - 1;
  const restNote = last && rest > 0 ? `<p class="event-rest">${t("{n} more club news in the transfer window.", { n: rest })}</p>` : "";
  const sparks = look.tone === "good" || look.tone === "new" ? `<span class="event-sparks" aria-hidden="true">${"<i></i>".repeat(8)}</span>` : "";
  return `<form method="dialog" class="event-card tone-${look.tone}${mine ? " is-mine" : ""}">
    <div class="event-burst" aria-hidden="true"></div>
    <p class="event-tag"><span>${t(TONE_LABEL[look.tone])}</span>${count > 1 ? `<span class="event-count">${index + 1} / ${count}</span>` : ""}</p>
    <div class="event-icon" aria-hidden="true">${sparks}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[look.icon]}</svg></div>
    <p class="event-kicker">${kicker}</p>
    <h2 class="event-title">${t(look.title)}</h2>
    <p class="event-text">${eventTextHTML(e)}</p>
    ${restNote}
    <div class="event-actions">
      ${count > 1 && !last ? `<button value="skip" class="btn btn--secondary">${t("Skip all")}</button>` : ""}
      <button value="next" class="btn btn--primary" autofocus>${last ? t("Continue") : t("Next")}</button>
    </div>
  </form>`;
}

/**
 * Ouvre la file des événements de l'intersaison si elle n'a pas encore été vue. À appeler après chaque rendu de l'accueil.
 * Marque l'intersaison comme vue dès l'ouverture (sauvegardée avec la carrière au prochain enregistrement).
 */
export function showClubEvents() {
  const queue = queuedEvents();
  if (!queue || dialog?.open) return;
  state.career.clubEventsSeen = queue.season;
  if (!queue.list.length) return;
  const d = ensureDialog();
  const rest = queue.total - queue.list.length;
  let i = 0;
  const showCard = () => {
    d.innerHTML = cardHTML(queue.list[i], i, queue.list.length, rest);
    d.dataset.tone = (LOOK[queue.list[i].kind] ?? LOOK.sponsor).tone;
  };
  d.onclose = () => {
    if (d.returnValue === "next" && ++i < queue.list.length) {
      showCard();
      d.returnValue = "";
      d.showModal();
    }
  };
  showCard();
  d.returnValue = "";
  d.showModal();
}

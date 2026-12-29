// Fenêtre « breaking news » façon jeu vidéo pour les événements de club de l'intersaison (sim/clubEvents.js) :
// nouvelle structure, banqueroute, gros sponsor, slot de ligue... Une file : un événement à la fois, « Suivant » passe au
// prochain. On montre les événements du club de l'utilisateur, les arrivées de nouvelles structures et les gros
// événements de sa région ; le reste reste dans « Nouvelles des clubs » de l'onglet Transfer window.
// Montrée une seule fois par intersaison (career.clubEventsSeen = saison de l'historique déjà vue).
// Pour le club de l'utilisateur : pluie de confettis si c'est une bonne nouvelle, néons rouges si c'est une mauvaise.
import { esc, formatMoney } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { CLUB_EVENT_TEXT, clubEventKey, clubEventParams } from "../market/clubEventText.js";
import { teamLinkHTML } from "../components/teamLink.js";
import { trophySvg } from "../components/cupTrophy.js";

/** Nombre maximal d'événements dans la file (les autres restent dans le mercato). */
const MAX_QUEUE = 6;
/** Gros événements des autres clubs de la région qui méritent la fenêtre. */
const REGION_HEADLINES = new Set(["bankruptcy", "megaSponsor", "pause", "withdrawal", "comeback", "comebackRoster", "orgSold", "ceoReturn", "worldsPlace", "regionBoost", "richOutpost", "goldenStart", "goldenEnd", "farewell"]);
/** Déclic d'un âge d'or dans la région : même fenêtre, sans club. */
const isSpark = (/** @type {{ kind: string }} */ e) => e.kind.startsWith("golden_");

/** Ton (couleur), icône et titre accrocheur de chaque événement. */
const LOOK = {
  sponsor: { tone: "good", icon: "coin", title: "Sponsor secured!" },
  megaSponsor: { tone: "good", icon: "bolt", title: "Mega deal!" },
  investor: { tone: "good", icon: "coin", title: "Big investor!" },
  leagueSlot: { tone: "bad", icon: "drain", title: "Money goes elsewhere" },
  otherGameTransfer: { tone: "bad", icon: "drain", title: "Budget raided" },
  bootcampCancelled: { tone: "bad", icon: "tent", title: "Bootcamp cancelled" },
  salaryDelays: { tone: "bad", icon: "clock", title: "Payday is late" },
  bankruptcy: { tone: "bad", icon: "crash", title: "Bankruptcy!" },
  pause: { tone: "neutral", icon: "pause", title: "Lights out for a year" },
  withdrawal: { tone: "neutral", icon: "pause", title: "Lights out for a year" },
  comeback: { tone: "good", icon: "return", title: "They're back!" },
  comebackRoster: { tone: "good", icon: "return", title: "They're back!" },
  newOrgYouth: { tone: "new", icon: "star", title: "A new org arrives!" },
  newOrgOpportunist: { tone: "new", icon: "star", title: "A new org arrives!" },
  newOrgGiant: { tone: "new", icon: "crown", title: "A giant lands!" },
  orgSold: { tone: "bad", icon: "drain", title: "The org is sold!" },
  ceoReturn: { tone: "good", icon: "crown", title: "The org is back!" },
  worldsPlace: { tone: "new", icon: "crown", title: "A Worlds place changes region!" },
  regionBoost: { tone: "good", icon: "coin", title: "The region takes off!" },
  academyFunding: { tone: "good", icon: "star", title: "Help another team!" },
  cupSponsor: { tone: "new", icon: "coin", title: "Big money for the {cup}!" },
  academyClosed: { tone: "bad", icon: "drain", title: "Academy closed" },
  academyReopened: { tone: "good", icon: "return", title: "The academy is back!" },
  richOutpost: { tone: "new", icon: "coin", title: "A giant invests in {region}!" },
  goldenSpark: { tone: "new", icon: "bolt", title: "Something is starting" },
  farewell: { tone: "new", icon: "star", title: "One last dance!" },
  goldenStart: { tone: "new", icon: "crown", title: "A golden age begins!" },
  goldenEnd: { tone: "neutral", icon: "clock", title: "The end of a golden age" },
  promiseBroken: { tone: "bad", icon: "drain", title: "Promise broken" },
};

const lookOf = (/** @type {{ kind: string }} */ e) => (isSpark(e) ? LOOK.goldenSpark : LOOK[e.kind] ?? LOOK.sponsor);
/** Ton d'un événement. */
const toneOf = (/** @type {{ kind: string }} */ e) => lookOf(e).tone;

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

/** Couleurs des confettis (accent du thème, or, bleu, rose, blanc). */
const CONFETTI_COLORS = ["oklch(88% 0.200 120)", "oklch(84% 0.150 85)", "oklch(74% 0.110 245)", "oklch(72% 0.180 350)", "oklch(95% 0.008 250)"];
const CONFETTI_COUNT = 90;

/** @type {HTMLDialogElement | null} */
let dialog = null;

/** Effet plein écran d'une carte du club de l'utilisateur : "confetti" (bonne nouvelle), "neon" (mauvaise) ou null. */
function fxOf(e) {
  if (e.teamId !== state.career.userTeamId) return null;
  const tone = toneOf(e);
  return tone === "good" ? "confetti" : tone === "bad" ? "neon" : null;
}

/** Calque des confettis : chaque morceau tombe depuis le haut avec sa position, sa couleur, son délai et sa rotation. */
function confettiHTML() {
  const rand = (/** @type {number} */ min, /** @type {number} */ max) => (min + Math.random() * (max - min)).toFixed(2);
  const pieces = Array.from({ length: CONFETTI_COUNT }, (_, i) => {
    const vars = `--x:${rand(0, 100)}vw;--drift:${rand(-14, 14)}vw;--d:${rand(0, 0.9)}s;--t:${rand(2.4, 4.4)}s;--r:${rand(360, 1080)}deg;--c:${CONFETTI_COLORS[i % CONFETTI_COLORS.length]}`;
    return `<i class="${i % 3 === 0 ? "is-strip" : ""}" style="${vars}"></i>`;
  }).join("");
  return `<div class="event-fx event-confetti" aria-hidden="true">${pieces}</div>`;
}

/** Calque des néons rouges : cadre lumineux autour de l'écran qui s'allume en grésillant puis pulse. */
const neonHTML = () => '<div class="event-fx event-neon" aria-hidden="true"><span></span></div>';

/** Événements de la dernière intersaison à montrer, dans l'ordre : ton club, arrivées, région. */
function queuedEvents() {
  const career = state.career;
  const last = career?.history?.at(-1);
  const events = last?.clubEvents ?? [];
  if (!events.length || career.market?.window !== "postWorlds" || career.clubEventsSeen === last.season) return null;
  const userId = career.userTeamId;
  const region = teamById(userId)?.region;
  const mine = events.filter((e) => e.teamId === userId);
  const arrivals = events.filter((e) => (e.kind.startsWith("newOrg") || e.kind === "cupSponsor") && e.teamId !== userId);
  const regional = events.filter((e) => e.teamId !== userId && !e.kind.startsWith("newOrg") && (isSpark(e) || REGION_HEADLINES.has(e.kind)) && [teamById(e.teamId)?.region, e.params?.from, e.params?.region].includes(region));
  return { season: last.season, list: [...mine, ...arrivals, ...regional].slice(0, MAX_QUEUE), total: events.length };
}

/**
 * Texte de l'événement, avec le nom de l'équipe cliquable (fiche d'équipe). Retrait d'une org : l'ancien nom ({org}) reste
 * en clair et c'est le nom sous lequel l'équipe joue ({orgless}) qui ouvre la fiche, tant qu'elle le porte encore.
 */
function eventTextHTML(e) {
  const params = clubEventParams(e);
  const linked = "orgless" in params ? (teamById(e.teamId)?.name === params.orgless ? "orgless" : null) : "team";
  const mark = "\u0001team\u0001";
  const text = esc(t(CLUB_EVENT_TEXT[clubEventKey(e)] ?? "", linked ? { ...params, [linked]: mark } : params));
  return linked ? text.replace(mark, teamLinkHTML(e.teamId, { fallback: e.teamId })) : text;
}

function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.className = "event-dialog";
  dialog.setAttribute("aria-live", "polite");
  document.body.append(dialog);
  return dialog;
}

/** Gros sponsor de l'Utopia Cup : le trophée, et ce que touche chaque équipe. */
function cupCardHTML(e, index, count, foot) {
  const { brands, pool, cup } = clubEventParams(e);
  const text = eventTextHTML(e).replace(esc(brands), "<b>$&</b>").replace(esc(pool), (x) => `<b>${x}</b>`);
  return `<form method="dialog" class="event-card is-cup">
    <p class="event-tag"><span>${t(TONE_LABEL.new)}</span>${count > 1 ? `<span class="event-count">${index + 1} / ${count}</span>` : ""}</p>
    ${trophySvg(10.5)}
    <h2 class="event-title">${t(LOOK.cupSponsor.title, { cup })}</h2>
    <p class="event-text">${text}</p>
    <dl class="cup-money"><div><dd>${formatMoney(e.params.tv)}</dd><dt>${t("TV rights per team")}</dt></div><div><dd>+${formatMoney(e.params.amount)}</dd><dt>${t("sponsors per team")}</dt></div></dl>
    ${foot}
  </form>`;
}

/** Une carte de la file. */
function cardHTML(e, index, count, rest) {
  const look = lookOf(e);
  const tone = toneOf(e);
  const mine = e.teamId === state.career.userTeamId;
  const team = teamById(e.teamId);
  const kicker = mine ? t("Your club") : e.kind.startsWith("newOrg") ? t("New org on the scene") : team || e.params?.region ? t("News from {region}", { region: esc(e.kind === "richOutpost" ? e.params.region : team?.region ?? e.params.region) }) : t("Rocket League news");
  const last = index === count - 1;
  const restNote = last && rest > 0 ? `<p class="event-rest">${t("{n} more club news in the transfer window.", { n: rest })}</p>` : "";
  const foot = `${restNote}
    <div class="event-actions">
      ${count > 1 && !last ? `<button value="skip" class="btn btn--secondary">${t("Skip all")}</button>` : ""}
      <button value="next" class="btn btn--primary" autofocus>${last ? t("Continue") : t("Next")}</button>
    </div>`;
  if (e.kind === "cupSponsor") return cupCardHTML(e, index, count, foot);
  const sparks = tone === "good" || tone === "new" ? `<span class="event-sparks" aria-hidden="true">${"<i></i>".repeat(8)}</span>` : "";
  return `<form method="dialog" class="event-card tone-${tone}${mine ? " is-mine" : ""}">
    <div class="event-burst" aria-hidden="true"></div>
    <p class="event-tag"><span>${t(TONE_LABEL[tone])}</span>${count > 1 ? `<span class="event-count">${index + 1} / ${count}</span>` : ""}</p>
    <div class="event-icon" aria-hidden="true">${sparks}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[look.icon]}</svg></div>
    <p class="event-kicker">${kicker}</p>
    <h2 class="event-title">${t(look.title, clubEventParams(e))}</h2>
    <p class="event-text">${eventTextHTML(e)}</p>
    ${foot}
  </form>`;
}

/**
 * Ouvre la file des événements de l'intersaison si elle n'a pas encore été vue. À appeler après chaque rendu de l'accueil.
 * Marque l'intersaison comme vue dès l'ouverture (sauvegardée avec la carrière au prochain enregistrement).
 */
export function showClubEvents() {
  if (dialog?.open || !state.career) return;
  const queue = queuedEvents();
  if (queue) {
    state.career.clubEventsSeen = queue.season;
    if (queue.list.length) return openQueue(queue.list, queue.total - queue.list.length);
  }
}

/**
 * Ouvre la fenêtre sur une file de cartes, « Suivant » passe à la carte suivante.
 * @param {{ kind: string, teamId: string, params?: Record<string, string | number> }[]} list
 * @param {number} rest événements de plus, laissés dans le mercato
 */
function openQueue(list, rest) {
  const d = ensureDialog();
  let i = 0;
  const showCard = () => {
    const e = list[i];
    const fx = fxOf(e);
    d.innerHTML = (fx === "confetti" ? confettiHTML() : fx === "neon" ? neonHTML() : "") + cardHTML(e, i, list.length, rest);
    d.dataset.tone = toneOf(e);
    if (fx) d.dataset.fx = fx;
    else delete d.dataset.fx;
  };
  d.onclose = () => {
    if (d.returnValue === "next" && ++i < list.length) {
      showCard();
      d.returnValue = "";
      d.showModal();
    }
  };
  showCard();
  d.returnValue = "";
  d.showModal();
}

// News illustrées : visage dessiné et couleurs du club, ou son logo (Gauthier, 26/12/2026). Elles remplacent « Nouvelles » du mercato.
// Sur l'accueil : quelques cartes et des filtres ; « Tout lire » ouvre la liste complète. Règles : domain/career/news.js.
import { state, teamById } from "../../app/state.js";
import { liveRun } from "../../app/liveSeason.js";
import { windowIsOpen } from "../../app/career.js";
import { esc, formatMoney } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { overall } from "../../infra/persistence/loader.js";
import { worldNews } from "../../domain/career/news.js";
import { findPerson } from "../../domain/history/people.js";
import { seasonYear } from "../../domain/history/honours.js";
import { amateurTeam } from "../../domain/competition/season/amateurs.js";
import { faceHTML } from "../components/face.js";
import { flagHTML } from "../components/flag.js";
import { logoHTML } from "../components/logo.js";
import { kitOf } from "../components/teamKit.js";
import { CLUB_EVENT_TEXT, clubEventKey, clubEventParams } from "../market/clubEventText.js";
import { openTransferBoard, transferBoardCount } from "../market/transferBoard.js";
import { lastRetirementRecap, openRetirementBoard, retirementCount } from "../players/retirementBoard.js";
import { AWARD_LABELS } from "./homeView.js";
import { postText } from "./inboxView.js";

const KIND_LABEL = { result: "Result", form: "In form", rumour: "Rumour", transfer: "Transfer", award: "Award", club: "Club", retired: "Retirement" };
/** Filtres, dans l'ordre d'affichage ; kinds : news montrées (aucune : tout). */
const FILTERS = [
  { key: "all", label: "All" }, { key: "transfer", label: "Transfer news", kinds: ["transfer"] }, { key: "rumour", label: "Rumours", kinds: ["rumour"] },
  { key: "club", label: "Clubs", kinds: ["club", "result", "form", "award", "retired"] }, { key: "social", label: "Social" },
];
let filter = "all";
const person = (id) => findPerson(id)?.person;
const clubOf = (id) => (id ? teamById(id) ?? amateurTeam(id) ?? null : null);

/** Toutes les news du moment. */
export function newsList() {
  const { career } = state;
  const recap = lastRetirementRecap();
  return worldNews({
    career, team: teamById(career.userTeamId), live: Boolean(liveRun()), windowOpen: windowIsOpen(), retirees: recap?.players ?? [],
    personOf: person, starOf: (id) => (teamById(id)?.playerIds ?? []).filter((p) => state.players[p]).sort((a, b) => overall(state.players[b]) - overall(state.players[a]))[0], teamName: (id) => clubOf(id)?.name ?? "", ovrOf: (p) => (p?.stats ? overall(p) : 0),
  });
}

function textsOf(n) {
  if (n.event) {
    const params = clubEventParams(n.event);
    return [t(n.title, params), t(CLUB_EVENT_TEXT[clubEventKey(n.event)], params)];
  }
  const p = {
    ...n.params, ...(n.params.event ? { event: n.params.event === "World Championship" ? t("the Worlds") : tr(n.params.event) } : {}), ...(n.params.award ? { award: t(AWARD_LABELS[n.params.award].label) } : {}),
    ...(n.params.season ? { year: seasonYear(n.params.season) } : {}), ...(typeof n.params.fee === "number" ? { fee: formatMoney(n.params.fee) } : {}),
  };
  return [t(n.title, p).replace(/\.$/, ""), t(n.detail, p)];
}

/** Couleur la plus vive du maillot : un club blanc et noir garde le bleu des casiers. */
function tint(team) {
  if (!team) return "";
  const vivid = (hex) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return Math.max(...c) - Math.min(...c);
  };
  const kit = kitOf(team);
  const [best] = [kit.primary, kit.secondary].filter((c) => /^#[0-9a-f]{6}$/i.test(c)).sort((a, b) => vivid(b) - vivid(a));
  return best && vivid(best) > 40 ? ` style="--club:${best}"` : "";
}

/** Image d'une news : le visage et le logo du club, ou le logo seul en grand. */
function pictureHTML(n) {
  const team = clubOf(n.teamId), p = n.playerId ? person(n.playerId) : null;
  if (n.event?.params?.country) return `<span class="news-pic is-flag">${flagHTML(n.event.params.country)}</span>`; // news d'un pays
  return `<span class="news-pic${p ? "" : " is-logo"}"${tint(team)}>${p ? faceHTML(p, "xl") : ""}${team ? logoHTML(team) : ""}</span>`;
}
/** Titre cliquable sur toute la carte : la fiche du joueur, sinon celle du club. */
function titleHTML(n, title) {
  if (n.kind !== "result" && n.playerId && person(n.playerId)) return `<span class="player-link" role="button" tabindex="0" data-player-id="${esc(n.playerId)}">${esc(title)}</span>`;
  return n.teamId && teamById(n.teamId) ? `<span class="team-link" role="button" tabindex="0" data-team-id="${esc(n.teamId)}">${esc(title)}</span>` : esc(title);
}

function cardHTML(n) {
  const [title, detail] = textsOf(n);
  return `<article class="news-card">${pictureHTML(n)}<div><span class="news-kind is-${n.kind}">${t(KIND_LABEL[n.kind])}</span><h3>${titleHTML(n, title)}</h3><p>${esc(detail)}</p></div></article>`;
}
/** News sur une ligne, pour une colonne étroite. */
export function newsLineHTML(n) {
  const [title, detail] = textsOf(n);
  return `<li class="news-line">${pictureHTML(n)}<div><h3>${titleHTML(n, title)}</h3><p>${esc(detail)}</p></div></li>`;
}
/** Publication d'un supporter ; reply : bouton vers la réponse, dans les messages. */
export const postLineHTML = (p, i, reply = false) => `<li class="post-line"><span class="initial">${esc(p.author.replace("@", "")[0].toUpperCase())}</span><div><b>${esc(p.author)}</b><p>${postText(p)}</p><small>♥ ${p.likes}</small></div>${reply && p.open && p.mood && !p.reply ? `<button type="button" class="btn btn--quiet" data-write="${esc(p.id ?? `old${i}`)}">${t("Reply")}</button>` : ""}</li>`;

const pills = () => `<div class="seg-pills" role="group" aria-label="${t("News")}">${FILTERS.map((f) => `<button type="button" data-news-filter="${f.key}" aria-pressed="${f.key === filter}">${t(f.label)}</button>`).join("")}</div>`;
function bodyHTML(max) {
  if (filter === "social") {
    const feed = (state.career.feed ?? []).slice(0, max);
    return feed.length ? `<ul class="news-posts">${feed.map((p, i) => postLineHTML(p, i, true)).join("")}</ul>` : `<p class="hint">${t("Fans react after each event.")}</p>`;
  }
  const kinds = FILTERS.find((f) => f.key === filter)?.kinds;
  const list = newsList().filter((n) => !kinds || kinds.includes(n.kind)).slice(0, max);
  return list.length ? `<div class="news-cards">${list.map(cardHTML).join("")}</div>` : `<p class="hint">${t("Nothing new for now.")}</p>`;
}
const HOME = 4;
/** Bloc de l'accueil. max : cartes montrées. */
export const newsHTML = (max = HOME) => `<section class="news" data-news="${max}"><header><h2>${t("News")}</h2>${pills()}<button type="button" class="btn btn--quiet" data-news-all>${t("Read everything")}</button></header><div class="news-body">${bodyHTML(max)}</div></section>`;

let dialog = null;
function drawAll() {
  const boards = `${transferBoardCount() ? `<button type="button" class="btn btn--quiet" data-news-board="moves">${t("Who goes where?")}</button>` : ""}${retirementCount() ? `<button type="button" class="btn btn--quiet" data-news-board="retired">${t("Retirements")}</button>` : ""}`;
  dialog.innerHTML = `<div class="fold-body"><header><h2>${t("News")}</h2>${pills()}<span class="grow"></span>${boards}<button type="button" class="btn btn--quiet" data-fold-close>${t("Close")}</button></header>${bodyHTML(60)}</div>`;
}

/** Filtres, « Tout lire » et tableaux complets, partout où les news sont affichées. */
export function initNews() {
  document.addEventListener("click", (e) => {
    const el = /** @type {HTMLElement} */ (e.target);
    const pick = el.closest?.("[data-news-filter]");
    if (pick) {
      filter = pick.dataset.newsFilter;
      const inDialog = dialog?.contains(pick), block = document.querySelector("#overview .news");
      if (inDialog) drawAll();
      if (block) block.outerHTML = newsHTML(Number(block.dataset.news));
      /** @type {HTMLElement | null} */ ((inDialog ? dialog : document.querySelector("#overview .news"))?.querySelector(`[data-news-filter="${filter}"]`))?.focus();
    } else if (el.closest?.("[data-news-all]")) {
      dialog ??= document.body.appendChild(Object.assign(document.createElement("dialog"), { className: "fold news-all" }));
      drawAll();
      dialog.showModal();
    } else if (el.closest?.("[data-news-board]")) {
      dialog?.close();
      if (el.closest("[data-news-board]").dataset.newsBoard === "moves") openTransferBoard();
      else openRetirementBoard();
    }
  });
}

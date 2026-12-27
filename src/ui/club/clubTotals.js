// Fenêtre « Totaux du club » du Panthéon (Gauthier, 26/12/2026) : les cinq premiers sur un podium, une statistique à la fois,
// avec le ratio par manche, leurs deux autres totaux et les records du club en or.
import { state } from "../../app/state.js";
import { t } from "../../shared/i18n/i18n.js";
import { clubRecords } from "../../domain/history/clubRecords.js";
import { findPerson } from "../../domain/history/people.js";
import { faceHTML } from "../components/face.js";
import { pagerHTML } from "./homeView.js";
import { playerNameByIdHTML } from "../components/flag.js";

/** @typedef {"games" | "goals" | "saves"} Stat */
const STATS = { games: "Games", goals: "Goals", saves: "Saves" };
/** Du bord vers le milieu : 4e, 2e, 1er, 3e, 5e. */
const STAND = [3, 1, 0, 2, 4];
let shown = "games";
let page = 0;
const PER_PAGE = 5;

const perGame = (value, games) => t("{n} per game", { n: (value / Math.max(1, games)).toFixed(2) });

/** Le joueur est-il encore au club (joueur, prêté ou coach) ? */
const isHere = (team, id) => team.playerIds.includes(id) || team.coachId === id || state.players[id]?.teamId === team.id;

function standHTML(team, id, place, players, record) {
  const own = players[id];
  const main = own[shown];
  const others = Object.keys(STATS).filter((k) => k !== shown).map((k) => `<li class="${own[k] === record[k] ? "is-record" : ""}"><span>${t(STATS[k])}</span><b>${own[k]}</b><i><s style="width:${((100 * own[k]) / Math.max(1, record[k])).toFixed(1)}%"></s></i></li>`).join("");
  const here = isHere(team, id);
  return `<li class="stand is-${place + 1}${here ? "" : " is-gone"}" style="--part:${(main / Math.max(1, record[shown])).toFixed(3)}"><span class="fx">${faceHTML(findPerson(id)?.person, "xl")}</span>
    <div>${place >= PER_PAGE ? `<em>${place + 1}</em>` : ""}<strong>${main}</strong><h3>${playerNameByIdHTML(id)}</h3><p>${shown === "games" ? "" : `<span>${perGame(main, own.games)}</span>`}${here ? "" : `<span>${t("Left the club")}</span>`}</p><ul>${others}</ul></div></li>`;
}

/** Contenu de la fenêtre, ou "" tant qu'aucun match n'est compté. */
export function clubTotalsHTML(career, team) {
  const { players } = clubRecords(career, team.id);
  const ids = Object.keys(players).filter((id) => findPerson(id)?.person);
  if (!ids.length) return "";
  const record = Object.fromEntries(Object.keys(STATS).map((k) => [k, Math.max(...ids.map((id) => players[id][k]))]));
  const top = ids.sort((a, b) => players[b][shown] - players[a][shown] || players[b].games - players[a].games);
  page = Math.min(page, Math.ceil(top.length / PER_PAGE) - 1);
  // Première page : le podium. Ensuite, le classement de gauche à droite.
  const places = page ? STAND.map((_, i) => page * PER_PAGE + i) : STAND;
  const tabs = Object.entries(STATS).map(([k, label]) => `<button type="button" data-total="${k}" aria-pressed="${k === shown}">${t(label)}</button>`).join("");
  return `<header><h2>${t("Club totals")}</h2><div class="seg-pills">${tabs}</div>${pagerHTML("total-page", page, Math.ceil(top.length / PER_PAGE))}<button type="button" class="btn btn--quiet" data-fold-close>${t("Close")}</button></header>
    <ol class="podium">${places.filter((i) => top[i]).map((i) => standHTML(team, top[i], i, players, record)).join("")}</ol>`;
}

/** Changer de statistique ou de page sans fermer la fenêtre. */
export function initClubTotals(/** @type {HTMLElement} */ el, /** @type {() => any} */ currentTeam) {
  el.addEventListener("click", (e) => {
    const key = e.target.closest?.("[data-total]")?.dataset.total, to = e.target.closest?.("[data-total-page]")?.dataset.totalPage;
    if (!key && to == null) return;
    page = Number(to ?? 0);
    shown = key ?? shown;
    el.querySelector("#hall-totals .fold-body").innerHTML = clubTotalsHTML(state.career, currentTeam());
    el.querySelector(key ? `[data-total="${key}"]` : `[data-total-page="${to}"]`)?.focus();
  });
}

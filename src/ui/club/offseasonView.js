// Menu de fin de saison (Gauthier, 26/12/2026) : il s'ouvre après le bilan animé et remplace l'accueil jusqu'au début de la saison.
// L'effectif de la saison jouée à gauche, puis offres et contrats, messages, news et réseaux. Lecture seule : chaque bouton mène à son action.
import { state, teamById } from "../../app/state.js";
import { worldsRace } from "../../domain/competition/season/qualification.js";
import { liveRun } from "../../app/liveSeason.js";
import { lastSeason } from "../../app/career.js";
import { esc, formatMoney, ordinal, sortByPoints, topText } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { overall } from "../../infra/persistence/loader.js";
import { placeRange } from "../../domain/competition/placeRange.js";
import { noteOf } from "../../domain/competition/match/stats.js";
import { findPerson } from "../../domain/history/people.js";
import { seasonYear } from "../../domain/history/honours.js";
import { mustAcceptOffers, pendingOffers, pendingRenewals } from "../../domain/market/transfers.js";
import { waitingPlayers } from "../../domain/career/inbox.js";
import { faceHTML, faceThen } from "../components/face.js";
import { foldButton } from "../components/fit.js";
import { playerNameHTML } from "../components/flag.js";
import { logoHTML } from "../components/logo.js";
import { teamLinkHTML } from "../components/teamLink.js";
import { summerCupsHTML } from "../season/offCircuitView.js";
import { rosterGroups } from "./teamSheet.js";
import { summaryHTML } from "./homeView.js";
import { mailText, senderName } from "./inboxView.js";
import { newsLineHTML, newsList, postLineHTML } from "./newsView.js";
import { restartButtonHTML } from "./restartView.js";
import { todos } from "./todoView.js";

/** Entre deux saisons : la dernière est finie, la suivante n'a pas commencé. */
export const isOffseason = () => Boolean(state.career && !liveRun() && lastSeason()?.splits);

const ROWS = 3; // lignes par bloc
const count = (n, label) => (n ? `<span class="tag tag--new">${t(label, { n })}</span>` : "");

/** Ce que l'équipe a fait de mieux : place aux Worlds et Majors gagnés. */
function feats(result, team) {
  const at = result.worlds.qualifiedVia[team.id] ? result.worlds.ranking.indexOf(team.id) + 1 : 0;
  const worlds = at === 1 ? t("World champion") : at === 2 ? t("Worlds finalist") : at ? t("{place} at the Worlds", { place: topText(placeRange("worlds", at)) }) : t("Not at the Worlds");
  return [worlds, ...result.splits.filter((s) => s.major.ranking[0] === team.id).map((s) => t("{event} winner", { event: tr(s.major.name) }))].join(", ");
}

function squadHTML(result, team) {
  const race = worldsRace(result, state.teams);
  const rank = sortByPoints(race.teams.filter((x) => x.region === team.region), race.points).findIndex((x) => x.id === team.id) + 1;
  // Ceux qui ont joué le plus de manches pour le club, même partis depuis.
  const played = Object.entries(result.players ?? {}).filter(([, s]) => s.teamIds?.includes(team.id)).sort((a, b) => b[1].games - a[1].games).map(([id]) => id);
  const rows = (played.length ? played : rosterGroups(team).starters).slice(0, ROWS).map((id) => {
    const p = findPerson(id)?.person, s = result.players?.[id];
    if (!p) return "";
    const track = (p.track ?? []).map((x) => x[1]), before = track.at(-2), now = state.players[id]?.stats ? Math.round(overall(state.players[id])) : track.at(-1);
    const level = now == null ? "" : `<p>${t("Level")} ${before != null && before !== now ? `${before} → ` : ""}<b class="${before != null && now < before ? "is-down" : "is-up"}">${now}</b>${!team.playerIds.includes(id) ? `, ${t("left the club")}` : ""}</p>`;
    return `<li><span class="fx">${faceHTML(p, "xl", faceThen(result, id))}</span><div><header><h3>${playerNameHTML(p)}</h3><b>${noteOf(s)}</b></header><p>${t("{goals} goals, {saves} saves", { goals: s?.goals ?? 0, saves: s?.saves ?? 0 })}</p>${level}</div></li>`;
  }).join("");
  return `<section class="off-squad"><header><b>${ordinal(rank)}</b><div><h2>${t("in {region}, {n} points in {year}", { region: esc(team.region), n: result.totals[team.id] ?? 0, year: seasonYear(result.season) })}</h2><p>${feats(result, team)}</p></div>${restartButtonHTML()}</header><ul>${rows}</ul></section>`;
}

function dealsHTML(market) {
  const offers = pendingOffers(market), ends = pendingRenewals(market), free = market?.candidates?.length ? 1 : 0;
  const [first, ...others] = offers;
  const p = first && state.players[first.playerId], club = first && teamById(first.toTeamId);
  const big = p ? `<article class="off-offer"><span class="fx">${faceHTML(p, "xl")}</span><div><h3>${logoHTML(club)}<span>${t("{club} wants {player}", { club: teamLinkHTML(club), player: playerNameHTML(p) })}</span></h3>
      <p>${t("{fee}, and {salary} of salary saved", { fee: esc(formatMoney(first.fee)), salary: esc(formatMoney(first.salaryLeft ?? 0)) })}</p>
      <div class="actions"><button type="button" class="btn btn--primary" data-roster="accept" data-id="${esc(first.id)}">${t("Accept")}</button>${mustAcceptOffers(market) ? "" : `<button type="button" class="btn btn--quiet" data-roster="refuse" data-id="${esc(first.id)}">${t("Refuse")}</button>`}</div></div></article>` : "";
  const row = (person, text, action) => `<li><span class="fx">${faceHTML(person, "xl")}</span><div><b>${playerNameHTML(person)}</b><p>${text}</p></div>${action}</li>`;
  const go = (label) => `<button type="button" class="btn btn--quiet" data-goto-tab="market">${label}</button>`;
  const rows = [
    ...ends.map((r) => row(state.players[r.playerId], t("Contract ended"), `<button type="button" class="btn btn--quiet" data-renew="${esc(r.playerId)}">${t("Extend")}</button>`)),
    ...others.map((o) => row(state.players[o.playerId], t("Offer from {club}", { club: teamLinkHTML(o.toTeamId) }), go(t("See")))),
    ...(free ? [`<li><div><b>${t("Your roster is incomplete")}</b><p>${t("Pick a recruit or buy a player.")}</p></div>${go(t("Recruit"))}</li>`] : []),
  ];
  // « Voir plus » prend la place d'une ligne : la grande carte garde ses boutons.
  const room = big ? 2 : 4, max = rows.length > room ? room - 1 : room, more = rows.length - max;
  return `<section class="tile off-block"><header><h2>${t("Offers and contracts")}</h2>${count(offers.length + ends.length + free, "{n} to settle")}</header>${big}
      ${rows.length ? `<ul class="off-rows">${rows.slice(0, max).join("")}</ul>` : ""}${more > 0 ? go(t("See {n} more", { n: more })) : ""}${big || rows.length ? "" : `<p class="hint">${t("Everything is settled. The transfer window stays open until you finish it.")}</p>${go(t("Go to the transfer window"))}`}</section>`;
}

function mailsHTML(team) {
  const { career } = state;
  const waits = new Set(waitingPlayers(career, team));
  const fresh = (career.inbox ?? []).filter((m) => m.season === career.season || waits.has(m));
  const list = [...fresh.filter((m) => m.from === "player"), ...fresh.filter((m) => m.from !== "player")].sort((a, b) => Number(waits.has(b)) - Number(waits.has(a)));
  const rows = list.slice(0, ROWS).map((m) => {
    const p = m.playerId ? findPerson(m.playerId)?.person : null;
    const open = m.dilemma ? !m.outcome : m.open && m.topic && !m.said;
    return `<li>${p ? `<span class="fx">${faceHTML(p, "xl")}</span>` : `<span class="initial">${esc(senderName(m)[0].toUpperCase())}</span>`}<div><b>${p ? playerNameHTML(p) : esc(senderName(m))}</b><p>${mailText(m)}</p></div><button type="button" class="btn btn--quiet" data-write="${esc(m.id)}">${t(open ? "Reply" : "Read")}</button></li>`;
  }).join("");
  return `<section class="tile off-block"><header><h2>${t("Player messages")}</h2>${count(waits.size, "{n} waiting")}</header>${rows ? `<ul class="off-rows is-roomy">${rows}</ul>` : `<p class="hint">${t("No message yet.")}</p>`}</section>`;
}

/** Contenu complet de l'accueil entre deux saisons. */
export function offseasonHTML(team) {
  const result = lastSeason(), { career } = state;
  const club = teamById(result.userTeamId) ?? team; // club dirigé cette saison-là
  const year = seasonYear(career.season), left = todos(team).filter((x) => x.tab).length;
  const news = newsList().slice(0, ROWS).map(newsLineHTML).join(""), feed = (career.feed ?? []).slice(0, ROWS).map((p, i) => postLineHTML(p, i, true)).join("");
  return `<div class="off"><div class="off-left">${squadHTML(result, club)}${summerCupsHTML()}</div>${dealsHTML(career.market)}${mailsHTML(team)}
      <section class="tile off-block"><header><h2>${t("News")}</h2><button type="button" class="btn btn--quiet" data-news-all>${t("Read everything")}</button></header><ul class="off-news">${news}</ul></section>
      <section class="tile off-block"><header><h2>${t("Social media")}</h2></header>${feed ? `<ul class="news-posts">${feed}</ul>` : `<p class="hint">${t("Fans react after each event.")}</p>`}</section>
      <footer><p>${left ? t(left > 1 ? "<b>{n} things left to settle</b> before {year}." : "<b>One thing left to settle</b> before {year}.", { n: left, year }) : t("<b>Everything is ready</b> for {year}.", { year })}</p>
        <button type="button" class="btn btn--quiet" data-rewind>${t("Watch the {year} recap", { year: seasonYear(result.season) })}</button>${foldButton("year-details", t("Season details"))}<button type="button" class="btn btn--quiet" data-goto-tab="market">${t("Go to the transfer window")}</button></footer></div>
    <dialog id="year-details" class="fold"><div class="fold-body"><button type="button" class="btn btn--quiet fold-close" data-fold-close>${t("Close")}</button>${summaryHTML(result, club)}</div></dialog>`;
}

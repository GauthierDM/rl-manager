// Écrans de l'Utopia Cup, identifiant « challengers » (maquettes choisies par Gauthier, 28/12/2026) : phase suisse à côté du match et dans la fenêtre du bracket,
// victoire en plein écran, fin de la Coupe. Une ligne de match = { id, round, a, b, scoreA, scoreB, winnerId } (app/liveSeason.js).
import { state, teamById } from "../../app/state.js";
import { liveRun } from "../../app/liveSeason.js";
import { esc, formatMoney, ordinal, rangeText } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { eventRange } from "../../domain/competition/placeRange.js";
import { CUP_NAME } from "../../domain/rules/cupName.js";
import { cupIncome, cupSponsorOf } from "../../domain/competition/season/cupMoney.js";
import { CHALLENGERS_ROUNDS, CHALLENGERS_SIZE, CHALLENGERS_THROUGH } from "../../domain/competition/tournament/formats/challengers.js";
import { bySwissPlace } from "../../domain/competition/tournament/swiss.js";
import { isRankedTeam } from "../../domain/clubs/myTeam.js";
import { lineupIds } from "../../domain/clubs/lineup.js";
import { seasonYear } from "../../domain/history/honours.js";
import { isOrg } from "../../domain/players/players.js";
import { MY_TEAM_PRO, ORG_PRIZE_SHARE } from "../../domain/rules/economy.js";
import { trophySvg } from "../components/cupTrophy.js";
import { faceHTML } from "../components/face.js";
import { logoHTML } from "../components/logo.js";
import { matchCardHTML } from "../components/matchCard.js";
import { teamLinkHTML } from "../components/teamLink.js";

const sponsorLine = (season = state.career.season) => {
  const sponsor = cupSponsorOf(state.career, season);
  return sponsor ? sponsor.brands.join(" & ") : "";
};

/** Titre de la fenêtre du bracket. */
export const cupTitleHTML = () => `${trophySvg(2.7)}${esc(t(CUP_NAME.full))}`;
export const cupPresentedHTML = () => (sponsorLine() ? `<p class="cup-by">${t("Presented by {brands}", { brands: esc(sponsorLine()) })}</p>` : "");

// ---------- Phase suisse ----------
/**
 * Classement de la phase suisse, départagé comme par le moteur : victoires, victoires des adversaires, tête de série.
 * @param {string[]} field équipes, dans l'ordre des têtes de série
 */
function swissPlacings(lines, field) {
  const rec = Object.fromEntries(field.map((id, seed) => [id, { id, seed, w: 0, l: 0, buchholz: 0, met: [], rounds: {} }]));
  for (const m of lines) {
    for (const [id, other, score, against] of [[m.a, m.b, m.scoreA, m.scoreB], [m.b, m.a, m.scoreB, m.scoreA]]) {
      const r = rec[id];
      r[m.winnerId === id ? "w" : "l"]++;
      r.met.push(other);
      r.rounds[m.round] = { other, score, against, won: m.winnerId === id };
    }
  }
  for (const r of Object.values(rec)) r.buchholz = r.met.reduce((sum, id) => sum + rec[id].w, 0);
  return Object.values(rec).sort(bySwissPlace);
}
const fieldOf = (lines, field) => field ?? liveRun()?.run?.challengers?.field ?? [...new Set(lines.flatMap((m) => [m.a, m.b]))];

/** À côté du match : les 32 équipes, rangées par bilan. Seulement les rondes finies, pour comparer des bilans égaux. */
export function cupSwissPanelHTML(lines, upcoming, uid) {
  const round = upcoming[0]?.round;
  const done = round ? lines.filter((m) => m.round < round) : lines;
  const played = Math.max(0, ...done.map((m) => m.round));
  /** @type {Record<string, any[]>} */
  const bands = {};
  for (const r of swissPlacings(done, fieldOf([...lines, ...upcoming]))) (bands[`${r.w}-${r.l}`] ??= []).push(r);
  const chip = ({ id }) => `<li${id === uid ? ` class="is-mine"` : ""} title="${esc(teamById(id)?.name ?? id)}">${logoHTML(teamById(id))}${teamLinkHTML(id)}</li>`;
  const text = `${played ? t(played === 1 ? "After 1 round of {total}." : "After {n} rounds of {total}.", { n: played, total: CHALLENGERS_ROUNDS }) : t("{total} rounds for everyone.", { total: CHALLENGERS_ROUNDS })} ${t("The first {n} reach the quarterfinals.", { n: CHALLENGERS_THROUGH })}`;
  return `<aside class="flow-bracket cup-panel">
      <header>${trophySvg(2.6)}<div><h3>${t("Swiss stage")}</h3><p>${text}</p></div><button class="btn btn--quiet" data-act="bracket">${t("Full bracket")}</button></header>
      ${Object.entries(bands).map(([record, list], i) => `<section class="cup-band${i || !played ? "" : " is-top"}"><b>${record}</b><ul>${list.map(chip).join("")}</ul></section>`).join("")}
    </aside>`;
}

/** Tableau complet : une ligne par équipe, une case par ronde. @param {string[]} [season] équipes d'une saison passée */
export function cupSwissTableHTML(lines, uid, season) {
  const rounds = Array.from({ length: CHALLENGERS_ROUNDS }, (_, i) => i + 1);
  const cell = (m) => {
    if (!m) return "<td></td>";
    const name = teamById(m.other)?.name ?? m.other;
    return `<td><span class="cup-cell${m.won ? " is-won" : ""}" title="${esc(name)}">${logoHTML(teamById(m.other))}<span class="sr-only">${esc(name)}</span>${m.score}-${m.against}</span></td>`;
  };
  const rows = swissPlacings(lines, fieldOf(lines, season)).map((r, i) => {
    const team = teamById(r.id);
    return `<tr class="${[r.id === uid && "is-mine", i === CHALLENGERS_THROUGH - 1 && "is-last-in"].filter(Boolean).join(" ")}"><td>${i + 1}</td><td>${logoHTML(team)}<b>${teamLinkHTML(team)}</b></td><td>${esc(team?.region ?? "")}</td>${rounds.map((n) => cell(r.rounds[n])).join("")}<td>${r.w}-${r.l}</td></tr>`;
  });
  const half = CHALLENGERS_SIZE / 2;
  const table = (list) => `<table><thead><tr><th><span class="sr-only">${t("Rank")}</span></th><th>${t("Team")}</th><th><span class="sr-only">${t("Region")}</span></th>${rounds.map((n) => `<th>R${n}</th>`).join("")}<th><span class="sr-only">${t("W-L")}</span></th></tr></thead><tbody>${list.join("")}</tbody></table>`;
  return `<div class="cup-swiss">${table(rows.slice(0, half))}${table(rows.slice(half))}</div><p class="cup-note">${t("The first {n} play the quarterfinals. In copper: series won against the team shown.", { n: CHALLENGERS_THROUGH })}</p>`;
}

// ---------- Fin de la Coupe ----------
/** Ce que la place rapporte au club, ligne par ligne. Sans org, tout va aux joueurs. */
function incomeOf(team, place) {
  const share = isRankedTeam(team.id) ? MY_TEAM_PRO.prizeShare : isOrg(team) ? ORG_PRIZE_SHARE : 1;
  return cupIncome(state.career, state.career.season, place, share);
}
const isClub = (team) => isOrg(team) || isRankedTeam(team.id);
const countText = (n, one, many) => (n === 1 ? t(one) : t(many, { n }));

/**
 * @param {{ data: any, lines: any[], uid: string, title: string, actions: string, news: string, bracket: string, last: any }} x
 *   lines : matchs de la Coupe ; news : ce qui demande une réponse ou s'est passé cette semaine ; last : dernier match du club
 */
export function cupEndHTML({ data, lines, uid, title, actions, news, bracket, last }) {
  const place = data.ranking.indexOf(uid), size = data.ranking.length, team = teamById(uid);
  const mine = lines.filter((m) => m.a === uid || m.b === uid), won = mine.filter((m) => m.winnerId === uid).length;
  const top = place > 0
    ? `<div class="cup-place"><b>${rangeText(eventRange("challengers", data, place + 1))}</b><p>${t("of {n}, {wins} and {losses}", { n: size, wins: countText(won, "1 win", "{n} wins"), losses: countText(mine.length - won, "1 loss", "{n} losses") })}</p></div>`
    : `<div class="cup-place is-won">${trophySvg(9)}<p>${place ? t("{team} win the {cup}", { team: teamLinkHTML(data.ranking[0]), cup: esc(t(CUP_NAME.full)) }) : t("{rank} of {n}", { rank: ordinal(1), n: size })}</p></div>`;
  const money = place < 0 ? null : incomeOf(team, place);
  const line = (label, amount) => (Math.round(amount) > 0 ? `<div><dt>${label}</dt><dd>${formatMoney(Math.round(amount))}</dd></div>` : "");
  const income = money ? `<h3>${t(isClub(team) ? "What the club receives" : "What your players share")}</h3>
    <dl class="cup-income">${line(t("TV rights"), money.tv)}${line(`${t("Sponsors")}, ${esc(sponsorLine())}`, money.sponsor)}${line(t("Share of the prize money"), money.prize)}${line(t(place ? "Result bonus" : "Winner's bonus"), money.bonus)}<div class="is-total"><dt>${t("Total")}</dt><dd>${formatMoney(Math.round(money.total))}</dd></div></dl>` : "";
  const lastMatch = place > 0 && last ? `<h3>${t("Last match")}</h3>${matchCardHTML({ ...last, teamA: last.a, teamB: last.b }, uid)}` : "";
  const rows = data.ranking.map((id, i) => {
    const x = teamById(id);
    return `<li class="${[id === uid && "is-mine", i < CHALLENGERS_THROUGH && "is-in", i === CHALLENGERS_THROUGH - 1 && "is-last-in"].filter(Boolean).join(" ")}"><span>${rangeText(eventRange("challengers", data, i + 1))}</span>${logoHTML(x)}<b>${teamLinkHTML(x)}</b><small>${esc(x?.region ?? "")}</small><em>${formatMoney(Math.round((id === uid ? incomeOf(x, i) : cupIncome(state.career, state.career.season, i, ORG_PRIZE_SHARE)).total))}</em></li>`;
  }).join("");
  return `<div class="mx mx-end is-cup"><header><h2>${title}</h2>${actions}</header><section class="mx-box">${top}${income}${lastMatch}</section>
    <section class="mx-box cup-ranking"><h3>${t("Final ranking")}</h3><ol style="--rows:${size / 2}">${rows}</ol></section><section class="mx-box">${bracket}${news}</section></div>`;
}

/** Victoire, en plein écran. @param {any[]} lines matchs de la Coupe */
export function cupWinHTML(team, lines) {
  const final = lines.find((m) => m.id === "final"), first = final.a === team.id;
  const people = lineupIds(team, state.players).map((id) => state.players[id]);
  const score = first ? [final.scoreA, final.scoreB] : [final.scoreB, final.scoreA];
  const brands = sponsorLine(), edition = `${t(CUP_NAME.full)} ${seasonYear(state.career.season)}`;
  const facts = [
    t("{score} in the final against {team}.", { score: score.join("-"), team: esc(teamById(first ? final.b : final.a)?.name ?? "") }),
    isClub(team) ? t("The club receives {money}.", { money: formatMoney(Math.round(incomeOf(team, 0).total)) }) : "",
  ].join(" ");
  return `<form method="dialog"><div class="cup-win-trophy">${trophySvg(35)}</div>
    <section><h2>${t("{cup} winners!", { cup: esc(t(CUP_NAME.full)) })}</h2><p>${esc(brands ? t("{event}, presented by {brands}", { event: edition, brands }) : edition)}</p><div class="cup-win-faces">${people.map((p) => `<span class="fx">${faceHTML(p, "xl")}</span>`).join("")}</div></section>
    <footer><div><b>${people.map((p) => esc(p.name)).join(", ")}</b><p>${facts}</p></div><button class="btn btn--primary" autofocus>${t("Continue")}</button></footer></form>`;
}

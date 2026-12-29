// @ts-check
// Écrans de l'Esports World Cup (maquettes choisies par Gauthier, 29/12/2026) : l'étape en cours et ce que rapporte le prochain match,
// puis la victoire en « chèque ». Les gains sont ceux de EVENT_PRIZES (rules/economy.js).
import { state, teamById } from "../../app/state.js";
import { isRankedTeam } from "../../domain/clubs/myTeam.js";
import { lineupIds } from "../../domain/clubs/lineup.js";
import { seasonYear } from "../../domain/history/honours.js";
import { isOrg } from "../../domain/players/players.js";
import { ewcVenue } from "../../domain/regions/ewcCities.js";
import { EVENT_PRIZES, MY_TEAM_PRO, ORG_PRIZE_SHARE } from "../../domain/rules/economy.js";
import { esc, formatMoney } from "../../shared/format.js";
import { getLang, t, tr } from "../../shared/i18n/i18n.js";
import { ewcTrophySvg } from "../components/ewcTrophy.js";
import { faceHTML } from "../components/face.js";

/** Part du prix qui va au club ; le reste va aux joueurs et au coach (app/seasonRewards.js, payEvent). */
const clubShare = (/** @type {any} */ team) => (isRankedTeam(team.id) ? MY_TEAM_PRO.prizeShare : isOrg(team) ? ORG_PRIZE_SHARE : 0);

const STAGE_HELP = {
  ewcLcq: "8 teams, one place in the tournament. {money} in prizes.",
  groups: "Two groups of 8: 2 losses and you are out. {money} in prizes.",
  playoffs: "8 teams, single elimination. {money} in prizes.",
};

/** Pire place possible après une victoire puis une défaite (0 : hors du tournoi), et ce que chacune veut dire. */
const STAKES = /** @type {[RegExp, number, string, number, string][]} */ ([
  [/^e[qs]\d$/, 0, "One step closer to the tournament", 0, "Out of the Esports World Cup"],
  [/^ef$/, 16, "Place in the groups", 0, "Out of the Esports World Cup"],
  [/^[AB]-u\d$/, 12, "Upper bracket of the group", 16, "Second chance in the lower bracket"],
  [/^[AB]-us\d$/, 8, "Place in the playoffs", 12, "Second chance in the lower bracket"],
  [/^[AB]-l1[ab]$/, 12, "One win away from the playoffs", 16, "Out of the tournament"],
  [/^[AB]-l2[ab]$/, 8, "Place in the playoffs", 12, "Out of the tournament"],
  [/^qf\d$/, 4, "Place in the semifinals", 8, "Out of the tournament"],
  [/^sf\d$/, 2, "Place in the final", 4, "Match for third place"],
  [/^third$/, 3, "Third place", 4, "Fourth place"],
  [/^final$/, 1, "Esports World Cup champions", 2, "Second place"],
]);
/** Matchs qui fixent la place : le montant n'est plus un minimum. */
const isSettled = (/** @type {string} */ id, /** @type {boolean} */ won) => /^(third|final)$/.test(id) || (!won && /^([AB]-l|qf)/.test(id));

/** Ce que rapportent une victoire et une défaite au prochain match. @returns {{ won: boolean, amount: number, settled: boolean, text: string }[]} */
export function stakesOf(/** @type {string} */ matchId, /** @type {any} */ team) {
  const row = STAKES.find(([re]) => re.test(matchId));
  if (!row) return [];
  const share = clubShare(team) || 1; // sans club : la somme que se partagent les joueurs
  const [, win, winText, lose, loseText] = row;
  return [{ won: true, place: win, text: winText }, { won: false, place: lose, text: loseText }]
    .map(({ won, place, text }) => ({ won, amount: (EVENT_PRIZES.ewc[place - 1] ?? 0) * share, settled: isSettled(matchId, won), text }));
}

function stakesHTML(/** @type {string} */ matchId, /** @type {any} */ team) {
  const club = clubShare(team) > 0;
  const boxes = stakesOf(matchId, team).map((x) => {
    const money = formatMoney(x.amount);
    const amount = !x.amount ? t("No prize money") : t(x.settled ? (club ? "{money} for the club" : "{money} for the players") : club ? "At least {money} for the club" : "At least {money} for the players", { money });
    return `<div${x.won ? ` class="is-win"` : ""}><small>${t(x.won ? "Win" : "Lose")}</small><b>${amount}</b><span>${t(x.text)}</span></div>`;
  });
  return boxes.length ? `<div class="ewc-stakes">${boxes.join("")}</div>` : "";
}

/**
 * Panneau à côté du match : l'étape en cours, son tableau, et l'enjeu du prochain match.
 * @param {{ stage: string, title: string, body: string, next: string | null, uid: string }} x next : id du prochain match du club
 */
export function ewcPanelHTML({ stage, title, body, next, uid }) {
  const total = EVENT_PRIZES.ewc.reduce((a, b) => a + b, 0);
  return `<aside class="flow-bracket ewc-panel">
      <header>${ewcTrophySvg(4.2)}<div><h3>${title}</h3><p>${t(STAGE_HELP[/** @type {keyof typeof STAGE_HELP} */ (stage)] ?? "", { money: formatMoney(total) })}</p></div><button class="btn btn--quiet" data-act="bracket">${t("Full bracket")}</button></header>
      ${body}${next ? stakesHTML(next, teamById(uid)) : ""}
    </aside>`;
}

/** Victoire en plein écran : le montant, son partage, puis le trio. @param {any} team @param {any[]} lines matchs du tournoi */
export function ewcWinHTML(team, lines) {
  const { career } = state, prize = EVENT_PRIZES.ewc[0], share = clubShare(team);
  const final = lines.find((m) => m.id === "final"), first = final.a === team.id;
  const score = first ? `${final.scoreA}-${final.scoreB}` : `${final.scoreB}-${final.scoreA}`;
  const other = esc(teamById(first ? final.b : final.a)?.name ?? ""), venue = ewcVenue(career, career.season);
  const people = lineupIds(team, state.players).map((id) => state.players[id]);
  const part = (/** @type {number} */ x, /** @type {string} */ label, cls = "") => (x > 0 ? `<div class="${cls}" style="flex-grow:${x}"><b>${formatMoney(prize * x)}</b><span>${t(label, { n: Math.round(100 * x) })}</span></div>` : "");
  return `<form method="dialog"><header>${ewcTrophySvg(15.2)}<div><h2>$${(prize * 1000).toLocaleString(getLang() === "fr" ? "fr-FR" : "en-US")}</h2><p>${t("{team} win the {year} Esports World Cup", { team: esc(team.name), year: seasonYear(career.season) })}</p></div></header>
    <div class="ewc-split">${part(share, "To the club ({n} %)", "is-club")}${part(1 - share, "To the players and staff ({n} %)")}</div>
    <div class="ewc-faces">${people.map((p) => `<span class="fx">${faceHTML(p, "xl")}</span>`).join("")}</div>
    <footer><div><b>${people.map((p) => esc(p.name)).join(", ")}</b><p>${venue ? t("{score} in the final against {team}, in {city}.", { score, team: other, city: esc(tr(venue.city)) }) : t("{score} in the final against {team}.", { score, team: other })}</p></div><button class="btn btn--primary" autofocus>${t("Continue")}</button></footer></form>`;
}

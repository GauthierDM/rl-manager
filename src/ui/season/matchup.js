// Avant un match, sur ordinateur : trois affichages au choix (réglage « matchLayout », shared/prefs.js), tous sans défilement.
//   1 : le bandeau ; 2 : face à face (par défaut) ; 3 : l'arène. Sur petit écran, seasonFlow.js garde ses blocs empilés.
import { state } from "../../app/state.js";
import { liveRun, coachImpact } from "../../app/liveSeason.js";
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { getPrefs } from "../../shared/prefs.js";
import { amateurPlayer } from "../../domain/competition/season/amateurs.js";
import { noteOf } from "../../domain/competition/match/stats.js";
import { lineupIds } from "../../domain/clubs/lineup.js";
import { assignedPosition, positionOf } from "../../domain/players/positions.js";
import { POSITIONS } from "../../domain/rules/playerRules.js";
import { overall } from "../../infra/persistence/loader.js";
import { faceHTML } from "../components/face.js";
import { foldButton, isPhone } from "../components/fit.js";
import { playerNameHTML } from "../components/flag.js";
import { logoHTML } from "../components/logo.js";
import { miniTabsHTML } from "../components/miniTabs.js";
import { tierClass } from "../components/teamLink.js";
import { kitAccent } from "../components/teamKit.js";

export const MATCH_LAYOUTS = { 1: "Banner", 2: "Face to face", 3: "Arena" };

const posOf = (p) => (p.role === "coach" ? null : p.contract ? assignedPosition(p) : positionOf(p));
/** Trio d'une équipe (amateurs compris), dans l'ordre des postes. */
function trioOf(team) {
  const ids = team.amateur ? team.playerIds : lineupIds(team, state.players);
  const rank = (p) => { const i = POSITIONS.list.indexOf(posOf(p)); return i < 0 ? 9 : i; };
  return ids.map((id) => state.players[id] ?? amateurPlayer(id)).filter(Boolean).sort((a, b) => rank(a) - rank(b));
}
/** Bande oblique : la note sur la couleur de son niveau, le bord à la couleur du club (Gauthier, 27/12/2026). */
const bandHTML = (p, team) => { const v = Math.round(overall(p)); return `<b class="mx-band ${tierClass(v)}" style="--club:${esc(kitAccent(team))}">${v}</b>`; };
const noteText = (p) => { const n = noteOf(liveRun()?.seasonStats?.[p.id]); return n === "-" ? "" : t("note {n}", { n }); };
const faces = (trio) => trio.map((p) => `<span class="fx">${faceHTML(p, "xl")}</span>`).join("");
const teamLine = (team, pressure) => {
  const impact = coachImpact(team, pressure);
  return `${t("Team rating {value}", { value: Math.round(team.rating) })}, ${t("Coach impact {value}", { value: `${impact >= 0 ? "+" : ""}${impact.toFixed(1)}` })}`;
};

/** Choix de l'affichage : trois petits boutons, retenus dans les réglages. */
const switchHTML = () => `<span class="mx-switch" role="group" aria-label="${t("Match screen")}">${Object.entries(MATCH_LAYOUTS).map(([k, label]) => `<button type="button" data-match-layout="${k}" aria-pressed="${String(getPrefs().matchLayout) === k}" title="${esc(t(label))}">${k}</button>`).join("")}</span>`;

const fold = (id, title, html) => (html ? `<dialog class="fold" id="${id}"><div class="fold-body"><header><h2>${title}</h2><button type="button" class="btn btn--quiet" data-fold-close>${t("Close")}</button></header>${html}</div></dialog>` : "");

/**
 * @param {{ mine: any, theirs: any, label: string, pressure: number, actions: string, plan: string, report: string, coach: string,
 *   roster: string, bracket: string, groups?: string, standings: string, last: string, hot: (id: string) => boolean }} x
 */
export function matchupHTML(x) {
  const [mine, theirs] = [trioOf(x.mine), trioOf(x.theirs)];
  const hot = (team) => (x.hot(team.id) ? ` <span class="flow-hot" title="${esc(t("This team plays well above its level during this event."))}">${t("In the zone")}</span>` : "");
  const info = [
    { key: "last", label: t("Last match"), html: x.last },
    { key: "bracket", label: "Bracket", html: x.bracket },
    { key: "groups", label: t("Groups"), html: x.groups ?? "" },
    { key: "standings", label: t("Standings"), html: x.standings },
  ];
  const layout = isPhone() ? "2" : String(getPrefs().matchLayout);
  if (layout === "1") {
    return `<div class="mx mx-1"><section class="mx-banner"><div class="mx-trio">${faces(mine)}</div>
        <div class="mx-centre"><div class="mx-label">${x.label} ${switchHTML()}</div><div class="mx-names">${logoHTML(x.mine)}<div><h2>${esc(x.mine.name)}</h2><small>${teamLine(x.mine, x.pressure)}${hot(x.mine)}</small></div><span class="flow-vs">vs</span><div><h2>${esc(x.theirs.name)}</h2><small>${teamLine(x.theirs, x.pressure)}${hot(x.theirs)}</small></div>${logoHTML(x.theirs)}</div>${x.actions}</div>
        <div class="mx-trio is-right">${faces(theirs)}</div></section>
      <section class="mx-box">${x.roster}${x.coach}</section><section class="mx-box">${x.plan}${x.report}</section><section class="mx-box">${miniTabsHTML("match", info)}</section></div>`;
  }
  if (layout === "3") {
    return `<div class="mx mx-3"><section class="mx-arena"><div class="mx-half">${faces(mine)}</div><div class="mx-half is-right">${faces(theirs)}</div>
        <header><h2>${esc(x.mine.name)} <b>${Math.round(x.mine.rating)}</b>${hot(x.mine)}</h2><div class="mx-label">${x.label} ${switchHTML()}</div><h2>${hot(x.theirs)}<b>${Math.round(x.theirs.rating)}</b> ${esc(x.theirs.name)}</h2></header>
        <div class="mx-card"><div>${logoHTML(x.mine)}<span class="flow-vs">vs</span>${logoHTML(x.theirs)}</div>${x.actions}</div></section>
      <section class="mx-dock"><div>${x.plan}</div><div>${x.report}</div><div class="mx-links">${foldButton("mx-coach", t("Coaching"))}${foldButton("mx-roster", t("Your roster"))}${foldButton("mx-standings", t("Standings"))}${x.last ? foldButton("mx-last", t("Last match")) : ""}<button type="button" class="btn btn--quiet" data-act="bracket">Bracket</button></div></section>
      ${fold("mx-coach", t("Coaching"), x.coach)}${fold("mx-roster", t("Your roster"), x.roster)}${fold("mx-standings", t("Standings"), x.standings)}${fold("mx-last", t("Last match"), x.last)}</div>`;
  }
  const rows = [0, 1, 2].map((i) => {
    const [p, o] = [mine[i], theirs[i]];
    const role = p && posOf(p) ? t(POSITIONS.label[posOf(p)]).split(" · ")[0] : "";
    const side = (y, cls, team) => (y ? `<div class="mx-man ${cls}"><span class="fx">${faceHTML(y, "xl")}</span>${bandHTML(y, team)}<div><h3>${y.contract || state.players[y.id] ? playerNameHTML(y) : esc(y.name)}</h3><small>${[role, noteText(y)].filter(Boolean).join(", ")}</small></div></div>` : `<div class="mx-man ${cls}"></div>`);
    return `<div class="mx-row">${side(p, "", x.mine)}${side(o, "is-right", x.theirs)}</div>`;
  }).join("");
  const plan = `<div class="mx-plan"><div class="mx-box">${x.plan}</div><div class="mx-box">${x.report}</div><div class="mx-box">${x.coach}</div></div>`;
  return `<div class="mx mx-2"><section class="mx-faces"><header><div>${logoHTML(x.mine)}<div><h2>${esc(x.mine.name)}</h2><small>${teamLine(x.mine, x.pressure)}${hot(x.mine)}</small></div></div><p>${x.label}</p><div class="is-right">${logoHTML(x.theirs)}<div><h2>${esc(x.theirs.name)}</h2><small>${teamLine(x.theirs, x.pressure)}${hot(x.theirs)}</small></div></div></header>${rows}</section>
    <section class="mx-side">${miniTabsHTML("match", [...(x.last ? [info[0]] : []), { key: "plan", label: t("Game plan"), html: plan }, ...info.slice(1), { key: "roster", label: t("Roster"), html: `<div class="mx-box">${x.roster}</div>` }])}
    <footer class="mx-box">${x.actions}${switchHTML()}</footer></section></div>`;
}

/** Fin d'un événement : ce qui s'est passé, le classement et le bracket côte à côte. */
export const eventEndHTML = ({ title, actions, tabs, ranking, bracket }) =>
  `<div class="mx mx-end"><header><h2>${title}</h2>${actions}</header><section class="mx-box">${miniTabsHTML("eventEnd", tabs)}</section><section class="mx-box">${ranking}</section><section class="mx-box">${bracket}</section></div>`;

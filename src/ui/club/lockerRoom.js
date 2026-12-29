// Haut de l'accueil : le vestiaire. Le coach dit ce qu'il reste à faire, le trio est devant ses casiers,
// puis la saison étape par étape et les news. Lecture seule.
import { state, teamById } from "../../app/state.js";
import { worldsRace } from "../../domain/competition/season/qualification.js";
import { liveRun, nextStep } from "../../app/liveSeason.js";
import { windowIsOpen } from "../../app/career.js";
import { SEASON_STEPS } from "../../domain/competition/season/seasonRunner.js";
import { seasonYear } from "../../domain/history/honours.js";
import { lineupIds } from "../../domain/clubs/lineup.js";
import { coachingOf } from "../../domain/clubs/coachInfluence.js";
import { assignedPosition } from "../../domain/players/positions.js";
import { POSITIONS, ROSTER } from "../../domain/rules/playerRules.js";
import { noteOf } from "../../domain/competition/match/stats.js";
import { overall } from "../../infra/persistence/loader.js";
import { esc, ordinal, rangeText, sortByPoints } from "../../shared/format.js";
import { CUP_NAME } from "../../domain/rules/cupName.js";
import { eventRange } from "../../domain/competition/placeRange.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { faceHTML } from "../components/face.js";
import { playerNameHTML } from "../components/flag.js";
import { injuryBadge } from "./homeView.js";
import { academyCircuit, academyOf } from "../../domain/academy/academy.js";
import { newsHTML } from "./newsView.js";
import { todos } from "./todoView.js";
import { tierClass } from "../components/teamLink.js";

function coachHTML(team) {
  const coach = team.coachId ? state.players[team.coachId] : null;
  const list = todos(team);
  const next = nextStep();
  const event = next && next.kind !== "window" ? tr(next.title) : null;
  const title = !list[0].tab ? t("The team is ready") : event ? t("Before {event}", { event }) : t("What to do now");
  const items = list.map((x) => `<li>${x.tab ? `<button type="button" data-goto-tab="${x.tab}"${x.urgent ? ` class="is-urgent"` : ""}>${esc(x.text)}</button>` : `<button type="button" data-play>${esc(x.text)}</button>`}</li>`).join("");
  return `<div class="room-coach">
      <section class="say"><h2>${title}</h2><ul>${items}</ul></section>
      ${coach ? `${faceHTML(coach, "xl")}<p class="room-who"><b>${playerNameHTML(coach)}</b><span>${t("Coach · {value} coaching", { value: Math.round(coachingOf(coach)) })}</span></p>` : `<p class="room-who"><span>${t("No coach")}</span></p>`}
    </div>`;
}

function lockerHTML(p, stats) {
  const note = noteOf(stats[p.id]);
  const role = p.role === "coach" ? t("Coach (plays)") : t(POSITIONS.label[assignedPosition(p)]).split(" · ")[0];
  return `<article class="locker">${faceHTML(p, "xl")}
      <div class="locker-tag"><h3>${playerNameHTML(p)}</h3><b class="locker-ovr ${tierClass(overall(p))}">${Math.round(overall(p))}</b><p>${role}${note === "-" ? "" : `, ${t("note {n}", { n: note })}`}${injuryBadge(p)}</p></div></article>`;
}

/** Tranche du club à une étape déjà jouée, ou null. */
function rangeAt(run, step, team) {
  const split = run?.splits?.[step.split - 1];
  const event = step.kind === "open" ? split?.opens?.find((o) => o.region === team.region && o.name.startsWith(`${step.title} `))
    : step.kind === "kickoff" ? run?.kickoff
    : step.kind === "major" ? split?.major
    : step.kind === "ewc" ? run?.ewc
    : step.kind === "challengers" ? run?.challengers
    : step.kind === "worlds" ? run?.worlds : null;
  const i = event?.ranking?.indexOf(team.id) ?? -1;
  return i < 0 ? null : eventRange(step.kind, event, i + 1);
}

const SHORT = { ewc: "EWC", lcq: "LCQ", challengers: CUP_NAME.short, worlds: "Worlds", promotion: "Play-offs" };
/** Étapes de la saison, avec la place du club dans celles déjà jouées. */
export function seasonRoadHTML(team) {
  const run = liveRun()?.run ?? null;
  const next = run?.stepIndex ?? 0;
  const at = SEASON_STEPS[next - 1]?.kind === "window" && windowIsOpen() ? next - 1 : next; // mercato encore ouvert
  const steps = SEASON_STEPS.map((step, i) => {
    const range = i < at ? rangeAt(run, step, team) : null;
    const now = i === at;
    const label = tr(SHORT[step.id] ?? step.title);
    const mark = range ? rangeText(range) : i < at && step.kind !== "window" ? "–" : "";
    return `<li class="${now ? "is-now" : i < at ? "is-done" : ""}"${now ? ` aria-current="step"` : ""}><i>${mark}</i><span>${label}</span></li>`;
  }).join("");
  return `<ol class="road">${steps}</ol>`;
}

/** Place dans la région, dès les premiers points : elle mène au classement. */
function rankHTML(team) {
  const run = liveRun()?.run;
  if (!run || !Object.values(run.totals).some((x) => x > 0)) return "";
  const { teams, points } = worldsRace(run, state.teams);
  const rank = sortByPoints(teams.filter((x) => x.region === team.region), points).findIndex((x) => x.id === team.id) + 1;
  return `<button type="button" class="btn btn--quiet" data-goto-tab="qualification">${t("{rank} in {region}", { rank: ordinal(rank), region: team.region })}</button>`;
}

/** Dernière place de l'académie cette saison : elle mène à sa page. */
function academyHTML(team) {
  const e = academyOf() && academyCircuit().events.findLast((x) => x.ranking.includes(team.id));
  return e ? `<button type="button" class="btn btn--quiet" data-goto-tab="academy">${t("Academy: {rank}, {event}", { rank: ordinal(e.ranking.indexOf(team.id) + 1), event: tr(e.title) })}</button>` : "";
}

function roadHTML(team, figures) {
  return `<section><header><h2>${t("Your {year} season", { year: seasonYear(state.career.season) })}</h2><div class="room-links">${rankHTML(team)}${academyHTML(team)}</div></header>${seasonRoadHTML(team)}<dl class="club-figures">${figures}</dl></section>`;
}

/** figures : chiffres du club (homeView.js) ; guide : première saison (todoView.js), s'il est encore ouvert. */
export function lockerRoomHTML(team, stats, figures, guide = "") {
  const trio = lineupIds(team, state.players).map((id) => state.players[id]).filter(Boolean);
  const order = POSITIONS.list;
  trio.sort((a, b) => order.indexOf(assignedPosition(a)) - order.indexOf(assignedPosition(b)));
  const empty = Array.from({ length: Math.max(0, ROSTER.starters - trio.length) }, () => `<article class="locker is-empty"><div class="locker-tag"><h3>${t("Free place")}</h3><button type="button" class="btn btn--secondary" data-goto-tab="market">${t("Recruit")}</button></div></article>`).join("");
  return `<div class="room">${coachHTML(team)}${trio.map((p) => lockerHTML(p, stats)).join("")}${empty}</div>
    <div class="room-below${guide ? " has-guide" : ""}">${roadHTML(team, figures)}${guide ? `<div class="room-guide">${guide}</div>` : ""}${newsHTML(guide ? 2 : 4)}</div>`;
}

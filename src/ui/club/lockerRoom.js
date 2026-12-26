// Haut de l'accueil : le vestiaire. Le coach dit ce qu'il reste à faire, le trio est devant ses casiers,
// puis la saison étape par étape et la place du club dans sa région. Lecture seule.
import { state, teamById } from "../../app/state.js";
import { liveRun, liveTotals, nextStep } from "../../app/liveSeason.js";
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
import { eventRange } from "../../domain/competition/placeRange.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { faceHTML } from "../components/face.js";
import { playerNameHTML } from "../components/flag.js";
import { logoHTML } from "../components/logo.js";
import { teamLinkHTML } from "../components/teamLink.js";
import { foldButton } from "../components/fit.js";
import { injuryBadge } from "./homeView.js";
import { latestPostsHTML } from "./inboxView.js";
import { todos } from "./todoView.js";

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
      <div class="locker-tag"><h3>${playerNameHTML(p)}</h3><b class="locker-ovr">${Math.round(overall(p))}</b><p>${role}${note === "-" ? "" : `, ${t("note {n}", { n: note })}`}${injuryBadge(p)}</p></div></article>`;
}

/** Tranche du club à une étape déjà jouée, ou null. */
function rangeAt(run, step, team) {
  const split = run?.splits?.[step.split - 1];
  const event = step.kind === "open" ? split?.opens?.find((o) => o.region === team.region && o.name.startsWith(`${step.title} `))
    : step.kind === "kickoff" ? run?.kickoff
    : step.kind === "major" ? split?.major
    : step.kind === "worlds" ? run?.worlds : null;
  const i = event?.ranking?.indexOf(team.id) ?? -1;
  return i < 0 ? null : eventRange(step.kind, event, i + 1);
}

const SHORT = { lcq: "LCQ", worlds: "Worlds" };
/** Étapes de la saison, avec la place du club dans celles déjà jouées. */
export function seasonRoadHTML(team) {
  const run = liveRun()?.run ?? null;
  const next = run?.stepIndex ?? 0;
  const at = SEASON_STEPS[next - 1]?.kind === "window" && windowIsOpen() ? next - 1 : next; // mercato encore ouvert
  const steps = SEASON_STEPS.map((step, i) => {
    const range = i < at ? rangeAt(run, step, team) : null;
    const now = i === at;
    const label = SHORT[step.id] ?? tr(step.title);
    const mark = range ? rangeText(range) : i < at && step.kind !== "window" ? "–" : "";
    return `<li class="${now ? "is-now" : i < at ? "is-done" : ""}"${now ? ` aria-current="step"` : ""}><i>${mark}</i><span>${label}</span></li>`;
  }).join("");
  return `<ol class="road">${steps}</ol>`;
}

function roadHTML(team, figures) {
  return `<section><h2>${t("Your {year} season", { year: seasonYear(state.career.season) })}</h2>${seasonRoadHTML(team)}<dl class="club-figures">${figures}</dl>${foldButton("home-history", t("History and titles"))}</section>`;
}

/** Troisième bloc : le guide de la première saison, sinon les réseaux. */
function newsHTML(guide) {
  if (guide) return `<div class="room-guide">${guide}</div>`;
  const posts = latestPostsHTML();
  return `<section class="room-posts"><h2>${t("Social media")}</h2>${posts ? `<ul>${posts}</ul>` : `<p class="hint">${t("Fans react after each event.")}</p>`}<button type="button" class="btn btn--quiet" data-goto-tab="inbox">${t("Messages and social media")}</button></section>`;
}

const AROUND = 2; // équipes montrées de chaque côté du club
function standingHTML(team) {
  const totals = liveTotals();
  const played = Object.values(totals).some((x) => x > 0);
  const list = sortByPoints(state.teams.filter((x) => x.region === team.region), Object.fromEntries(state.teams.map((x) => [x.id, totals[x.id] ?? 0])));
  const rank = list.findIndex((x) => x.id === team.id);
  const from = Math.max(0, Math.min(rank - AROUND, list.length - 2 * AROUND - 1));
  const rows = list.slice(from, from + 2 * AROUND + 1).map((x, i) => `<li${x.id === team.id ? ` class="is-mine"` : ""}><span>${from + i + 1}</span>${logoHTML(x)}<span>${teamLinkHTML(x)}</span><b>${played ? t("{n} pts", { n: totals[x.id] ?? 0 }) : Math.round(x.rating)}</b></li>`).join("");
  return `<section><h2>${played ? t("{rank} in {region}", { rank: ordinal(rank + 1), region: team.region }) : t("Team ratings in {region}", { region: team.region })}</h2><ol class="near">${rows}</ol></section>`;
}

/** figures : chiffres du club (homeView.js) ; guide : première saison (todoView.js), s'il est encore ouvert. */
export function lockerRoomHTML(team, stats, figures, guide = "") {
  const trio = lineupIds(team, state.players).map((id) => state.players[id]).filter(Boolean);
  const order = POSITIONS.list;
  trio.sort((a, b) => order.indexOf(assignedPosition(a)) - order.indexOf(assignedPosition(b)));
  const empty = Array.from({ length: Math.max(0, ROSTER.starters - trio.length) }, () => `<article class="locker is-empty"><div class="locker-tag"><h3>${t("Free place")}</h3><button type="button" class="btn btn--secondary" data-goto-tab="market">${t("Recruit")}</button></div></article>`).join("");
  return `<div class="room">${coachHTML(team)}${trio.map((p) => lockerHTML(p, stats)).join("")}${empty}</div>
    <div class="room-below">${roadHTML(team, figures)}${standingHTML(team)}${newsHTML(guide)}</div>`;
}

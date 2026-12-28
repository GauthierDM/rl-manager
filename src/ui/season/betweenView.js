// Écran entre deux tournois : ce qui s'est passé, où on en est, ce qui arrive (choix de Gauthier du 26/12/2026, « écran B1 »).
// Ouverture de saison et reprise après le mercato de mi-saison. Les boutons sont ceux de seasonFlow.js.
import { placedNameHTML } from "./eventPlace.js";
import { state, teamById } from "../../app/state.js";
import { liveRun } from "../../app/liveSeason.js";
import { lastSeason } from "../../app/world.js";
import { esc, formatMoney, ordinal, sortByPoints, topText } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { seasonYear } from "../../domain/history/honours.js";
import { seasonRecap } from "../../domain/history/seasonRecap.js";
import { worldsBonusRegion, worldsRace } from "../../domain/competition/season/qualification.js";
import { WORLDS_BONUS_SLOTS } from "../../domain/competition/season/config.js";
import { teamGoal } from "../../domain/clubs/objectives.js";
import { teamRating } from "../../domain/clubs/lineup.js";
import { fatigueOf } from "../../domain/clubs/teamLife.js";
import { moraleOf } from "../../domain/players/morale.js";
import { faceHTML } from "../components/face.js";
import { logoHTML } from "../components/logo.js";
import { playerNameHTML } from "../components/flag.js";
import { teamLinkHTML } from "../components/teamLink.js";
import { rosterGroups } from "../club/teamSheet.js";
import { seasonRoadHTML } from "../club/lockerRoom.js";

const SHOWN = 5;
const trioOf = (team) => rosterGroups(team).starters.map((id) => state.players[id]).filter(Boolean);
const facesHTML = (people, cls = "") => `<div class="gap-faces ${cls}">${people.map((p) => `<span class="fx">${faceHTML(p, "xl")}</span>`).join("")}</div>`;

/** Gauche : le vainqueur du dernier grand tournoi et les places du club ; en toute première saison, l'objectif. */
function pastHTML(team) {
  const run = liveRun()?.run;
  const split = run?.splits?.filter((s) => s.major).at(-1);
  const last = lastSeason();
  const source = split ? { ...run, splits: [split] } : last;
  if (!source) {
    const coach = state.players[team.coachId];
    return `<article class="gap-panel is-past">${facesHTML(coach ? [coach] : trioOf(team), coach ? "is-solo" : "")}<div><h2>${t("Your goal this season")}</h2><p>${esc(tr(teamGoal(team, state.teams, state.players)))}</p>
      <section><h3>${t("Your means")}</h3><ul class="gap-events is-three"><li><b>${esc(formatMoney(Math.round(state.career.budgets[team.id] ?? 0)))}</b>${t("in the bank")}</li><li><b>${Math.round(teamRating(team, state.players))}</b>${t("Team rating")}</li>${state.career.office ? `<li><b>${state.career.office.confidence} %</b>${t("board trust")}</li>` : ""}</ul></section></div></article>`;
  }
  const winner = teamById(split ? split.major.ranking[0] : last.champion);
  const recap = seasonRecap({ players: {}, totals: {}, ...source }, team, state.teams);
  const events = split ? recap.events.slice(0, -1) : recap.events.filter((e) => e.kind !== "open");
  const title = split ? t("{team} win {event}", { team: teamLinkHTML(winner), event: placedNameHTML(split.major.name) }) : t("{team} are world champions {year}", { team: teamLinkHTML(winner), year: seasonYear(last.season) });
  return `<article class="gap-panel is-past">${winner && !winner.amateur ? facesHTML(trioOf(winner)) : ""}<div><h2>${title}</h2>
      <section><h3>${split ? t("Your split {n}", { n: split.split }) : t("Your {year} season", { year: seasonYear(last.season) })}</h3><ul class="gap-events">${events.map((e) => `<li class="${e.range ? "" : "is-out"}"><b>${e.range ? topText(e.range) : t("Absent")}</b>${esc(tr(e.name))}</li>`).join("")}</ul></section></div></article>`;
}

/** Milieu : la course aux Worlds de la région, ou les notes d'équipe tant qu'aucun point n'est joué. */
function raceHTML(team) {
  const run = liveRun()?.run;
  const { teams, points: totals } = run ? worldsRace(run, state.teams) : { teams: state.teams, points: {} };
  const region = teams.filter((x) => x.region === team.region);
  const started = region.some((x) => totals[x.id] > 0);
  const value = (x) => (started ? totals[x.id] ?? 0 : Math.round(teamRating(x, state.players)));
  const list = started ? sortByPoints(region, totals) : [...region].sort((a, b) => value(b) - value(a));
  const at = list.findIndex((x) => x.id === team.id);
  // Même quota que l'onglet Qualification, place bonus comprise.
  const byRegion = Object.fromEntries((run?.regions ?? []).map((r) => [r, state.teams.filter((x) => x.region === r)]));
  const bonus = run && worldsBonusRegion(run, byRegion) === team.region ? WORLDS_BONUS_SLOTS : 0;
  const quota = started ? (run.worldsQuota?.[team.region] ?? 0) + bonus : 0;
  const inside = at < quota;
  const other = list[inside ? quota : quota - 1];
  const gap = other ? Math.abs(value(list[at]) - value(other)) : 0;
  const title = !started ? t("{rank} team in {region}", { rank: ordinal(at + 1), region: team.region })
    : t(inside ? "You are in for the Worlds, {n} points ahead" : "You are {n} points from the Worlds", { n: gap });
  const head = Math.max(SHOWN, Math.min(quota, 6));
  const rows = [...new Set([...list.slice(0, head), list[at], ...(at < head ? [list[head]] : [])])].filter(Boolean);
  const max = Math.max(...rows.map(value), 1);
  const bars = rows.map((x) => {
    const i = list.indexOf(x);
    return `<li class="${[x.id === team.id && "is-mine", i < quota && "is-in"].filter(Boolean).join(" ")}">${logoHTML(x)}<div><span>${i + 1}. ${teamLinkHTML(x)}</span><i style="width:${((100 * value(x)) / max).toFixed(1)}%"></i></div><b>${value(x)}</b></li>${quota && i === quota - 1 ? `<li class="race-cut">${t("The first {n} go to the Worlds", { n: quota })}</li>` : ""}`;
  }).join("");
  return `<article class="gap-panel gap-race"><div><h2>${title}</h2><ol>${bars}</ol></div></article>`;
}

/**
 * @param {{ team: any, next: any, title: string, text: string, actions: string }} x next : étape à venir ; title, text : son nom et son explication
 */
export function betweenHTML({ team, next, title, text, actions }) {
  const trio = trioOf(team);
  const state_ = trio.map((p) => `<li><span>${playerNameHTML(p)}</span><i><s style="width:${Math.round(moraleOf(p))}%"></s></i><b>${Math.round(moraleOf(p))} %</b><small>${t("fatigue {n} %", { n: Math.round(fatigueOf(p)) })}</small></li>`).join("");
  return `<div class="gap" data-step="${esc(next.id)}"><div class="gap-panels">${pastHTML(team)}${raceHTML(team)}
      <article class="gap-panel is-next">${facesHTML(trio)}<div><h2>${t("Next stop: {event}", { event: esc(title) })}</h2><p>${text}</p><section><h3>${t("Morale of the trio")}</h3><ul class="gap-morale">${state_}</ul></section><div class="actions">${actions}</div></div></article></div>
    <section class="tile gap-road">${seasonRoadHTML(team)}</section></div>`;
}

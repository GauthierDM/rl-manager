// Onglet Qualification : bilan des régions en haut, puis les deux classements de la saison en cours
// (classement Major : points du split ; classement Worlds : total de la saison), puis la saison précédente.
import { state } from "../../app/state.js";
import { esc, ordinal, sortByPoints } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { CUP_NAME } from "../../domain/rules/cupName.js";
import { REGION_ORDER } from "../../domain/rules/constants.js";
import { seasonYear } from "../../domain/history/honours.js";
import { majorTablesHTML, worldsTablesHTML } from "./qualifyTables.js";
import { logoHTML } from "../components/logo.js";
import { teamLinkHTML } from "../components/teamLink.js";
import { regionReviewHTML } from "./regionReviewView.js";
import { isTabbed, foldButton } from "../components/fit.js";
import { faceHTML } from "../components/face.js";
import { trophySvg } from "../components/cupTrophy.js";
import { playerNameHTML } from "../components/flag.js";
import { noteOf } from "../../domain/competition/match/stats.js";
import { rosterGroups } from "../club/teamSheet.js";
import { liveRun } from "../../app/liveSeason.js";
import { worldsBonusRegion, kickoffTeam, majorRace, worldsRace, qualifyingZone, lcqRegions } from "../../domain/competition/season/qualification.js";
import { challengersField } from "../../domain/competition/season/challengers.js";
import { WORLDS_BONUS_SLOTS } from "../../domain/competition/season/config.js";

const regionsInPlay = () => REGION_ORDER.filter((r) => state.teams.some((team) => team.region === r));

/** Zone de qualification d'une ligne : "qualified" (Major ou Worlds), "lcq" (place au LCQ régional). */
const rowHTML = (team, i, uid, pts, zone, extra = "") => {
  const cls = [team.id === uid && "mine", zone].filter(Boolean).join(" ");
  return `<tr${cls ? ` class="${cls}"` : ""}><td>${i + 1}</td><td><span class="cell-team">${logoHTML(team)} ${teamLinkHTML(team)}</span></td><td class="num">${pts}</td>${extra}</tr>`;
};

// Classement Major d'une région : points des Opens du split en cours seulement (remis à zéro à chaque split).
function majorRaceCard(run, split, region, uid) {
  const slots = run.slots?.[region] ?? 0;
  const { teams, points } = majorRace(run, split, state.teams);
  const list = sortByPoints(teams.filter((team) => team.region === region), points);
  const inZone = qualifyingZone(list, slots, kickoffTeam(run, split.split, region));
  const rows = list.map((team, i) => rowHTML(team, i, uid, points[team.id] ?? 0, inZone.has(team.id) && "qualified")).join("");
  return `<div class="region">
    <h4>${esc(region)}</h4>
    <p class="hint">${t("{slots} slot(s) at the Major. Highlighted: in the qualifying zone right now.", { slots })}</p>
    <div class="scroll"><table>
      <thead><tr><th>#</th><th>${t("Team")}</th><th class="num">${t("Split pts")}</th></tr></thead><tbody>${rows}</tbody>
    </table></div>
  </div>`;
}

// Classement Worlds d'une région : total de la saison (Opens + Majors). Quota régional, puis zone LCQ si la région en a un.
function worldsRaceCard(run, region, uid, bonusRegion, lcq) {
  const { teams, points } = worldsRace(run, state.teams);
  const quota = (run.worldsQuota?.[region] ?? 0) + (region === bonusRegion ? WORLDS_BONUS_SLOTS : 0);
  const list = sortByPoints(teams.filter((team) => team.region === region), points);
  const rows = list
    .map((team, i) => {
      const zone = i < quota ? "qualified" : lcq.has(region) ? "lcq" : "";
      return rowHTML(team, i, uid, points[team.id] ?? 0, zone, `<td class="num">${run.majorPoints?.[team.id] ?? 0}</td>`);
    })
    .join("");
  const bonus = region === bonusRegion ? ` ${t("(includes the bonus slot)")}` : "";
  const lcqText = lcq.has(region) ? ` ${t("All the others: LCQ.")}` : "";
  return `<div class="region">
    <h4>${esc(region)}</h4>
    <p class="hint">${t("{quota} Worlds place(s) on points{bonus}.", { quota, bonus })}${lcqText}</p>
    <div class="scroll"><table>
      <thead><tr><th>#</th><th>${t("Team")}</th><th class="num">${t("Total")}</th><th class="num">${t("Majors")}</th></tr></thead><tbody>${rows}</tbody>
    </table></div>
  </div>`;
}

function liveHTML(run, uid) {
  const regions = regionsInPlay();
  const byRegion = Object.fromEntries(regions.map((r) => [r, state.teams.filter((team) => team.region === r)]));
  const anyMajor = Object.values(run.majorPoints ?? {}).some((p) => p > 0);
  // Avant le premier Major, les LCQ ne sont pas encore attribués ; la place bonus vient du Kick-Off.
  const bonusRegion = worldsBonusRegion(run, byRegion);
  const lcq = new Set(anyMajor ? lcqRegions(run.majorPoints, byRegion) : []);
  const split = run.splits.find((s) => !s.major);
  const year = seasonYear(run.season);
  const major = split
    ? `<section class="qualif-race"><h3>${t("Major {n} ranking ({year})", { n: split.split, year })}</h3>
        <p class="hint">${t("Points from the Opens of this split only. Back to zero for the next Major.")}</p>
        <div class="tables">${regions.map((r) => majorRaceCard(run, split, r, uid)).join("")}</div></section>`
    : "";
  const worlds = `<section class="qualif-race"><h3>${t("Worlds ranking ({year})", { year })}</h3>
      <p class="hint">${t("Total of the season: every Open and both Majors. The region that wins the Kick-Off gets a bonus place; the 4 best regions at the Majors hold an LCQ.")}</p>
      <div class="tables">${regions.map((r) => worldsRaceCard(run, r, uid, bonusRegion, lcq)).join("")}</div></section>`;
  return `${major}${worlds}`;
}

function lastSeasonHTML(result, team) {
  const majors = result.splits.map((s) => majorTablesHTML(result, s, team)).join("");
  return `<h3>${t("{year}: final qualification", { year: seasonYear(result.season) })}</h3>${worldsTablesHTML(result, team)}${majors}`;
}

// ---------- Ordinateur : une région à la fois, en barres ----------
/** Course affichée : "worlds" ou numéro de split, et région ("" = celle du club). */
const shown = { race: "worlds", region: "" };

/** @returns {{ key: string, label: string, teams: any[], points: Record<string, number>, quota: (r: string) => number, lcq: (r: string) => boolean }[]} */
function racesOf(run, last) {
  const live = run?.splits && run.stepIndex > 0;
  const src = live ? run : last;
  if (!src) return [];
  const byRegion = Object.fromEntries(regionsInPlay().map((r) => [r, state.teams.filter((x) => x.region === r)]));
  const anyMajor = Object.values(run?.majorPoints ?? {}).some((p) => p > 0);
  const bonus = live ? worldsBonusRegion(run, byRegion) : null;
  const lcq = new Set(live && anyMajor ? lcqRegions(run.majorPoints, byRegion) : []);
  const quota = live ? (r) => (run.worldsQuota?.[r] ?? 0) + (r === bonus ? WORLDS_BONUS_SLOTS : 0) : (r) => last.worlds.quota[r] ?? 0;
  // Utopia Cup : si la saison s'arrêtait là, puis la vraie liste une fois le LCQ joué (season/challengers.js).
  const cup = live ? run.challengers?.field ?? challengersField(run, state.teams).map((x) => x.team.id) : last.challengers?.field ?? [];
  const lcqWinners = src.worldsPrep?.lcqWinners ?? src.worlds?.lcqWinners ?? [];
  const splits = src.splits.filter((s) => (live ? s.opens?.length : true));
  return [
    { key: "worlds", label: t("Worlds"), ...worldsRace(src, state.teams), quota, lcq: (r) => lcq.has(r) && !run.worldsPrep, cup: new Set(cup), winners: new Set(lcqWinners), early: live && !run.worldsPrep, played: Boolean(src.challengers) },
    ...splits.map((s) => ({ key: String(s.split), label: t("Major {n}", { n: s.split }), ...majorRace(src, s, state.teams), quota: (r) => src.slots?.[r] ?? 0, first: (r) => kickoffTeam(src, s.split, r), lcq: () => false })),
  ];
}

function raceHTML(team, last) {
  const run = state.career?.currentRun?.run;
  const races = racesOf(run, last);
  if (!races.length) return `<p class="hint">${t("No season played yet.")}</p>${regionReviewHTML()}`;
  const race = races.find((x) => x.key === shown.race) ?? races[0];
  const region = regionsInPlay().includes(shown.region) ? shown.region : team.region;
  const quota = race.quota(region);
  const pts = (x) => race.points[x.id] ?? 0;
  const list = sortByPoints(race.teams.filter((x) => x.region === region), race.points);
  const zone = new Set([...qualifyingZone(list, quota, race.first?.(region)), ...(race.winners ?? [])]);
  // Worlds : trois blocs, chacun fermé par un trait. Une équipe garde son vrai rang.
  const going = list.filter((x) => zone.has(x.id)), playing = list.filter((x) => !zone.has(x.id) && race.cup?.has(x.id));
  const blocks = [...going.filter((x) => !race.winners?.has(x.id)), ...going.filter((x) => race.winners?.has(x.id)), ...playing, ...list.filter((x) => !going.includes(x) && !playing.includes(x))];
  const shownList = race.cup ? blocks : list;
  const cutAt = list.findLastIndex((x) => zone.has(x.id) && x.id !== race.first?.(region) && !race.winners?.has(x.id));
  const max = Math.max(...list.map(pts), 1);
  const cut = (label, cls = "") => `<li class="race-cut${cls}">${label}</li>`;
  const cup = esc(t(CUP_NAME.full));
  /** Trait sous la ligne i de la liste affichée. */
  const cutUnder = (i) => {
    if (!race.cup) return quota && i === cutAt ? cut(t("The first {n} qualify", { n: quota })) : "";
    const lcq = race.lcq(region) ? ` ${t("All the others play the LCQ")}.` : "";
    return `${going.length && i === going.length - 1 ? cut(`${t(race.early ? "Above: qualified for the Worlds for now." : "Above: qualified for the Worlds")}${lcq}`) : ""}${playing.length && i === going.length + playing.length - 1 ? cut(`${trophySvg(1.15)}<span>${t(race.early ? "Above: {cup}, before the LCQ" : "Above: {cup}", { cup })}</span>`, " race-cut--cup") : ""}${i === list.length - 1 && list.length > going.length + playing.length ? cut(t(race.early ? "Mid-table for now" : "Mid-table: the season stops here"), " race-cut--mid") : ""}`;
  };
  const rows = shownList.map((x, i) => `<li class="${[x.id === team.id && "is-mine", zone.has(x.id) ? "is-in" : race.cup?.has(x.id) && "is-cup"].filter(Boolean).join(" ")}"><span>${list.indexOf(x) + 1}</span>${logoHTML(x)}<b>${teamLinkHTML(x)}</b><div><i style="width:${((100 * pts(x)) / max).toFixed(1)}%"></i><em>${pts(x)}</em>${race.winners?.has(x.id) ? `<small>${t("through the LCQ")}</small>` : ""}</div></li>${cutUnder(i)}`).join("");
  const pill = (attr, value, label, on) => `<button type="button" data-race-${attr}="${esc(value)}" aria-pressed="${on}">${esc(label)}</button>`;
  // À droite : la place du club dans sa région, même quand une autre est affichée.
  const home = sortByPoints(race.teams.filter((x) => x.region === team.region), race.points);
  const at = home.findIndex((x) => x.id === team.id), homeQuota = race.quota(team.region);
  const inside = at < homeQuota;
  const other = home[inside ? homeQuota : homeQuota - 1];
  const gap = other ? Math.abs(pts(home[at]) - pts(other)) : 0;
  const result = race.winners?.has(team.id) ? t("You are in the Worlds through the LCQ")
    : !race.early && race.cup?.has(team.id) ? t(race.played ? "You played the {cup}" : "You are playing the {cup}", { cup })
    : t(inside ? "{n} points ahead of the first team out" : "{n} points short of a place", { n: gap });
  const stats = liveRun()?.seasonStats ?? last?.players ?? {};
  const trio = rosterGroups(team).starters.map((id) => state.players[id]).filter(Boolean).map((p) => `<li>${faceHTML(p)}<b>${playerNameHTML(p)}</b><strong>${noteOf(stats[p.id])}</strong></li>`).join("");
  const dialog = (id, html) => `<dialog id="${id}" class="fold"><div class="fold-body"><button type="button" class="btn btn--quiet fold-close" data-fold-close>${t("Close")}</button>${html}</div></dialog>`;
  return `<div class="race"><section class="race-main"><header><h2>${t(race.key === "worlds" ? "Who goes to the Worlds?" : "Who goes to the Major?")}</h2><div class="seg-pills">${races.map((x) => pill("kind", x.key, x.label, x === race)).join("")}</div><div class="seg-pills">${regionsInPlay().map((r) => pill("region", r, r, r === region)).join("")}</div></header><ol class="race-bars">${rows}</ol></section>
    <aside class="race-side"><div><b class="race-rank">${ordinal(at + 1)}</b><h3>${result}</h3><p class="hint">${esc(team.region)}, ${race.label}</p></div><ul>${trio}</ul>
      <div class="race-links">${foldButton("race-regions", t("Places per region"))}${last ? foldButton("race-past", t("{year} season", { year: seasonYear(last.season) })) : ""}</div></aside></div>
    ${dialog("race-regions", regionReviewHTML())}${last ? dialog("race-past", lastSeasonHTML(last, team)) : ""}`;
}

/** Choix de la course et de la région (ordinateur). */
export function initQualification(/** @type {HTMLElement} */ el, /** @type {() => void} */ onChange) {
  el.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-race-kind], [data-race-region]");
    if (!b) return;
    if (b.dataset.raceKind) shown.race = b.dataset.raceKind;
    else shown.region = b.dataset.raceRegion;
    onChange();
  });
}

/** Contenu de l'onglet. last = dernière saison terminée (ou null). */
export function qualificationHTML(team, last) {
  if (isTabbed()) return raceHTML(team, last);
  const run = state.career?.currentRun?.run;
  // Classement en direct dès qu'au moins une étape de la saison a été jouée.
  const live = run?.splits && run.stepIndex > 0 ? liveHTML(run, team.id) : "";
  // Saison précédente : dépliée seule, repliée sous le classement en direct pour éviter une page trop longue.
  const past = !last ? "" : live ? `<details class="qualif-past"><summary>${t("{year}: final qualification", { year: seasonYear(last.season) })}</summary>${lastSeasonHTML(last, team)}</details>` : lastSeasonHTML(last, team);
  // Bilan des régions (slots de chaque région) en haut de l'onglet (cahier des charges, section 1).
  return regionReviewHTML() + (live || past ? `${live}${past}` : `<p class="hint">${t("No season played yet.")}</p>`);
}

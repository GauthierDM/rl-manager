// Panthéon, onglet Coachs : une ligne par coach, une colonne par saison (Gauthier, 28/12/2026 ; choisi parmi trois maquettes).
// Lecture seule, calcul dans domain/history/coachTitles.js.
import { state } from "../../app/state.js";
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { coachTitles, firstRecordedSeason } from "../../domain/history/coachTitles.js";
import { seasonYear } from "../../domain/history/honours.js";
import { ageNow, findPerson, findPersonByName } from "../../domain/history/people.js";
import { faceHTML } from "../components/face.js";
import { personRefHTML, playerNameByIdHTML } from "../components/flag.js";
import { bracketColors } from "../components/teamColor.js";
import { teamLinkHTML } from "../components/teamLink.js";
import { trophyTip } from "./trophyTip.js";
import { cup, LABEL, orgLogo, pager, teamOf, view, withReal } from "./historyView.js";

const COACHES_PER_PAGE = 8, MAX_COLUMNS = 43;
/** Saisons à partir desquelles une barre est assez longue pour porter le nom du club. */
const NAMED_BAR = 5;
const KINDS = Object.keys(LABEL);

const refOf = (ref) => teamOf(ref)?.id ?? ref;
const clubName = (ref) => esc(teamOf(ref)?.name ?? ref);
const lastWin = (x) => x.wins.at(-1);

/** Fiche du jeu, ou pseudo seul pour un coach réel absent du jeu : environ 30 ans à son dernier titre. */
const personOf = (x) => (x.id ? findPerson(x.id)?.person : { id: `real-${x.name}`, name: x.name, age: 30 + state.career.season - lastWin(x).season });

function rowHeadHTML(x, rank) {
  const found = x.id ? findPerson(x.id) : null, job = x.id ? state.teams.find((team) => team.coachId === x.id) : null;
  const age = found && t("{age} y.o.", { age: Math.round(ageNow(found.person) ?? 0) });
  const status = job ? `${age} · ${teamLinkHTML(job)}` : !found ? t("No longer coaching") : found.retired ? t("Retired") : `${age} · ${t("No club")}`;
  const shirt = job ?? teamOf(lastWin(x)?.team);
  return `<em>${rank}</em><span class="fx">${faceHTML(personOf(x), "xl", { team: shirt ?? undefined })}</span><span class="who"><b>${x.id ? playerNameByIdHTML(x.id) : personRefHTML({ id: null, name: x.name })}</b><small>${status}</small></span>`;
}

/** Trophées de chaque saison, posés sur la barre du club ; la barre va de son premier à son dernier titre d'affilée dans ce club. */
function eraHTML(x, first) {
  /** @type {Map<number, { worlds: number, majors: number, ewc: number }>} */
  const won = new Map();
  const bars = [];
  for (const w of x.wins.filter((win) => win.season >= first)) {
    const ref = refOf(w.team), year = won.get(w.season) ?? { worlds: 0, majors: 0, ewc: 0 };
    if (w.kind === "worlds" || w.kind === "majors" || w.kind === "ewc") year[w.kind]++;
    won.set(w.season, year);
    if (bars.at(-1)?.ref === ref) bars.at(-1).to = w.season;
    else bars.push({ ref, from: w.season, to: w.season });
  }
  const column = (season) => season - first + 1;
  const clubs = bars.map((b) => `<span class="era-bar" style="--c:${bracketColors([b.ref], state.career.userTeamId)[b.ref]};grid-column:${column(b.from)} / ${column(b.to) + 1}" title="${clubName(b.ref)}">${orgLogo(b.ref)}${b.to - b.from + 1 >= NAMED_BAR ? `<b>${clubName(b.ref)}</b>` : ""}</span>`).join("");
  const trophies = [...won].map(([season, n]) => `<span class="era-won" style="grid-column:${column(season)}">${cup("worlds").repeat(n.worlds)}${cup("majors").repeat(n.majors)}${cup("ewc").repeat(n.ewc)}</span>`).join("");
  return `<div class="era">${clubs}${trophies}</div>`;
}

export function coachesView() {
  const { career } = state;
  const all = coachTitles(career, { withReal: withReal(), idOf: (name) => findPersonByName(name)?.person.id ?? null }).filter((x) => !x.id || findPerson(x.id));
  if (!all.length) return { tools: "", html: `<p class="hint">${t("No title yet. The first winners appear here after the first Open.")}</p>` };
  view.coachPage = Math.min(Math.max(0, view.coachPage), Math.ceil(all.length / COACHES_PER_PAGE) - 1);
  const from = view.coachPage * COACHES_PER_PAGE, shown = all.slice(from, from + COACHES_PER_PAGE);
  // Mêmes années sur toutes les pages.
  const played = all.flatMap((x) => x.wins.map((w) => w.season));
  const last = Math.max(career.season - 1, ...played), first = Math.max(Math.min(last, ...played), last - MAX_COLUMNS + 1);
  const years = Array.from({ length: last - first + 1 }, (_, i) => `<b>${String(seasonYear(first + i)).slice(2)}</b>`).join("");
  const rows = shown.map((x, i) => `<li>${rowHeadHTML(x, from + i + 1)}${eraHTML(x, first)}<span class="nums">${KINDS.map((k) => trophyTip(`<b>${x[k]}</b>${cup(k)}`, x.wins, k, "num-cup")).join("")}</span></li>`).join("");
  const recorded = firstRecordedSeason(career);
  const tools = `${recorded ? `<p class="eras-note">${t("Before {year}, some Opens are missing: the game did not note the coach.", { year: seasonYear(recorded) })}</p>` : ""}<p class="cup-legend">${KINDS.map((k) => `<span>${cup(k)}${t(LABEL[k])}</span>`).join("")}</p>${pager("coachPage", view.coachPage, COACHES_PER_PAGE, all.length)}`;
  return { tools, html: `<section class="tile eras" style="--n:${last - first + 1}"><ol><li class="th" aria-hidden="true"><em></em><span></span><span></span><div class="era">${years}</div><span></span></li>${rows}</ol></section>` };
}

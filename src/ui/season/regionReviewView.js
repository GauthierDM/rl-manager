// Bilan des régions (season/regionReview.js), affiché en haut de l'onglet Qualification :
// places aux Majors et aux Worlds de chaque région, ce qui a changé après la dernière saison, et détail du dernier bilan.
import { state } from "../../app/state.js";
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { REGION_ORDER } from "../../domain/rules/constants.js";
import { CHAMPION_PLACE, REGION_REVIEW } from "../../domain/competition/season/config.js";
import { minPlaces, resolveSlots, resolveWorldsQuota } from "../../domain/competition/season/slots.js";
import { computeRegionReview } from "../../domain/competition/season/regionReview.js";
import { appealOf } from "../../domain/regions/attractiveness.js";
import { APPEAL } from "../../domain/rules/regionRules.js";
import { runningWaves } from "../../domain/regions/goldenAges.js";
import { flagHTML, nationName } from "../components/flag.js";
import { seasonYear } from "../../domain/history/honours.js";

// Slots avant → après, avec une flèche colorée quand ils changent.
const change = (before, after) => {
  if (before === after) return `${after}`;
  const cls = after > before ? "review-up" : "review-down";
  return `<span class="${cls}">${before} → ${after}</span>`;
};

/** Places que donnerait le bilan s'il avait lieu maintenant, sur les dernières saisons jouées ; null avant la première. */
function projection(career, slots) {
  const history = (career.history ?? []).filter((h) => h.splits).slice(-REGION_REVIEW.every);
  const regionOfTeam = Object.fromEntries([...(state.formerTeams ?? []), ...state.teams].map((team) => [team.id, team.region]));
  return history.length ? computeRegionReview({ history, current: slots, regionOfTeam }).after : null;
}

/** Âges d'or en cours et générations qui arrivent (regions/goldenAges.js). */
function goldenHTML(career) {
  const line = (w) => {
    const params = { country: `${flagHTML(w.country)} ${esc(nationName(w.country))}`, region: esc(w.region) };
    return career.season >= w.start ? t("{country} ({region}): golden age until {year}", { ...params, year: seasonYear(w.end - 1) }) : t("{country} ({region}): a generation arrives in {year}", { ...params, year: seasonYear(w.start) });
  };
  const waves = runningWaves(career).sort((a, b) => a.start - b.start);
  return waves.length ? `<h3>${t("Golden ages")}</h3><p class="hint">${waves.map(line).join("<br>")}</p>` : "";
}

/** Section de l'onglet Qualification (vide hors carrière). */
export function regionReviewHTML() {
  const career = state.career;
  if (!career) return "";
  const regions = REGION_ORDER.filter((r) => state.teams.some((team) => team.region === r));
  const slots = career.regionSlots ?? { major: resolveSlots(regions), worlds: resolveWorldsQuota(regions) };
  const last = (career.history ?? []).filter((h) => h.regionReview).at(-1);
  const review = last?.regionReview;
  const every = REGION_REVIEW.every;
  const next = Math.ceil(career.season / every) * every;
  const fresh = last && last.season === career.season - 1;
  // Places de la saison d'avant : celles du bilan s'il vient d'avoir lieu, sans la place prise par la région championne.
  const move = career.history?.at(-1)?.placeMove ?? null;
  const before = fresh ? review.before : slots;
  const worldsBefore = (r) => (before.worlds[r] ?? 0) - Number(move?.to === r) + Number(move?.from === r);
  const preview = fresh ? null : projection(career, slots);

  const order = review ? [...regions].sort((a, b) => (review.regions[b]?.power ?? 0) - (review.regions[a]?.power ?? 0)) : regions;
  const rows = order
    .map((r) => {
      const s = review?.regions[r];
      const major = change(before.major[r] ?? 0, slots.major[r] ?? 0);
      const worlds = change(worldsBefore(r), slots.worlds[r] ?? 0);
      const detail = s
        ? `<td class="num">${s.power.toFixed(1)} %</td><td class="num">${s.perTeam ?? "–"}</td>` // bilan d'avant le 27/12/2026 : pas de moyenne par équipe
        : "";
      const ahead = preview ? `<td class="num">${change(slots.major[r] ?? 0, preview.major[r])} · ${change(slots.worlds[r] ?? 0, preview.worlds[r])}</td>` : "";
      return `<tr><td>${esc(r)}</td><td class="num">${major}</td><td class="num">${worlds}</td><td class="num">${appealOf(r)}</td>${ahead}${detail}</tr>`;
    })
    .join("");
  const head = `<th>${t("Region")}</th><th class="num">${t("Major slots")}</th><th class="num">${t("Worlds places")}</th><th class="num">${t("Appeal")}</th>${
    preview ? `<th class="num">${t("If the review were today (Major · Worlds)")}</th>` : ""}${
    review ? `<th class="num">${t("Share")}</th><th class="num">${t("Points per team")}</th>` : ""
  }`;
  const status = fresh
    ? `<p class="summary-why" role="status">${t("Regional review after the {year} season: the slots below apply from this season.", { year: seasonYear(last.season) })}</p>`
    : "";
  const moved = move ? `<p class="summary-why" role="status">${t("The world champions gave {to} a Worlds place. {from} loses it: {last} finished last of the regions that had one to lose.", { to: esc(move.to), from: esc(move.from), last: esc(move.last) })}</p>` : "";
  return `<section class="region-review">
    <h3>${t("Regional review")}</h3>
    ${moved}${status}
    <p class="hint">${t("After each Worlds, the winning region takes a place from the region of the last-placed team. A region with only one place loses nothing, Europe never goes below {eu}, and a region with {cap} places or more takes nothing. The Majors do not change.", { cap: CHAMPION_PLACE.cap, eu: minPlaces("EU") })}</p>
    <p class="hint">${t("Every {every} seasons, Major and Worlds places are shared out again from scratch. Each region gets one; the others go to the best results at the Majors and Worlds of those seasons, on average per team that scored. Maximum {max}, and at least {eu} for Europe. Next review: after the {year} season.", { every, max: REGION_REVIEW.maxSlots, eu: minPlaces("EU"), year: seasonYear(next) })}</p>
    ${review ? `<p class="hint">${t("Last review: after the {year} season.", { year: seasonYear(last.season) })}</p>` : ""}
    <p class="hint">${t("Appeal comes from the results of the last {n} seasons. A player rated {ovr} or more refuses a region far below his own, except the one he comes from. Money only makes up for a small gap.", { n: APPEAL.seasons, ovr: APPEAL.minOvr })}</p>
    <div class="scroll"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>
    ${goldenHTML(career)}
  </section>`;
}

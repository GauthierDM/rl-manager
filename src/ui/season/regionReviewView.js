// Bilan des régions (season/regionReview.js), affiché en haut de l'onglet Qualification :
// slots de Major et places Worlds de chaque région, et détail du dernier bilan (tous les 5 saisons).
import { state } from "../../app/state.js";
import { esc, formatMoney } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { REGION_ORDER } from "../../domain/rules/constants.js";
import { REGION_REVIEW } from "../../domain/competition/season/config.js";
import { resolveSlots, resolveWorldsQuota } from "../../domain/competition/season/slots.js";
import { seasonYear } from "../../domain/history/honours.js";

// Slots avant → après, avec une flèche colorée quand ils changent.
const change = (before, after) => {
  if (before === after) return `${after}`;
  const cls = after > before ? "review-up" : "review-down";
  return `<span class="${cls}">${before} → ${after}</span>`;
};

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
  const w = REGION_REVIEW.weights;

  const order = review ? [...regions].sort((a, b) => (review.regions[b]?.power ?? 0) - (review.regions[a]?.power ?? 0)) : regions;
  const rows = order
    .map((r) => {
      const s = review?.regions[r];
      const major = review ? change(review.before.major[r] ?? 0, slots.major[r] ?? 0) : slots.major[r] ?? 0;
      const worlds = review ? change(review.before.worlds[r] ?? 0, slots.worlds[r] ?? 0) : slots.worlds[r] ?? 0;
      const detail = s
        ? `<td class="num">${s.power.toFixed(1)} %</td><td class="num">${s.results}</td><td class="num">${s.level.toFixed(1)}</td><td class="num">${formatMoney(s.investment)}</td>`
        : "";
      return `<tr><td>${esc(r)}</td><td class="num">${major}</td><td class="num">${worlds}</td>${detail}</tr>`;
    })
    .join("");
  const head = `<th>${t("Region")}</th><th class="num">${t("Major slots")}</th><th class="num">${t("Worlds places")}</th>${
    review ? `<th class="num">${t("Power")}</th><th class="num">${t("Intl. results")}</th><th class="num">${t("Top-4 level")}</th><th class="num">${t("Investment")}</th>` : ""
  }`;
  const status = fresh
    ? `<p class="summary-why" role="status">${t("Regional review after the {year} season: the slots below apply from this season.", { year: seasonYear(last.season) })}</p>`
    : "";
  return `<section class="region-review">
    <h3>${t("Regional review")}</h3>
    ${status}
    <p class="hint">${t("Every {every} seasons, Major slots and Worlds places are shared out again by each region's power: international results ({r} %), level of its best rosters ({l} %) and money invested by its orgs ({i} %). A region gains or loses at most one slot per review; the Worlds bonus place still goes to the best region at the Majors. Next review: after the {year} season.", { every, r: Math.round(w.results * 100), l: Math.round(w.level * 100), i: Math.round(w.investment * 100), year: seasonYear(next) })}</p>
    ${review ? `<p class="hint">${t("Last review: after the {year} season.", { year: seasonYear(last.season) })}</p>` : ""}
    <div class="scroll"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>
  </section>`;
}

// Bulle d'un trophée du Panthéon : le nom de chaque titre, sa ville et son année (Gauthier, 28/12/2026).
import { state } from "../../app/state.js";
import { CUP_NAME } from "../../domain/rules/cupName.js";
import { majorCity } from "../../domain/regions/majorCities.js";
import { worldsVenue } from "../../domain/regions/worldsCities.js";
import { seasonYear } from "../../domain/history/honours.js";
import { esc } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { EWC_NAME } from "../../domain/competition/season/seasonRunner.js";
import { tipHTML } from "../components/tip.js";
import { placedName, placeText } from "../season/eventPlace.js";
import { orgLogo } from "./historyView.js";

/** Au-delà de ROWS titres, la bulle passe sur plusieurs colonnes. */
const ROWS = 10, MAX_LINES = 40;

/** « Major Shanghai » ; sans ville connue (ancienne sauvegarde), « Major 1 ». */
function titleName({ kind, season, split, city, arena, opens, count }) {
  if (kind === "opens") return opens.length ? t("Open {list}", { list: opens.join(", ") }) : count > 1 ? `${t("Opens")} ×${count}` : t("Opens");
  if (kind === "ewc") return `${placedName(EWC_NAME, season)}, ${t("August")}`; // jouée en août, comme la vraie ; l'année suit
  if (kind === "challengers") return CUP_NAME.short;
  if (kind === "worlds") {
    const venue = city ? { city, arena } : worldsVenue(state.career, season);
    return venue ? `${t("Worlds")} · ${placeText(venue)}` : t("Worlds");
  }
  const place = city ?? majorCity(state.career, season, split)?.city;
  return place ? t("{city} Major", { city: tr(place) }) : tr(`Major ${split}`);
}

/** Titres d'une sorte, du plus récent au plus ancien ; les Opens d'une même année sur une seule ligne. */
function lines(wins, kind) {
  const list = [];
  for (const w of wins.filter((x) => x.kind === kind)) {
    const same = kind === "opens" && list.find((x) => x.season === w.season && x.team === w.team);
    const opens = w.open ? [w.open] : [];
    if (same) {
      same.opens.push(...opens);
      same.count++;
    } else list.push({ ...w, opens, count: 1 });
  }
  return list.sort((a, b) => b.season - a.season || (b.split ?? 0) - (a.split ?? 0));
}

/** html (le trophée et son nombre), avec la bulle qui nomme chaque titre. */
export function trophyTip(html, wins, kind, className = "") {
  const all = lines(wins, kind), more = all.length - MAX_LINES;
  const rows = all.slice(0, MAX_LINES).map((w) => `<span>${orgLogo(w.team)}<b>${esc(titleName(w))}</b><i>${seasonYear(w.season)}</i></span>`).join("");
  const shown = Math.min(all.length, MAX_LINES), columns = (/** @type {number} */ max) => Math.min(max, Math.ceil(shown / ROWS));
  const grid = `--cols:${columns(4)};--cols-phone:${columns(2)}`;
  return tipHTML(html, rows && `<span class="tip-rows" style="${grid}">${rows}</span>${more > 0 ? `<small>${t("and {n} more", { n: more })}</small>` : ""}`, className);
}

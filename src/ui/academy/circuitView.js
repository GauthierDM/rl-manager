// @ts-check
// Onglet Circuit académique (demande de Gauthier, 01/12/2026) : le circuit des académies, visible même sans
// académie. Un seul circuit pour toutes les régions : académies engagées, classement aux points, résultats
// des Opens, Majors et Worlds académiques de la saison, événements à venir et saison précédente.
// Affichage seulement : données dans sim/academy.js (circuitOverview), règles dans sim/academyCircuit.js.
import { state } from "../../app/state.js";
import { esc, ordinal } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { seasonYear } from "../../domain/history/honours.js";
import { ACADEMY } from "../../domain/rules/economy.js";
import { circuitOverview } from "../../domain/academy/academy.js";
import { teamLinkHTML } from "../components/teamLink.js";

/** @typedef {import("../../domain/academy/academySeason.js").CircuitOverview} CircuitOverview */
/** @typedef {import("../../domain/academy/academySeason.js").CircuitResult} CircuitResult */

/** Places montrées pour chaque événement (vainqueur, 2e, 3e). */
const PODIUM = 3;

const root = () => document.getElementById("academy-circuit");

const table = (/** @type {string} */ head, /** @type {string} */ rows) =>
  `<div class="scroll"><table class="sheet"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;

const eventTitle = (/** @type {{ title: string }} */ e) => t("Academy {event}", { event: tr(e.title) });

/** Nom d'une académie : lien vers la fiche de l'org si elle existe encore, sinon le nom gardé avec le résultat. */
const academyName = (/** @type {string} */ id, /** @type {Record<string, string>} */ names) => teamLinkHTML(id, { fallback: names[id] ?? id });

/** Règles du circuit, et pourquoi il ne se joue pas encore s'il manque des académies. */
function introHTML(/** @type {CircuitOverview} */ o) {
  const rules = t("One circuit for all regions. Every academy (yours and the AI orgs') plays the academy Opens; the best {major} of each split play the academy Major, the best {worlds} of the season the academy Worlds. No OVR gain: only a small potential boost for the best placed.", {
    major: ACADEMY.circuit.majorField, worlds: ACADEMY.circuit.worldsField,
  });
  const status = o.running
    ? t("{n} academies from {r} regions this season.", { n: o.entrants.length, r: o.regions.length })
    : t("Not played right now: {n} academies with young players, {min} needed. Rich AI orgs found academies during the off-season.", { n: o.entrants.length, min: o.minSquads });
  return `<p class="hint">${rules}</p><p class="${o.running ? "academy-meta" : "summary-why"}">${status}</p>`;
}

/** Classement des académies engagées : points, niveau d'alignement (3 meilleurs jeunes), région. */
function standingsHTML(/** @type {CircuitOverview} */ o) {
  if (!o.entrants.length) return "";
  const rows = o.entrants
    .map(
      (e, i) => `<tr${e.isUser ? ' class="is-user"' : ""}><td class="num">${i + 1}</td><td>${academyName(e.id, { [e.id]: e.name })}</td><td>${esc(e.region)}</td>
        <td class="num">${e.players}</td><td>${e.hasCoach ? t("Yes") : "–"}</td><td class="num">${e.rating}</td><td class="num">${e.points}</td></tr>`,
    )
    .join("");
  const head = `<th class="num">#</th><th>${t("Academy")}</th><th>${t("Region")}</th><th class="num">${t("Young players")}</th><th>${t("Coach")}</th><th class="num">${t("Level")}</th><th class="num">${t("Points")}</th>`;
  return `<h3>${t("Academy standings")}</h3>${table(head, rows)}`;
}

/**
 * Résultats d'événements : vainqueur, podium, nombre d'académies, place de l'utilisateur.
 * withField : faux pour une saison passée, dont l'historique ne garde que le top 8.
 */
function resultsTable(/** @type {CircuitResult[]} */ events, { withField = true } = {}) {
  const userId = state.career.userTeamId;
  const rows = events
    .map((e) => {
      const podium = Array.from({ length: PODIUM }, (_, i) => `<td>${e.ranking[i] ? academyName(e.ranking[i], e.names) : "–"}</td>`).join("");
      const place = e.ranking.indexOf(userId);
      const field = withField ? `<td class="num">${e.ranking.length}</td>` : "";
      return `<tr><td>${eventTitle(e)}</td>${podium}${field}<td class="num">${place >= 0 ? place + 1 : "–"}</td></tr>`;
    })
    .join("");
  const head = `<th>${t("Event")}</th><th>${t("Winner")}</th><th>${ordinal(2)}</th><th>${ordinal(3)}</th>${withField ? `<th class="num">${t("Academies")}</th>` : ""}<th class="num">${t("Your place")}</th>`;
  return table(head, rows);
}

function seasonHTML(/** @type {CircuitOverview} */ o) {
  const played = o.events.length ? resultsTable(o.events) : `<p class="hint">${t("No academy event played yet this season.")}</p>`;
  const next = o.upcoming.length ? `<p class="dim">${t("Still to play: {events}.", { events: o.upcoming.map(eventTitle).join(", ") })}</p>` : "";
  return `<h3>${t("Results")} <span class="dim">· ${seasonYear(o.season)}</span></h3>${played}${next}`;
}

function previousHTML(/** @type {CircuitOverview} */ o) {
  if (!o.previous) return "";
  return `<details><summary>${t("Academy circuit {year}", { year: seasonYear(o.previous.season) })}</summary>${resultsTable(o.previous.events, { withField: false })}</details>`;
}

/** Remplit l'onglet Circuit académique. */
export function renderCircuit() {
  const el = root();
  if (!el) return;
  if (!state.career) return void (el.innerHTML = "");
  const o = circuitOverview();
  el.innerHTML = `${introHTML(o)}${standingsHTML(o)}${seasonHTML(o)}${previousHTML(o)}`;
}

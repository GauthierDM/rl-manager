// @ts-check
// « La saison » de l'académie (Gauthier, 28/12/2026, maquette validée) : les 9 événements en haut, celui qu'on regarde en dessous
// (groupes, tableau, meilleur joueur), et le classement de la zone à droite. Visible aussi sans académie.
// Affichage seulement : circuit joué par domain/academy/academyCircuit.js.
import { state, teamById } from "../../app/state.js";
import { esc, ordinal } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { ACADEMY } from "../../domain/rules/economy.js";
import { academyClubId, academyTeamId, academyCircuit, academyOf, academyRegion, circuitEntrants, circuitSteps, userAcademyLineup } from "../../domain/academy/academy.js";
import { zoneOf } from "../../domain/academy/academyCircuit.js";
import { academyCupSvg } from "../components/academyCup.js";
import { faceHTML } from "../components/face.js";
import { logoHTML } from "../components/logo.js";
import { teamLinkHTML } from "../components/teamLink.js";

/** @typedef {import("../../domain/academy/academyCircuit.js").CircuitEvent} CircuitEvent */
/** @typedef {import("../../domain/academy/academyFormats.js").CircuitMatch} CircuitMatch */

/** Étape et zone choisies ; null : la dernière jouée, et la zone de votre académie. */
const picked = { step: /** @type {string | null} */ (null), zone: /** @type {string | null} */ (null) };

const ROUNDS = /** @type {const} */ ([["qf", "Quarter-finals"], ["sf", "Semi-finals"], ["final", "Final"]]);
/** Rondes suisses du Mondial montrées en victoires et défaites. */
const isSwiss = (/** @type {CircuitMatch} */ m) => m.round.startsWith("s") && m.round !== "sf";

/** Zone de l'académie du joueur, sinon celle de son club. */
const homeZone = () => zoneOf(academyRegion() ?? teamById(state.career.userTeamId)?.region);

/** Équipe d'un événement : club avec logo, ou équipe amateur avec ses initiales. */
function teamHTML(/** @type {string} */ id, /** @type {Record<string, string>} */ names) {
  const club = teamById(academyClubId(id)), name = names[id] ?? id;
  const badge = club ? logoHTML(club) : `<span class="season-badge" aria-hidden="true">${esc(name.split(" ").map((w) => w[0]).join("").slice(0, 2))}</span>`;
  return `<span class="season-team">${badge}${club && club.id === id ? teamLinkHTML(club) : esc(name)}</span>`;
}

const mineClass = (/** @type {string} */ id) => (id === academyTeamId() ? "is-mine" : "");

/** Un événement en haut de page : la place de votre académie, sinon le vainqueur de la zone affichée. */
function stepButton(/** @type {ReturnType<typeof circuitSteps>[number]} */ step, /** @type {string} */ current, /** @type {string} */ zone, /** @type {boolean} */ next) {
  const mine = step.events.find((e) => e.ranking.includes(academyTeamId()));
  const place = mine ? mine.ranking.indexOf(academyTeamId()) + 1 : 0;
  const shown = step.events.find((e) => e.zone === zone) ?? step.events[0];
  const text = place ? (place === 1 ? t("Winner") : place === 2 ? t("Runner-up") : ordinal(place)) : shown ? esc(shown.names[shown.ranking[0]] ?? "") : t(next ? "Next event" : "To come");
  const title = step.kind === "worlds" ? t("Worlds title") : tr(step.title);
  return `<button type="button" class="season-step${place === 1 ? " is-won" : ""}" data-season-step="${step.id}" aria-pressed="${step.id === current}"${step.events.length ? "" : " disabled"}><b>${esc(title)}</b><span>${text}</span></button>`;
}

/** Bilan des équipes sur des séries données, dans l'ordre de ids. */
function tableHTML(/** @type {string} */ title, /** @type {string[]} */ ids, /** @type {CircuitMatch[]} */ matches, /** @type {Record<string, string>} */ names, through = 0) {
  const rows = ids.map((id, i) => {
    const played = matches.filter((m) => m.a === id || m.b === id);
    const won = played.filter((m) => (m.a === id) === m.scoreA > m.scoreB).length;
    return `<tr class="${[mineClass(id), through === i + 1 && "is-cut"].filter(Boolean).join(" ")}"><td>${teamHTML(id, names)}</td><td>${won}</td><td>${played.length - won}</td></tr>`;
  }).join("");
  return `<table><thead><tr><th>${title}</th><th>${t("W")}</th><th>${t("L")}</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function groupsHTML(/** @type {CircuitEvent} */ e) {
  const matches = e.matches ?? [];
  if (e.kind === "worlds") return tableHTML(t("Swiss, 4 rounds"), e.groups?.[0] ?? [], matches.filter(isSwiss), e.names, 8);
  if (e.groups?.length) return e.groups.map((ids, i) => tableHTML(t("Group {letter}", { letter: "ABCD"[i] }), ids, matches.filter((m) => m.round === `g${i}`), e.names, 2)).join("");
  // Major : pas de groupes, les huit qualifiées dans l'ordre d'arrivée.
  return `<table><thead><tr><th>${t("The 8 qualified teams")}</th><th></th></tr></thead><tbody>${e.ranking.map((id, i) => `<tr class="${mineClass(id)}"><td>${teamHTML(id, e.names)}</td><td>${i + 1}</td></tr>`).join("")}</tbody></table>`;
}

function tieHTML(/** @type {CircuitMatch} */ m, /** @type {Record<string, string>} */ names) {
  const row = (/** @type {string} */ id, /** @type {number} */ score, /** @type {number} */ other) => `<p class="${[score > other && "is-winner", mineClass(id)].filter(Boolean).join(" ")}">${teamHTML(id, names)}<b>${score}</b></p>`;
  return `<div class="season-tie">${row(m.a, m.scoreA, m.scoreB)}${row(m.b, m.scoreB, m.scoreA)}</div>`;
}

function bracketHTML(/** @type {CircuitEvent} */ e) {
  const matches = e.matches ?? [];
  const winner = e.ranking[0], club = teamById(academyClubId(winner));
  const trio = e.trio.map((p) => faceHTML(p, "m", { team: club ?? undefined })).join("");
  const columns = ROUNDS.map(([round, label]) => {
    const list = matches.filter((m) => m.round === round);
    if (!list.length) return "";
    const champion = round === "final" ? `<div class="season-champion">${academyCupSvg(e.kind, 4)}<span>${trio}</span></div><p>${esc(e.trio.map((p) => p.name).join(", "))}</p>` : "";
    return `<div><h3>${t(label)}</h3>${list.map((m) => tieHTML(m, e.names)).join("")}${champion}</div>`;
  }).join("");
  return `<div class="season-bracket">${columns || `<p class="hint">${t("Winner: {team}", { team: teamHTML(winner, e.names) })}</p>`}</div>`;
}

const clock = (/** @type {number} */ sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

/** Fenêtre « Revoir la finale » : manche par manche, qui a marqué et quand. */
export function finalHTML(/** @type {NonNullable<import("../../domain/academy/academyCircuit.js").Circuit["final"]>} */ final, /** @type {CircuitEvent} */ e, id = "academy-final") {
  const nameOf = (/** @type {string | null | undefined} */ id) => final.names[id ?? ""] ?? "";
  const games = final.games.map((g, i) => {
    const goals = g.events.filter((x) => x.type === "goal").map((x) => {
      const assist = nameOf(x.assistId);
      return `<li class="${mineClass(x.side === 0 ? final.a : final.b)}"><time>${clock(x.t)}</time><b>${esc(nameOf(x.playerId))}</b>${assist ? `<small>${t("assist: {name}", { name: esc(assist) })}</small>` : ""}<span>${x.scoreA}-${x.scoreB}</span></li>`;
    }).join("");
    return `<section><header><h3>${t("Game {n}", { n: i + 1 })}</h3><strong>${g.scoreA}-${g.scoreB}</strong></header><ol>${goals}</ol><p>${g.overtime ? `${t("Overtime")} · ` : ""}${t("Best player: {name}", { name: esc(nameOf(g.mvpId)) })}</p></section>`;
  }).join("");
  return `<dialog id="${id}" class="fold season-final"><div class="fold-body"><button type="button" class="btn btn--quiet fold-close" data-fold-close>${t("Close")}</button><h2>${teamHTML(final.a, e.names)} ${teamHTML(final.b, e.names)}</h2><div>${games}</div></div></dialog>`;
}

/** Classement d'une zone aux points de la saison ; les deux premières ont leur place au Mondial. */
function standingsHTML(/** @type {string} */ zone) {
  const list = circuitEntrants().filter((x) => x.zone === zone);
  const rows = list.slice(0, 12).map((x, i) => `<tr class="${[mineClass(x.id), i + 1 === ACADEMY.circuit.perZone && "is-cut"].filter(Boolean).join(" ")}"><td>${teamHTML(x.id, { [x.id]: x.name })}</td><td>${x.won}</td><td>${x.lost}</td><td>${x.points}</td></tr>`).join("");
  return `<section class="season-table"><table><thead><tr><th>${t("Zone: {zone}", { zone: t(ACADEMY.circuit.zones.find((z) => z.id === zone)?.name ?? "") })}</th><th>${t("W")}</th><th>${t("L")}</th><th>${t("Pts")}</th></tr></thead><tbody>${rows}</tbody></table>${list.length ? "" : `<p class="hint">${t("No academy in this zone yet.")}</p>`}</section>`;
}

/** Où en est votre académie : inscrite, incomplète, ou pas d'académie. */
function statusHTML(/** @type {string | undefined} */ nextTitle) {
  const { missing } = userAcademyLineup();
  const text = !academyOf() ? t("You have no academy in this circuit yet.")
    : missing > 0 ? t(missing > 1 ? "You need {n} more young players to enter: a team is 3 young players, and the coach does not play." : "You need 1 more young player to enter: a team is 3 young players, and the coach does not play.", { n: missing })
      : nextTitle ? t("Your academy plays the {event} at the same time as the pros.", { event: tr(nextTitle) }) : t("The academy season is over.");
  return `<section><h3>${nextTitle ? t("Next event") : t("End of the season")}</h3><p class="${missing > 0 && academyOf() ? "is-warn" : ""}">${text}</p></section>`;
}

const RULES = {
  open: "Groups, then semi-finals and final. Every series is a best of 5.",
  major: "The best 2 of each zone over the split. Best of 7.",
  worlds: "The best 2 of each zone, then the 8 best on points. 4 Swiss rounds, then a bracket of 8.",
};

/** Page « La saison ». */
export function academySeasonHTML() {
  const steps = circuitSteps();
  const played = steps.filter((s) => s.events.length);
  const next = steps.find((s) => !academyCircuit().played.includes(s.id));
  const step = played.find((s) => s.id === picked.step) ?? played.at(-1);
  const zone = picked.zone ?? homeZone();
  const event = step?.events.find((e) => e.zone === zone) ?? step?.events[0];
  const strip = `<div class="season-steps">${steps.map((s) => stepButton(s, step?.id ?? "", zone, s === next)).join("")}</div>`;
  const zones = `<div class="seg-pills" role="group" aria-label="${esc(t("Zone"))}">${ACADEMY.circuit.zones.map((z) => `<button type="button" data-season-zone="${z.id}" aria-pressed="${z.id === zone}">${t(z.name)}</button>`).join("")}</div>`;
  const side = `<aside class="race-side season-side">${standingsHTML(zone)}${statusHTML(next?.title)}</aside>`;
  if (!event || !step) {
    return `<div class="season">${strip}<div class="season-body season-body--empty"><section class="season-main"><header><h2>${t("The academy season starts with Open 1")}</h2>${zones}</header><p class="wall-empty">${t("Four zones play their Opens online. The best two of each zone meet at the Majors, and 16 teams play the Worlds. Amateur teams fill the free places.")}</p></section>${side}</div></div>`;
  }
  const title = event.kind === "worlds" ? t("Academy Worlds") : `${tr(event.title)}${event.zone ? `, ${t(ACADEMY.circuit.zones.find((z) => z.id === event.zone)?.name ?? "")}` : ""}`;
  const final = academyCircuit().final;
  const replay = final?.event === event.id ? final : null;
  const mvp = event.mvp ? `<p class="season-mvp">${faceHTML(event.mvp, "m", { team: teamById(academyClubId(event.mvp.teamId)) ?? undefined })}<span><b>${t("{name}, best player", { name: esc(event.mvp.name) })}</b><small>${t("{goals} goals in {games} games, note {note}", { goals: event.mvp.goals, games: event.mvp.games, note: event.mvp.note.toFixed(2) })}</small></span></p>` : "";
  return `<div class="season">${strip}<div class="season-body"><section class="season-groups">${groupsHTML(event)}</section>
    <section class="season-main"><header><h2>${esc(title)}</h2>${zones}</header><p class="hint">${t(RULES[event.kind])}</p>${bracketHTML(event)}<footer>${mvp}${replay ? `<button type="button" class="btn btn--primary" data-fold="academy-final">${t("Review the final")}</button>` : ""}</footer></section>
    ${side}</div>${replay ? finalHTML(replay, event) : ""}</div>`;
}

/** Clic sur un événement ou une zone. @returns {boolean} vrai s'il faut redessiner */
export function onSeasonClick(/** @type {HTMLElement} */ target) {
  const step = target.closest("[data-season-step]")?.getAttribute("data-season-step");
  const zone = target.closest("[data-season-zone]")?.getAttribute("data-season-zone");
  if (step) picked.step = step;
  if (zone) picked.zone = zone;
  return Boolean(step || zone);
}

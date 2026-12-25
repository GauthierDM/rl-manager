// @ts-check
// Fiche joueur commune (cahier des charges, section 6) : un pseudo cliquable (playerNameHTML, ui/flag.js) ouvre cette
// fiche dans une modale, où qu'il soit affiché. Un seul écouteur sur le document, comme pour la fiche équipe.
// Contenu : photo ou avatar, stats, contrat, moral, historique, et bouton Négocier vers l'onglet Transfer window.
import { state, teamById } from "../../app/state.js";
import { esc, formatMoney } from "../../shared/format.js";
import { t, getLang } from "../../shared/i18n/i18n.js";
import { STATS, REACTIVITY_STAT } from "../../domain/rules/constants.js";
import { POSITIONS } from "../../domain/rules/playerRules.js";
import { PLAYER_PHOTOS } from "../components/playerPhotos.js";
import { findPerson } from "../../domain/history/people.js";
import { realMajorTitles, realWorldTitles, seasonYear } from "../../domain/history/honours.js";
import { overall } from "../../infra/persistence/loader.js";
import { titlesOf, awardsOf, windowIsOpen } from "../../app/career.js";
import { coachingOf } from "../../domain/clubs/coachInfluence.js";
import { moraleMalus } from "../../domain/clubs/clubs.js";
import { injuryEventsLeft } from "../../domain/players/injuries.js";
import { positionOf, assignedPosition } from "../../domain/players/positions.js";
import { isHomeClub } from "../../domain/players/personality.js";
import { noteOf } from "../../domain/competition/match/stats.js";
import { clubsOf } from "../../domain/clubs/seasonClubs.js";
import { realClubHistoryOf } from "../../domain/history/realClubHistory.js";
import { adaptationMalus, adaptationProgress, isAdapted, sharesLanguage } from "../../domain/players/adaptation.js";
import { transferFee } from "../../domain/market/transfers.js";
import { liveRun } from "../../app/liveSeason.js";
import { playerNameHTML } from "../components/flag.js";
import { logoHTML } from "../components/logo.js";
import { ratingPill, teamLinkHTML } from "../components/teamLink.js";
import { formHTML, languageName } from "../club/teamLifeView.js";
import { languagesOf } from "../../domain/clubs/teamLife.js";
import { potPill, potKnown } from "../components/potential.js";
import { openCompare } from "./compareModal.js";
import { isWatched, scoutingOf } from "../../domain/market/scouting.js";
import { hasStaff } from "../../domain/clubs/clubOffice.js";
import { clauseAmount } from "../../domain/market/transfers.js";
import { TRIAL } from "../../domain/rules/dealRules.js";
import { traitHTML, canTarget, focusMarketOn, focusRenewal } from "../market/marketView.js";

/** Libellés des stats (mêmes clés que data/constants.js). */
const STAT_LABEL = {
  mechanics: "Mechanics", gameSpeed: "Game speed", attack: "Attack", defense: "Defense",
  goalkeeping: "Goalkeeping", mental: "Mental", pressure: "Pressure", reactivity: "Reactivity",
};

/** Trophées individuels (mêmes libellés que ui/homeView.js, sim/awards.js). */
const AWARD_LABELS = {
  seasonMvp: "Season MVP", worldsMvp: "Worlds MVP", bestStriker: "Best striker",
  bestPlaymaker: "Best playmaker", bestDefender: "Best defender", rookie: "Rookie of the year",
};

/** Moral individuel (champ p.morale, 0-100, posé par le mercato ; absent = 50, neutre). */
const MORALE_NEUTRAL = 50;
const moraleLabel = (/** @type {number} */ v) => (v >= 70 ? "Happy" : v >= 40 ? "Settled" : "Unhappy");

// Recherche par id déplacée dans data/people.js (partagée avec le palmarès) ; réexportée pour les appels existants.
export { findPerson };

/** Équipe où la personne joue ou coache (null : agent libre, académie, retraité). */
const teamOfPerson = (/** @type {string} */ id) =>
  state.teams.find((x) => x.playerIds.includes(id) || x.coachId === id) ?? null;

const inAcademy = (/** @type {string} */ id) =>
  Boolean(/** @type {any} */ (state.career)?.academy?.players?.some((/** @type {any} */ x) => x.id === id));

// ---------- Photo ----------

/** Silhouette générique (joueurs sans photo libre de droits, régens) ; logo de l'équipe en pastille. */
function avatarHTML(/** @type {any} */ team) {
  const badge = team ? `<span class="ps-badge">${logoHTML(team)}</span>` : "";
  return `<svg class="ps-avatar" viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="36" r="17"/><path d="M14 92c2-20 16-32 34-32s32 12 34 32z"/></svg>${badge}`;
}

/** Photo libre de droits (data/playerPhotos.js) si elle a été téléchargée, sinon l'avatar. */
function photoHTML(/** @type {any} */ p, /** @type {any} */ team) {
  const photo = /** @type {Record<string, any>} */ (PLAYER_PHOTOS)[p.id];
  if (!photo || state.career?.invented) return `<figure class="ps-photo"><div class="ps-frame">${avatarHTML(team)}</div></figure>`;
  const credit = t("Photo: {author}, {license}", { author: photo.author, license: photo.license });
  // Fichier absent (script tools/fetchPhotos.ps1 pas encore lancé) : l'image disparaît, l'avatar et le logo restent.
  return `<figure class="ps-photo ps-photo--image"><div class="ps-frame">${avatarHTML(team)}<img src="${esc(photo.file)}" alt="${esc(p.name)}" loading="lazy" onerror="this.closest('.ps-photo').classList.add('ps-photo--broken');this.remove()"></div>
    <figcaption><a href="${esc(photo.source)}" target="_blank" rel="noopener">${esc(credit)}</a></figcaption></figure>`;
}

// ---------- Sections ----------

const fig = (/** @type {string} */ label, /** @type {string} */ value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;

/** Jauge 0-99 avec sa valeur (stats et moral). */
const meter = (/** @type {string} */ label, /** @type {number} */ value, cls = "") =>
  `<div class="ps-meter${cls ? ` ${cls}` : ""}"><span>${label}</span><span class="ps-bar" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, value))}%"></i></span><b>${Math.round(value)}</b></div>`;

function statsHTML(/** @type {any} */ p) {
  if (!p.stats) return "";
  const keys = [...STATS, REACTIVITY_STAT].filter((k) => p.stats[k] != null);
  return `<section class="ps-block"><h3>${t("Attributes")}</h3>${keys.map((k) => meter(t(/** @type {Record<string, string>} */ (STAT_LABEL)[k]), p.stats[k])).join("")}</section>`;
}

/**
 * Adaptation à la région du club (sim/adaptation.js) : « Adapted », ou progression et malus de match restant.
 * @param {any} p
 * @param {any} team
 */
function adaptationText(p, team) {
  if (isAdapted(p, team.region)) return esc(t("Adapted"));
  const shared = sharesLanguage(p, team.region);
  const tag = shared ? t("Speaks a local language") : t("Language barrier");
  return `<span class="tag${shared ? "" : " tag--warn"}">${esc(tag)}</span> ${esc(t("{percent}% adapted, −{malus} rating in matches", {
    percent: Math.round(adaptationProgress(p, team.region) * 100),
    malus: adaptationMalus(p, team.region).toFixed(1),
  }))}`;
}

function contractHTML(/** @type {any} */ p, /** @type {any} */ team) {
  const c = p.contract;
  const rows = [
    [t("Club"), team ? teamLinkHTML(team) : inAcademy(p.id) ? esc(t("Your academy")) : esc(t("Free agent"))],
    ...(c && team ? [
      [t("Salary per season ($K)"), String(c.salary ?? 0)],
      [t("Seasons left"), String(c.seasonsLeft ?? 0)],
      ...(c.clause ? [[t("Release clause"), formatMoney(clauseAmount(p))]] : []),
      ...(p.sellOn ? [[t("Share of a future sale"), `${Math.round(100 * p.sellOn.share)} % · ${teamLinkHTML(p.sellOn.teamId)}`]] : []),
      ...(p.role === "coach" ? [] : [[t("Position held"), esc(t(POSITIONS.label[assignedPosition(p)]))]]),
      ...(p.role === "coach" || !team.region ? [] : [[t("Adaptation ({region})", { region: team.region }), adaptationText(p, team)]]),
    ] : []),
    [t("Career earnings"), formatMoney(p.careerEarnings ?? 0)],
    ...(team && isHomeClub(p, team.id) ? [[t("Trained at the club"), esc(t("Yes"))]] : []),
  ];
  return `<section class="ps-block"><h3>${t("Contract")}</h3><dl class="ps-list">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl></section>`;
}

function moraleHTML(/** @type {any} */ p, /** @type {any} */ team) {
  const value = typeof p.morale === "number" ? p.morale : MORALE_NEUTRAL;
  const cls = value >= 70 ? "ps-meter--good" : value < 40 ? "ps-meter--bad" : "";
  const tags = [
    p.wantsOut ? `<span class="tag tag--warn">${t(p.newChallenge ? "Wants a new challenge" : "Wants to leave")}</span>` : "",
    p.transferListed ? `<span class="tag">${t("Transfer listed")}</span>` : "",
  ].join(" ");
  // Ambiance du club : retards de salaire, bootcamp annulé (malus) ou primes versées (bonus), voir sim/clubs.js.
  const club = team ? -moraleMalus(team) : 0;
  const mood = !team ? "" : club > 0
    ? t("Dressing room boosted: +{value} team rating this season.", { value: club.toFixed(1) })
    : club < 0
      ? t("Tense dressing room: {value} team rating this season.", { value: club.toFixed(1) })
      : t("Calm dressing room.");
  return `<section class="ps-block"><h3>${t("Morale")}</h3>
    ${meter(t(moraleLabel(value)), value, cls)}
    ${tags.trim() ? `<p class="ps-tags">${tags}</p>` : ""}
    <dl class="ps-list"><div><dt>${t("Personality")}</dt><dd>${p.role === "coach" ? `<span class="dim">-</span>` : traitHTML(p)}</dd></div>${p.role === "coach" ? "" : `<div><dt>${t("Form")}</dt><dd>${formHTML(p)}</dd></div>`}
      <div><dt>${t("Languages")}</dt><dd>${esc(languagesOf(p).map(languageName).join(", ") || "-")}</dd></div></dl>
    ${mood ? `<p class="hint">${esc(mood)}</p>` : ""}</section>`;
}

/** Saisons jouées dans la carrière (career.history[].players), la plus récente en premier, saison en cours comprise. */
function seasonRows(/** @type {string} */ id) {
  const history = /** @type {any[]} */ (state.career?.history ?? []);
  const rows = history
    .filter((h) => h.players?.[id])
    .map((h) => {
      const honours = [
        h.championRoster?.includes(id) ? t("World champion") : "",
        h.mvp === id ? t("Season MVP") : "",
      ].filter(Boolean).join(", ");
      return { year: String(seasonYear(h.season)), s: h.players[id], honours, clubs: clubsOf(h.players[id]), guess: Boolean(h.players[id].clubGuess) };
    });
  const live = liveRun()?.seasonStats?.[id];
  if (live && state.career) {
    // Saison commencée avant l'enregistrement du club : club actuel.
    const current = teamOfPerson(id);
    const clubs = clubsOf(live).length ? clubsOf(live) : current ? [current.id] : [];
    rows.push({ year: t("{year} (in progress)", { year: seasonYear(state.career.season) }), s: live, honours: "", clubs, guess: false });
  }
  return rows.reverse();
}

/**
 * Club(s) d'une saison : logo et nom cliquable (fiche équipe), plusieurs clubs séparés par une flèche (transfert, prêt).
 * Club reconstitué pour une ancienne sauvegarde : marqué « estimé ».
 * @param {string[]} clubs
 * @param {boolean} guess
 */
function clubsHTML(clubs, guess) {
  const parts = clubs.map((teamId) => {
    const team = teamById(teamId);
    return team ? `<span class="ps-club">${logoHTML(team)}${teamLinkHTML(team)}</span>` : `<span class="ps-club">${esc(teamId)}</span>`;
  });
  if (!parts.length) return `<span class="dim">-</span>`;
  const mark = guess ? ` <abbr class="ps-guess" title="${esc(t("Estimated club: this season was played before clubs were recorded."))}">≈</abbr>` : "";
  return parts.join(`<span class="dim"> → </span>`) + mark;
}

/** Mois lisible ("2023-12" → « déc. 2023 »). */
const monthLabel = (/** @type {string} */ ym) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, (m || 1) - 1, 15).toLocaleDateString(getLang(), { month: "short", year: "numeric" }); // le 15 : pas de décalage de fuseau
};

/** Équipes réelles avant la carrière (data/teamHistory.json, Liquipedia), la plus récente en premier ; coach : aussi ses équipes de joueur. */
function realClubsHTML(/** @type {any} */ p) {
  const spells = state.career?.invented ? [] : realClubHistoryOf(p.id);
  if (!spells.length) return "";
  const rows = spells.map((s) => {
    const team = state.teams.find((x) => x.name.toLowerCase() === s.team.toLowerCase());
    const name = team ? `<span class="ps-club">${logoHTML(team)}${teamLinkHTML(team)}</span>` : `<span class="ps-club">${esc(s.team)}</span>`;
    const period = s.to ? `${monthLabel(s.from)} – ${monthLabel(s.to)}` : `${t("since")} ${monthLabel(s.from)}`;
    const tag = s.coach ? t("Coach") : s.sub ? t("Substitute") : s.loan ? t("On loan") : "";
    return `<li class="ps-spell"><span class="ps-period">${esc(period)}</span>${name}<span class="ps-how">${esc(tag)}</span></li>`;
  }).join("");
  return `<h4 class="ps-subhead">${t("Teams before the career")}</h4>
    <ol class="ps-career">${rows}</ol>
    <p class="hint ps-source">${t("Source: Liquipedia transfer pages (CC BY-SA), as of 4 December 2026.")}</p>`;
}

function historyHTML(/** @type {any} */ p) {
  const titles = titlesOf(p.id);
  const worlds = realWorldTitles(p.name) + titles.worlds;
  const majors = realMajorTitles(p.name) + titles.majors;
  const awards = Object.entries(awardsOf(p.id))
    .map(([k, n]) => `${esc(t(/** @type {Record<string, any>} */ (AWARD_LABELS)[k] ?? k))} ×${n}`)
    .join(", ");
  const moves = /** @type {any[]} */ (state.career?.market?.aiTransfers ?? []).filter((m) => m.playerId === p.id);
  const moveLines = moves.map((m) =>
    `<li>${t("This window: {from} → {to}", { from: m.fromTeamId ? teamLinkHTML(m.fromTeamId) : esc(t("Free agent")), to: teamLinkHTML(m.toTeamId) })}</li>`).join("");
  const rows = seasonRows(p.id)
    .map((r) => `<tr><td>${esc(r.year)}</td><td>${clubsHTML(r.clubs, r.guess)}</td><td class="num">${r.s.games ?? 0}</td><td class="num">${r.s.goals ?? 0}</td><td class="num">${r.s.saves ?? 0}</td><td class="num">${r.s.mvps ?? 0}</td><td class="num">${noteOf(r.s)}</td><td>${esc(r.honours)}</td></tr>`)
    .join("");
  const table = rows
    ? `<div class="scroll"><table class="sheet"><thead><tr><th>${t("Season")}</th><th>${t("Club")}</th><th class="num">${t("Games")}</th><th class="num">${t("Goals")}</th><th class="num">${t("Saves")}</th><th class="num">MVP</th><th class="num">${t("Note")}</th><th>${t("Honours")}</th></tr></thead><tbody>${rows}</tbody></table></div>`
    : `<p class="hint">${t("No season played in your career yet.")}</p>`;
  return `<section class="ps-block ps-block--wide"><h3>${t("History")}</h3>
    <dl class="summary-figures ps-figures">
      ${fig(t("Worlds won"), String(worlds))}
      ${fig(t("Majors won"), String(majors))}
    </dl>
    ${awards ? `<p class="ps-awards"><span class="dim">${t("Awards")}</span> ${awards}</p>` : ""}
    ${moveLines ? `<ul class="ps-moves">${moveLines}</ul>` : ""}
    ${table}
    ${realClubsHTML(p)}</section>`;
}

/** Bouton Négocier / Recruter, ou la raison pour laquelle on ne peut pas. */
function actionHTML(/** @type {any} */ p, /** @type {any} */ team, /** @type {boolean} */ retired) {
  const userTeamId = state.career?.userTeamId;
  if (retired || !userTeamId) return "";
  const note = (/** @type {string} */ text) => `<p class="hint ps-action-note">${esc(text)}</p>`;
  if (team?.id === userTeamId || inAcademy(p.id)) {
    const renewal = state.career?.market?.renewals?.find((/** @type {any} */ r) => r.playerId === p.id && r.status === "pending");
    return renewal && windowIsOpen()
      ? `<button type="button" class="btn btn--primary" data-ps-action="renew" data-id="${esc(p.id)}">${t("Negotiate his new contract")}</button>`
      : note(t("He plays for your club."));
  }
  if (!windowIsOpen()) return note(t("The transfer window is closed: come back at the next window to negotiate."));
  if (!canTarget(p)) return note(t("Not available in this transfer window."));
  return `<button type="button" class="btn btn--primary" data-ps-action="negotiate" data-id="${esc(p.id)}">${t(team ? "Negotiate" : "Recruit")}</button>`;
}

/** Message de la dernière action faite depuis la fiche (suivre, observer, essai). */
let sheetNotice = "";
/** @type {((kind: string, id: string) => string) | null} Action branchée par main.js ; renvoie le message à afficher. */
let sheetAction = null;
export const initSheetActions = (/** @type {(kind: string, id: string) => string} */ fn) => void (sheetAction = fn);

/** Suivre, comparer, observer, faire venir à l'essai. */
function toolsHTML(/** @type {any} */ p, /** @type {any} */ team) {
  if (!state.career) return "";
  const btn = (/** @type {string} */ kind, /** @type {string} */ label, off = false) => `<button type="button" class="btn btn--quiet" data-ps-tool="${kind}" data-id="${esc(p.id)}"${off ? " disabled" : ""}>${label}</button>`;
  const mine = team?.id === state.career.userTeamId || inAcademy(p.id);
  const scout = !mine && !potKnown(p) && hasStaff(state.career, "scout");
  const trial = !mine && !team && windowIsOpen() && state.career.prospects?.some((/** @type {any} */ x) => x.id === p.id);
  return [
    mine ? "" : btn("watch", t(isWatched(state.career, p.id) ? "Stop following" : "Follow")),
    btn("compare", t("Compare")),
    scout ? btn("scout", t("Send the scout ({n} left)", { n: scoutingOf(state.career).left }), scoutingOf(state.career).left <= 0) : "",
    trial ? btn("trial", t("Trial ({cost})", { cost: formatMoney(TRIAL.cost) })) : "",
  ].join("");
}

/** Courbe d'évolution : OVR à la fin de chaque saison de la carrière, puis aujourd'hui. */
function trackHTML(/** @type {any} */ p) {
  /** @type {[number, number][]} */
  const track = p.track ?? [];
  if (!track.length || p.role === "coach") return "";
  const points = [...track.map(([season, ovr]) => ({ label: String(seasonYear(season)), ovr })), { label: t("Now"), ovr: Math.round(overall(p)) }];
  const W = 560;
  const H = 130;
  const lo = Math.min(...points.map((x) => x.ovr)) - 2;
  const hi = Math.max(...points.map((x) => x.ovr)) + 2;
  const x = (/** @type {number} */ i) => 24 + (i * (W - 48)) / (points.length - 1);
  const y = (/** @type {number} */ v) => 24 + ((hi - v) * (H - 52)) / (hi - lo);
  const dots = points.map((q, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(q.ovr).toFixed(1)}" r="4"/><text x="${x(i).toFixed(1)}" y="${(y(q.ovr) - 9).toFixed(1)}" text-anchor="middle" class="is-value">${q.ovr}</text><text x="${x(i).toFixed(1)}" y="${H - 6}" text-anchor="middle">${esc(q.label)}</text>`).join("");
  return `<section class="ps-block ps-block--wide"><h3>${t("Progress")}</h3><svg class="ps-track" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(points.map((q) => `${q.label} : ${q.ovr}`).join(", "))}"><polyline points="${points.map((q, i) => `${x(i).toFixed(1)},${y(q.ovr).toFixed(1)}`).join(" ")}"/>${dots}</svg></section>`;
}

/** Contenu de la fiche d'un joueur ou d'un coach. */
export function playerSheetHTML(/** @type {string} */ id) {
  const found = findPerson(id);
  if (!found) return "";
  const { person: p, retired } = found;
  const team = retired ? null : teamOfPerson(id);
  const coach = p.role === "coach";
  const hurt = injuryEventsLeft(p);
  const sub = [
    team ? teamLinkHTML(team) : retired ? esc(t("Retired (last club: {team})", { team: p.teamName ?? "-" })) : inAcademy(id) ? esc(t("Your academy")) : esc(t("Free agent")),
    esc(p.region ?? ""),
    esc(t("{age} y.o.", { age: p.age ?? "-" })),
    coach ? esc(t("Coach")) : p.stats ? esc(t(POSITIONS.label[positionOf(p)])) : "",
  ].filter(Boolean).join(" · ");
  const figures = retired ? "" : `<dl class="summary-figures ps-figures">
      ${coach ? fig(t("Coaching"), ratingPill(coachingOf(p))) : fig("OVR", ratingPill(overall(p)))}
      ${fig(t("Potential"), coach ? ratingPill(p.coachPotential) : potPill(p))}
      ${coach ? "" : fig(t("Market value ($K)"), String(transferFee(p)))}
      ${hurt ? fig(t("Injured"), `<span class="injury">${t("{n} events", { n: hurt })}</span>`) : ""}
    </dl>`;
  return `<header class="ps-head">
      ${photoHTML(p, team)}
      <div class="ps-id">
        <h2>${playerNameHTML(p, { link: false })}${team?.id === state.career?.userTeamId ? ` <span class="tag">${t("Your club")}</span>` : ""}</h2>
        <p class="dim">${sub}</p>
        ${figures}
        <div class="actions ps-actions">${actionHTML(p, team, retired)}${retired || coach ? "" : toolsHTML(p, team)}</div>
        ${sheetNotice ? `<p class="summary-why" role="status">${esc(sheetNotice)}</p>` : ""}
      </div>
      <button type="button" class="btn btn--quiet ts-close" data-close autofocus aria-label="${t("Close")}">✕</button>
    </header>
    ${retired ? historyHTML(p) : `<div class="ps-grid">${coach ? "" : statsHTML(p)}${contractHTML(p, team)}${moraleHTML(p, team)}${trackHTML(p)}${historyHTML(p)}</div>`}`;
}

// ---------- Modale ----------

/** @type {HTMLDialogElement | null} */
let dialog = null;

/** Négocier : ferme la fiche, ouvre l'onglet Transfer window (via son bouton, qui ramène au club au besoin) et cible le joueur. */
function goNegotiate(/** @type {string} */ action, /** @type {string} */ id) {
  const found = findPerson(id);
  if (!found) return;
  // Toutes les modales ouvertes (fiche, fiche équipe, transferts) se ferment pour laisser voir le mercato.
  document.querySelectorAll("dialog[open]").forEach((d) => /** @type {HTMLDialogElement} */ (d).close());
  document.querySelector("[data-tab='market']")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  // Le panneau du mercato est redessiné par le changement d'onglet : on cible après ce rendu.
  requestAnimationFrame(() => (action === "renew" ? focusRenewal(id) : focusMarketOn(found.person)));
}

function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.className = "team-dialog player-dialog";
  dialog.addEventListener("click", (e) => {
    const el = /** @type {HTMLElement} */ (e.target);
    if (el === dialog || el.closest?.("[data-close]")) return dialog?.close();
    const btn = /** @type {HTMLElement | null} */ (el.closest?.("[data-ps-action]"));
    if (btn) return goNegotiate(/** @type {string} */ (btn.dataset.psAction), /** @type {string} */ (btn.dataset.id));
    const tool = /** @type {HTMLElement | null} */ (el.closest?.("[data-ps-tool]"));
    if (tool) {
      const { psTool = "", id = "" } = tool.dataset;
      if (psTool === "compare") return openCompare(id);
      sheetNotice = sheetAction?.(psTool, id) ?? "";
      return openPlayerSheet(id, true);
    }
    // Nom d'équipe dans la fiche : la fiche équipe doit passer devant, on ferme donc celle-ci.
    if (el.closest?.("[data-team-id]")) dialog?.close();
  });
  document.body.append(dialog);
  return dialog;
}

/** Ouvre la fiche d'un joueur ou d'un coach (par id). */
export function openPlayerSheet(/** @type {string} */ id, keepNotice = false) {
  if (!keepNotice) sheetNotice = "";
  const html = playerSheetHTML(id);
  if (!html) return;
  const d = ensureDialog();
  d.innerHTML = html;
  // Rouverte depuis une autre modale (fiche équipe, transferts) : elle repasse au premier plan.
  if (d.open) d.close();
  d.showModal();
  d.scrollTop = 0;
}

let wired = false;
/** Branche l'ouverture de la fiche sur tous les pseudos du document (clic, Entrée, Espace). */
export function initPlayerLinks() {
  if (wired) return;
  wired = true;
  document.addEventListener("click", (e) => {
    const link = /** @type {HTMLElement} */ (e.target).closest?.("[data-player-id]");
    if (!link) return;
    e.preventDefault();
    openPlayerSheet(/** @type {string} */ (link.getAttribute("data-player-id")));
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const link = /** @type {HTMLElement} */ (e.target).closest?.(".player-link[data-player-id]");
    if (!link) return;
    e.preventDefault();
    openPlayerSheet(/** @type {string} */ (link.getAttribute("data-player-id")));
  });
}

// @ts-check
// Fiche joueur commune (cahier des charges, section 6) : un pseudo cliquable (playerNameHTML, ui/flag.js) ouvre cette
// fiche dans une modale, où qu'il soit affiché. Un seul écouteur sur le document, comme pour la fiche équipe.
// Deux volets (Gauthier, 26/12/2026) : « Aujourd'hui » (attributs, contrat, moral, palmarès, courbe) et « Carrière »
// (saisons, équipes d'avant). Sur ordinateur rien ne défile : une liste trop longue passe en pages (fitLists).
import { state, teamById } from "../../app/state.js";
import { esc, formatMoney } from "../../shared/format.js";
import { t, getLang } from "../../shared/i18n/i18n.js";
import { STATS, REACTIVITY_STAT } from "../../domain/rules/constants.js";
import { POSITIONS } from "../../domain/rules/playerRules.js";
import { PLAYER_PHOTOS } from "../components/playerPhotos.js";
import { academyTeamIdOf, ageNow, findPerson } from "../../domain/history/people.js";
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
import { logoHTML, oldLogoHTML } from "../components/logo.js";
import { ratingPill, teamLinkHTML, tierClass } from "../components/teamLink.js";
import { formHTML, languageName } from "../club/teamLifeView.js";
import { languagesOf } from "../../domain/clubs/teamLife.js";
import { potPill, potKnown } from "../components/potential.js";
import { openCompare } from "./compareModal.js";
import { isWatched, scoutingOf } from "../../domain/market/scouting.js";
import { hasStaff } from "../../domain/clubs/clubOffice.js";
import { clauseAmount } from "../../domain/market/transfers.js";
import { TRIAL } from "../../domain/rules/dealRules.js";
import { traitHTML, canTarget, focusMarketOn, focusRenewal } from "../market/marketView.js";
import { faceHTML } from "../components/face.js";
import { miniTabsHTML, pickTab } from "../components/miniTabs.js";
import { notebookPagesHTML } from "../academy/notebookView.js";
import { isPc, isPhone } from "../components/fit.js";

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

/** Sans équipe pro : son académie (la vôtre ou celle d'un club IA), sinon agent libre. */
function withoutTeamHTML(/** @type {string} */ id) {
  const teamId = academyTeamIdOf(id);
  if (!teamId) return esc(t("Free agent"));
  return teamId === state.career.userTeamId ? esc(t("Your academy")) : t("{team} academy", { team: teamLinkHTML(teamId) });
}

// ---------- Photo ----------

/** Portrait dessiné (tous, sauf un joueur qui a une photo libre de droits), avec le maillot de son équipe. */
const avatarHTML = (/** @type {any} */ p) => `<span class="ps-avatar">${faceHTML(p, "xl")}</span>`;

/** Photo libre de droits (data/playerPhotos.js) si elle a été téléchargée, sinon l'avatar. */
function photoHTML(/** @type {any} */ p) {
  const photo = /** @type {Record<string, any>} */ (PLAYER_PHOTOS)[p.id];
  if (!photo || state.career?.invented) return `<figure class="ps-photo"><div class="ps-frame">${avatarHTML(p)}</div></figure>`;
  const credit = t("Photo: {author}, {license}", { author: photo.author, license: photo.license });
  // Fichier absent (script tools/fetchPhotos.ps1 pas encore lancé) : l'image disparaît, l'avatar reste.
  return `<figure class="ps-photo ps-photo--image"><div class="ps-frame">${avatarHTML(p)}<img src="${esc(photo.file)}" alt="${esc(p.name)}" loading="lazy" onerror="this.closest('.ps-photo').classList.add('ps-photo--broken');this.remove()"></div>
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
  // Couleur de la barre : mêmes paliers que les pastilles de note.
  const row = (/** @type {string} */ k) => meter(t(/** @type {Record<string, string>} */ (STAT_LABEL)[k]), p.stats[k], tierClass(p.stats[k]));
  return `<section class="ps-block ps-attrs"><h3>${t("Attributes")}</h3>${keys.map(row).join("")}</section>`;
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
    [t("Club"), team ? teamLinkHTML(team) : withoutTeamHTML(p.id)],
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
    // Nom coupé s'il est trop long : il reste lisible au survol.
    const name = `<span class="ps-club" title="${esc(s.team)}">${team ? logoHTML(team) + teamLinkHTML(team) : `${oldLogoHTML(s.team)}<span>${esc(s.team)}</span>`}</span>`;
    const period = s.to ? `${monthLabel(s.from)} – ${monthLabel(s.to)}` : `${t("since")} ${monthLabel(s.from)}`;
    const tag = s.coach ? t("Coach") : s.sub ? t("Substitute") : s.loan ? t("On loan") : "";
    return `<li class="ps-spell"><span class="ps-period">${esc(period)}</span>${name}<span class="ps-how">${esc(tag)}</span></li>`;
  }).join("");
  return `<section class="ps-block"><h3>${t("Teams before the career")}${pagerHTML()}</h3>
    <ol class="ps-career" data-ps-list="3">${rows}</ol>
    <p class="hint ps-source">${t("Source: Liquipedia transfer pages (CC BY-SA), as of 27 December 2026.")}</p></section>`;
}

/** Palmarès : Worlds et Majors gagnés, puis trophées individuels. */
function trophiesHTML(/** @type {any} */ p) {
  const titles = titlesOf(p.id);
  const awards = Object.entries(awardsOf(p.id))
    .map(([k, n]) => `${esc(t(/** @type {Record<string, any>} */ (AWARD_LABELS)[k] ?? k))} ×${n}`)
    .join(" · ");
  const won = (/** @type {string} */ label, /** @type {number} */ n) => `<div><dt>${label}</dt><dd>${CUP}${n}</dd></div>`;
  return `<section class="ps-block"><h3>${t("Trophies won")}</h3>
    <dl class="ps-won">${won(t("Worlds won"), realWorldTitles(p.name) + titles.worlds)}${won(t("Majors won"), realMajorTitles(p.name) + titles.majors)}</dl>
    <p class="hint">${awards || t("No individual award yet.")}</p></section>`;
}

const CUP = `<svg class="ps-cup" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v4M8 20h8"/></svg>`;

/** Flèches d'une liste trop longue pour l'écran, montrées par fitLists seulement si elles servent. */
const pagerHTML = () => `<span class="ps-pages" hidden><button type="button" data-ps-page="-1" aria-label="${t("Previous")}">${ARROW}</button><span></span><button type="button" data-ps-page="1" aria-label="${t("Next")}">${ARROW}</button></span>`;
const ARROW = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>`;

function historyHTML(/** @type {any} */ p) {
  const moves = /** @type {any[]} */ (state.career?.market?.aiTransfers ?? []).filter((m) => m.playerId === p.id);
  const moveLines = moves.map((m) =>
    `<li>${t("This window: {from} → {to}", { from: m.fromTeamId ? teamLinkHTML(m.fromTeamId) : esc(t("Free agent")), to: teamLinkHTML(m.toTeamId) })}</li>`).join("");
  const rows = seasonRows(p.id)
    .map((r) => `<tr><td>${esc(r.year)}</td><td>${clubsHTML(r.clubs, r.guess)}</td><td class="num">${r.s.games ?? 0}</td><td class="num">${r.s.goals ?? 0}</td><td class="num">${r.s.saves ?? 0}</td><td class="num">${r.s.mvps ?? 0}</td><td class="num"><b>${noteOf(r.s)}</b></td><td>${r.honours ? CUP + esc(r.honours) : ""}</td></tr>`)
    .join("");
  const table = rows
    ? `<div class="scroll"><table class="sheet ps-seasons"><thead><tr><th>${t("Season")}</th><th>${t("Club")}</th><th class="num">${t("Games")}</th><th class="num">${t("Goals")}</th><th class="num">${t("Saves")}</th><th class="num">MVP</th><th class="num">${t("Note")}</th><th>${t("Honours")}</th></tr></thead><tbody data-ps-list="1">${rows}</tbody></table></div>`
    : `<p class="hint">${t("No season played in your career yet.")}</p>`;
  return `<section class="ps-block"><h3>${t("Seasons")}${rows ? pagerHTML() : ""}</h3>
    ${moveLines ? `<ul class="ps-moves">${moveLines}</ul>` : ""}
    ${table}</section>
    ${realClubsHTML(p)}`;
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
  if (p.role === "coach") return "";
  const block = (/** @type {string} */ html) => `<section class="ps-block ps-progress"><h3>${t("Progress")}</h3>${html}</section>`;
  if (!track.length) return block(`<p class="hint">${t("The curve starts at the end of the first season.")}</p>`);
  const points = [...track.map(([season, ovr]) => ({ label: String(seasonYear(season)), ovr })), { label: t("Now"), ovr: Math.round(overall(p)) }];
  const W = isPhone() ? 560 : 1300;
  const H = isPhone() ? 190 : 260;
  const lo = Math.min(...points.map((x) => x.ovr)) - 1;
  const hi = Math.max(...points.map((x) => x.ovr)) + 1;
  const step = (W - 48) / (points.length - 1);
  const x = (/** @type {number} */ i) => (24 + i * step).toFixed(1);
  const y = (/** @type {number} */ v) => 34 + ((hi - v) * (H - 68)) / (hi - lo);
  const line = points.map((q, i) => `${x(i)},${y(q.ovr).toFixed(1)}`).join(" ");
  // « Aujourd'hui » finit au bord droit ; les années trop serrées sont sautées, en gardant de la place pour lui.
  const every = Math.ceil(56 / step);
  const yearShown = (/** @type {number} */ i) => i % every === 0 && W - Number(x(i)) > 125;
  const last = points.length - 1;
  const dots = points.map((q, i) => `<circle cx="${x(i)}" cy="${y(q.ovr).toFixed(1)}" r="5"/><text x="${x(i)}" y="${(y(q.ovr) - 12).toFixed(1)}" text-anchor="middle" class="is-value">${q.ovr}</text>${i === last ? `<text x="${W}" y="${H - 7}" text-anchor="end">${esc(q.label)}</text>` : yearShown(i) ? `<text x="${x(i)}" y="${H - 7}" text-anchor="middle">${esc(q.label)}</text>` : ""}`).join("");
  return block(`<svg class="ps-track" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(points.map((q) => `${q.label} : ${q.ovr}`).join(", "))}"><polygon points="${x(0)},${H - 30} ${line} ${x(last)},${H - 30}"/><polyline points="${line}"/>${dots}</svg>`);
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
    team ? teamLinkHTML(team) : retired ? esc(t("Retired (last club: {team})", { team: p.teamName ?? "-" })) : withoutTeamHTML(id),
    esc(p.region ?? ""),
    esc(t("{age} y.o.", { age: ageNow(p) ?? "-" })),
  ].filter(Boolean).join(" · ");
  const job = coach ? esc(t("Coach")) : p.stats ? esc(t(POSITIONS.label[positionOf(p)])) : "";
  const level = coach ? coachingOf(p) : retired ? null : overall(p);
  const figures = retired ? "" : `<dl class="ps-figures">
      <div class="ps-level ${level == null ? "" : tierClass(level)}"><dt>${!coach ? "OVR" : t("Coaching")}</dt><dd>${level == null ? "-" : Math.round(level)}</dd></div>
      ${fig(t("Potential"), coach ? ratingPill(p.coachPotential) : potPill(p))}
      ${coach ? "" : fig(t("Value"), formatMoney(transferFee(p)))}
      ${hurt ? fig(t("Injured"), `<span class="injury">${t("{n} events", { n: hurt })}</span>`) : ""}
    </dl>`;
  const now = `<div class="ps-now${coach ? " ps-now--coach" : ""}">${coach ? "" : statsHTML(p)}${contractHTML(p, team)}<div class="ps-side">${moraleHTML(p, team)}${trophiesHTML(p)}</div>${trackHTML(p)}</div>`;
  // Un retraité n'a plus que sa carrière.
  const body = retired
    ? `<div class="ps-past">${trophiesHTML(p)}${historyHTML(p)}</div>`
    : miniTabsHTML("player", [{ key: "now", label: t("Now"), html: now }, { key: "career", label: t("Career"), html: `<div class="ps-past">${historyHTML(p)}</div>` }, ...(p.academyLog?.length ? [{ key: "training", label: t("Training years"), html: notebookPagesHTML(p) }] : [])]);
  return `<div class="ps-sheet">
    <header class="ps-who">
      ${photoHTML(p)}
      <div class="ps-id">
        <h2>${playerNameHTML(p, { link: false })}${team?.id === state.career?.userTeamId ? ` <span class="tag">${t("Your club")}</span>` : ""}</h2>
        <p>${sub}</p>
        ${job ? `<p>${job}</p>` : ""}
      </div>
      ${figures}
      <div class="actions ps-actions">${actionHTML(p, team, retired)}${retired || coach ? "" : toolsHTML(p, team)}</div>
      ${sheetNotice ? `<p class="summary-why" role="status">${esc(sheetNotice)}</p>` : ""}
    </header>
    ${body}
    <button type="button" class="btn btn--quiet ts-close" data-close autofocus aria-label="${t("Close")}">✕</button>
  </div>`;
}

// ---------- Modale ----------

/** @type {HTMLDialogElement | null} */
let dialog = null;

/**
 * Ordinateur : si le volet ouvert dépasse de la fenêtre, ses listes passent en pages, les équipes d'avant d'abord, puis les saisons.
 * @param {HTMLElement} root
 */
function fitLists(root) {
  if (!isPc()) return;
  const panel = /** @type {HTMLElement | undefined} */ ([...root.querySelectorAll(".ps-past")].find((x) => /** @type {HTMLElement} */ (x).offsetParent));
  if (!panel) return;
  const tooTall = () => panel.scrollHeight > panel.clientHeight + 1;
  for (const list of /** @type {HTMLElement[]} */ ([...panel.querySelectorAll("[data-ps-list]")].reverse())) {
    if (list.dataset.per || !tooTall()) continue;
    const columns = Number(list.dataset.psList);
    const section = /** @type {HTMLElement} */ (list.closest("section"));
    /** @type {HTMLElement} */ (section.querySelector(".ps-pages")).hidden = false;
    let per = Math.ceil(list.children.length / columns) * columns;
    do {
      per -= columns;
      list.dataset.per = String(per);
      showPage(list, 0);
    } while (tooTall() && per > columns);
    section.style.minHeight = `${section.offsetHeight}px`; // la dernière page, plus courte, ne fait pas remonter la suite
  }
}

/** Montre une page d'une liste coupée par fitLists. */
function showPage(/** @type {HTMLElement} */ list, /** @type {number} */ page) {
  const per = Number(list.dataset.per), pages = Math.ceil(list.children.length / per);
  list.dataset.page = String(page);
  [...list.children].forEach((row, i) => (/** @type {HTMLElement} */ (row).hidden = Math.floor(i / per) !== page));
  const pager = /** @type {HTMLElement} */ (list.closest("section")?.querySelector(".ps-pages"));
  const [back, next] = pager.querySelectorAll("button");
  /** @type {HTMLElement} */ (pager.querySelector("span")).textContent = `${page + 1} / ${pages}`;
  back.disabled = page === 0;
  next.disabled = page === pages - 1;
}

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
    // Le volet est changé par miniTabs.js, après cet écouteur : on mesure juste avant l'affichage.
    if (el.closest?.("[data-mini-tab]")) return void requestAnimationFrame(() => dialog && fitLists(dialog));
    const turn = /** @type {HTMLElement | null} */ (el.closest?.("[data-ps-page]"));
    const list = /** @type {HTMLElement | null | undefined} */ (turn?.closest("section")?.querySelector("[data-ps-list]"));
    if (turn && list) return showPage(list, Number(list.dataset.page) + Number(turn.dataset.psPage));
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
  if (!keepNotice) {
    sheetNotice = "";
    pickTab("player", "now");
  }
  const html = playerSheetHTML(id);
  if (!html) return;
  const d = ensureDialog();
  d.innerHTML = html;
  // Rouverte depuis une autre modale (fiche équipe, transferts) : elle repasse au premier plan.
  if (d.open) d.close();
  d.showModal();
  d.scrollTop = 0;
  fitLists(d);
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

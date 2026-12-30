// @ts-check
// Onglet Ligue (maquette 1, Gauthier 29/12/2026) : la course d'une région avec sa ligne de relégation, deux duels en grand (dès deux barrages : un grand et la liste de tous),
// les barrages des autres régions et le cachet du club. Règles : domain/competition/season/partnerLeague.js.
import { state, teamById } from "../../app/state.js";
import { leagueOf, leagueOrgs } from "../../app/league.js";
import { clubRevenue } from "../../domain/clubs/clubs.js";
import { leagueFees, regionTable } from "../../domain/competition/season/partnerLeague.js";
import { LEAGUE } from "../../domain/rules/leagueRules.js";
import { REGION_ORDER } from "../../domain/rules/constants.js";
import { seasonYear } from "../../domain/history/honours.js";
import { esc, formatMoney } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { foldButton } from "../components/fit.js";
import { logoHTML } from "../components/logo.js";
import { teamLinkHTML } from "../components/teamLink.js";

/** @typedef {import("../../domain/competition/season/partnerLeague.js").LeagueRow} LeagueRow */
/** @typedef {import("../../domain/competition/season/partnerLeague.js").RegionTable} RegionTable */
/** @typedef {import("../../domain/competition/season/partnerLeague.js").PlayedTie} PlayedTie */
/** @typedef {import("../../domain/competition/season/partnerLeague.js").Tie} Tie */
/** @typedef {import("../../domain/competition/season/partnerLeague.js").Fee} Fee */
/** @typedef {{ season: any, partners: string[], ties: PlayedTie[], fees: Record<string, Fee>, live: boolean }} Shown saison affichée : en cours (live), ou la dernière terminée */
/** @typedef {{ title: string, partner: LeagueRow, other: LeagueRow, mark: string, note: string, hot: boolean }} Duel partner : club de gauche */

const IN_REGION_LABEL = { EU: "in Europe", NA: "in North America", MENA: "in the Middle East", SAM: "in South America", OCE: "in Oceania", APAC: "in Asia-Pacific", SSA: "in Sub-Saharan Africa" };
/** Largeur d'un logo sur la piste, en % : deux clubs à égalité se placent côte à côte. */
const LOGO_WIDTH = 5.2;
const TRACK = { left: 4, right: 96 };

/** Région affichée ("" = celle du club). */
let shownRegion = "";
/** Barrage choisi dans la liste (son partenaire) ; "" = celui du club, sinon le premier. */
let shownTie = "";

/** @returns {Shown | null} */
function shownSeason() {
  const run = state.career.currentRun?.run, league = leagueOf(state.career), last = state.career.history?.at(-1);
  if (!run && last?.league) return { season: last, partners: last.league.partners, ties: last.league.ties, fees: last.league.fees ?? {}, live: false };
  const season = run ?? { season: state.career.season, totals: {} }, partners = run?.partners ?? league.partners;
  return { season, partners, ties: run?.promotion?.ties ?? [], fees: leagueFees(season, leagueOrgs(), { ...league, partners, revenueOf: clubRevenue }), live: true };
}

const points = (/** @type {number} */ n) => String(Math.round(n));
const logoLink = (/** @type {string} */ id) => {
  const team = teamById(id);
  return `<span class="team-link" role="button" tabindex="0" data-team-id="${esc(id)}" title="${esc(team?.name ?? id)}">${logoHTML(team)}</span>`;
};

/** Place chaque logo sur la piste, sans chevauchement et dans l'ordre des points. @returns {number[]} positions en % */
function spread(/** @type {LeagueRow[]} */ rows, /** @type {number} */ max) {
  const at = rows.map((r) => TRACK.left + ((TRACK.right - TRACK.left) * r.points) / max); // du premier au dernier
  for (let i = at.length - 2; i >= 0; i--) at[i] = Math.max(at[i], at[i + 1] + LOGO_WIDTH);
  at.forEach((x, i) => (at[i] = Math.min(x, i ? at[i - 1] - LOGO_WIDTH : TRACK.right)));
  return at;
}

/** La course : partenaires au-dessus de la ligne, clubs sans licence en dessous, zone rouge pour les licences en jeu. */
function trackHTML(/** @type {RegionTable} */ table) {
  const best = Math.max(...[...table.partners, ...table.others].map((r) => r.points), 60);
  const step = [5, 10, 20, 25, 50, 100].find((s) => best / s <= 6) ?? 200;
  const max = Math.ceil(best / step) * step;
  const [top, low] = [spread(table.partners, max), spread(table.others, max)];
  const marks = Array.from({ length: max / step + 1 }, (_, i) => `<i style="left:${TRACK.left + ((TRACK.right - TRACK.left) * i * step) / max}%"><span>${i * step}${i * step === max ? ` ${t("pts")}` : ""}</span></i>`).join("");
  const row = (/** @type {LeagueRow[]} */ rows, /** @type {number[]} */ at, /** @type {string} */ cls) =>
    rows.map((r, i) => `<div class="lg-club ${cls}${r.id === state.career.userTeamId ? " is-mine" : ""}" style="left:${at[i].toFixed(2)}%">${logoLink(r.id)}<b>${points(r.points)}</b></div>`).join("");
  // La zone s'arrête entre le dernier partenaire en danger et le premier à l'abri.
  const safe = table.partners.length - table.ties.length - 1;
  const zone = !table.ties.length ? 0 : safe >= 0 ? (top[safe] + top[safe + 1]) / 2 : (top[0] ?? 0) + LOGO_WIDTH / 2;
  return `<section class="lg-track"><div class="lg-lanes">${marks}<span class="lg-zone" style="width:${zone.toFixed(2)}%"></span><span class="lg-line"></span>
      <h3 class="lg-lane is-top">${t("Partners")}</h3><h3 class="lg-lane is-low">${t("Without a licence")}</h3>${row(table.partners, top, "is-top")}${row(table.others, low, "is-low")}</div></section>`;
}

/** Duels à montrer : la place du club d'abord s'il est dans la région, puis les barrages. */
function duelsOf(/** @type {RegionTable} */ table, /** @type {Shown} */ shown) {
  const uid = state.career.userTeamId, { partners, others } = table;
  const played = (/** @type {string} */ id) => shown.ties.find((x) => x.partner === id || x.challenger === id);
  /** @returns {Duel} */
  const duel = (/** @type {LeagueRow} */ partner, /** @type {LeagueRow} */ other, title = "") => {
    const tie = played(partner.id), hot = Boolean(tie) || (!seasonOver(shown) && table.ties.some((x) => x.partner === partner.id && x.challenger === other.id));
    const name = (/** @type {string} */ id) => esc(teamById(id)?.name ?? id);
    if (tie) return { title: title || t("Play-off played"), partner, other, mark: `${tie.scoreA} - ${tie.scoreB}`, note: t(tie.winnerId === partner.id ? "{team} keep their licence" : "{team} take the licence", { team: name(tie.winnerId) }), hot };
    const gap = Math.round(partner.points - other.points);
    if (hot) return { title: title || t("Play-off in sight"), partner, other, mark: t("BO7"), note: t("{team} have more points", { team: name(other.id) }), hot };
    return { title: title || t("Last licence"), partner, other, mark: gap ? `+${Math.abs(gap)}` : "=", note: t("No play-off"), hot };
  };
  const spots = Math.max(1, table.ties.length); // sans barrage en vue, on montre quand même la dernière licence
  const pairs = Array.from({ length: spots }, (_, i) => [partners.at(-1 - i), others[i]]).filter(([a, b]) => a && b);
  /** @type {Duel[]} */ const duels = [];
  const mine = [...partners, ...others].find((r) => r.id === uid);
  const own = pairs.find((p) => p.includes(mine));
  if (own && mine) duels.push(duel(/** @type {LeagueRow} */ (own[0]), /** @type {LeagueRow} */ (own[1]), t("Your place")));
  // Pas de duel direct : un partenaire à l'abri se compare au premier club en danger, les autres à la dernière place de barrage.
  const mark = mine?.partner ? partners.at(-spots) : others[spots - 1];
  if (mine && mark && !own) {
    const gap = Math.round(mine.points - mark.points);
    duels.push({ title: t("Your place"), partner: mine, other: mark, mark: gap > 0 ? `+${gap}` : gap < 0 ? `−${-gap}` : "=", note: t(mine.partner ? "above the danger zone" : "for a play-off place"), hot: false });
  }
  for (const [partner, other] of pairs) if (partner !== own?.[0] && duels.length < 2) duels.push(duel(/** @type {LeagueRow} */ (partner), /** @type {LeagueRow} */ (other)));
  return duels;
}

const seasonOver = (/** @type {Shown} */ shown) => !shown.live || Boolean(shown.season.promotion);

function duelHTML(/** @type {Duel} */ d) {
  const side = (/** @type {LeagueRow} */ r) => `<div class="${r.id === state.career.userTeamId ? "is-mine" : ""}">${logoLink(r.id)}<p><small>${t(r.partner ? "Partner" : "Without a licence")}</small><b>${teamLinkHTML(r.id)}</b><strong>${points(r.points)}</strong></p></div>`;
  return `<section class="lg-duel"><header><h3>${d.title}</h3></header><div class="lg-versus">${side(d.partner)}<p class="lg-gap${d.hot ? " is-hot" : ""}"><b>${d.mark}</b><span>${d.note}</span></p>${side(d.other)}</div></section>`;
}

/** Dès deux barrages : celui qu'on a choisi en grand, et la liste de tous à côté. */
function splitHTML(/** @type {Tie[]} */ ties, /** @type {RegionTable} */ table, /** @type {Shown} */ shown, /** @type {string} */ where) {
  const rows = Object.fromEntries([...table.partners, ...table.others].map((r) => [r.id, r])), uid = state.career.userTeamId;
  const tie = ties.find((x) => x.partner === shownTie) ?? ties.find((x) => x.partner === uid || x.challenger === uid) ?? ties[0];
  const played = shown.ties.find((x) => x.partner === tie.partner);
  const name = (/** @type {string} */ id) => esc(teamById(id)?.name ?? id);
  const big = { title: t(played ? "Play-off played" : tie.partner === uid || tie.challenger === uid ? "Your place" : "Play-off in sight"), partner: rows[tie.partner], other: rows[tie.challenger], hot: true,
    mark: played ? `${played.scoreA} - ${played.scoreB}` : t("BO7"),
    note: played ? t(played.winnerId === played.partner ? "{team} keep their licence" : "{team} take the licence", { team: name(played.winnerId) }) : t("{team} have more points", { team: name(tie.challenger) }) };
  const side = (/** @type {string} */ id, /** @type {string} */ cls) => `<span class="${cls}${id === uid ? " is-mine" : ""}">${name(id)}</span>`;
  const item = (/** @type {Tie} */ x) => {
    const done = shown.ties.find((p) => p.partner === x.partner);
    return `<li><button type="button" data-league-tie="${esc(x.partner)}" aria-pressed="${x === tie}">${logoHTML(teamById(x.partner))}${side(x.partner, "is-left")}<b>${points(rows[x.partner].points)}</b><em>${done ? `${done.scoreA} - ${done.scoreB}` : t("BO7")}</em><b>${points(rows[x.challenger].points)}</b>${side(x.challenger, "is-right")}${logoHTML(teamById(x.challenger))}</button></li>`;
  };
  return `<div class="lg-duels is-split">${duelHTML(big)}<section class="lg-duel lg-all"><header><h3>${t("All play-offs {where}", { where })}</h3></header><ul>${ties.map(item).join("")}</ul></section></div>`;
}

/** Une ligne par région : sa dernière licence contre son meilleur club sans licence. Un clic l'affiche en grand. */
function regionRowHTML(/** @type {string} */ region, /** @type {RegionTable} */ table, /** @type {Shown} */ shown) {
  const tie = shown.ties.find((x) => x.region === region) ?? null;
  const partner = tie ? table.partners.find((r) => r.id === tie.partner) : table.partners.at(-1), other = tie ? table.others.find((r) => r.id === tie.challenger) : table.others[0];
  if (!partner || !other) return "";
  const hot = !seasonOver(shown) && table.ties.length > 0;
  const status = tie ? `<em class="is-hot">${tie.scoreA} - ${tie.scoreB}</em>` : hot ? `<em class="is-hot">${t("Play-off")}</em>` : `<em>${t("Safe for now")}</em>`;
  return `<li><button type="button" data-league-region="${region}" aria-label="${esc(t("Show {region}", { region }))}">${region}</button><span class="is-partner">${logoLink(partner.id)}</span><b>${points(partner.points)}</b>${status}<b>${points(other.points)}</b><span>${logoLink(other.id)}</span></li>`;
}

/** Lignes du cachet : part fixe, part de classement, aide de relégation. */
function feeHTML(/** @type {any} */ team, /** @type {Shown} */ shown) {
  const fee = shown.fees[team.id];
  const line = (/** @type {string} */ label, /** @type {number} */ amount) => (amount ? `<li><span>${label}</span><b>${esc(formatMoney(amount))}</b></li>` : "");
  const lines = fee ? `${line(t("Fixed share of a partner"), fee.fixed)}${line(t("Regional ranking"), fee.ranking)}${line(t("Aid after a relegation"), fee.aid)}` : "";
  const why = team.org === false ? t("A team without an org is not in the league.") : t("{n} points are enough for a share of the ranking.", { n: LEAGUE.minPoints });
  return `<div class="lg-fee"><h3>${shown.live ? t("Your expected fee") : t("Your {year} fee", { year: seasonYear(shown.season.season) })}</h3><b class="lg-sum">${esc(formatMoney(fee?.total ?? 0))}</b>${lines ? `<ul>${lines}</ul>` : `<p class="hint">${why}</p>`}</div>`;
}

/** Ce qui peut encore changer le classement. */
function stillToPlay(/** @type {Shown} */ shown) {
  if (!shown.live) return t("Final ranking of {year}", { year: seasonYear(shown.season.season) });
  if (shown.season.worlds) return t("Only the play-offs are left.");
  if (shown.season.splits?.[1]?.major) return t("Points still to win: the Worlds or the Utopia Cup.");
  return t("Points still to win at every event.");
}

function rulesHTML() {
  const rules = [
    t("{n} partner clubs hold a licence. The number per region never changes.", { n: Object.values(LEAGUE.licences).reduce((a, b) => a + b, 0) }),
    t("League points: Opens, Majors, Worlds, and a third of the Utopia Cup points."),
    t("After the Worlds, every club without a licence that has more points than a partner plays it in a best of 7: the best against the weakest, then the next ones."),
    t("Every club with an org and {n} points is paid at the end of the season. Mid-table earns more than the top, already paid by the Majors and the Worlds.", { n: LEAGUE.minPoints }),
    t("Small partners also get a fixed share. After a relegation, half of it is still paid for one season."),
  ];
  return `<dialog id="league-rules" class="fold"><div class="fold-body"><button type="button" class="btn btn--quiet fold-close" data-fold-close>${t("Close")}</button><h3>${t("How the league works")}</h3><ul class="lg-rules">${rules.map((r) => `<li>${r}</li>`).join("")}</ul></div></dialog>`;
}

/** Contenu de l'onglet. */
export function leagueHTML(/** @type {any} */ team) {
  const shown = shownSeason();
  if (!shown) return "";
  const orgs = leagueOrgs(), regions = REGION_ORDER.filter((r) => orgs.some((x) => x.region === r));
  const tables = Object.fromEntries(regions.map((r) => [r, regionTable(shown.season, r, orgs, shown.partners)]));
  const region = regions.includes(shownRegion) ? shownRegion : regions.includes(team.region) ? team.region : regions[0];
  const table = tables[region], where = t(/** @type {Record<string, string>} */ (IN_REGION_LABEL)[region]);
  const done = shown.ties.filter((x) => x.region === region).length, ahead = seasonOver(shown) ? 0 : table.ties.length;
  const title = done ? t(done > 1 ? "The play-offs {where}" : "The play-off {where}", { where }) : seasonOver(shown) ? t("No play-off {where}", { where })
    : t(ahead > 1 ? "{n} play-offs in sight {where}" : ahead ? "A play-off in sight {where}" : "No play-off in sight {where}", { n: ahead, where });
  const ties = seasonOver(shown) ? shown.ties.filter((x) => x.region === region) : table.ties;
  const duels = duelsOf(table, shown);
  return `<div class="league"><header><h2>${title}</h2><p>${stillToPlay(shown)}</p><div class="seg-pills">${regions.map((r) => `<button type="button" data-league-region="${r}" aria-pressed="${r === region}">${r}</button>`).join("")}</div></header>
      ${trackHTML(table)}
      ${ties.length > 1 ? splitHTML(ties, table, shown, where) : `<div class="lg-duels${duels.length < 2 ? " is-single" : ""}">${duels.map(duelHTML).join("")}</div>`}
      <aside class="lg-side"><h3>${t("Play-offs of the other regions")}</h3><p class="lg-key"><span>${t("Partner")}</span><span>${t("Without a licence")}</span></p><ul class="lg-regions">${regions.filter((r) => r !== region).map((r) => regionRowHTML(r, tables[r], shown)).join("")}</ul>
        ${feeHTML(team, shown)}${foldButton("league-rules", t("How the league works"))}</aside></div>${rulesHTML()}`;
}

/** Vrai si le club a une licence cette saison (fiche d'équipe). */
export const isPartner = (/** @type {string} */ teamId) => (state.career?.currentRun?.run?.partners ?? (state.career ? leagueOf(state.career).partners : [])).includes(teamId);

/** Choix de la région, par les pastilles ou par une ligne de la liste. */
export function initLeague(/** @type {HTMLElement} */ el, /** @type {() => void} */ onChange) {
  el.addEventListener("click", (e) => {
    const b = /** @type {HTMLElement} */ (e.target).closest?.("[data-league-region], [data-league-tie]");
    if (!b) return;
    if (b.hasAttribute("data-league-tie")) shownTie = b.getAttribute("data-league-tie") ?? "";
    else shownRegion = b.getAttribute("data-league-region") ?? "";
    onChange();
  });
}

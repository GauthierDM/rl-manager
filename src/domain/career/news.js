// @ts-check
// News du monde, montrées sur l'accueil et dans le menu de fin de saison (Gauthier, 26/12/2026). Rien n'est sauvegardé :
// tout se déduit des transferts, rumeurs, retraites, récompenses et résultats déjà dans la carrière.
// Titres et détails sont des clés anglaises, traduites à l'affichage.

import { minGamesForNote } from "../competition/match/leaders.js";

/** @typedef {"result" | "form" | "rumour" | "transfer" | "award" | "club" | "retired"} NewsKind */
/** @typedef {{ kind: NewsKind, title: string, detail: string, params: Record<string, any>, playerId?: string, teamId?: string, mine?: boolean, event?: any }} News event : événement de club ; playerId : visage montré ; teamId : club dont on prend les couleurs et le logo ; params.event, params.award, params.fee : à traduire ou à mettre en forme */

/** Titre court de chaque événement de club ; le texte complet vient de ui/market/clubEventText.js. */
export const CLUB_TITLE = /** @type {Record<string, string>} */ ({
  sponsor: "{team} signs a new sponsor", megaSponsor: "A huge sponsor for {team}", investor: "An investor bets on {team}", leagueSlot: "{team} moves into {game}",
  otherGameTransfer: "{team} spends big on {game}", bootcampCancelled: "{team} cancels its bootcamp", salaryDelays: "{team} pays its players late", bankruptcy: "{team} goes bankrupt",
  pause: "{org} takes a year off", withdrawal: "{org} leaves for a year", comeback: "{team} is back", comebackRoster: "{team} is back", newOrgYouth: "{name} returns to Rocket League",
  newOrgOpportunist: "{name} joins Rocket League", newOrgGiant: "{name} lands in {region}", orgSold: "{org} has been sold", ceoReturn: "{team} is back", promiseBroken: "{name} leaves your team", worldsPlace: "{to} takes a Worlds place from {from}", regionBoost: "Money pours into {region}", academyFunding: "You can pay for another team's academy", academyClosed: "{team} closes its academy", academyReopened: "{team} reopens its academy", richOutpost: "{team} opens an academy in {region}",
  golden_title: "{country} is falling for Rocket League", golden_streamer: "{country} is falling for Rocket League", golden_major: "{country} is falling for Rocket League", golden_star: "{country} is falling for Rocket League",
  golden_celebrity: "{country} is falling for Rocket League", golden_ambassador: "{country} is falling for Rocket League", farewell: "Golden retirement: {player} joins {team}", majorCities: "The Majors have found their cities", worldsCity: "The {year} Worlds go to {city}", ewcCity: "The {year} Esports World Cup goes to {city}", cupSponsor: "A big sponsor: {cup}", goldenStart: "Golden age for {country}", goldenEnd: "The golden age of {country} is over",
});
/** Les plus marquants d'abord ; un simple sponsor passe en dernier. */
const CLUB_ORDER = ["goldenStart", "golden_title", "golden_streamer", "golden_major", "golden_star", "golden_celebrity", "golden_ambassador", "farewell", "goldenEnd", "cupSponsor", "majorCities", "worldsCity", "ewcCity", "worldsPlace", "regionBoost", "newOrgGiant", "bankruptcy", "megaSponsor", "orgSold", "newOrgOpportunist", "newOrgYouth", "withdrawal", "pause", "comebackRoster", "comeback", "ceoReturn", "leagueSlot", "otherGameTransfer", "investor", "richOutpost", "academyReopened", "academyClosed", "salaryDelays", "bootcampCancelled"];
const clubRank = (/** @type {string} */ kind) => (CLUB_ORDER.indexOf(kind) + 1 || CLUB_ORDER.length + 1);

/** Tournois joués d'une saison, le dernier d'abord : Opens de la région, Majors, Worlds. */
function results(/** @type {any} */ run, /** @type {string} */ region) {
  const events = [];
  for (const split of run?.splits ?? []) {
    for (const open of split.opens ?? []) if (open.region === region && open.ranking?.length) events.push(open);
    if (split.major?.ranking?.length) events.push(split.major);
  }
  if (run?.ewc?.ranking?.length) events.push(run.ewc);
  if (run?.worlds?.ranking?.length) events.push({ name: "World Championship", ranking: run.worlds.ranking });
  return events.reverse();
}

/** Une news de chaque liste à tour de rôle : jamais quatre transferts de suite. */
export function mix(/** @type {News[][]} */ lists) {
  const out = [];
  for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (l[i]) out.push(l[i]);
  return out;
}

/**
 * @param {{ career: any, team: any, live: boolean, windowOpen: boolean, retirees: { id: string, name: string, ovr?: number, teamId?: string | null, teamName?: string }[],
 *   personOf: (id: string) => any, starOf: (teamId: string) => string | undefined, teamName: (id: string) => string, ovrOf: (p: any) => number }} world live : une saison est en cours
 * @returns {News[]}
 */
export function worldNews({ career, team, live, windowOpen, retirees, personOf, starOf, teamName, ovrOf }) {
  const market = career.market, last = career.history?.at(-1);
  const level = (/** @type {string} */ id) => ovrOf(personOf(id)) || 0;

  const played = live ? results(career.currentRun?.run, team.region).map((e) => ({
    kind: /** @type {const} */ ("result"), title: "{team} wins {event}", detail: "{other} loses the final.", params: { team: teamName(e.ranking[0]), event: e.name, other: teamName(e.ranking[1]) }, teamId: e.ranking[0], playerId: starOf(e.ranking[0]), mine: e.ranking[0] === team.id,
  })) : [];

  // Meilleure note et meilleur buteur de la saison en cours, avec assez de manches.
  const stats = live ? career.currentRun?.seasonStats ?? {} : {}, min = minGamesForNote(stats);
  const regulars = Object.keys(stats).filter((id) => stats[id].games && stats[id].games >= min && personOf(id)?.teamId);
  const best = (/** @type {(s: any) => number} */ value) => [...regulars].sort((a, b) => value(stats[b]) - value(stats[a]))[0];
  const note = best((s) => s.score / s.games), scorer = best((s) => s.goals);
  const about = (/** @type {string} */ id, /** @type {string} */ title, /** @type {string} */ detail) => ({
    kind: /** @type {const} */ ("form"), title, detail, params: { player: personOf(id).name, note: (stats[id].score / stats[id].games).toFixed(2), n: stats[id].games, goals: stats[id].goals }, playerId: id, teamId: personOf(id).teamId, mine: team.playerIds.includes(id),
  });
  const form = note ? [about(note, "{player} is the best player right now", "Average rating of {note} over {n} games."), about(scorer, "{player} leads the scorers", "{goals} goals since the start of the season.")] : [];

  const rumours = (windowOpen ? market?.rumours ?? [] : []).filter((/** @type {any} */ r) => personOf(r.playerId)).map((/** @type {any} */ r) => ({
    kind: /** @type {const} */ ("rumour"), title: r.key, detail: "Only a rumour for now.", params: r.params, playerId: r.playerId, teamId: personOf(r.playerId).teamId, mine: team.playerIds.includes(r.playerId),
  })).sort((/** @type {News} */ a, /** @type {News} */ b) => Number(b.mine) - Number(a.mine));

  // Roster figé trop longtemps : qui s'est fait virer, et par qui.
  const clashNames = (/** @type {any} */ m) => {
    const [out, a, b] = m.clash ? [m.clash.outId, ...m.clash.byIds].map((id) => personOf(id)?.name) : [];
    return out && a && b ? { out, a, b } : null;
  };
  // Un joueur qui a bougé deux fois : seulement son dernier club.
  const moves = new Map();
  for (const m of market?.aiTransfers ?? []) if (m.kind !== "coach" && m.toTeamId && personOf(m.playerId)) moves.set(m.playerId, m);
  const transfers = [...moves.values()].sort((a, b) => level(b.playerId) - level(a.playerId)).map((m) => ({
    kind: /** @type {const} */ ("transfer"), title: m.kind === "loan" ? "{player} on loan at {team}" : "{player} joins {team}",
    detail: clashNames(m) ? "{out} was kicked out by {a} and {b} after a falling-out." : m.kind === "loan" ? "{from} lends him until the end of the season." : !m.fromTeamId ? "He had no club." : m.fee > 0 ? "{from} receives {fee}." : "He leaves {from} for free.",
    params: { player: personOf(m.playerId).name, team: teamName(m.toTeamId), from: m.fromTeamId ? teamName(m.fromTeamId) : "", fee: m.fee, ...clashNames(m) }, playerId: m.playerId, teamId: m.toTeamId,
  }));
  if (live || !last) return mix([played, form, rumours, transfers]);

  const awards = (last.awards ?? []).filter((/** @type {any} */ a) => personOf(a.playerId)).map((/** @type {any} */ a) => ({
    kind: /** @type {const} */ ("award"), title: "{award}: {player}", detail: "Voted at the end of the {year} season.", params: { award: a.kind, player: personOf(a.playerId).name, season: last.season }, playerId: a.playerId, teamId: a.teamId || personOf(a.playerId).teamId,
  }));
  const clubs = [...(last.clubEvents ?? [])].filter((e) => e.kind in CLUB_TITLE).sort((a, b) => Number(b.teamId === team.id) - Number(a.teamId === team.id) || clubRank(a.kind) - clubRank(b.kind))
    .map((e) => ({ kind: /** @type {const} */ ("club"), title: CLUB_TITLE[e.kind], detail: "", params: {}, event: e, teamId: e.teamId, mine: e.teamId === team.id }));
  const retired = [...retirees].sort((a, b) => (b.ovr ?? 0) - (a.ovr ?? 0)).slice(0, 3).map((r) => ({
    kind: /** @type {const} */ ("retired"), title: "{player} retires", detail: "{n} players stop this off-season.", params: { player: r.name, n: retirees.length }, playerId: r.id, teamId: r.teamId ?? undefined,
  }));
  return mix([rumours, transfers, awards, clubs, retired]);
}

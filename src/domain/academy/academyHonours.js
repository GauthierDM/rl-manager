// @ts-check
// Palmarès des académies (Gauthier, 28/12/2026) : le mur des trophées année par année, les records, et le classement de toutes les
// académies depuis le début de la carrière. Fonctions pures sur career.academyRecords (academyRecords.js) et career.history.
import { ACADEMY } from "../rules/economy.js";
import { countTitles } from "./academyRecords.js";
import { ovrOf } from "../players/players.js";

/** @typedef {import("./academyRecords.js").AcademyRecord} AcademyRecord */
/** @typedef {import("./academyRecords.js").AcademyTitle} AcademyTitle */
/** @typedef {import("./academyRecords.js").AcademySeason} AcademySeason */
/** @typedef {import("./academyRecords.js").Named} Named */
/** @typedef {import("./academyRecords.js").TitleKind} TitleKind */
/** @typedef {{ season: number, titles: AcademyTitle[], trio: Named[], best: { kind: TitleKind, place: number } | null }} WallYear best : meilleure place sans titre */
/** @typedef {{ teamId: string, open: number, major: number, worlds: number, total: number, trained: number, points: number }} AcademyRank */

const KINDS = /** @type {const} */ (["worlds", "major", "open"]);

/**
 * Meilleure place d'une saison (à place égale, l'événement le plus grand), ou null sans événement joué.
 * @param {{ opens: number[], majors: number[], worlds: number | null }} s ligne du bilan ou du carnet
 */
export function bestPlace({ opens, majors, worlds }) {
  const places = { worlds: worlds ? [worlds] : [], major: majors, open: opens };
  const list = KINDS.flatMap((kind) => places[kind].map((place) => ({ kind, place })));
  return list.sort((a, b) => a.place - b.place)[0] ?? null;
}

/** Le mur : une ligne par saison jouée, la plus récente d'abord, trophées du plus grand au plus petit. @returns {WallYear[]} */
export function trophyWall(/** @type {AcademyRecord | undefined} */ rec) {
  const titles = rec?.titles ?? [];
  const seasons = new Map((rec?.seasons ?? []).map((s) => [s.season, s]));
  return [...new Set([...seasons.keys(), ...titles.map((x) => x.season)])].sort((a, b) => b - a).map((season) => {
    const won = titles.filter((x) => x.season === season).sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
    const row = seasons.get(season);
    // L'équipe du plus beau titre ; sans titre, celle de fin de saison.
    return { season, titles: won, trio: won.find((x) => x.trio?.length)?.trio ?? row?.trio ?? [], best: row ? bestPlace(row) : null };
  });
}

/**
 * L'année de l'académie, pour le bilan de fin de saison : titres, place, et niveau de chaque jeune avant et après l'entraînement.
 * null si elle n'a pas joué cette saison-là. @param {AcademyRecord | undefined} rec @param {number} season @param {any[]} kids @param {string} teamId
 */
export function academyYear(rec, season, kids, teamId) {
  const row = rec?.seasons?.find((s) => s.season === season);
  if (!row) return null;
  const rows = kids.flatMap((p) => {
    const year = p.academyLog?.find((/** @type {any} */ y) => y.season === season && y.teamId === teamId);
    const { stats } = year ?? {};
    return year ? [{ kid: p, from: year.ovr, to: Math.round(ovrOf(p)), goals: stats?.goals ?? 0, note: stats?.games ? stats.score / stats.games : null }] : [];
  });
  return { ...row, titles: countTitles((rec?.titles ?? []).filter((x) => x.season === season)), kids: rows.sort((a, b) => (b.note ?? 0) - (a.note ?? 0)) };
}

/** Titres d'académie gagnés par le manager dans ses clubs précédents : le palmarès reste au club, son bilan le suit. */
export const titlesElsewhere = (/** @type {Record<string, AcademyRecord>} */ records, /** @type {any[]} */ history, /** @type {string} */ teamId) =>
  (history ?? []).filter((h) => h.userTeamId && h.userTeamId !== teamId)
    .reduce((sum, h) => sum + (records[h.userTeamId]?.titles ?? []).filter((x) => x.season === h.season).length, 0);

/** Records de l'académie : plus jeune champion, joueur le plus titré, meilleure saison, plus longue série, meilleure note. Vides tant qu'il n'y a pas de titre. */
export function academyFeats(/** @type {AcademyRecord | undefined} */ rec) {
  const wins = (rec?.titles ?? []).flatMap((title) => (title.trio ?? []).map((p) => ({ ...p, title })));
  /** @type {Map<string, { name: string, titles: number }>} */
  const byPlayer = new Map();
  for (const { id, name } of wins) byPlayer.set(id, { name, titles: (byPlayer.get(id)?.titles ?? 0) + 1 });
  const years = trophyWall(rec).filter((y) => y.titles.length);
  return {
    youngest: wins.filter((w) => w.age).sort((a, b) => (a.age ?? 0) - (b.age ?? 0))[0] ?? null,
    mostTitles: [...byPlayer.values()].sort((a, b) => b.titles - a.titles)[0] ?? null,
    streak: [...(rec?.seasons ?? [])].filter((s) => s.streak).sort((a, b) => (b.streak ?? 0) - (a.streak ?? 0))[0] ?? null,
    bestNote: (rec?.seasons ?? []).flatMap((s) => (s.best ? [{ ...s.best, season: s.season }] : [])).sort((a, b) => b.note - a.note)[0] ?? null,
    bestYear: [...years].sort((a, b) => b.titles.length - a.titles.length)[0] ?? null,
  };
}

/** Joueurs qui ont été titulaires en RLCS (assez de matchs dans une saison), d'après l'historique et la saison en cours. */
export function rlcsStarters(/** @type {any[]} */ history, /** @type {Record<string, any>} */ seasonStats = {}) {
  const starters = new Set();
  for (const stats of [...(history ?? []).map((h) => h.players ?? {}), seasonStats]) {
    for (const [id, s] of Object.entries(stats)) if ((s?.games ?? 0) >= ACADEMY.ranking.starterGames) starters.add(id);
  }
  return starters;
}

/**
 * Meilleures académies depuis le début de la carrière (ACADEMY.ranking) : titres du circuit, et jeunes formés (promus ou vendus)
 * devenus titulaires en RLCS. Les académies fermées comptent.
 * @param {Record<string, AcademyRecord>} records
 * @param {Set<string>} starters rlcsStarters
 * @returns {AcademyRank[]}
 */
export function bestAcademies(records, starters) {
  const { points } = ACADEMY.ranking;
  return Object.entries(records).map(([teamId, rec]) => {
    const n = countTitles(rec.titles);
    const pros = new Set([...rec.promoted, ...(rec.exits ?? []).filter((e) => e.kind === "sold")].map((p) => p.id));
    const trained = [...pros].filter((id) => starters.has(id)).length;
    return { teamId, ...n, trained, points: n.worlds * points.worlds + n.major * points.major + n.open * points.open + trained * points.trained };
  }).filter((r) => r.points > 0).sort((a, b) => b.points - a.points || b.worlds - a.worlds || b.major - a.major);
}

/** @typedef {import("./academyNotebook.js").NotebookYear} NotebookYear */
/**
 * @typedef {{ year: NotebookYear, from: number, mates: Named[], titles: AcademyTitle[], best: { kind: TitleKind, place: number } | null, firstTitle: AcademyTitle | null }} NotebookPage
 *   from : niveau en début de saison (0 = inconnu) ; mates : ses coéquipiers ; firstTitle : son tout premier titre, sur la page de l'année où il l'a gagné.
 */

/**
 * Carnet d'un jeune, une page par saison dans l'ordre : son niveau, ses coéquipiers et ses trophées, relus dans le bilan de son académie.
 * @param {{ id: string, academyFirst?: any, academyJoin?: any, academyLog?: NotebookYear[] }} kid
 * @param {Record<string, AcademyRecord>} records
 * @returns {NotebookPage[]}
 */
export function notebookPages(kid, records) {
  let from = Math.round((kid.academyFirst ?? kid.academyJoin)?.ovr ?? 0);
  let titled = false;
  return [...(kid.academyLog ?? [])].sort((a, b) => a.season - b.season).map((year) => {
    const rec = records[year.teamId ?? ""];
    const has = (/** @type {Named[] | undefined} */ trio) => Boolean(trio?.some((p) => p.id === kid.id));
    const titles = (rec?.titles ?? []).filter((x) => x.season === year.season && has(x.trio)).sort((a, b) => KINDS.indexOf(b.kind) - KINDS.indexOf(a.kind));
    const season = rec?.seasons?.find((s) => s.season === year.season);
    const trio = has(season?.trio) ? season?.trio : titles.at(-1)?.trio;
    const page = { year, from: from || year.ovr, mates: (trio ?? []).filter((p) => p.id !== kid.id), titles, best: bestPlace(year), firstTitle: titled ? null : titles[0] ?? null };
    from = year.ovr;
    titled ||= titles.length > 0;
    return page;
  });
}

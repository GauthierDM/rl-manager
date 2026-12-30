// @ts-check
// Joueurs passés sous les ordres du manager, tous clubs confondus (docs/design.md, section 13).
// Saisons et titres sont relus dans l'historique ; niveaux dans career.managed (domain/clubs/reputation.js).
import { managedClub, playedRuns } from "../clubs/reputation.js";
import { clubStats } from "../clubs/seasonClubs.js";
import { playerTitles } from "./titles.js";

/** @typedef {"level" | "titles" | "growth" | "seasons"} TrainedSort */
/**
 * @typedef {object} TrainedPlayer
 * @property {string} id
 * @property {number} seasons
 * @property {number} level           Meilleur niveau atteint sous ses ordres ; 0 : inconnu (parti en cours de saison dans une ancienne sauvegarde). Devenu coach : sa note de coaching d'aujourd'hui.
 * @property {boolean} coach          Devenu coach : il est classé sur son coaching, plus sur son niveau de joueur.
 * @property {number | null} growth   Niveaux gagnés depuis son arrivée ; null : arrivée inconnue.
 * @property {number} worlds
 * @property {number} majors
 * @property {number} opens
 * @property {import("./titles.js").Win[]} wins  Chaque titre gagné avec le manager.
 * @property {string[]} clubs         Clubs du manager où il a joué, le dernier d'abord.
 * @property {number} last            Dernière saison sous ses ordres.
 */

/** Niveaux d'une ancienne sauvegarde, relus dans la courbe du joueur : fin de saison précédente, puis meilleure fin de saison ensemble. */
function levelsFromTrack(/** @type {[number, number][]} */ track, /** @type {number} */ first, /** @type {number} */ last) {
  const together = track.filter(([season]) => season >= first && season <= last).map(([, ovr]) => ovr);
  return { from: track.find(([season]) => season === first - 1)?.[1] ?? null, level: together.length ? Math.max(...together) : null };
}

/** @type {Record<TrainedSort, (x: TrainedPlayer) => number>} */
const SORTS = {
  level: (x) => x.level,
  titles: (x) => x.worlds * 1e4 + x.majors * 100 + x.opens,
  growth: (x) => x.growth ?? -Infinity,
  seasons: (x) => x.seasons,
};

/**
 * @param {any} career
 * @param {{ levelNow: (id: string) => number | null, coachingNow?: (id: string) => number | null, trackOf: (id: string) => [number, number][] }} world
 *   levelNow : niveau d'un joueur encore dans le club du manager, null sinon ; coachingNow : note d'un ancien joueur devenu coach, null sinon
 * @param {TrainedSort} [sort]
 * @returns {TrainedPlayer[]} les meilleurs d'abord, à égalité le niveau puis les titres
 */
export function trainedPlayers(career, { levelNow, coachingNow = () => null, trackOf }, sort = "level") {
  const clubOf = managedClub(career), run = career.currentRun?.run;
  /** @type {Map<string, { runs: number[], clubs: string[] }>} */
  const seen = new Map();
  for (const h of playedRuns(career)) {
    const club = clubOf(h), stats = h === run ? career.currentRun.pending?.before?.seasonStats ?? career.currentRun.seasonStats : h.players;
    for (const [id, s] of Object.entries(stats ?? {})) {
      if (!clubStats(s, club)?.games) continue;
      const x = seen.get(id) ?? { runs: [], clubs: [] };
      x.runs.push(h.season);
      x.clubs = [club, ...x.clubs.filter((c) => c !== club)];
      seen.set(id, x);
    }
  }
  const titles = new Map(playerTitles(career.history, career.currentRun, { withReal: false, clubOf }).map((x) => [x.id, x]));
  // Un coach qui n'a fait que dépanner n'a jamais été son joueur : career.managed ne note que les joueurs.
  const list = [...seen].filter(([id]) => coachingNow(id) == null || career.managed?.[id]).map(([id, { runs, clubs }]) => {
    const m = career.managed?.[id], last = /** @type {number} */ (runs.at(-1)), old = levelsFromTrack(trackOf(id), runs[0], last), now = levelNow(id);
    const level = Math.round(Math.max(m?.level ?? old.level ?? m?.best ?? career.retired?.[id]?.ovr ?? 0, now ?? 0));
    const from = m?.from ?? old.from, coaching = coachingNow(id), won = titles.get(id);
    return { id, seasons: runs.length, level: coaching == null ? level : Math.round(coaching), coach: coaching != null, growth: from == null || !level ? null : level - from, worlds: won?.worlds ?? 0, majors: won?.majors ?? 0, opens: won?.opens ?? 0, wins: won?.wins ?? [], clubs, last };
  });
  return list.sort((a, b) => SORTS[sort](b) - SORTS[sort](a) || b.level - a.level || SORTS.titles(b) - SORTS.titles(a));
}

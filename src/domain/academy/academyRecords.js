// @ts-check
// Bilan des académies (fiche équipe, bouton « Academy info ») : titres du circuit académique et jeunes promus,
// pour l'académie de l'utilisateur comme pour celles des IA. Rangé dans career.academyRecords, par id d'équipe,
// hors de career.history, avec un résumé de chaque saison (28/12/2026) : l'archivage des vieilles saisons (data/historyArchive.js) n'y touche pas, et le bilan
// reste même si l'académie ferme. Fonctions pures : la carrière est passée en paramètre.

import { isAmateurTeam } from "./academyAmateurs.js";

/** @typedef {"open" | "major" | "worlds"} TitleKind */
/**
 * @typedef {{ id: string, name: string, age?: number }} Named
 * @typedef {{ season: number, event: string, kind: TitleKind, title: string, runnerUp?: string | null, rival?: string, score?: string, trio?: Named[], coach?: string | null }} AcademyTitle
 *   runnerUp : id de l'académie battue, rival : son nom, score : celui de la finale ; trio, coach : l'équipe gagnante. Absents des titres d'avant le 28/12/2026.
 */
/** @typedef {"released" | "aged" | "sold" | "closed"} ExitKind */
/**
 * @typedef {{ id: string, name: string, season: number, kind: ExitKind, age: number, ovr: number, potential: number, toTeamId?: string, fee?: number }} AcademyExit
 * @typedef {{ season: number, place: number, of: number, points: number, opens: number[], majors: number[], worlds: number | null, trio: Named[], coach: string | null,
 *   won?: number, lost?: number, streak?: number, best?: { name: string, note: number } | null }} AcademySeason
 *   won, lost : séries de la saison ; streak : plus longue suite de victoires ; best : meilleure note moyenne d'un jeune. Depuis le 28/12/2026.
 *   place : rang au classement de la saison (points), sur `of` académies ; trio : les 3 titulaires de fin de saison.
 */
/** @typedef {{ id: string, name: string, season: number, age?: number, ovr?: number }} AcademyPromotion */
/** @typedef {{ id: string, name: string, from: number, to: number, kind: "diploma" | "left", coaching: number, open: number, major: number, worlds: number }} FormerCoach from, to : ses saisons à l'académie ; open, major, worlds : titres gagnés avec elle */
/** @typedef {{ titles: AcademyTitle[], promoted: AcademyPromotion[], exits?: AcademyExit[], seasons?: AcademySeason[], coaches?: FormerCoach[] }} AcademyRecord promoted + exits = tous les départs */
/** @typedef {Record<string, AcademyRecord>} AcademyRecords */
/** @typedef {{ id: string, kind: string, title: string, ranking: string[], names?: Record<string, string>, trio?: Named[], coach?: string | null, matches?: import("./academyFormats.js").CircuitMatch[] }} CircuitEventLike */

const TITLE_KINDS = /** @type {const} */ (["open", "major", "worlds"]);

/** Nom de l'adversaire et score de la finale, si ses matchs sont connus. */
function finalOf(/** @type {CircuitEventLike} */ e) {
  const last = e.matches?.at(-1);
  if (!last) return {};
  const [high, low] = [last.scoreA, last.scoreB].sort((x, y) => y - x);
  return { rival: e.names?.[e.ranking[1]] ?? "", score: `${high}-${low}` };
}

/** Bilan d'une équipe (créé vide au besoin). */
export const recordOf = (/** @type {AcademyRecords} */ records, /** @type {string} */ teamId) =>
  (records[teamId] ??= { titles: [], promoted: [] });

/**
 * Crédite le vainqueur de chaque événement du circuit d'une saison. Idempotent (saison + événement) :
 * peut être rappelé après chaque étape et en fin de saison sans compter deux fois.
 * @param {AcademyRecords} records
 * @param {number} season
 * @param {CircuitEventLike[]} events
 */
export function recordCircuitTitles(records, season, events) {
  for (const e of events ?? []) {
    const winner = e.ranking?.[0];
    if (!winner || isAmateurTeam(winner) || !TITLE_KINDS.includes(/** @type {TitleKind} */ (e.kind))) continue;
    const already = Object.values(records).some((r) => r.titles.some((x) => x.season === season && x.event === e.id));
    if (already) continue;
    recordOf(records, winner).titles.push({ season, event: e.id, kind: /** @type {TitleKind} */ (e.kind), title: e.title, runnerUp: e.ranking[1] ?? null, ...finalOf(e), ...(e.trio ? { trio: e.trio, coach: e.coach ?? null } : {}) });
  }
}

/** Anciens coachs gardés par académie. */
const COACHES_KEPT = 12;

/** Note le départ d'un coach d'académie, avec les titres gagnés ici. @param {AcademyRecords} records @param {string} teamId @param {any} coach @param {{ from: number, to: number, kind: FormerCoach["kind"] }} stay */
export function recordFormerCoach(records, teamId, coach, { from, to, kind }) {
  const rec = recordOf(records, teamId);
  const { open, major, worlds } = countTitles(rec.titles.filter((x) => x.coach === coach.name && x.season >= from));
  rec.coaches = [{ id: coach.id, name: coach.name, from, to, kind, coaching: Math.round(coach.stats?.coaching ?? 0), open, major, worlds }, ...(rec.coaches ?? [])].slice(0, COACHES_KEPT);
}

/**
 * Note un jeune promu de l'académie de teamId vers son équipe première. Idempotent (joueur + saison).
 * @param {AcademyRecords} records
 * @param {string} teamId
 * @param {{ id: string, name: string, age?: number }} player
 * @param {number} season
 * @param {number} [ovr] OVR au moment de la promotion
 */
export function recordPromotion(records, teamId, player, season, ovr) {
  const rec = recordOf(records, teamId);
  if (rec.promoted.some((x) => x.id === player.id && x.season === season)) return;
  rec.promoted.push({ id: player.id, name: player.name, season, ...(player.age != null ? { age: player.age } : {}), ...(ovr != null ? { ovr: Math.round(ovr) } : {}) });
}

/**
 * Note un jeune parti autrement que par une promotion : libéré, trop âgé, vendu, ou libre parce que l'académie ferme.
 * @param {AcademyRecords} records
 * @param {string} teamId
 * @param {{ id: string, name: string, age: number, potential: number }} player
 * @param {{ season: number, kind: ExitKind, ovr: number, toTeamId?: string, fee?: number }} exit
 */
export function recordExit(records, teamId, player, { season, kind, ovr, ...deal }) {
  const { id, name, age, potential } = player;
  (recordOf(records, teamId).exits ??= []).push({ id, name, season, kind, age, ovr: Math.round(ovr), potential, ...deal });
}

/** Séries gagnées et perdues d'une équipe sur la saison, et sa plus longue suite de victoires. */
function seriesOf(/** @type {string} */ teamId, /** @type {CircuitEventLike[]} */ events) {
  let won = 0, lost = 0, run = 0, streak = 0;
  for (const m of events.flatMap((e) => e.matches ?? [])) {
    if (m.a !== teamId && m.b !== teamId) continue;
    const win = (m.a === teamId) === m.scoreA > m.scoreB;
    if (win) won++;
    else lost++;
    run = win ? run + 1 : 0;
    streak = Math.max(streak, run);
  }
  return { won, lost, streak };
}

/**
 * Archive la saison de chaque académie : classement, places à chaque événement, équipe et coach. Remplace la ligne si la saison
 * est déjà archivée. Sans événement joué, rien n'est gardé.
 * @param {AcademyRecords} records
 * @param {{ season: number, points: Record<string, number>, events: CircuitEventLike[] }} circuit
 * @param {Record<string, { trio: Named[], coach: string | null, best?: { name: string, note: number } | null }>} squads équipe de fin de saison, par club ; seules ces équipes sont archivées
 */
export function recordAcademySeason(records, circuit, squads) {
  const { season, points, events } = circuit;
  const entrants = [...new Set(events.flatMap((e) => e.ranking))].sort((a, b) => (points[b] ?? 0) - (points[a] ?? 0));
  entrants.forEach((teamId, i) => {
    if (!squads[teamId]) return; // équipe amateur, ou académie fermée depuis
    const places = (/** @type {string} */ kind) => events.filter((e) => e.kind === kind && e.ranking.includes(teamId)).map((e) => e.ranking.indexOf(teamId) + 1);
    const rec = recordOf(records, teamId);
    rec.seasons = (rec.seasons ?? []).filter((s) => s.season !== season);
    rec.seasons.push({
      season, place: i + 1, of: entrants.length, points: points[teamId] ?? 0,
      opens: places("open"), majors: places("major"), worlds: places("worlds")[0] ?? null,
      trio: squads[teamId].trio, coach: squads[teamId].coach, ...seriesOf(teamId, events), best: squads[teamId].best ?? null,
    });
  });
}

/** Tous les départs d'une académie, promotions comprises. */
export const departuresOf = (/** @type {AcademyRecord | undefined} */ rec) => (rec?.promoted.length ?? 0) + (rec?.exits?.length ?? 0);

/** Titres comptés par type, et total. */
export function countTitles(/** @type {AcademyTitle[]} */ titles) {
  const n = { open: 0, major: 0, worlds: 0, total: 0 };
  for (const x of titles ?? []) {
    n[x.kind]++;
    n.total++;
  }
  return n;
}

/**
 * Bilan de la carrière, créé au premier accès. Ancienne sauvegarde (d'avant le 01/12/2026) : on reprend ce qui existe
 * encore, c'est-à-dire les promus de l'académie de l'utilisateur (academy.alumni, 30 derniers), le circuit de la saison
 * en cours et celui de la dernière saison jouée (les plus anciens ont été archivés : leurs titres sont perdus).
 * @param {any} career
 * @returns {AcademyRecords}
 */
export function academyRecordsOf(career) {
  if (career.academyRecords) return career.academyRecords;
  /** @type {AcademyRecords} */
  const records = {};
  for (const h of career.history ?? []) if (h.academyCircuit?.length) recordCircuitTitles(records, h.season, h.academyCircuit);
  if (career.academyCircuit?.events?.length) recordCircuitTitles(records, career.academyCircuit.season, career.academyCircuit.events);
  const alumni = /** @type {any[]} */ (career.academy?.alumni ?? []);
  // alumni est du plus récent au plus ancien : on remet l'ordre chronologique.
  for (const a of [...alumni].reverse()) {
    if (a.kind === "promoted") recordPromotion(records, career.userTeamId, a, a.season, a.ovr);
  }
  career.academyRecords = records;
  return records;
}

/**
 * Sauvegarde d'avant le 28/12/2026 : les départs non promus de l'académie de l'utilisateur n'étaient gardés que dans
 * academy.alumni. Repris une seule fois ; ceux des académies IA sont perdus.
 * @param {any} career
 */
export function backfillExits(career) {
  if (career.academyExitsKept) return;
  const alumni = /** @type {any[]} */ (career.academy?.alumni ?? career.academyPast?.alumni ?? []);
  const records = academyRecordsOf(career);
  for (const a of [...alumni].reverse()) {
    if (["released", "aged", "sold"].includes(a.kind)) recordExit(records, career.userTeamId, a, { season: a.season, kind: a.kind, ovr: a.ovr });
  }
  career.academyExitsKept = true;
}

/**
 * Sauvegarde d'avant le 02/12/2026 : les promotions des académies IA n'étaient pas enregistrées (ni dans le bilan,
 * ni dans academy.alumni). On les retrouve une fois pour toutes : un joueur passé par une académie (academyJoin)
 * dont le club formateur (homeClubId) est une org IA avec une académie a été promu par elle.
 * Saison et âge estimés à partir de ses saisons pro (proYears) ; OVR de l'époque inconnu.
 * @param {any} career
 * @param {Iterable<any>} people joueurs actifs et libres
 * @param {Record<string, unknown>} aiAcademies career.aiAcademies
 */
export function backfillAiPromotions(career, people, aiAcademies) {
  if (career.academyRecordsAiFixed) return;
  const records = academyRecordsOf(career);
  const found = [];
  for (const p of people) {
    const club = p?.homeClubId;
    if (!p?.academyJoin || !club || club === career.userTeamId || !aiAcademies[club] || p.role === "coach") continue;
    if (recordOf(records, club).promoted.some((x) => x.id === p.id)) continue;
    const years = Math.max(0, p.proYears ?? 0);
    found.push({ club, p, season: Math.max(p.academyJoin.season ?? 1, (career.season ?? 1) - years), age: p.age - years });
  }
  found.sort((a, b) => a.season - b.season);
  for (const { club, p, season, age } of found) recordPromotion(records, club, { id: p.id, name: p.name, age }, season);
  career.academyRecordsAiFixed = true;
}


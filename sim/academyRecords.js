// @ts-check
// Bilan des académies (fiche équipe, bouton « Academy info ») : titres du circuit académique et jeunes promus,
// pour l'académie de l'utilisateur comme pour celles des IA. Rangé dans career.academyRecords, par id d'équipe,
// hors de career.history : l'archivage des vieilles saisons (data/historyArchive.js) n'y touche pas, et le bilan
// reste même si l'académie ferme. Fonctions pures : la carrière est passée en paramètre.

/** @typedef {"open" | "major" | "worlds"} TitleKind */
/** @typedef {{ season: number, event: string, kind: TitleKind, title: string }} AcademyTitle */
/** @typedef {{ id: string, name: string, season: number, age?: number, ovr?: number }} AcademyPromotion */
/** @typedef {{ titles: AcademyTitle[], promoted: AcademyPromotion[] }} AcademyRecord */
/** @typedef {Record<string, AcademyRecord>} AcademyRecords */
/** @typedef {{ id: string, kind: string, title: string, ranking: string[] }} CircuitEventLike */

const TITLE_KINDS = /** @type {const} */ (["open", "major", "worlds"]);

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
    if (!winner || !TITLE_KINDS.includes(/** @type {TitleKind} */ (e.kind))) continue;
    const already = Object.values(records).some((r) => r.titles.some((x) => x.season === season && x.event === e.id));
    if (already) continue;
    recordOf(records, winner).titles.push({ season, event: e.id, kind: /** @type {TitleKind} */ (e.kind), title: e.title });
  }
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

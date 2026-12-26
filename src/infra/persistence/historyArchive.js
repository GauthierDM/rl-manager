// @ts-check
// Archivage des saisons passées (career.history) pour alléger la sauvegarde.
// Seule la dernière saison jouée garde le détail des tournois (visionneuse, résumé, qualification).
// Les plus anciennes ne gardent que ce que le jeu relit : classements des Opens, Majors et Worlds
// (palmarès, onglet Overview), points de Major (bilan des régions), stats des joueurs (fiche joueur), etc.

/** Décimales gardées sur les scores cumulés des joueurs archivés (moyenne de note affichée à 1 décimale). */
const SCORE_DECIMALS = 2;

/** @param {number} x */
const round = (x) => Math.round(x * 10 ** SCORE_DECIMALS) / 10 ** SCORE_DECIMALS;

/**
 * Garde d'un tournoi le nom, la région, le classement et le nom du vainqueur (anciennes équipes renommées).
 * @param {any} event
 */
function slimEvent(event) {
  if (!event) return event;
  const { name, split, region, ranking, winnerName, hybrid } = event;
  return { name, split, region, ranking, ...(winnerName ? { winnerName } : {}), ...(hybrid ? { hybrid } : {}) };
}

/**
 * Saison archivée : même format que career.history[i], sans les matchs, phases suisses, brackets et LCQ.
 * Idempotent : une saison déjà archivée est rendue telle quelle.
 * @param {any} season
 * @returns {any}
 */
export function archiveSeason(season) {
  if (!season?.splits || season.archived) return season;
  // Champs relus seulement pour la dernière saison (résumé, objectifs, qualification, événements de club) : retirés. L'intersaison reste (bilans sur plusieurs saisons).
  const { objectives, clubEvents, totals, slots, academyCircuit, kickoff, ...kept } = season;
  return {
    ...kept,
    archived: true,
    splits: season.splits.map((/** @type {any} */ s) => ({
      split: s.split,
      opens: (s.opens ?? []).map(slimEvent),
      major: slimEvent(s.major),
    })),
    worlds: { ranking: season.worlds?.ranking ?? [] },
    players: Object.fromEntries(
      Object.entries(season.players ?? {}).map(([id, s]) => [id, { ...s, score: round(/** @type {any} */ (s).score ?? 0) }]),
    ),
  };
}

/**
 * Archive toutes les saisons sauf la dernière jouée (format actuel), en place.
 * @param {any[] | undefined} history
 * @returns {boolean} vrai si au moins une saison a été allégée
 */
export function archiveOldSeasons(history) {
  if (!history?.length) return false;
  const lastIndex = history.findLastIndex((/** @type {any} */ h) => h.splits);
  let changed = false;
  history.forEach((h, i) => {
    if (i === lastIndex || !h.splits || h.archived) return;
    history[i] = archiveSeason(h);
    changed = true;
  });
  return changed;
}

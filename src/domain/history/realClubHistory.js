// @ts-check
// Historique réel des équipes des joueurs et des coachs existants, avant la carrière (Gauthier 04/12/2026).
// Données statiques : data/teamHistory.json, construit par tools/fetchTeamHistory.py à partir des pages
// « Player Transfers » de Liquipedia (CC BY-SA 3.0), relevé le 04/12/2026. Clé = id du joueur de teams.json
// (pas le pseudo : un régen homonyme n'hérite de rien). Ligne = [équipe, début "AAAA-MM", fin "AAAA-MM" | null, "sub" | "loan" | "coach"].
// Un coach garde aussi ses équipes de joueur (sans étiquette).

/** @typedef {[string, string, string | null, ("sub" | "loan" | "coach")?]} RawSpell */
/** @typedef {{ team: string, from: string, to: string | null, sub: boolean, loan: boolean, coach: boolean }} RealSpell */

/** @type {Record<string, RawSpell[]>} */
let history = {};

/** Remplit l'historique (loader.js au démarrage, tests). */
export function setRealClubHistory(/** @type {Record<string, RawSpell[]> | null | undefined} */ data) {
  history = data ?? {};
}

/**
 * Équipes du joueur avant la carrière, de la plus récente à la plus ancienne (vide : rien de connu).
 * @param {string} playerId
 * @returns {RealSpell[]}
 */
export function realClubHistoryOf(playerId) {
  const spells = history[playerId] ?? [];
  return spells
    .map(([team, from, to, tag]) => ({ team, from, to, sub: tag === "sub", loan: tag === "loan", coach: tag === "coach" }))
    .reverse();
}

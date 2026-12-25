// @ts-check
// Contrôle de cohérence après chaque action : un joueur dans une seule équipe, un coach dans une seule, des budgets lisibles.
// Lecture seule : il signale (console, tests), il ne répare rien.

/**
 * @param {{ teams: any[], players: Record<string, any>, career: any }} world
 * @returns {string[]} problèmes trouvés (vide : tout va bien)
 */
export function worldIssues({ teams, players, career }) {
  /** @type {string[]} */
  const issues = [];
  const where = new Map();
  for (const t of teams) {
    for (const id of [...t.playerIds, ...(t.coachId ? [t.coachId] : [])]) {
      if (!players[id]) issues.push(`${t.name} : ${id} n'existe pas`);
      else if (where.has(id)) issues.push(`${players[id].name} est à la fois chez ${where.get(id)} et ${t.name}`);
      else if (players[id].teamId !== t.id) issues.push(`${players[id].name} joue chez ${t.name} mais sa fiche dit ${players[id].teamId}`);
      where.set(id, t.name);
    }
    if (career?.budgets && !Number.isFinite(career.budgets[t.id] ?? 0)) issues.push(`${t.name} : budget illisible`);
  }
  for (const p of career?.prospects ?? []) if (players[p.id]) issues.push(`${p.name} est libre et sous contrat en même temps`);
  return issues;
}

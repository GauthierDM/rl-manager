// @ts-check
// Nom de l'Utopia Cup (Gauthier, 28/12/2026 : Utopia est un stade de Rocket League), à un seul endroit. Pour le changer : ces trois textes,
// et leurs traductions (shared/i18n/locales/fr.js, « Nom de la coupe » ; les textes français qui l'affichent par {cup} portent l'article).
// Dans le code et les sauvegardes, la coupe garde l'identifiant « challengers ».
export const CUP_NAME = { full: "Utopia Cup", short: "Utopia", won: "Utopia Cups won" };

/** Nom écrit dans les carrières commencées avant celui-ci. */
const FIRST_NAME = "Challengers Cup";

/** Met le nom actuel partout où une carrière garde l'ancien (saison en cours, messages, historique). Une seule fois par nom. */
export function renameCup(/** @type {any} */ career) {
  const from = career.cupName ?? FIRST_NAME;
  career.cupName = CUP_NAME.full;
  if (from === CUP_NAME.full) return;
  const visit = (/** @type {any} */ node) => {
    for (const [key, value] of Object.entries(node)) {
      if (typeof value === "string") {
        if (value.includes(from)) node[key] = value.replaceAll(from, CUP_NAME.full);
      } else if (value && typeof value === "object") visit(value);
    }
  };
  visit(career);
  career.cupName = CUP_NAME.full;
}

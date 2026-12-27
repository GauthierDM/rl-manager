// @ts-check
// Logos des anciennes orgs, celles d'avant la carrière : assets/logos/old/<fichier>.png (hors de Git, images sans droits).
// Ajouter un logo : déposer l'image, puis son nom de fichier ici (nom de l'org en minuscules, mots reliés par « - »).
export const OLD_LOGO_IDS = /** @type {ReadonlySet<string>} */ (new Set([]));

/** Ancien nom ou nom de sponsor -> logo déjà présent dans assets/logos/. */
export const SAME_ORG = /** @type {Readonly<Record<string, string>>} */ (Object.freeze({
  "g2-esports": "g2", "g2-stride": "g2", "renault-vitality": "team-vitality", "nrg-esports": "nrg", "the-general-nrg": "nrg", "team-dignitas": "dignitas",
  "gentle-mates-alpine": "gentle-mates", "endpoint-cex": "endpoint", "guild-esports": "guild", "furia-esports": "furia", mousesports: "mouz",
}));

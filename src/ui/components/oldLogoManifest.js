// @ts-check
// Logos des anciennes orgs, celles d'avant la carrière : assets/logos/old/<fichier>.png (hors de Git, images sans droits),
// prises le 27/12/2026 dans la collection GitHub lootmarket/esport-team-logos.
// Ajouter un logo : déposer l'image, puis son nom de fichier ici (nom de l'org en minuscules, mots reliés par « - »).
export const OLD_LOGO_IDS = /** @type {ReadonlySet<string>} */ (new Set([
  "alpine-esports", "barrage-esports", "bravado-gaming", "chiefs-esports-club", "complexity-gaming", "detonator", "dire-wolves", "elevate",
  "eunited", "flipsid3-tactics", "gaimin-gladiators", "gale-force-esports", "ghost-gaming", "ground-zero-gaming", "heroic", "ibuypower",
  "kru-esports", "limitless", "luminosity-gaming", "method", "mindfreak", "misfits-gaming", "mock-it-esports", "moist-esports",
  "northern-gaming", "orlando-pirates", "oxygen-esports", "pittsburgh-knights", "psg-esports", "quadrant", "renegades", "rix-gg",
  "rogue", "rule-one", "sandrock-gaming", "susquehanna-soniqs", "team-envy", "team-queso", "team-reciprocity", "team-secret",
  "tokyo-verdy", "triple-trouble", "tsm", "version1", "virtus-pro",
]));

/** Ancien nom ou nom de sponsor -> logo déjà présent dans assets/logos/. */
export const SAME_ORG = /** @type {Readonly<Record<string, string>>} */ (Object.freeze({
  "g2-esports": "g2", "g2-stride": "g2", "renault-vitality": "team-vitality", "nrg-esports": "nrg", "the-general-nrg": "nrg", "team-dignitas": "dignitas",
  "gentle-mates-alpine": "gentle-mates", "endpoint-cex": "endpoint", "guild-esports": "guild", "furia-esports": "furia", mousesports: "mouz",
  "mock-it-esports-eu": "mock-it-esports", "ibuypower-cosmic": "ibuypower", "tokyo-verdy-esports": "tokyo-verdy", "orlando-pirates-exdee": "orlando-pirates", "lg-dire-wolves": "dire-wolves",
}));

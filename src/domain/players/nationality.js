// @ts-check
// Nationalité des joueurs, coachs et organisations (drapeaux affichés à côté des pseudos). Fonctions pures.
import { PLAYER_NATIONALITY, ORG_NATIONALITY, REGION_NATIONALITIES, HISTORIC_ORG_NATIONALITY, HISTORIC_PLAYER_NATIONALITY } from "./nationalities.js";
import { AMATEUR_COUNTRIES } from "../competition/season/amateurNames.js";

const AMATEUR_NATIONALITY = Object.fromEntries(Object.entries(AMATEUR_COUNTRIES).flatMap(([code, names]) => names.split("|").map((n) => [n, code])));

/** Hash déterministe : même id, même nationalité tirée, sans consommer le générateur aléatoire de la simulation. */
export function hashId(/** @type {string} */ str) {
  let h = 0;
  for (const c of str) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}

/**
 * Nationalité plausible d'un nouveau joueur ou coach de cette région (tirage pondéré, déterministe par id).
 * @param {string} id
 * @param {string} region
 * @param {[string, number][]} [pull] pays favorisés en ce moment et part des nouveaux joueurs qu'ils prennent (0 à 1)
 * @returns {string}
 */
export function drawNationality(id, region, pull = []) {
  let favoured = (hashId(id + ":pull") % 1000) / 1000;
  for (const [code, share] of pull) {
    if (favoured < share) return code;
    favoured -= share;
  }
  const pool = REGION_NATIONALITIES[region] ?? REGION_NATIONALITIES.EU;
  const total = pool.reduce((sum, [, w]) => sum + w, 0);
  let roll = hashId(id + ":nat") % total;
  for (const [code, weight] of pool) {
    if (roll < weight) return code;
    roll -= weight;
  }
  return pool[0][0];
}

/**
 * Nationalité d'un joueur ou coach : celle enregistrée, sinon la réelle (Liquipedia), sinon une plausible de sa région.
 * @param {{ id: string, region?: string, nationality?: string }} p
 */
export const nationalityOf = (p) => p.nationality ?? PLAYER_NATIONALITY[p.id] ?? drawNationality(p.id, p.region ?? "EU");

/** Fixe la nationalité des joueurs qui n'en ont pas (données de base, sauvegarde d'avant le 29/11/2026). */
export function ensureNationality(/** @type {Array<{ id: string, region?: string, nationality?: string } | null | undefined>} */ players) {
  for (const p of players) if (p?.id && !p.nationality) p.nationality = nationalityOf(p);
}

/**
 * Drapeau d'une équipe : pays du siège de l'org ; pour une équipe sans org, la nationalité partagée
 * par au moins deux de ses joueurs (la plus fréquente), sinon le drapeau européen en EU et aucun ailleurs (null).
 * Équipe amateur : son vrai pays s'il est connu, sinon le drapeau européen en EU, sinon un pays plausible de sa région.
 * @param {{ id: string, name?: string, amateur?: boolean, region?: string, logo?: string, playerIds?: string[] }} team
 * @param {Record<string, { id: string, region?: string, nationality?: string }>} players
 * @returns {string | null}
 */
export function teamNationality(team, players) {
  if (team.amateur) return AMATEUR_NATIONALITY[team.name ?? ""] ?? (team.region === "EU" ? "eu" : drawNationality(team.id, team.region ?? "EU"));
  // Org en retrait d'un an (sim/clubEvents.js) : l'équipe joue sans org, drapeau neutre (EU) ou celui de ses joueurs.
  const withdrawn = /** @type {{ withdrawn?: boolean, region?: string }} */ (team).withdrawn;
  if (withdrawn && /** @type {{ region?: string }} */ (team).region === "EU") return "eu";
  const org = withdrawn ? null : (team.logo && ORG_NATIONALITY[team.logo]) ?? ORG_NATIONALITY[team.id];
  if (org) return org;
  /** @type {Record<string, number>} */
  const counts = {};
  for (const id of team.playerIds ?? []) {
    const p = players[id];
    if (p) counts[nationalityOf(p)] = (counts[nationalityOf(p)] ?? 0) + 1;
  }
  const [code, n] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  return n >= 2 ? code : team.region === "EU" ? "eu" : null;
}

/** Drapeau d'une org connue seulement par son nom (palmarès réel, org disparue du jeu) ; null si inconnue. */
export const orgNationalityByName = (/** @type {string} */ name) => HISTORIC_ORG_NATIONALITY[String(name ?? "").trim().toLowerCase()] ?? null;

/**
 * Nationalité d'un joueur connu seulement par son pseudo (palmarès) : joueur historique, sinon joueur du jeu au même pseudo.
 * @param {string} name
 * @param {Record<string, { id: string, name?: string, region?: string, nationality?: string }>} players
 * @returns {string | null}
 */
export function nationalityByName(name, players) {
  const key = String(name ?? "").trim().toLowerCase();
  if (!key) return null;
  if (HISTORIC_PLAYER_NATIONALITY[key]) return HISTORIC_PLAYER_NATIONALITY[key];
  const p = Object.values(players).find((x) => x?.name?.toLowerCase() === key);
  return p ? nationalityOf(p) : null;
}

// @ts-check
// Base de joueurs personnalisée (docs/design.md, section 19) : noms, niveaux et logos modifiés par l'utilisateur, importés ou
// exportés en fichier, ou base entièrement inventée. Équipes : career.teamNames et career.teamLogos ; joueurs : dans la carrière.
import { state } from "../../app/state.js";
import { newPseudo } from "../players/pseudos.js";
import { renameTeam } from "../clubs/clubs.js";
import { teamRating } from "../clubs/lineup.js";
import { useInventedNames } from "../competition/season/amateurs.js";
import { ovrOf, shiftOvr, isOrg, salaryFor } from "../players/players.js";
import { coachSalary } from "../clubs/coaches.js";
import { coachingOf } from "../clubs/coachInfluence.js";
import { FILL_AMATEUR_NAMES } from "../competition/season/amateurNames.js";
import { MAX_RATING } from "../rules/playerRules.js";

/** @typedef {{ kind: "rl-manager-database", version: 1, teams: Record<string, { name?: string, logo?: string | null }>, players: Record<string, { name?: string, ovr?: number, potential?: number }> }} Pack */

export const PACK_KIND = "rl-manager-database";
export const LOGO_MAX_CHARS = 200_000; // ≈ 150 Ko d'image
const cleanText = (/** @type {unknown} */ v, max = 32) => String(v ?? "").replace(/[\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
/** Image embarquée seulement : jamais d'adresse d'un autre site dans un fichier importé. */
export const isSafeLogo = (/** @type {unknown} */ v) => typeof v === "string" && v.length <= LOGO_MAX_CHARS && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v);

/** Applique les logos personnalisés aux équipes (team.customLogo), aussi au chargement d'une carrière. */
export function applyLogos(/** @type {any} */ career) {
  for (const t of [...state.teams, ...state.formerTeams]) {
    const logo = career.teamLogos?.[t.id];
    if (logo) /** @type {any} */ (t).customLogo = logo;
    else delete /** @type {any} */ (t).customLogo;
  }
}

/**
 * Applique un fichier ou une modification. Les valeurs hors limites sont ignorées, les équipes et joueurs inconnus aussi.
 * @param {any} career
 * @param {any} pack
 * @returns {{ error: string } | { teams: number, players: number }}
 */
export function applyPack(career, pack) {
  if (pack?.kind !== PACK_KIND || pack.version !== 1 || typeof (pack.teams ?? {}) !== "object" || typeof (pack.players ?? {}) !== "object") return { error: "This file is not a RL Manager database." };
  let teams = 0;
  let players = 0;
  for (const [id, change] of Object.entries(pack.teams ?? {})) {
    const team = state.teams.find((t) => t.id === id);
    if (!team || !change || typeof change !== "object") continue;
    const name = cleanText(/** @type {any} */ (change).name);
    const { logo } = /** @type {any} */ (change);
    if (name && name !== team.name) renameTeam(team, name, state.players);
    if (logo === null) delete career.teamLogos?.[id];
    else if (isSafeLogo(logo)) (career.teamLogos ??= {})[id] = logo;
    teams++;
  }
  for (const [id, change] of Object.entries(pack.players ?? {})) {
    const p = state.players[id];
    if (!p || !change || typeof change !== "object") continue;
    const { name, ovr, potential } = /** @type {any} */ (change);
    if (cleanText(name, 24)) p.name = cleanText(name, 24);
    if (Number.isFinite(potential)) p.potential = Math.round(Math.max(1, Math.min(MAX_RATING, potential)));
    if (Number.isFinite(ovr)) {
      shiftOvr(p, Math.max(1, Math.min(MAX_RATING, ovr)) - ovrOf(p));
      p.potential = Math.max(p.potential, Math.ceil(ovrOf(p)));
    }
    players++;
  }
  applyLogos(career);
  for (const t of state.teams) t.rating = teamRating(t, state.players);
  return { teams, players };
}

/** Fichier des équipes et joueurs actuels, prêt à être modifié et réimporté. */
export function exportPack(/** @type {any} */ career) {
  /** @type {Pack} */
  const pack = { kind: PACK_KIND, version: 1, teams: {}, players: {} };
  for (const t of state.teams) pack.teams[t.id] = { name: t.name, ...(career?.teamLogos?.[t.id] ? { logo: career.teamLogos[t.id] } : {}) };
  for (const p of Object.values(state.players)) if (p.role !== "coach") pack.players[p.id] = { name: p.name, ovr: Math.round(ovrOf(p)), potential: Math.round(p.potential) };
  return pack;
}

const CLUB_WORDS = ["Nova", "Orbit", "Kestrel", "Vortex", "Halcyon", "Ember", "Polaris", "Zenith", "Cobalt", "Mirage", "Tundra", "Saffron", "Onyx", "Comet", "Lynx", "Raptor", "Aurora", "Basalt", "Quasar", "Monsoon"];
const CLUB_ENDS = ["Esports", "Gaming", "Club", "Collective", "United", "Athletic"];

/**
 * Base inventée : tous les joueurs, coachs et équipes changent de nom, et les niveaux tournent entre les équipes d'une région.
 * Les vrais logos, photos et palmarès ne sont plus affichés (career.invented).
 * @param {any} career
 * @param {() => number} [rng]
 */
export function inventEverything(career, rng = Math.random) {
  career.invented = true;
  useInventedNames(true);
  const used = new Set();
  const names = [...Object.values(FILL_AMATEUR_NAMES).flat(), ...CLUB_WORDS.flatMap((w) => CLUB_ENDS.map((e) => `${w} ${e}`))].sort(() => rng() - 0.5);
  for (const p of Object.values(state.players)) p.name = newPseudo(rng, p.nationality, p.region);
  for (const region of new Set(state.teams.map((t) => t.region))) {
    const teams = state.teams.filter((t) => t.region === region);
    // Rosters échangés entre équipes de la région : aucune équipe ne garde le trio dont elle s'inspire.
    const shift = 1 + Math.floor(rng() * Math.max(1, teams.length - 1));
    const squads = teams.map((t) => ({ playerIds: t.playerIds, coachId: t.coachId ?? null }));
    teams.forEach((t, i) => {
      const squad = squads[(i + shift) % teams.length];
      t.playerIds = squad.playerIds;
      t.coachId = squad.coachId;
      for (const id of [...squad.playerIds, squad.coachId].filter(Boolean)) {
        const p = state.players[id ?? ""];
        if (!p) continue;
        p.teamId = t.id;
        const salary = !isOrg(t) ? 0 : p.role === "coach" ? coachSalary(coachingOf(p)) : salaryFor(ovrOf(p), t.region);
        p.contract = { ...p.contract, teamId: t.id, salary };
      }
    });
  }
  for (const t of state.teams) {
    const name = names.find((n) => !used.has(n)) ?? `Club ${used.size + 1}`;
    used.add(name);
    renameTeam(t, name, state.players);
    t.rating = teamRating(t, state.players);
  }
}

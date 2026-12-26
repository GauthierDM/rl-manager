// @ts-check
// Pseudos réservés rendus rares (Gauthier 26/12/2026) : seules les pépites de ranked (1 %) les portent. Avant, tout régen
// à 95 de potentiel et plus en prenait un : presque tous étaient sortis dès les premières saisons.
import { STAR_PSEUDOS } from "../rules/playerRules.js";
import { drawNationality } from "./nationality.js";
import { newContract, ovrOf, regionLevel, statsForOvr } from "./players.js";
import { newPseudo, reservePeople } from "./pseudos.js";
import { drawNormalPotential } from "./regens.js";

/** Potentiel le plus haut d'un joueur qui prend la place d'un porteur retiré. */
const STAND_IN_MAX_POTENTIAL = 84;

/** Passe sur chaque objet et chaque liste de la sauvegarde. */
function visit(/** @type {any} */ value, /** @type {(node: any) => void} */ action) {
  if (!value || typeof value !== "object") return;
  action(value);
  for (const child of Object.values(value)) visit(child, action);
}

/**
 * Sauvegarde d'avant le 26/12/2026, en place et une seule fois : les joueurs aux pseudos réservés quittent la partie, et leurs
 * pseudos peuvent de nouveau sortir (Gauthier). Un joueur libre disparaît. Un joueur sous contrat ou en académie laisse sa
 * place à un joueur ordinaire du même âge, qui garde son identifiant : ni effectif troué, ni offre ou match sans joueur. Un
 * retraité garde sa ligne sous un pseudo normal. career.starNamesFreed : ancien nom, nouveau nom.
 * @param {any} career
 * @param {import("../../shared/random.js").Rng} [rng]
 */
export function removeStarPlayers(career, rng = Math.random) {
  if (career.starPlayersRemoved) return;
  career.starPlayersRemoved = true;
  // Noms déjà changés par la première version de cette correction : ce sont les mêmes joueurs.
  /** @type {Record<string, string>} */
  const before = career.starNamesFreed ?? {};
  const wanted = new Set([...STAR_PSEUDOS.names.map((s) => s.name), ...Object.values(before)]);
  /** @type {Map<string, any>} */
  const holders = new Map();
  /** @type {{ name: string }[]} */
  const others = [];
  visit(career, (x) => {
    if (typeof x.name !== "string") return;
    if (!wanted.has(x.name)) others.push({ name: x.name });
    else if (!holders.get(x.name)?.stats) holders.set(x.name, x);
  });
  if (!holders.size) return;
  reservePeople(others); // le nouveau pseudo n'est celui de personne

  const free = new Set((career.prospects ?? []).filter((/** @type {any} */ p) => wanted.has(p.name)).map((/** @type {any} */ p) => p.id));
  /** @type {Record<string, string>} */
  const renamed = {};
  /** @type {Map<string, any>} */
  const standIns = new Map();
  for (const [name, p] of holders) {
    const nationality = p.region ? drawNationality(`${p.id}-stand-in`, p.region) : p.nationality;
    renamed[name] = newPseudo(rng, nationality, p.region);
    if (!p.stats || free.has(p.id)) continue;
    const ovr = Math.min(Math.round(ovrOf(p)), regionLevel(p.region));
    const next = { ...p, nationality, stats: statsForOvr(rng, ovr, p.age), potential: Math.max(ovr, Math.min(STAND_IN_MAX_POTENTIAL, drawNormalPotential(rng))) };
    const salary = p.contract?.salary > 0 ? Math.min(p.contract.salary, newContract(rng, next, p.teamId, true).salary) : p.contract?.salary;
    standIns.set(p.id, { nationality, stats: next.stats, potential: next.potential, salary });
  }

  if (career.prospects) career.prospects = career.prospects.filter((/** @type {any} */ p) => !free.has(p.id));
  if (career.watchlist) career.watchlist = career.watchlist.filter((/** @type {any} */ w) => !free.has(w.id));
  if (career.market?.candidates) career.market.candidates = career.market.candidates.filter((/** @type {any} */ c) => !free.has(c.id));
  visit(career, (x) => {
    const standIn = x.stats && standIns.get(x.id);
    if (standIn) {
      Object.assign(x, { nationality: standIn.nationality, stats: { ...standIn.stats }, potential: standIn.potential, careerEarnings: 0 });
      if (x.contract) x.contract.salary = standIn.salary;
      delete x.pepite;
      delete x.lastOvr;
    }
    for (const [key, value] of Object.entries(x)) if (typeof value === "string" && Object.hasOwn(renamed, value)) x[key] = renamed[value];
  });
  career.starNamesFreed = { ...before, ...renamed };
}

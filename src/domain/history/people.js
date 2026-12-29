// @ts-check
// Recherche d'une personne du jeu (joueur, coach, jeune, retraité) par id ou par pseudo. Lecture seule de l'état.
import { state } from "../../app/state.js";

/**
 * @typedef {object} FoundPerson
 * @property {any} person    Fiche vivante, ou { id, ...entrée de career.retired } pour un retraité.
 * @property {boolean} retired
 */

/** Personnes en activité hors effectifs : coachs libres, régens libres, jeunes et coachs de toutes les académies. */
function livePools() {
  const career = /** @type {any} */ (state.career);
  const academies = [career?.academy, career?.outpost, ...Object.values(career?.aiAcademies ?? {}), ...Object.values(career?.richOutposts ?? {})].filter(Boolean);
  return [...(career?.coachPool ?? []), ...(career?.prospects ?? []), ...academies.flatMap((a) => [...(a.players ?? []), ...(a.coach ? [a.coach] : [])])];
}

/**
 * Personne retrouvée par son id : joueur ou coach en activité, agent libre, coach libre, jeune de l'académie,
 * ou retraité (fiche réduite : nom, âge, dernier club). Un retraité devenu coach est trouvé comme coach.
 * @param {string} id
 * @returns {FoundPerson | null}
 */
export function findPerson(id) {
  if (!id) return null;
  const live = /** @type {any} */ (state.players)[id] ?? livePools().find((x) => x?.id === id);
  if (live) return { person: live, retired: false };
  const gone = /** @type {any} */ (state.career)?.retired?.[id];
  return gone ? { person: { id, ...gone }, retired: true } : null;
}

/** Club dont l'académie forme cette personne, ou qui l'emploie comme coach d'académie ; null si aucune. */
export function academyTeamIdOf(/** @type {string} */ id) {
  const career = /** @type {any} */ (state.career);
  const has = (/** @type {any} */ a) => a?.coach?.id === id || a?.players?.some((/** @type {any} */ p) => p.id === id);
  if (has(career?.academy) || has(career?.outpost)) return /** @type {string} */ (career.userTeamId);
  return [...Object.entries(career?.aiAcademies ?? {}), ...Object.entries(career?.richOutposts ?? {})].find(([, a]) => has(a))?.[0] ?? null;
}

/**
 * Âge d'aujourd'hui : la fiche d'un retraité garde l'âge de son départ (season), il continue de vieillir ensuite.
 * @param {any} person
 * @returns {number | undefined}
 */
export function ageNow(person) {
  const career = /** @type {any} */ (state.career);
  const retired = person?.season != null && career?.retired?.[person.id];
  return retired ? person.age + Math.max(0, career.season - person.season) : person?.age;
}

/**
 * Personne retrouvée par son pseudo (palmarès réel : seuls les noms sont connus), sans tenir compte de la casse.
 * Ordre : joueurs et coachs en poste, puis coachs libres et jeunes, puis retraités.
 * @param {string} name
 * @returns {FoundPerson | null}
 */
export function findPersonByName(name) {
  const key = String(name ?? "").trim().toLowerCase();
  if (!key) return null;
  const same = (/** @type {any} */ x) => x?.id && String(x.name ?? "").toLowerCase() === key;
  const live = Object.values(state.players).find(same) ?? livePools().find(same);
  if (live) return { person: live, retired: false };
  const retired = /** @type {Record<string, any>} */ (/** @type {any} */ (state.career)?.retired ?? {});
  const id = Object.keys(retired).find((k) => same({ id: k, ...retired[k] }));
  return id ? { person: { id, ...retired[id] }, retired: true } : null;
}

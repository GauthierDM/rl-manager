// @ts-check
// File de sauvegarde en arrière-plan : l'écran n'attend plus le réseau après chaque clic.
// Un seul envoi à la fois ; les demandes faites pendant un envoi sont regroupées en un seul envoi suivant,
// qui part avec l'état le plus récent. Pur (pas de DOM, pas de Supabase) : testable sous Node.

/**
 * @param {() => Promise<void>} write envoie l'état courant (lit l'état au moment de l'appel)
 * @param {{ onError?: (error: unknown) => void }} [options]
 */
export function createSaveQueue(write, { onError = (e) => console.error("Sauvegarde impossible", e) } = {}) {
  /** @type {Promise<void> | null} */
  let running = null;
  let pending = false;

  async function drain() {
    while (pending) {
      pending = false;
      try {
        await write();
      } catch (e) {
        onError(e);
      }
    }
    running = null;
  }

  return {
    /** Demande une sauvegarde (sans attendre). */
    request() {
      pending = true;
      running ??= drain();
    },
    /** Vrai tant qu'un envoi est en cours ou en attente. */
    busy: () => running !== null,
    /** Attend que toutes les sauvegardes demandées soient parties (déconnexion, remise à zéro). */
    flush: () => running ?? Promise.resolve(),
  };
}

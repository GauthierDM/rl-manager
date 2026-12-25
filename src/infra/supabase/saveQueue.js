// @ts-check
// File de sauvegarde en arrière-plan : l'écran n'attend plus le réseau après chaque clic.
// Un seul envoi à la fois ; les demandes faites pendant un envoi sont regroupées en un seul envoi suivant,
// qui part avec l'état le plus récent. Un envoi raté est retenté tout seul, de plus en plus espacé.
// Pur (pas de DOM, pas de Supabase) : testable sous Node.

/** @typedef {"saving" | "saved" | "retrying" | "blocked"} SaveStatus retrying : raté, nouvel essai prévu ; blocked : attend l'utilisateur */

/** Attente avant chaque nouvel essai (ms) ; la dernière valeur se répète. */
const RETRY_DELAYS = [2000, 5000, 15000, 30000, 60000];

/**
 * @param {() => Promise<void>} write envoie l'état courant (lit l'état au moment de l'appel)
 * @param {{ onError?: (error: unknown) => void, onStatus?: (status: SaveStatus, error?: unknown) => void,
 *   canRetry?: (error: unknown) => boolean, delays?: number[] }} [options] canRetry : faux si réessayer ne sert à rien (conflit)
 */
export function createSaveQueue(write, {
  onError = (e) => console.error("Sauvegarde impossible", e), onStatus = () => {}, canRetry = () => true, delays = RETRY_DELAYS,
} = {}) {
  /** @type {Promise<void> | null} */
  let running = null;
  let pending = false;
  let failed = false;
  let attempts = 0;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;

  async function drain() {
    while (pending) {
      pending = false;
      clearTimeout(timer);
      onStatus("saving");
      try {
        await write();
        failed = false;
        attempts = 0;
        if (!pending) onStatus("saved");
      } catch (e) {
        failed = true;
        onError(e);
        if (pending) continue;
        if (canRetry(e)) {
          timer = setTimeout(request, delays[Math.min(attempts++, delays.length - 1)]);
          onStatus("retrying", e);
        } else onStatus("blocked", e);
      }
    }
    running = null;
  }

  function request() {
    pending = true;
    running ??= drain();
  }

  return {
    /** Demande une sauvegarde (sans attendre). */
    request,
    /** Vrai tant que la dernière demande n'est pas enregistrée : envoi en cours, en attente ou raté. */
    busy: () => running !== null || failed,
    /** Attend l'envoi en cours (un raté est retenté une fois). Vrai si tout est enregistré. */
    async flush() {
      if (failed && !running) request();
      await running;
      return !failed;
    },
  };
}

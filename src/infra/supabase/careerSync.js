// @ts-check
// Synchronisation de la carrière : sauvegarde en ligne, copie de secours dans le navigateur, conflits entre appareils.
// Rien n'est envoyé tant que le chargement n'a pas réussi (open) : une panne au démarrage ne peut pas écraser la carrière.
// Chaque envoi porte un numéro (saveMeta.id). La version en ligne n'est remplacée que si c'est bien celle d'où l'on part :
// sinon un autre onglet ou appareil a joué entre-temps, et c'est l'utilisateur qui choisit.
// Pur (stockages injectés) : testé sous Node par tests/infra/careerSync.test.js.
import { packCareer, unpackCareer } from "../persistence/historyPack.js";
import { checkFormat, SAVE_FORMAT } from "../persistence/saveFile.js";
import { createSaveQueue } from "./saveQueue.js";

/** @typedef {{ id: string, writer: string, at: string }} SaveMeta */
/** @typedef {{ saveMeta?: SaveMeta, userTeamId?: string, [key: string]: any }} Payload carrière telle qu'elle est stockée ({} après une remise à zéro) */
/** @typedef {{ baseId: string | null, payload: Payload, synced: boolean }} LocalCopy baseId : version en ligne d'où part cette copie */
/**
 * @typedef {object} Remote
 * @property {() => Promise<Payload | null>} read carrière en ligne, null si aucune ligne ; lève une erreur si la lecture échoue
 * @property {() => Promise<SaveMeta | null | undefined>} readMeta undefined : aucune ligne ; null : ancienne sauvegarde sans numéro
 * @property {(payload: Payload, baseId: string | null) => Promise<boolean>} replace remplace si la version en ligne est baseId ; faux sinon
 * @property {(payload: Payload) => Promise<void>} overwrite crée ou remplace sans condition
 */
/** @typedef {{ get: () => Promise<LocalCopy | null>, put: (copy: LocalCopy) => Promise<void> }} Local */

export class SaveConflictError extends Error {
  constructor() {
    super("La carrière a été enregistrée depuis un autre onglet ou un autre appareil.");
  }
}

/** Carrière jouable, ou null (aucune ligne, ou carrière remise à zéro). */
const toCareer = async (/** @type {Payload | null} */ payload) => (checkFormat(payload)?.userTeamId ? unpackCareer(payload) : null);

/**
 * @param {{ remote: Remote, local: Local, getCareer: () => any, writerId?: string,
 *   isOffline?: (error: unknown) => boolean,
 *   onStatus?: (status: import("./saveQueue.js").SaveStatus, error?: unknown) => void, delays?: number[] }} deps
 */
export function createCareerSync({ remote, local, getCareer, writerId = crypto.randomUUID(), onStatus, delays, isOffline = () => false }) {
  let opened = false;
  let force = false;
  /** @type {string | null} */
  let baseId = null;

  // La copie du navigateur est un filet : si elle échoue (navigation privée, disque plein), l'envoi continue.
  const keepLocal = (/** @type {LocalCopy} */ copy) => local.put(copy).catch((e) => console.warn("Copie locale impossible", e));

  async function write() {
    const saveMeta = { id: crypto.randomUUID(), writer: writerId, at: new Date().toISOString() };
    const payload = { ...(await packCareer(getCareer() ?? {})), saveFormat: SAVE_FORMAT, saveMeta };
    await keepLocal({ baseId, payload, synced: false });
    if (force || !(await remote.replace(payload, baseId))) {
      const meta = force ? undefined : await remote.readMeta();
      // Même auteur : un envoi précédent est bien arrivé, seule sa réponse s'est perdue.
      if (meta !== undefined && meta?.writer !== writerId) throw new SaveConflictError();
      await remote.overwrite(payload);
    }
    force = false;
    baseId = saveMeta.id;
    await keepLocal({ baseId, payload, synced: true });
  }

  const queue = createSaveQueue(write, { onStatus, delays, canRetry: (e) => !(e instanceof SaveConflictError) });

  return {
    /**
     * Lit la carrière. Lève une erreur si la lecture en ligne échoue : ne jamais la confondre avec « aucune carrière ».
     * `choose` n'est appelé que si une copie locale non envoyée et la version en ligne ont divergé.
     * @param {(versions: { cloud: Payload | null, local: Payload }) => Promise<"cloud" | "local">} choose
     * @returns {Promise<{ career: any, fromLocal: boolean }>} fromLocal : à renvoyer en ligne après open()
     */
    async load(choose) {
      const copy = await local.get().catch(() => null);
      let cloud;
      try {
        cloud = await remote.read();
      } catch (e) {
        // Hors connexion : on joue sur la copie de ce navigateur. Au retour du réseau, l'envoi vérifie que la version en
        // ligne est bien celle d'où elle part ; sinon l'utilisateur choisit (SaveConflictError).
        if (!copy?.payload.userTeamId || !isOffline(e)) throw e;
        baseId = copy.synced ? copy.payload.saveMeta?.id ?? null : copy.baseId;
        return { career: await toCareer(copy.payload), fromLocal: !copy.synced };
      }
      baseId = cloud?.saveMeta?.id ?? null;
      const unsent = copy && !copy.synced && copy.payload.saveMeta?.id !== baseId ? copy : null;
      const useLocal = unsent && (unsent.baseId === baseId || (await choose({ cloud, local: unsent.payload })) === "local");
      return { career: await toCareer(useLocal ? unsent.payload : cloud), fromLocal: Boolean(useLocal) };
    },
    /** Autorise les sauvegardes, une fois la carrière chargée et affichable. */
    open() {
      opened = true;
    },
    /** Demande une sauvegarde (sans attendre) ; ignorée tant que le chargement n'a pas réussi. */
    request() {
      if (opened) queue.request();
    },
    /** Garde la version de cet onglet malgré celle enregistrée ailleurs. */
    overwrite() {
      force = true;
      queue.request();
    },
    busy: queue.busy,
    flush: queue.flush,
  };
}

// @ts-check
// Plusieurs carrières par compte, et les trois dernières fins de saison gardées automatiquement. Rangées en ligne dans la
// table save_slots (docs/supabase.sql) ; tant que cette table n'existe pas, elles restent dans ce navigateur.
// Pur (stockages injectés) : testé sous Node par tests/infra/saveSlots.test.js.
import { packCareer, unpackCareer } from "./historyPack.js";
import { checkFormat, SAVE_FORMAT } from "./saveFile.js";

/** @typedef {{ slot: string, kind: "career" | "auto", team: string, season: number, manager: string, at: string }} SlotInfo */
/**
 * @typedef {object} SlotStore
 * @property {() => Promise<SlotInfo[]>} list
 * @property {(slot: string) => Promise<any>} get
 * @property {(info: SlotInfo, payload: any) => Promise<void>} put
 * @property {(slot: string) => Promise<void>} remove
 */

/** Fins de saison gardées. */
export const AUTO_SLOTS = 3;

/** La table n'existe pas encore dans Supabase (codes Postgres et PostgREST). */
const tableMissing = (/** @type {any} */ e) => ["42P01", "PGRST205", "PGRST106"].includes(e?.code);

/**
 * @param {{ remote: SlotStore, local: SlotStore }} stores
 */
export function createSaveSlots({ remote, local }) {
  /** @type {"online" | "browser"} */
  let where = "online";
  /**
   * @template T
   * @param {(store: SlotStore) => Promise<T>} action
   * @returns {Promise<T>}
   */
  async function on(action) {
    if (where === "browser") return action(local);
    try {
      return await action(remote);
    } catch (e) {
      if (!tableMissing(e)) throw e;
      where = "browser";
      return action(local);
    }
  }
  const infoOf = (/** @type {string} */ slot, /** @type {SlotInfo["kind"]} */ kind, /** @type {any} */ career, /** @type {string} */ team) =>
    ({ slot, kind, team, season: career.season, manager: career.manager ?? "", at: new Date().toISOString() });
  const put = async (/** @type {SlotInfo} */ info, /** @type {any} */ career) => {
    const payload = { ...(await packCareer(career)), saveFormat: SAVE_FORMAT };
    await on((s) => s.put(info, payload));
  };

  return {
    /** Où sont rangées les carrières (connu après le premier appel). */
    where: () => where,
    /** Carrières rangées, la plus récente d'abord. */
    list: async () => (await on((s) => s.list())).sort((a, b) => b.at.localeCompare(a.at)),
    /** Range une carrière à sa place (career.slotId, créé au besoin). */
    async store(/** @type {any} */ career, /** @type {string} */ team) {
      career.slotId ??= crypto.randomUUID();
      await put(infoOf(`career:${career.slotId}`, "career", career, team), career);
    },
    /** Fin de saison : remplace la plus ancienne des copies automatiques de cette carrière. */
    async backup(/** @type {any} */ career, /** @type {string} */ team) {
      career.slotId ??= crypto.randomUUID();
      await put(infoOf(`auto:${career.slotId}:${career.season % AUTO_SLOTS}`, "auto", career, team), career);
    },
    async open(/** @type {string} */ slot) {
      const payload = checkFormat(await on((s) => s.get(slot)));
      if (!payload?.userTeamId) throw new Error("This save is empty.");
      const { saveFormat, saveMeta, ...career } = await unpackCareer(payload);
      return career;
    },
    remove: (/** @type {string} */ slot) => on((s) => s.remove(slot)),
  };
}

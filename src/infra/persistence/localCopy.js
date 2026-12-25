// @ts-check
// Copie de secours de la carrière dans le navigateur (IndexedDB : localStorage est trop petit), une par compte.

const STORE = "careers";

/** @returns {Promise<IDBDatabase>} */
const openDb = () =>
  new Promise((resolve, reject) => {
    const req = indexedDB.open("rlManager", 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

/**
 * @template T
 * @param {IDBTransactionMode} mode
 * @param {(store: IDBObjectStore) => IDBRequest<T>} action
 * @returns {Promise<T>}
 */
async function run(mode, action) {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/**
 * @param {() => string} userId
 * @returns {import("../supabase/careerSync.js").Local}
 */
export const createLocalCopy = (userId) => ({
  get: async () => (await run("readonly", (s) => s.get(userId()))) ?? null,
  put: async (copy) => {
    await run("readwrite", (s) => s.put(copy, userId()));
  },
});

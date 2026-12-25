// @ts-check
// Vieilles saisons rangées à part dans la sauvegarde : compressées (gzip, base64) dans career.historyPack.
// La dernière saison reste en clair dans career.history. En mémoire, le jeu voit toujours career.history en entier.

/** Au-delà de cette taille, String.fromCharCode(...octets) dépasse la pile. */
const CHUNK = 0x8000;

/** @param {ReadableStream<any>} stream */
const bytesOf = async (stream) => new Uint8Array(await new Response(stream).arrayBuffer());

/** @param {any} value */
async function compress(value) {
  const bytes = await bytesOf(new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream("gzip")));
  let binary = "";
  for (let i = 0; i < bytes.length; i += CHUNK) binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(binary);
}

/** @param {string} packed */
async function decompress(packed) {
  const bytes = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0));
  return JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text());
}

// Les saisons archivées ne changent plus : une seule compression par saison jouée, pas une par clic.
/** @type {{ seasons: any[], packed: string } | null} */
let cache = null;

/**
 * Copie de la carrière prête à être stockée. L'état est copié avant toute attente : un clic pendant la compression ne s'y mêle pas.
 * @param {any} career
 */
export async function packCareer(career) {
  const { history, ...rest } = career;
  const firstKept = (history ?? []).findIndex((/** @type {any} */ h) => !h.archived);
  const old = firstKept < 0 ? [] : history.slice(0, firstKept);
  const copy = structuredClone(old.length ? { ...rest, history: history.slice(firstKept) } : career);
  if (!old.length) return copy;
  let packed = cache && cache.seasons.length === old.length && cache.seasons.every((s, i) => s === old[i]) ? cache.packed : null;
  if (!packed) {
    packed = await compress(old);
    cache = { seasons: old, packed };
  }
  return { ...copy, historyPack: packed };
}

/**
 * Carrière complète à partir de sa forme stockée. Une ancienne sauvegarde, sans historyPack, est rendue telle quelle.
 * @param {any} stored
 */
export async function unpackCareer(stored) {
  const { historyPack, ...career } = stored;
  if (!historyPack) return career;
  return { ...career, history: [...(await decompress(historyPack)), ...career.history] };
}

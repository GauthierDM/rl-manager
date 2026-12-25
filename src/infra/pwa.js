// Installation et jeu hors connexion : enregistre sw.js et lui donne la liste des fichiers déjà chargés.
export async function initOffline() {
  if (!("serviceWorker" in navigator)) return;
  try {
    await navigator.serviceWorker.register("sw.js");
    const { active } = await navigator.serviceWorker.ready;
    const urls = [location.href.split("#")[0], ...performance.getEntriesByType("resource").map((x) => x.name)];
    active?.postMessage({ type: "keep", urls: [...new Set(urls)] });
  } catch (e) {
    console.warn("Jeu hors connexion indisponible", e);
  }
}

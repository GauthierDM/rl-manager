// Jeu utilisable hors connexion : le réseau d'abord (toujours la dernière version), la copie gardée s'il ne répond pas.
// Jamais les sauvegardes : les appels à Supabase ne passent pas par ici.
const CACHE = "rl-manager-v1";
const EXTERNAL = ["https://esm.sh", "https://fonts.googleapis.com", "https://fonts.gstatic.com"];
const wanted = (request) => {
  const url = new URL(request.url);
  return request.method === "GET" && (url.origin === location.origin || EXTERNAL.includes(url.origin));
};
const keep = async (request, response) => {
  if (response.ok || response.type === "opaque") await (await caches.open(CACHE)).put(request, response);
};

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener("fetch", (e) => {
  if (!wanted(e.request)) return;
  e.respondWith((async () => {
    try {
      const response = await fetch(e.request);
      e.waitUntil(keep(e.request, response.clone()));
      return response;
    } catch (error) {
      const saved = await caches.match(e.request, { ignoreSearch: e.request.mode === "navigate" });
      if (saved) return saved;
      throw error;
    }
  })());
});
// Première visite : la page envoie la liste de ce qu'elle a déjà chargé, pour l'avoir hors connexion.
self.addEventListener("message", (e) => {
  if (e.data?.type !== "keep") return;
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const url of e.data.urls) {
      const request = new Request(url, { mode: new URL(url).origin === location.origin ? "same-origin" : "cors" });
      if (wanted(request) && !(await cache.match(request))) await fetch(request).then((r) => keep(request, r)).catch(() => {});
    }
  })());
});

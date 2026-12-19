// Worker « steam » (steam.camcc.fyi) : fichiers statiques (output/site) + relais de l'API
// de la bibliothèque, pour que les pages la lisent sous le même domaine (pas de CORS).
// Seules les adresses /api/* passent par ici en premier (run_worker_first, wrangler.jsonc).

const API_STEAM = "https://sc.camcc.fyi/api/steam"; // publique, en lecture seule

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/steam") return env.ASSETS.fetch(request);
    if (request.method !== "GET" && request.method !== "HEAD") {
      return Response.json({ erreur: "lecture seule" }, { status: 405, headers: { allow: "GET, HEAD" } });
    }
    try {
      // Requête neuve : ni cookie ni jeton Cloudflare Access ne partent vers l'API.
      const r = await fetch(API_STEAM + url.search, { method: request.method });
      return new Response(r.body, {
        status: r.status,
        headers: {
          "content-type": r.headers.get("content-type") || "application/json; charset=utf-8",
          "cache-control": "no-store",
        },
      });
    } catch {
      return Response.json({ erreur: "bibliothèque injoignable" }, { status: 502 });
    }
  },
};

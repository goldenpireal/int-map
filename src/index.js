// Tiny Cloudflare Worker router for dynamic URL paths.
// All static assets (/, /css/*, /js/*, /img/*, /music/*, /contribute/*, /admin/*)
// bypass this Worker completely and serve straight from Cloudflare's edge.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    // Browse & search list page: /roadmaps or /roadmaps/
    if (path === "/roadmaps" || path === "/roadmaps/") {
      const target = new URL("/roadmaps/", url);
      return env.ASSETS.fetch(new Request(target, { method: request.method, headers: request.headers }));
    }

    // Dynamic roadmap map viewer: /roadmaps/<slug>/ or /preview/<id>/
    // Serve web/roadmap.html with HTTP 200 while keeping the original URL intact.
    if (/^\/roadmaps\/[^/]+\/?$/.test(path) || /^\/preview\/\d+\/?$/.test(path)) {
      const target = new URL("/roadmap", url);
      return env.ASSETS.fetch(new Request(target, { method: request.method, headers: request.headers }));
    }

    return env.ASSETS.fetch(request);
  },
};

const version = "__VERSION__";
const prefix = "tssr-" + self.registration.scope + "|";
const current = prefix + version;
const files = ["./", "index.html", "diagnostic.pdf", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png", "fonts/OpenDyslexic-Regular.woff", "fonts/OpenDyslexic-Bold.woff", ...["ateliers.js","simulations.js","pratique.js","pratique.json","campus.js","app.js","academy.js","styles.css","data.json"].map(f=>f+"?v="+version)];
self.oninstall = event => event.waitUntil(caches.open(current).then(cache=>cache.addAll(files)).then(()=>self.skipWaiting()));
self.onactivate = event => event.waitUntil(self.clients.claim().then(()=>caches.keys()).then(keys=>Promise.all(
  keys.filter(k=>k.startsWith(prefix) && k!==current).map(k=>caches.delete(k))
)));
self.onfetch = event => {
  if (event.request.method !== "GET") return;
  const url = event.request.url.split("#")[0];
  // Actualiser la page même quand un ancien onglet reste ouvert.
  const page = new URL(url);
  page.search = "";
  if (event.request.mode === "navigate" &&
      [self.registration.scope, new URL("index.html", self.registration.scope).href].includes(page.href)) {
    event.respondWith((async () => {
      try {
        const response = await fetch(event.request, {cache:"no-cache"});
        if (response.ok) return response;
      } catch {}
      const cache = await caches.open(current);
      return (await cache.match("index.html")) || Response.error();
    })());
  } else if (url === new URL("api/stats", self.registration.scope).href) {
    event.respondWith(new Response("", {status:404}));
  } else if (files.some(f=>new URL(f,self.registration.scope).href===url)) {
    event.respondWith(caches.open(current).then(async cache=>(await cache.match(url)) || fetch(event.request)));
  }
};

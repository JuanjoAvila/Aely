// Aely — service worker
// STALE-WHILE-REVALIDATE: sirve desde caché AL INSTANTE (arranque inmediato incluso con
// red lenta o sin conexión) y a la vez descarga la versión fresca en segundo plano.
// La versión nueva queda cacheada y se ve en el SIGUIENTE arranque — mismo comportamiento
// de actualización que antes (sin recargas a media sesión), pero sin esperar a la red.
const VERSION = "4.26.110-2026-10-09-2b8d5e3d";
const CACHE = "micartera-" + VERSION;
const SHELL = [
  "./", "./index.html", "./manifest.json",
  "./release-notes.json", "./avisos-resueltos.json",
  "./i18n/es.json", "./i18n/en.json", "./i18n/ca.json",
  "./asistente.js", "./import-hoja.js", "./compartir-datos.js", "./conversor.js", "./import-banco.js", "./copias.js", "./paneles.js", "./tour.js", "./panel-beta.js", "./viaje.js", "./bizum-concepto.js", "./compartido.js", "./tutoriales.js", "./icon-16.png", "./icon-32.png", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png", "./ardilla-cuerpo.webp", "./ardilla-guarda.webp", "./ardilla-cola.webp", "./ardilla-cuerpo-oscura.webp", "./ardilla-cola-oscura.webp", "./ardilla-navidad.webp", "./ardilla-halloween.webp", "./ardilla-invierno.webp", "./ardilla-verano.webp", "./ardilla-primavera.webp", "./ardilla-otono.webp", "./ardilla-pascua.webp", "./ardilla-mundial.webp", "./ardilla.js", "./despensa.js", "./calendario-subs.js", "./chat.js", "./chat-bajas.js", "./marcas.js",
  "./logos/sabadell.png", "./logos/revolut.png", "./logos/trade_republic.png",
  "./logos/myinvestor.png", "./logos/caixabank.png", "./logos/efectivo.svg",
  "./logos/inv/nvidia.svg", "./logos/inv/amd.svg", "./logos/inv/meta.svg",
  "./logos/inv/alphabet.svg", "./logos/inv/broadcom.svg",
  "./logos/inv/tsmc.svg", "./logos/inv/micron.svg",
  "./logos/inv/oro.svg", "./logos/inv/etf-mundo.svg", "./logos/inv/fondo-indice.svg",
  "./vendor/supabase.min.js",
  "./fonts/manrope-latin.woff2", "./fonts/manrope-latin-ext.woff2",
  "./fonts/fraunces-latin.woff2", "./fonts/fraunces-latin-ext.woff2",
];

// «./», el index, los trozos (los .js de la raíz, que son pantallas sacadas del index) y la librería de la nube,
// que el index pide de `vendor/`: sin ella, y sin red, Compartido no abría (4.26.327).
const IMPRESCINDIBLE = /^\.\/(index\.html|(vendor\/)?[\w.-]+\.js)?$/;

/* Un index nuevo solo se guarda con sus trozos ya guardados (Chatin, 23/12/2026). Se guardaba nada más
   bajar, y si la red caía antes de que este worker trajera los trozos, al reabrir sin red el index
   nuevo pedía ficheros que no estaban: esas pantallas no abrían y en la versión anterior sí.
   Los nombres salen del propio index, porque el SHELL de aquí es el de la versión vieja. */
function conSusTrozos(c, html) {
  const trozos = new Set(Array.from(html.matchAll(/["']([\w-]+\.js)["']/g), (m) => "./" + m[1]));
  trozos.delete("./sw.js");
  return Promise.all(Array.from(trozos, (u) => caches.match(u).then((r) => r || c.add(u))));
}

self.addEventListener("install", (e) => {
  // Precachea el shell pero NO hace skipWaiting: el SW nuevo espera al siguiente
  // arranque en frío para activarse, así no provoca recargas a media sesión.
  //
  // ⚠ UNO A UNO, no `addAll`. `addAll` es todo-o-nada: si UNA sola ruta da 404, revienta la
  // instalación ENTERA del service worker y la app se queda sin caché offline — sin avisar, y
  // por un fichero que a lo mejor ni se usa. Aviso de Cursor al revisar la 4.19.52, cuando metí
  // los 5 logos de banco al shell (2026-09-11). Lo imprescindible es `index.html`; el resto es
  // mejora, así que el fallo de uno no puede tirar el conjunto.
  //
  // Salvo el index y los trozos cuando YA había una versión guardada: activarse borra la anterior,
  // y sin un trozo su pantalla no abriría sin red. Se falla, sigue la vieja completa y se reintenta
  // al abrir. Un 404 no frena: no se arregla reintentando y dejaría esa web sin actualizar nunca.
  e.waitUntil(caches.keys().then((ks) => {
    const habia = ks.some((k) => k !== CACHE && k.startsWith("micartera-"));
    return caches.open(CACHE).then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => {
      if (!habia || !IMPRESCINDIBLE.test(u)) return undefined;
      return fetch(u).then((r) => {
        if (r.ok) return c.put(u, r);
        if (r.status !== 404) throw new Error(u + " " + r.status);
      });
    }))));
  }));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (e) => { if (e.data === "skipWaiting") self.skipWaiting(); });

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;  // API/nube: siempre red
  /* ignoreSearch (15/9, rechazo 4.24.0): el panel de beta pide release-notes.json; si la URL
     lleva ?v=/cache-bust (o el WebView normaliza distinto), match exacto fallaba offline.
     Clonar ANTES de devolver res (si no, body already used). Fallback encadenado: caches.match
     devuelve Promise (siempre truthy con ||) — review Claude 15/9. JSON sin caché → fallo de
     red (no index.html); navegación → index.html. */
  const bare = "./" + url.pathname.replace(/^\//, "");
  const isJson = url.pathname.endsWith(".json");
  const isNav = e.request.mode === "navigate";
  /* Una URL con CUALQUIER parámetro en la query salvo `v` (el cache-bust) -el enlace mágico, la vuelta
     del banco, la recuperación de contraseña, apikey, otp...- NO se guarda en la caché con su clave: el token quedaría en disco tras caducar. Se
     sirve igual (el shell no lleva el token) y se cachea solo la ruta limpia (H3 de la revisión E2).*/
  let conToken = false;
  url.searchParams.forEach(function (_v, k) { if (k !== "v") conToken = true; });
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((cached) => {
      const fresh = fetch(e.request)
        .then((res) => {
          if (res && res.ok) {
            const forReq = res.clone();
            const forBare = res.clone();
            const index = isNav || /\/(index\.html)?$/.test(url.pathname) ? res.clone() : null;
            caches.open(CACHE).then((c) =>
              Promise.resolve(index && index.text().then((html) => conSusTrozos(c, html))).then(() => {
                if (!conToken) c.put(e.request, forReq);
                c.put(bare, forBare).catch(function () {});
              })
            ).catch(function () {}); // falta un trozo: se queda el index de antes, entero
          }
          return res;
        })
        .catch(() =>
          caches.match(bare, { ignoreSearch: true }).then((r) => {
            if (r) return r;
            if (isJson) return Response.error();
            if (isNav || !cached) return caches.match("./index.html");
            return cached;
          })
        );
      // Con caché: respuesta instantánea (la red actualiza por detrás). Sin caché: espera la red.
      return cached || fresh;
    })
  );
});

// Aely — service worker
// Sirve desde caché AL INSTANTE, con red lenta o sin ella. La portada, sus trozos y los textos salen siempre
// del paquete que guardó ESTE worker al instalarse: cambian todos a la vez, cuando entra el siguiente (con el
// botón «Nueva versión» o al cerrar y abrir). Una recarga ya no trae la portada nueva suelta (23/12/2026).
// Lo demás (iconos, notas, avisos) es stale-while-revalidate: se sirve lo guardado y se refresca por detrás.
const VERSION = "4.26.110-2026-10-09-2b8d5e3d";
const CACHE = "micartera-" + VERSION;
/* Las posturas de dos ardillas (1,4 MB) las baja y las guarda quien las enseña (despensa-gestos.js), una vez, en su propia caché: aquí ni se
   precachean, ni se contestan, ni se borran al cambiar de versión (28/12/2026). */
const DIBUJOS = "aely-dibujo-";
const DIBUJO = /^\.\/despensa-\w+\.bin$/;
const SHELL = [
  "./", "./index.html", "./manifest.json",
  "./release-notes.json", "./avisos-resueltos.json",
  "./i18n/es.json", "./i18n/en.json", "./i18n/ca.json",
  "./asistente.js", "./import-hoja.js", "./compartir-datos.js", "./conversor.js", "./import-banco.js", "./copias.js", "./metas-nube.js", "./paneles.js", "./panel-beta.js", "./viaje.js", "./bizum-concepto.js", "./compartido.js", "./ayuda.js", "./proyeccion.js", "./brokers.js", "./recibo-pasos.js", "./gestionar-recibos.js", "./banco-pasos.js", "./informe.js", "./tutoriales.js", "./ajustes.js", "./icon-16.png", "./icon-32.png", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png", "./ardilla-cuerpo.webp", "./ardilla-guarda.webp", "./ardilla-cola.webp", "./ardilla-cuerpo-oscura.webp", "./ardilla-cola-oscura.webp", "./ardilla-navidad.webp", "./ardilla-halloween.webp", "./ardilla-invierno.webp", "./ardilla-verano.webp", "./ardilla-primavera.webp", "./ardilla-otono.webp", "./ardilla-pascua.webp", "./ardilla-mundial.webp", "./ardilla.js", "./despensa.js", "./calendario-subs.js", "./categorias-motor.js", "./chat.js", "./chat-bajas.js", "./marcas.js",
  "./logos/sabadell.png", "./logos/revolut.png", "./logos/trade_republic.png",
  "./logos/myinvestor.png", "./logos/caixabank.png", "./logos/efectivo.svg",
  "./logos/inv/nvidia.svg", "./logos/inv/amd.svg", "./logos/inv/meta.svg",
  "./logos/inv/alphabet.svg", "./logos/inv/broadcom.svg",
  "./logos/inv/tsmc.svg", "./logos/inv/micron.svg",
  "./logos/inv/oro.svg", "./logos/inv/etf-mundo.svg", "./logos/inv/fondo-indice.svg",
  "./ardilla-mira.webp", "./ardilla-pelo.webp", "./ardilla-piensa.webp", "./bellota.webp",
  "./vendor/supabase.min.js",
  "./fonts/manrope-latin.woff2", "./fonts/manrope-latin-ext.woff2",
  "./fonts/fraunces-latin.woff2", "./fonts/fraunces-latin-ext.woff2",
];

// «./», el index, los trozos (los .js de la raíz, que son pantallas sacadas del index) y la librería de la nube,
// que el index pide de `vendor/`: sin ella, y sin red, Compartido no abría (4.26.327). Y los textos: sin ellos
// la portada nueva abría sin red con las claves crudas en toda la app (23/12/2026).
const PORTADAS = ["./", "./index.html"];
const PORTADA = /^\.\/(index\.html)?$/;
const IMPRESCINDIBLE = /^\.\/(index\.html|(vendor\/)?[\w.-]+\.js|i18n\/\w+\.json)?$/;
// La web vive en una subcarpeta (/Aely/): las rutas del SHELL se comparan sin ella.
const RAIZ = new URL("./", location.href).pathname;

/* EL PAQUETE ENTRA ENTERO O NO ENTRA (Chatin, 24/12/2026). Lo que hace falta lo dice la portada que se acaba de bajar, no
   el SHELL: al volver a una versión anterior no piden lo mismo. Se baja todo a memoria, se comprueba y solo entonces
   se guarda. `stamp-version` pone el mismo sello en la portada, en sus trozos y en sus textos: recién publicada una
   versión, el servidor puede dar un fichero de la de antes, o una página en lugar del que no tiene, y los dos llegan
   como buenos. Sin sellar (desarrollo) solo se mira lo segundo. La librería de la nube no es nuestra y no lo lleva. */
const selloDe = (html) => (html.match(/<html[^>]* data-mc="([^"]+)"/) || [])[1];
const versionDe = (html) => (html.match(/APP_VERSION: ?"([^"]+)"/) || [])[1];
const casa = (u, texto, sello) => !/^\s*</.test(texto) && (!sello || u.startsWith("./vendor/") || texto.includes("mc:" + sello));
// ¿Es la portada de ESTE worker? Si el servidor da otra, el paquete sería el de otra versión con este nombre.
// Se mira la versión y no si va sellada: las publicadas antes del sello no lo llevan. «dev» es la de desarrollo.
const esMia = (html) => { const v = versionDe(html); return v === "dev" || (!!v && VERSION.startsWith(v + "-")); };

// `no-cache`: pregunta siempre al servidor. Pages deja guardar 10 minutos, y recién publicada una versión el
// navegador podía meter en el paquete nuevo un fichero viejo, que ahora ya no se corrige por detrás.
function baja(u, vale) {
  const una = () => fetch(u, { cache: "no-cache" }).then((r) => {
    if (!r.ok) throw new Error(u + " " + r.status);
    return r.clone().text().then((texto) => { if (!vale(texto)) throw new Error(u + " de otra version"); return { u, r, texto }; });
  });
  return una().catch(una);
}

// `coja`: la primera vez no hay versión anterior que conservar, y vale aunque falte un trozo; la portada, nunca:
// saldría de la red, más nueva que los trozos guardados.
function bajaPaquete(coja) {
  return Promise.all(PORTADAS.map((u) => baja(u, esMia))).then(([p]) => {
    const sello = selloDe(p.texto);
    const piezas = new Set(Array.from(p.texto.matchAll(/["']([\w-]+\.js)["']/g), (m) => "./" + m[1]));
    piezas.delete("./sw.js");
    for (const m of p.texto.matchAll(/<script[^>]*\ssrc="(vendor\/[^"]+)"/g)) piezas.add("./" + m[1]);
    SHELL.forEach((u) => { if (u.startsWith("./i18n/")) piezas.add(u); });
    return Promise.all(Array.from(piezas, (u) => baja(u, (t) => casa(u, t, sello)).catch((e) => { if (!coja) throw e; })))
      // La misma portada con sus dos nombres, y la última: hasta que está, no hay paquete.
      .then((xs) => xs.filter(Boolean).concat(PORTADAS.map((u) => ({ u, r: p.r.clone() }))));
  });
}
const guarda = (c, xs) => xs.reduce((antes, x) => antes.then(() => c.put(x.u, x.r)), Promise.resolve());

/* LA PORTADA DE ANTES, A SALVO (24/12/2026). El worker de la 4.26.330 pisa su portada con la nueva nada más bajar, una
   copia por cada forma de entrar («./» y «./index.html»). Con las dos pisadas y la instalación cortada ya no quedaba
   anterior a la que volver. Lo primero de todo, antes de bajar nada, es copiarla: si hace falta, `mcVersionEntera`
   (12-boot) la repone. Con otro nombre de caché y de dirección, que el worker viejo contesta con la primera copia
   que encuentra en cualquiera. Al activarse la nueva, entera, se borra con lo demás. */
function respalda(ks) {
  const manda = ks.find((k) => k.startsWith("micartera-"));
  if (!manda || manda === CACHE) return Promise.resolve();
  const ver = manda.slice(10).replace(/-\d{4}-\d\d-\d\d-[^-]*$/, "");
  return caches.open(manda).then((c) => Promise.all(PORTADAS.map((u) => c.match(u))))
    .then((rs) => Promise.all(rs.map((r) => r && r.clone().text().then(versionDe))).then((vs) => rs[vs.indexOf(ver)]))
    .then((buena) => buena && caches.open("mc-antes").then((c) => c.put("./__antes", buena)))
    .catch(() => {});
}

self.addEventListener("install", (e) => {
  // Precachea el shell pero NO hace skipWaiting: el SW nuevo espera al siguiente
  // arranque en frío para activarse, así no provoca recargas a media sesión.
  //
  // Activarse borra la versión anterior: si falta CUALQUIER cosa que pide la portada nueva, aunque sea un 404, se falla,
  // sigue la vieja completa y se reintenta al abrir (24/12/2026; antes un 404 dejaba pasar y borraba la que iba bien).
  // Lo demás (iconos, logos, un trozo que ya nadie pide) va uno a uno y no frena: con `addAll`, un solo 404 en un
  // logo dejaba la app sin copia sin red (Cursor, 4.19.52).
  e.waitUntil(caches.keys().then((ks) => respalda(ks).then(() => {
    const habia = ks.some((k) => k !== CACHE && k.startsWith("micartera-"));
    return bajaPaquete(!habia).then((xs) => caches.open(CACHE).then((c) =>
      guarda(c, xs).catch((e) => caches.delete(CACHE).then(() => { throw e; })).then(() => {
        const dentro = new Set(xs.map((x) => x.u));
        return Promise.all(SHELL.map((u) => (dentro.has(u) || IMPRESCINDIBLE.test(u) ? undefined : c.add(u).catch(() => {}))));
      })));
  })));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && !k.startsWith(DIBUJOS)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (e) => { if (e.data === "skipWaiting") self.skipWaiting(); });

/* Lo del paquete, del propio y de ningún otro: con una versión esperando hay dos guardados. Si al navegador le ha dado
   por borrar algo, se repone sin mezclar: la portada, con todo su paquete y solo si la red da la de esta versión; un
   trozo, solo si es de la portada guardada. Lo que no casa se sirve y no se guarda. */
function delPaquete(req, bare) {
  const mia = (u) => caches.match(u, { ignoreSearch: true, cacheName: CACHE });
  const portada = PORTADA.test(bare);
  return mia(req).then((r) => r || (portada ? mia(PORTADAS[0]).then((x) => x || mia(PORTADAS[1])) : undefined)).then((r) => r || fetch(req).then((res) => {
    if (!res.ok) return res;
    const copia = res.clone();
    copia.text().then((texto) => {
      if (portada) return esMia(texto) && bajaPaquete(false).then((xs) => caches.open(CACHE).then((c) => guarda(c, xs)));
      return mia(PORTADAS[1]).then((p) => p && p.text().then((html) => casa(bare, texto, selloDe(html)) &&
        caches.open(CACHE).then((c) => c.put(bare, new Response(texto, { headers: { "content-type": res.headers.get("content-type") || "" } })))));
    }).catch(() => {});
    return res;
  }).catch(() => Response.error()));
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;  // API/nube: siempre red
  const bare = "./" + (url.pathname.startsWith(RAIZ) ? url.pathname.slice(RAIZ.length) : url.pathname.slice(1));
  if (DIBUJO.test(bare)) return;
  if (IMPRESCINDIBLE.test(bare)) { e.respondWith(delPaquete(e.request, bare)); return; }
  /* ignoreSearch (15/9, rechazo 4.24.0): el panel de beta pide release-notes.json; si la URL
     lleva ?v=/cache-bust (o el WebView normaliza distinto), match exacto fallaba offline.
     Clonar ANTES de devolver res (si no, body already used). Fallback encadenado: caches.match
     devuelve Promise (siempre truthy con ||) — review Claude 15/9. JSON sin caché → fallo de
     red (no index.html); navegación → index.html. */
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
            caches.open(CACHE).then((c) => {
              if (!conToken) c.put(e.request, forReq);
              c.put(bare, forBare).catch(function () {});
            });
          }
          return res;
        })
        .catch(() =>
          caches.match(bare, { ignoreSearch: true }).then((r) => {
            if (r) return r;
            if (isJson) return Response.error();
            if (isNav || !cached) return caches.match("./index.html", { cacheName: CACHE });
            return cached;
          })
        );
      // Con caché: respuesta instantánea (la red actualiza por detrás). Sin caché: espera la red.
      return cached || fresh;
    })
  );
});

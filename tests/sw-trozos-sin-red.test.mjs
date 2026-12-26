/* El index nuevo no se da por bueno hasta tener sus trozos (Chatin, 23/12/2026).
   Se ejecuta el `public/sw.js` real con una caché y una red simuladas: abrir con red, perderla a mitad
   de la actualización y reabrir sin ella. O queda la versión anterior entera, o la nueva entera.
   En /Aely/, como se publica: en la raíz, un fallo al comparar rutas con el SHELL no se veía. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const lee = (p) => fs.readFileSync(new URL("../" + p, import.meta.url), "utf8");
const SW = lee("public/sw.js"), INDEX = lee("public/index.html").replace(/ data-mc="[^"]*"/, "");
const O = "https://app.test", BASE = "/Aely/", abs = (r) => new URL(typeof r === "string" ? r : r.url, O + BASE).href;
const TROZOS = [...new Set([...INDEX.matchAll(/["']([\w-]+\.js)["']/g)].map((m) => m[1]))].filter((f) => f !== "sw.js");

// `cajas` se comparte entre workers para tener dos versiones en el mismo móvil. `red` recibe la ruta sin la subcarpeta.
function banco(red, { cajas = new Map(), version, fuente = SW } = {}) {
  const oyentes = {}, modos = {};
  const caja = (n) => {
    if (!cajas.has(n)) cajas.set(n, new Map());
    const m = cajas.get(n);
    const put = async (k, r) => { m.set(abs(k), { texto: await r.text(), status: r.status }); };
    const match = async (k) => { const v = m.get(abs(k)); return v && new Response(v.texto, { status: v.status }); };
    return { put, match, add: async (u) => { const r = await pide(u); if (!r.ok) throw new TypeError("add " + u); await put(u, r); } };
  };
  const pide = async (r, op) => {
    const ruta = new URL(abs(r)).pathname.replace(BASE, "/");
    modos[ruta] = op && op.cache; return red(ruta);
  };
  const caches = {
    open: async (n) => caja(n), keys: async () => [...cajas.keys()], delete: async (n) => cajas.delete(n),
    match: async (r, op) => {
      const limpia = (u) => (op && op.ignoreSearch ? u.split("?")[0] : u);
      for (const [n, m] of cajas) if (!op || !op.cacheName || op.cacheName === n) for (const [k, v] of m) if (limpia(k) === limpia(abs(r))) return new Response(v.texto, { status: v.status });
      return undefined;
    },
  };
  const self = { addEventListener: (n, f) => { oyentes[n] = f; }, skipWaiting() {}, clients: { claim() {} } };
  const codigo = version ? fuente.replace(/const VERSION = "[^"]+"/, `const VERSION = "${version}"`) : fuente;
  vm.runInContext(codigo, vm.createContext({ self, caches, fetch: pide, URL, Response, location: { origin: O, href: O + BASE + "sw.js" }, console }));
  return {
    cajas, caja, modos,
    async abre(ruta, mode = "no-cors") {
      let p; oyentes.fetch({ request: { url: abs("." + ruta), method: "GET", mode }, respondWith: (x) => { p = x; } });
      const r = await p; await new Promise((s) => setTimeout(s, 60)); return r ? r.text() : "nada";
    },
    async instala() { let p; oyentes.install({ waitUntil: (x) => { p = x; } }); await p; },
    async activa() { let p; oyentes.activate({ waitUntil: (x) => { p = x; } }); await p; },
  };
}
const sirve = (r) => { if (r === "/" || r === "/index.html") return new Response(INDEX); return new Response("trozo " + r); };
// Al abrir, lo guardado está en la caché del propio worker que manda; al instalar, en la de otro.
const PROPIA = "micartera-" + SW.match(/const VERSION = "([^"]+)"/)[1];
const conAnterior = async (b, nombre) => {
  const c = b.caja(nombre);
  for (const u of ["./", "./index.html"]) await c.put(u, new Response("index anterior entero"));
};

// La 4.26.343 pide tour.js aparte, y sin service worker al mando lo coge de la red. Se va cuando producción pase de ahí.
test("tour.js se publica para la 4.26.343, y esta app ni lo pide ni lo guarda", () => {
  assert.match(lee("public/tour.js"), /function TourGuiado\(\{onDone, goTab, tabIds, corto\}\)/);
  assert.ok(!lee("public/index.html").includes('"tour.js"'));
  assert.ok(!lee("public/sw.js").includes("./tour.js"));
});

// La ardilla de los tutoriales se dibuja entera con sus tiras: sin red y sin haberlas visto antes quedaban los ojos sueltos (26/12/2026).
test("todos los dibujos de la raíz están en el SHELL", () => {
  const dibujos = fs.readdirSync(new URL("../public/", import.meta.url)).filter((f) => f.endsWith(".webp"));
  assert.ok(dibujos.includes("ardilla-mira.webp") && dibujos.includes("bellota.webp"), dibujos.join());
  for (const f of dibujos) assert.ok(SW.includes(`"./${f}"`), f + " no se guarda sin red");
});

test("el index pide trozos y todos están en el SHELL", () => {
  assert.ok(TROZOS.includes("copias.js") && TROZOS.includes("paneles.js"), TROZOS.join());
  for (const f of TROZOS) assert.ok(SW.includes(`"./${f}"`), f + " no se guarda sin red");
});

/* Dos versiones de verdad, selladas como las publica `stamp-version`: cada fichero dice de cuál es. La de antes cambiaba portada y trozos al recargar
   y los textos por su lado: la portada nueva abría sin red con los textos viejos, y salían claves crudas. */
const IDIOMAS = ["es", "en", "ca"].map((l) => "i18n/" + l + ".json");
const PIEZAS = ["", "index.html", ...TROZOS, ...IDIOMAS, "vendor/supabase.min.js"];
const portada = (v) => INDEX.replace("<html", `<html data-mc="${v}-1"`).replace(/APP_VERSION: ?"[^"]*"/, `APP_VERSION: "${v}"`) + "<!--" + v + "-->";
const pieza = (v, r) => v + " " + r + "\n/*mc:" + v + "-1*/";
const servidor = () => {
  const s = { v: "A", cae: () => false, da: () => null };
  s.red = (r) => {
    if (s.cae(r)) throw new TypeError("sin red");
    return s.da(r) || new Response(/^\/(index\.html)?$/.test(r) ? portada(s.v) : /^\/vendor/.test(r) ? s.v + " " + r : pieza(s.v, r));
  };
  return s;
};
const versiones = async (b) => {
  const o = {};
  // A la vez, como las pide una página: de una en una, este fichero tardaba minutos.
  const xs = await Promise.all(PIEZAS.map((f) => b.abre("/" + f, f ? "no-cors" : "navigate")));
  for (const [i, f] of PIEZAS.entries()) { const x = xs[i]; o[f || "./"] = x.endsWith("<!--A-->") || x.startsWith("A ") ? "A" : x.endsWith("<!--B-->") || x.startsWith("B ") ? "B" : "?"; }
  return o;
};
const todo = (v) => Object.fromEntries(PIEZAS.map((f) => [f || "./", v]));
const instalada = async (s) => { const a = banco(s.red, { version: "A-1" }); await a.instala(); await a.activa(); return a; };

for (const corte of [["los textos", (r) => /^\/(i18n\/|sw\.js)/.test(r)], ["nada", () => false]])
  test("sale la versión B y, sin " + corte[0] + ", se abre con red y se reabre sin ella: todo sigue siendo de A", async () => {
    const s = servidor(), a = await instalada(s);
    s.v = "B"; s.cae = corte[1];
    await versiones(a);
    s.cae = () => true;
    assert.deepEqual(await versiones(a), todo("A"));
  });

for (const falta of IDIOMAS) test("la descarga de B se corta en " + falta + ": sigue A entera, y al volver la red entra B entera", async () => {
  const s = servidor(), a = await instalada(s);
  s.v = "B"; s.cae = (r) => r === "/" + falta;
  await assert.rejects(banco(s.red, { cajas: a.cajas, version: "B-1" }).instala());
  s.cae = () => true;
  assert.deepEqual(await versiones(a), todo("A"));
  s.cae = () => false;
  const b = banco(s.red, { cajas: a.cajas, version: "B-1" });
  await b.instala();
  s.cae = () => true;
  assert.deepEqual(await versiones(a), todo("A"), "con B esperando, A no coge nada de B");
  await b.activa();
  assert.deepEqual(await versiones(b), todo("B"));
  assert.deepEqual([...a.cajas.keys()], ["micartera-B-1"]);
});

test("un corte suelto al instalar se reintenta en el momento, y el paquete se pide sin la caché del navegador", async () => {
  const s = servidor(), a = await instalada(s);
  let cortes = 1;
  s.v = "B"; s.cae = (r) => r === "/i18n/es.json" && cortes-- > 0;
  const b = banco(s.red, { cajas: a.cajas, version: "B-1" });
  await b.instala();
  for (const f of PIEZAS) assert.equal(b.modos["/" + f], "no-cache", f);
});

/* EL PAQUETE ENTRA ENTERO O NO ENTRA (Chatin, 24/12/2026). Todo lo que pide la portada nueva, y las dos portadas, de cada
   manera de no llegar. Un 404 dejaba pasar: se instalaba coja y al activarse borraba la que iba bien. */
const MAL = {
  "un 404": () => new Response("", { status: 404 }),
  "una página en su lugar": () => new Response("<!DOCTYPE html><html><title>404</title>"),
  "el de la versión A": (r) => new Response(PORTADAS.includes(r) ? portada("A") : pieza("A", r)),
  // La 4.26.330 es de antes del sello: su portada con el sw.js nuevo entraba como buena, con los trozos de la otra.
  "el de la versión A sin sellar": (r) => new Response(PORTADAS.includes(r) ? portada("A").replace(/ data-mc="[^"]*"/, "") : "A " + r),
};
const PORTADAS = ["/", "/index.html"];
for (const [caso, mal] of Object.entries(MAL)) for (const f of PIEZAS) {
  if (caso.startsWith("el de") && f.startsWith("vendor/")) continue; // la librería no es nuestra y no lleva sello
  test("al instalar B, " + caso + " en ./" + f + ": no entra, sigue A entera sin red, y cuando llega bien entra B entera", async () => {
    const s = servidor(), a = await instalada(s);
    s.v = "B"; s.da = (r) => (r === "/" + f ? mal(r) : null);
    await assert.rejects(banco(s.red, { cajas: a.cajas, version: "B-1" }).instala());
    assert.ok(!a.cajas.has("micartera-B-1"), "no deja nada a medias");
    s.cae = () => true;
    assert.deepEqual(await versiones(a), todo("A"));
    s.cae = () => false; s.da = () => null;
    const b = banco(s.red, { cajas: a.cajas, version: "B-1" });
    await b.instala(); await b.activa();
    s.cae = () => true;
    assert.deepEqual(await versiones(b), todo("B"));
  });
}

test("lo que hace falta lo dice la portada, no el SHELL: un trozo que ya nadie pide no frena, y uno que el SHELL no conoce sí", async () => {
  const s = servidor(), a = await instalada(s);
  s.v = "B";
  s.da = (r) => (PORTADAS.includes(r) ? new Response(portada("B").replaceAll("copias.js", "estrena.js")) : r === "/copias.js" ? MAL["un 404"]() : null);
  const antes = s.da, b = banco(s.red, { cajas: a.cajas, version: "B-1" });
  s.da = (r) => (r === "/estrena.js" ? MAL["un 404"]() : antes(r));
  await assert.rejects(b.instala());
  s.da = antes;
  await b.instala(); await b.activa();
  s.cae = () => true;
  assert.equal(await b.abre("/estrena.js"), pieza("B", "/estrena.js"));
});

/* Borrada la portada (el navegador puede vaciar lo guardado), se repone sin mezclar: con la de su versión y todo lo suyo, o
   nada. Hasta el 24/12/2026 se guardaba la publicada en la caché en uso, pieza a pieza. */
const sinPortada = async (s) => { const a = await instalada(s); for (const u of ["./", "./index.html"]) a.cajas.get("micartera-A-1").delete(abs(u)); return a; };
for (const forma of ["", "?tour=1", "index.html", "index.html?code=x"]) test("borrada la portada, abrirla como «/Aely/" + forma + "» la repone entera", async () => {
  const s = servidor(), a = await sinPortada(s);
  await a.abre("/" + forma, "navigate");
  s.cae = () => true;
  assert.deepEqual(await versiones(a), todo("A"));
});
for (const falta of ["copias.js", "i18n/es.json"]) test("borrada la portada, la red cae antes de " + falta + ": no se guarda coja", async () => {
  const s = servidor(), a = await sinPortada(s);
  s.cae = (r) => r === "/" + falta;
  assert.ok((await a.abre("/", "navigate")).endsWith("<!--A-->"), "con red, llega de la red");
  s.cae = () => true;
  assert.ok(!(await a.abre("/", "navigate")));
});
test("borrada la portada con B publicada: B se ve por la red, y de B no se guarda nada en la caché de A", async () => {
  const s = servidor(), a = await sinPortada(s);
  s.v = "B";
  assert.ok((await a.abre("/", "navigate")).endsWith("<!--B-->"));
  assert.ok(![...a.cajas.get("micartera-A-1").values()].some((x) => /mc:B-1|<!--B-->/.test(x.texto)));
});
test("borrada una sola portada, sale la otra; borrado un trozo, solo se guarda si es de A", async () => {
  const s = servidor(), a = await instalada(s), c = a.cajas.get("micartera-A-1");
  c.delete(abs("./")); c.delete(abs("./copias.js"));
  s.v = "B";
  assert.ok((await a.abre("/", "navigate")).endsWith("<!--A-->"));
  await a.abre("/copias.js");
  assert.ok(!c.has(abs("./copias.js")), "el de B no se guarda");
  s.v = "A";
  await a.abre("/copias.js");
  assert.equal(c.get(abs("./copias.js")).texto, pieza("A", "/copias.js"));
  c.delete(abs("./copias.js")); s.cae = () => true;
  assert.equal(await a.abre("/copias.js"), "", "sin red, un error y no la portada en su lugar");
});

/* back.html es la vuelta del banco, y las otras dos se abren desde la app: navegar a ellas no es abrir la portada.
   Se trataban igual, y sus textos y su librería de la versión publicada pisaban los de la que manda (23/12/2026). */
for (const pagina of ["back.html?confirm=x", "privacy.html", "delete-account.html"])
  test("sale la versión B y se abre " + pagina + ": llega de la red y el paquete sigue siendo de A", async () => {
    const s = servidor(), a = await instalada(s);
    s.v = "B";
    const ruta = "/" + pagina.split("?")[0];
    assert.equal(await a.abre("/" + pagina, "navigate"), pieza("B", ruta));
    s.cae = () => true;
    assert.equal(await a.abre("/" + pagina, "navigate"), pieza("B", ruta), "ya vista, abre sin red");
    assert.deepEqual(await versiones(a), todo("A"));
  });

test("la vuelta del banco sin red y sin haberla visto cae en la portada guardada", async () => {
  const s = servidor(), a = await instalada(s);
  s.cae = () => true;
  assert.ok((await a.abre("/back.html?ok=1", "navigate")).endsWith("<!--A-->"));
});

// La librería de la nube la pide el index con su propia etiqueta: sin ella Compartido no abre sin red (la 4.26.327).
const LIBRERIAS = [...INDEX.matchAll(/<script[^>]*\ssrc="(vendor\/[^"]+)"/g)].map((m) => m[1]);
test("el index pide la librería de la nube y está en el SHELL", () => {
  assert.ok(LIBRERIAS.includes("vendor/supabase.min.js"), LIBRERIAS.join());
  for (const f of LIBRERIAS) assert.ok(SW.includes(`"./${f}"`), f + " no se guarda sin red");
});
test("la primera instalación no vale sin la portada: saldría de la red, más nueva que los trozos guardados", async () => {
  const s = servidor(); s.cae = (r) => r === "/" || r === "/index.html";
  await assert.rejects(banco(s.red).instala());
});

test("un icono no frena, y en la primera instalación tampoco un trozo, que no se guarda si es de otra versión", async () => {
  const icono = banco((r) => { if (r === "/icon-32.png") throw new TypeError("sin red"); return sirve(r); });
  await conAnterior(icono, "micartera-vieja"); await icono.instala();
  const s = servidor(); s.da = (r) => (r === "/copias.js" ? MAL["un 404"]() : r === "/paneles.js" ? new Response(pieza("B", r)) : null);
  const p = await instalada(s), c = p.cajas.get("micartera-A-1");
  assert.ok(c.has(abs("./index.html")) && !c.has(abs("./copias.js")) && !c.has(abs("./paneles.js")));
});

/* Al salir de la 4.26.330 manda SU worker, que no mira los trozos: lo mira la página, antes de montar nada
   (24/12/2026). Aquí, cada caso en que NO debe tocar nada: quedarse sin abrir sería peor que el fallo. */
const SW330 = lee("tests/fixtures/sw-4.26.330.txt"), V330 = "4.26.330-2026-12-24-ffed72100", V343 = "4.26.343-2026-12-25-abc123def";
const BOOT = lee("src/modules/12-boot.js").replace(/\r\n/g, "\n");
const ENTERA = BOOT.slice(BOOT.indexOf("function mcVersionEntera("), BOOT.indexOf("\n}\n", BOOT.indexOf("function mcVersionEntera(")) + 3);
const DE = "micartera-4.26.330-2026-12-24-ffed72100", pagina = (v) => `<script>CONFIG={APP_VERSION:"${v}"}</script>`;
async function arranca({ caja, guardado = { "./": "4.26.343", "./index.html": "4.26.330" }, nombre = DE, ruta = "", mi = "4.26.343", nativa = false, manda = true, cuelga = false, vuelta = false, medias = false, antes = "" } = {}) {
  const b = banco(() => { throw new TypeError("sin red"); }, { cajas: caja, version: nombre.slice(10), fuente: SW330 });
  if (!caja) for (const [u, v] of Object.entries(guardado)) await b.caja(nombre).put(u, new Response(pagina(v)));
  const r = { veces: 0, recargas: 0 }, plazos = [], href = O + BASE + ruta, u = new URL(href), ss = new Map(vuelta ? [["_mcVuelta", String(Date.now())]] : medias ? [["mc_enlace_medias", "1"]] : []);
  const caches = { keys: async () => (cuelga ? new Promise(() => {}) : [...b.cajas.keys()]),
    open: async (n) => ({ put: b.caja(n).put, match: b.caja(n).match }),
    match: async (k) => { for (const m of b.cajas.values()) for (const [q, v] of m) if (q.split("?")[0] === abs(k).split("?")[0]) return new Response(v.texto); } };
  const c = vm.createContext({ _mcNative: nativa, CONFIG: { APP_VERSION: mi }, caches, navigator: { serviceWorker: { controller: manda ? {} : null } },
    location: { href, search: u.search, hash: u.hash, reload: () => { r.recargas++; } }, sessionStorage: { getItem: (k) => ss.get(k) ?? null, setItem: (k, v) => ss.set(k, v) },
    setTimeout: (f) => plazos.push(f), clearTimeout: (i) => { plazos[i - 1] = null; }, sigue: () => { r.veces++; } });
  c.window = c; c.URL = URL; c.URLSearchParams = URLSearchParams;
  c.history = { state: null, replaceState: (_e, _t, a) => { const n = new URL(a, c.location.href); Object.assign(c.location, { href: n.href, search: n.search, hash: n.hash }); } };
  vm.runInContext(antes + ENTERA + "mcVersionEntera(sigue);", c);
  await new Promise((s) => setTimeout(s, 40));
  if (cuelga) { assert.deepEqual(r, { veces: 0, recargas: 0 }); plazos.forEach((f) => f && f()); }
  r.hash = c.location.hash; r.queda = plazos.filter(Boolean).length; if (r.recargas) r.abre = await b.abre("/" + ruta, "navigate");
  return r;
}
for (const [ruta, guardado] of [["", { "./": "4.26.343", "./index.html": "4.26.330" }], ["index.html", { "./": "4.26.330", "./index.html": "4.26.343" }]])
  test("página nueva con la caché de la 4.26.330 (./" + ruta + "): repone la anterior y recarga una vez, sin montar", async () => {
    const r = await arranca({ ruta, guardado });
    assert.deepEqual([r.veces, r.recargas, r.queda, r.abre], [0, 1, 0, pagina("4.26.330")]);
  });
for (const [caso, x] of Object.entries({
  "la caché es de su versión": { nombre: "micartera-4.26.343-2026-12-24-91e11dd5a" },
  "la caché es de su beta": { nombre: "micartera-4.26.343.1234-2026-12-24-91e11dd5a", mi: "4.26.343.1234" },
  "no queda copia entera de la anterior": { guardado: { "./": "4.26.343", "./index.html": "4.26.343" } },
  "no hay nada guardado": { guardado: {} },
  "la app nativa": { nativa: true },
  "primera visita, sin worker": { manda: false },
  "vuelve del banco": { ruta: "?code=x" },
  "enlace de la nube": { ruta: "#access_token=x" },
  "acaba de volver": { vuelta: true },
  "la caché no contesta": { cuelga: true },
})) test("arranca como siempre: " + caso, async () => {
  const r = await arranca(x);
  assert.deepEqual([r.veces, r.recargas], [1, 0]);
});

/* LA PORTADA DE ANTES, A SALVO (24/12/2026). El worker de la 4.26.330 de verdad, que pisa una portada por cada forma de
   entrar. `sw` dice si el sw.js nuevo llega a empezar a instalarse en esa entrada; el paquete no llega en ninguna. */
async function salto(entradas, { reabre = true } = {}) {
  let red = (r) => new Response(PORTADAS.includes(r) ? pagina("4.26.330") : "330 " + r), listo = false;
  const viejo = banco((r) => { if (listo) throw new TypeError("sin red"); return red(r); }, { version: V330, fuente: SW330 });
  await viejo.instala(); await viejo.activa();
  red = (r) => { if (PORTADAS.includes(r)) return new Response(pagina("4.26.343")); throw new TypeError("sin red"); };
  for (const [ruta, sw] of entradas) {
    await viejo.abre("/" + ruta, "navigate");
    if (sw) await assert.rejects(banco((r) => { throw new TypeError("sin red"); }, { cajas: viejo.cajas, version: V343 }).instala());
  }
  listo = true;
  const r = reabre ? await arranca({ caja: viejo.cajas, ruta: entradas.at(-1)[0], guardado: null }) : null;
  return { viejo, r };
}
for (const [caso, entradas, vuelve] of [
  ["las dos pisadas y el sw.js nuevo llegó en la primera", [["", 1], ["index.html", 0]], 1],
  ["las dos pisadas y llegó en la segunda", [["index.html", 0], ["", 1]], 0],
  ["las dos pisadas y no llegó en ninguna", [["", 0], ["index.html", 0]], 0],
  ["siempre por la misma puerta, sin que llegue nunca", [["index.html", 0], ["index.html", 0], ["index.html", 0]], 1],
]) test("salto desde la 4.26.330, " + caso + (vuelve ? ": vuelve la anterior" : ": aquí no queda anterior a la que volver"), async () => {
  const { r } = await salto(entradas);
  assert.deepEqual([r.veces, r.recargas], vuelve ? [0, 1] : [1, 0]);
  if (vuelve) assert.equal(r.abre, pagina("4.26.330"));
});
test("la vuelta a la anterior deja también copia: pisadas después las dos, sigue habiendo a dónde volver", async () => {
  const { viejo } = await salto([["", 0]]);
  for (const u of ["./", "./index.html"]) await viejo.caja("micartera-" + V330).put(u, new Response(pagina("4.26.343")));
  const r = await arranca({ caja: viejo.cajas, guardado: null });
  assert.equal(r.abre, pagina("4.26.330"));
});
test("el respaldo no lo sirve el worker viejo, no cuenta como versión guardada, no lo pisa una copia mala y se va al activarse la nueva", async () => {
  const { viejo } = await salto([["", 1], ["index.html", 1], ["", 1]], { reabre: false });
  assert.equal(viejo.cajas.get("mc-antes").get(abs("./__antes")).texto, pagina("4.26.330"));
  assert.equal(await viejo.abre("/conversor.js"), "330 /conversor.js");
  assert.equal(await viejo.abre("/", "navigate"), pagina("4.26.343"), "no lo saca por su cuenta");
  const nuevo = banco((r) => new Response(PORTADAS.includes(r) ? pagina("4.26.343") : "343 " + r), { cajas: viejo.cajas, version: V343 });
  await nuevo.instala(); await nuevo.activa();
  assert.deepEqual([...viejo.cajas.keys()], ["micartera-" + V343]);
});
test("un respaldo de una versión que ya no manda no se repone", async () => {
  const cajas = new Map(), b = banco(() => { throw new TypeError("sin red"); }, { cajas });
  for (const u of ["./", "./index.html"]) await b.caja("micartera-4.26.343-2026-12-25-abc123def").put(u, new Response(pagina("4.26.356")));
  await b.caja("mc-antes").put("./__antes", new Response(pagina("4.26.330")));
  const r = await arranca({ caja: cajas, mi: "4.26.356", guardado: null });
  assert.deepEqual([r.veces, r.recargas], [1, 0]);
});

/* Las dos piezas juntas: la nube borra el enlace de la dirección antes de que la página mire si lo hay. Con la función
   de arriba suelta, «enlace de la nube» salía verde y el enlace se perdía (24/12/2026). */
const NUBE = lee("src/modules/00-core.js").replace(/\r\n/g, "\n"), i0 = NUBE.indexOf("  function mcVueltaCorreo(auth){");
const VUELTA = NUBE.slice(i0, NUBE.indexOf("\n  }\n", i0) + 5);
const CREA = "mcVueltaCorreo({onAuthStateChange:function(){},initialize:function(){return new Promise(function(){});}});";
for (const [ruta, veces] of [["#access_token=x&type=recovery", 1], ["#access_token=x&type=magiclink", 1], ["#error=access_denied&error_code=otp_expired", 1], ["", 0]])
  test("tras leer la nube la dirección, " + (ruta || "sin enlace") + (veces ? ": arranca sin recargar" : ": repone la anterior"), async () => {
    const r = await arranca({ ruta, antes: VUELTA + CREA });
    assert.deepEqual([r.veces, r.recargas], [veces, 1 - veces]);
    assert.equal(r.hash, "");
  });
// Reponer aquí la anterior callaría el aviso: ella no sabe darlo.
test("recargada con un enlace a medias: arranca sin reponer la anterior", async () => {
  const r = await arranca({ medias: true, antes: VUELTA + CREA });
  assert.deepEqual([r.veces, r.recargas], [1, 0]);
});

/* El index nuevo no se da por bueno hasta tener sus trozos (Chatin, 23/12/2026).
   Se ejecuta el `public/sw.js` real con una caché y una red simuladas: abrir con red, perderla a mitad
   de la actualización y reabrir sin ella. O queda la versión anterior entera, o la nueva entera.
   En /Aely/, como se publica: en la raíz, un fallo al comparar rutas con el SHELL no se veía. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const lee = (p) => fs.readFileSync(new URL("../" + p, import.meta.url), "utf8");
const SW = lee("public/sw.js"), INDEX = lee("public/index.html");
const O = "https://app.test", BASE = "/Aely/", abs = (r) => new URL(typeof r === "string" ? r : r.url, O + BASE).href;
const TROZOS = [...new Set([...INDEX.matchAll(/["']([\w-]+\.js)["']/g)].map((m) => m[1]))].filter((f) => f !== "sw.js");

// `cajas` se comparte entre workers para tener dos versiones en el mismo móvil. `red` recibe la ruta sin la subcarpeta.
function banco(red, { cajas = new Map(), version } = {}) {
  const oyentes = {}, modos = {};
  const caja = (n) => {
    if (!cajas.has(n)) cajas.set(n, new Map());
    const m = cajas.get(n);
    const put = async (k, r) => { m.set(abs(k), { texto: await r.text(), status: r.status }); };
    return { put, add: async (u) => { const r = await pide(u); if (!r.ok) throw new TypeError("add " + u); await put(u, r); } };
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
  const codigo = version ? SW.replace(/const VERSION = "[^"]+"/, `const VERSION = "${version}"`) : SW;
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

test("el index pide trozos y todos están en el SHELL", () => {
  assert.ok(TROZOS.includes("tour.js") && TROZOS.includes("paneles.js"), TROZOS.join());
  for (const f of TROZOS) assert.ok(SW.includes(`"./${f}"`), f + " no se guarda sin red");
});

/* Dos versiones de verdad: cada fichero dice de cuál es. La de antes cambiaba portada y trozos al recargar
   y los textos por su lado: la portada nueva abría sin red con los textos viejos, y salían claves crudas. */
const IDIOMAS = ["es", "en", "ca"].map((l) => "i18n/" + l + ".json");
const PIEZAS = ["", "index.html", ...TROZOS, ...IDIOMAS, "vendor/supabase.min.js"];
const servidor = () => {
  const s = { v: "A", cae: () => false };
  s.red = (r) => {
    if (s.cae(r)) throw new TypeError("sin red");
    return new Response(/^\/(index\.html)?$/.test(r) ? INDEX + "<!--" + s.v + "-->" : s.v + " " + r);
  };
  return s;
};
const versiones = async (b) => {
  const o = {};
  for (const f of PIEZAS) { const x = await b.abre("/" + f, f ? "no-cors" : "navigate"); o[f || "./"] = x.endsWith("<!--A-->") || x.startsWith("A ") ? "A" : x.endsWith("<!--B-->") || x.startsWith("B ") ? "B" : "?"; }
  return o;
};
const todo = (v) => Object.fromEntries(PIEZAS.map((f) => [f || "./", v]));
const instalada = async (s) => { const a = banco(s.red, { version: "a" }); await a.instala(); await a.activa(); return a; };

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
  await assert.rejects(banco(s.red, { cajas: a.cajas, version: "b" }).instala());
  s.cae = () => true;
  assert.deepEqual(await versiones(a), todo("A"));
  s.cae = () => false;
  const b = banco(s.red, { cajas: a.cajas, version: "b" });
  await b.instala();
  s.cae = () => true;
  assert.deepEqual(await versiones(a), todo("A"), "con B esperando, A no coge nada de B");
  await b.activa();
  assert.deepEqual(await versiones(b), todo("B"));
  assert.deepEqual([...a.cajas.keys()], ["micartera-b"]);
});

test("un corte suelto al instalar se reintenta en el momento, y el paquete se pide sin la caché del navegador", async () => {
  const s = servidor(), a = await instalada(s);
  let cortes = 1;
  s.v = "B"; s.cae = (r) => r === "/i18n/es.json" && cortes-- > 0;
  const b = banco(s.red, { cajas: a.cajas, version: "b" });
  await b.instala();
  for (const f of PIEZAS) assert.equal(b.modos["/" + f], "no-cache", f);
});

test("si a la versión que manda le borran la portada, se baja el paquete entero y no se mezcla con lo que quedaba", async () => {
  const s = servidor(), a = await instalada(s);
  for (const u of ["./", "./index.html"]) a.cajas.get("micartera-a").delete(abs(u));
  s.v = "B";
  await a.abre("/", "navigate");
  s.cae = () => true;
  const v = await versiones(a);
  for (const f of PIEZAS) if (f !== "index.html") assert.equal(v[f || "./"], "B", f || "./");
});

/* El único camino en el que un worker vuelve a guardar una portada es este: se la han borrado. Hasta el 23/12/2026
   esta prueba la sembraba en la caché propia, salía de ahí y seguía verde sin `conSusTrozos`. */
for (const falta of TROZOS) test("borrada la portada, la red cae antes de " + falta + ": la nueva no se guarda coja", async () => {
  const s = servidor(), a = await instalada(s);
  for (const u of ["./", "./index.html"]) a.cajas.get("micartera-a").delete(abs(u));
  s.v = "B"; s.cae = (r) => r === "/" + falta;
  assert.ok((await a.abre("/", "navigate")).endsWith("<!--B-->"), "con red, la portada llega de la red");
  s.cae = () => true;
  // Con `ok` y no `equal`: el index entero en el mensaje de error tarda un segundo largo en compararse.
  assert.ok((await a.abre("/", "navigate")) === "nada", "sin red no puede abrir la portada de B sin su " + falta);
  s.cae = () => false;
  await a.abre("/", "navigate");
  s.cae = () => true;
  assert.ok((await a.abre("/", "navigate")).endsWith("<!--B-->"), "con la red de vuelta, la portada queda guardada");
  assert.equal(await a.abre("/" + falta), "B /" + falta);
});

/* back.html es la vuelta del banco, y las otras dos se abren desde la app: navegar a ellas no es abrir la portada.
   Se trataban igual, y sus textos y su librería de la versión publicada pisaban los de la que manda (23/12/2026). */
for (const pagina of ["back.html?confirm=x", "privacy.html", "delete-account.html"])
  test("sale la versión B y se abre " + pagina + ": llega de la red y el paquete sigue siendo de A", async () => {
    const s = servidor(), a = await instalada(s);
    s.v = "B";
    const ruta = "/" + pagina.split("?")[0];
    assert.equal(await a.abre("/" + pagina, "navigate"), "B " + ruta);
    s.cae = () => true;
    assert.equal(await a.abre("/" + pagina, "navigate"), "B " + ruta, "ya vista, abre sin red");
    assert.deepEqual(await versiones(a), todo("A"));
  });

test("la vuelta del banco sin red y sin haberla visto cae en la portada guardada", async () => {
  const s = servidor(), a = await instalada(s);
  s.cae = () => true;
  assert.ok((await a.abre("/back.html?ok=1", "navigate")).endsWith("<!--A-->"));
});

for (const forma of ["", "?tour=1", "index.html", "index.html?code=x"])
  test("borrada la portada, abrirla como «/Aely/" + forma + "» la repone con sus trozos", async () => {
    const s = servidor(), a = await instalada(s);
    for (const u of ["./", "./index.html"]) a.cajas.get("micartera-a").delete(abs(u));
    s.v = "B";
    await a.abre("/" + forma, "navigate");
    s.cae = () => true;
    assert.equal(a.cajas.get("micartera-a").get(abs("./tour.js")).texto, "B /tour.js");
  });

// La librería de la nube la pide el index con su propia etiqueta: sin ella Compartido no abre sin red (la 4.26.327).
const LIBRERIAS = [...INDEX.matchAll(/<script[^>]*\ssrc="(vendor\/[^"]+)"/g)].map((m) => m[1]);
test("el index pide la librería de la nube y está en el SHELL", () => {
  assert.ok(LIBRERIAS.includes("vendor/supabase.min.js"), LIBRERIAS.join());
  for (const f of LIBRERIAS) assert.ok(SW.includes(`"./${f}"`), f + " no se guarda sin red");
});
for (const falta of LIBRERIAS) test("instalar sin " + falta + " no jubila la versión anterior, se reintenta y un 404 no frena", async () => {
  let cae = true;
  const b = banco((r) => { if (cae && r === "/" + falta) throw new TypeError("sin red"); return sirve(r); });
  await conAnterior(b, "micartera-vieja");
  await assert.rejects(b.instala());
  cae = false;
  await b.instala();
  assert.ok(b.cajas.get(PROPIA).has(abs("./" + falta)));
  const perdida = banco((r) => (r === "/" + falta ? new Response("", { status: 404 }) : sirve(r)));
  await conAnterior(perdida, "micartera-vieja"); await perdida.instala();
});

test("instalar sin un trozo no jubila la versión anterior, y se reintenta", async () => {
  let cae = true;
  const b = banco((r) => { if (cae && r === "/tour.js") throw new TypeError("sin red"); return sirve(r); });
  await conAnterior(b, "micartera-vieja");
  await assert.rejects(b.instala());
  cae = false;
  await b.instala();
});

test("la primera instalación no vale sin la portada: saldría de la red, más nueva que los trozos guardados", async () => {
  const s = servidor(); s.cae = (r) => r === "/" || r === "/index.html";
  await assert.rejects(banco(s.red).instala());
});

test("lo que no es imprescindible, un 404 o un trozo en la primera instalación no frenan", async () => {
  const icono = banco((r) => { if (r === "/icon-32.png") throw new TypeError("sin red"); return sirve(r); });
  await conAnterior(icono, "micartera-vieja"); await icono.instala();
  const perdido = banco((r) => (r === "/tour.js" ? new Response("", { status: 404 }) : sirve(r)));
  await conAnterior(perdido, "micartera-vieja"); await perdido.instala();
  const primera = banco((r) => { if (r === "/tour.js") throw new TypeError("sin red"); return sirve(r); });
  await primera.instala();
});

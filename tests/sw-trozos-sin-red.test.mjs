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

test("el index pide trozos y todos están en el SHELL", () => {
  assert.ok(TROZOS.length > 5, TROZOS.join());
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
  const s = servidor(); s.da = (r) => (r === "/copias.js" ? MAL["un 404"]() : r === "/conversor.js" ? new Response(pieza("B", r)) : null);
  const p = await instalada(s), c = p.cajas.get("micartera-A-1");
  assert.ok(c.has(abs("./index.html")) && !c.has(abs("./copias.js")) && !c.has(abs("./conversor.js")));
});

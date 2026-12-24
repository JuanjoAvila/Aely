/* El index nuevo no se da por bueno hasta tener sus trozos (Chatin, 23/12/2026).
   Se ejecuta el `public/sw.js` real con una caché y una red simuladas: abrir con red, perderla a mitad
   de la actualización y reabrir sin ella. O queda la versión anterior entera, o la nueva entera. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const lee = (p) => fs.readFileSync(new URL("../" + p, import.meta.url), "utf8");
const SW = lee("public/sw.js"), INDEX = lee("public/index.html");
const O = "https://app.test", abs = (r) => new URL(typeof r === "string" ? r : r.url, O + "/").href;
const TROZOS = [...new Set([...INDEX.matchAll(/["']([\w-]+\.js)["']/g)].map((m) => m[1]))].filter((f) => f !== "sw.js");

function banco(red) {
  const cajas = new Map(), oyentes = {};
  const caja = (n) => {
    if (!cajas.has(n)) cajas.set(n, new Map());
    const m = cajas.get(n);
    const put = async (k, r) => { m.set(abs(k), { texto: await r.text(), status: r.status }); };
    return { put, add: async (u) => { const r = await pide(u); if (!r.ok) throw new TypeError("add " + u); await put(u, r); } };
  };
  const pide = async (r) => red(new URL(abs(r)).pathname);
  const caches = {
    open: async (n) => caja(n), keys: async () => [...cajas.keys()], delete: async (n) => cajas.delete(n),
    match: async (r, op) => {
      const limpia = (u) => (op && op.ignoreSearch ? u.split("?")[0] : u);
      for (const m of cajas.values()) for (const [k, v] of m) if (limpia(k) === limpia(abs(r))) return new Response(v.texto, { status: v.status });
      return undefined;
    },
  };
  const self = { addEventListener: (n, f) => { oyentes[n] = f; }, skipWaiting() {}, clients: { claim() {} } };
  vm.runInContext(SW, vm.createContext({ self, caches, fetch: pide, URL, Response, location: { origin: O }, console }));
  return {
    cajas, caja,
    async abre(ruta, mode = "no-cors") {
      let p; oyentes.fetch({ request: { url: O + ruta, method: "GET", mode }, respondWith: (x) => { p = x; } });
      const r = await p; await new Promise((s) => setTimeout(s, 60)); return r.text();
    },
    async instala() { let p; oyentes.install({ waitUntil: (x) => { p = x; } }); await p; },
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

for (const falta of TROZOS) test("la red cae antes de " + falta + ": al reabrir sin red sigue la versión anterior entera", async () => {
  let hay = true;
  const b = banco((r) => { if (!hay || r === "/" + falta) throw new TypeError("sin red"); return sirve(r); });
  await conAnterior(b, PROPIA);
  assert.equal(await b.abre("/", "navigate"), "index anterior entero");
  hay = false;
  assert.equal(await b.abre("/", "navigate"), "index anterior entero");
});

test("con red de principio a fin, al reabrir sin ella está el index nuevo con todos sus trozos", async () => {
  let hay = true;
  const b = banco((r) => { if (!hay) throw new TypeError("sin red"); return sirve(r); });
  await conAnterior(b, PROPIA);
  await b.abre("/", "navigate");
  hay = false;
  assert.ok((await b.abre("/", "navigate")) === INDEX, "sigue el index anterior");
  for (const f of TROZOS) assert.equal(await b.abre("/" + f), "trozo /" + f);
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

test("lo que no es imprescindible, un 404 o la primera instalación no frenan", async () => {
  const icono = banco((r) => { if (r === "/icon-32.png") throw new TypeError("sin red"); return sirve(r); });
  await conAnterior(icono, "micartera-vieja"); await icono.instala();
  const perdido = banco((r) => (r === "/tour.js" ? new Response("", { status: 404 }) : sirve(r)));
  await conAnterior(perdido, "micartera-vieja"); await perdido.instala();
  const primera = banco((r) => { if (r === "/tour.js") throw new TypeError("sin red"); return sirve(r); });
  await primera.instala();
});

/* Al salir de la 4.26.330 manda SU worker, que no mira los trozos: lo mira la página, antes de montar nada
   (24/12/2026). Aquí, cada caso en que NO debe tocar nada: quedarse sin abrir sería peor que el fallo. */
const BOOT = lee("src/modules/12-boot.js").replace(/\r\n/g, "\n");
const ENTERA = BOOT.slice(BOOT.indexOf("function mcVersionEntera("), BOOT.indexOf("\n}\n", BOOT.indexOf("function mcVersionEntera(")) + 3);
const DE = "micartera-4.26.330-2026-12-24-ffed72100", pagina = (v) => `<script>CONFIG={APP_VERSION:"${v}"}</script>`;
async function arranca({ guardado = { "./": "4.26.343", "./index.html": "4.26.330" }, nombre = DE, ruta = "", mi = "4.26.343", nativa = false, manda = true, cuelga = false, vuelta = false, medias = false, antes = "" } = {}) {
  const b = banco(() => { throw new TypeError("sin red"); });
  for (const [u, v] of Object.entries(guardado)) await b.caja(nombre).put(u, new Response(pagina(v)));
  const r = { veces: 0, recargas: 0 }, plazos = [], href = O + "/" + ruta, u = new URL(href), ss = new Map(vuelta ? [["_mcVuelta", String(Date.now())]] : medias ? [["mc_enlace_medias", "1"]] : []);
  const caches = { keys: async () => (cuelga ? new Promise(() => {}) : [...b.cajas.keys()]),
    open: async (n) => ({ put: b.caja(n).put, match: async (k) => { const v = b.cajas.get(n).get(abs(k)); return v && new Response(v.texto); } }),
    match: async (k) => { for (const m of b.cajas.values()) for (const [q, v] of m) if (q.split("?")[0] === abs(k).split("?")[0]) return new Response(v.texto); } };
  const c = vm.createContext({ _mcNative: nativa, CONFIG: { APP_VERSION: mi }, caches, navigator: { serviceWorker: { controller: manda ? {} : null } },
    location: { href, search: u.search, hash: u.hash, reload: () => { r.recargas++; } }, sessionStorage: { getItem: (k) => ss.get(k) ?? null, setItem: (k, v) => ss.set(k, v), removeItem: (k) => ss.delete(k) },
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

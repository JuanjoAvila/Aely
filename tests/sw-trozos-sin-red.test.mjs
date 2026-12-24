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

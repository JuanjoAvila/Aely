/* Al volver de la 4.26.343 manda SU worker, el que ya está en los aparatos: aquí se prueba con él que la página de
   la vuelta atrás no arranca con los trozos de la otra (24/12/2026). */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const lee = (p) => fs.readFileSync(new URL("../" + p, import.meta.url), "utf8");
const SW = lee("tests/fixtures/sw-4.26.343.txt");
const O = "https://app.test", abs = (r) => new URL(typeof r === "string" ? r : r.url, O + "/").href;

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
/* Y cada caso en que NO debe tocar nada: quedarse sin abrir sería peor que el fallo. */
const BOOT = lee("src/modules/12-boot.js").replace(/\r\n/g, "\n");
const ENTERA = BOOT.slice(BOOT.indexOf("function mcVersionEntera("), BOOT.indexOf("\n}\n", BOOT.indexOf("function mcVersionEntera(")) + 3);
const DE = "micartera-4.26.343-2026-12-24-91e11dd5a", pagina = (v) => `<script>CONFIG={APP_VERSION:"${v}"}</script>`;
async function arranca({ guardado = { "./": "4.26.399", "./index.html": "4.26.343" }, nombre = DE, ruta = "", mi = "4.26.399", nativa = false, manda = true, cuelga = false, vuelta = false } = {}) {
  const b = banco(() => { throw new TypeError("sin red"); });
  for (const [u, v] of Object.entries(guardado)) await b.caja(nombre).put(u, new Response(pagina(v)));
  const r = { veces: 0, recargas: 0 }, plazos = [], href = O + "/" + ruta, u = new URL(href), ss = new Map(vuelta ? [["_mcVuelta", String(Date.now())]] : []);
  const caches = { keys: async () => (cuelga ? new Promise(() => {}) : [...b.cajas.keys()]),
    open: async (n) => ({ put: b.caja(n).put, match: async (k) => { const v = b.cajas.get(n).get(abs(k)); return v && new Response(v.texto); } }),
    match: async (k) => { for (const m of b.cajas.values()) for (const [q, v] of m) if (q.split("?")[0] === abs(k).split("?")[0]) return new Response(v.texto); } };
  const c = vm.createContext({ _mcNative: nativa, CONFIG: { APP_VERSION: mi }, caches, navigator: { serviceWorker: { controller: manda ? {} : null } },
    location: { href, search: u.search, hash: u.hash, reload: () => { r.recargas++; } }, sessionStorage: { getItem: (k) => ss.get(k) ?? null, setItem: (k, v) => ss.set(k, v) },
    setTimeout: (f) => plazos.push(f), clearTimeout: (i) => { plazos[i - 1] = null; }, sigue: () => { r.veces++; } });
  c.window = c;
  vm.runInContext(ENTERA + "mcVersionEntera(sigue);", c);
  await new Promise((s) => setTimeout(s, 40));
  if (cuelga) { assert.deepEqual(r, { veces: 0, recargas: 0 }); plazos.forEach((f) => f && f()); }
  r.queda = plazos.filter(Boolean).length; if (r.recargas) r.abre = await b.abre("/" + ruta, "navigate");
  return r;
}
for (const [ruta, guardado] of [["", { "./": "4.26.399", "./index.html": "4.26.343" }], ["index.html", { "./": "4.26.343", "./index.html": "4.26.399" }]])
  test("página nueva con la caché de la 4.26.343 (./" + ruta + "): repone la anterior y recarga una vez, sin montar", async () => {
    const r = await arranca({ ruta, guardado });
    assert.deepEqual([r.veces, r.recargas, r.queda, r.abre], [0, 1, 0, pagina("4.26.343")]);
  });
for (const [caso, x] of Object.entries({
  "la caché es de su versión": { nombre: "micartera-4.26.399-2026-12-24-91e11dd5a" },
  "la caché es de su beta": { nombre: "micartera-4.26.399.1234-2026-12-24-91e11dd5a", mi: "4.26.399.1234" },
  "no queda copia entera de la anterior": { guardado: { "./": "4.26.399", "./index.html": "4.26.399" } },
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

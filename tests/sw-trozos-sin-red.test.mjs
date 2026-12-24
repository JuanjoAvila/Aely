import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const lee = (p) => fs.readFileSync(new URL("../" + p, import.meta.url), "utf8");
const O = "https://app.test", abs = (r) => new URL(typeof r === "string" ? r : r.url, O + "/").href;

function banco(red, sw) {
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
  vm.runInContext(sw, vm.createContext({ self, caches, fetch: pide, URL, Response, location: { origin: O }, console }));
  return {
    cajas, caja,
    async abre(ruta, mode = "no-cors") {
      let p; oyentes.fetch({ request: { url: O + ruta, method: "GET", mode }, respondWith: (x) => { p = x; } });
      const r = await p; await new Promise((s) => setTimeout(s, 60)); return r.text();
    },
    async instala() { let p; oyentes.install({ waitUntil: (x) => { p = x; } }); await p; },
  };
}
/* El worker de la propia vuelta atrás (24/12/2026): el de la 4.26.330 se tragaba cada fallo al instalarse, se activaba
   a medias y borraba la versión anterior, así que tras un corte la app no abría sin red. */
const PUBLICO = lee("public/sw.js"), INDEX = lee("public/index.html"), PROPIA = "micartera-" + PUBLICO.match(/const VERSION = "([^"]+)"/)[1];
const SHELL = [...PUBLICO.slice(PUBLICO.indexOf("const SHELL"), PUBLICO.indexOf("];")).matchAll(/"(\.\/[^"]*)"/g)].map((m) => m[1]);
const TROZOS = [...new Set([...INDEX.matchAll(/["']([\w-]+\.js)["']/g)].map((m) => m[1]))].filter((f) => f !== "sw.js");
const LIBRERIAS = [...INDEX.matchAll(/<script[^>]*\ssrc="(vendor\/[^"]+)"/g)].map((m) => m[1]);
const hay = (r) => fs.existsSync(new URL("../public" + (r === "/" ? "/index.html" : r), import.meta.url));
const da = (r) => (r === "/" || r === "/index.html" ? new Response(INDEX) : hay(r) ? new Response("trozo " + r) : new Response("", { status: 404 }));
const conAnterior = async (b, nombre) => { for (const u of ["./", "./index.html"]) await b.caja(nombre).put(u, new Response("index anterior entero")); return b; };
const cae = (quien, si = () => true) => (r) => { if (si() && quien(r)) throw new TypeError("sin red"); return da(r); };

test("lo que guarda el worker existe, y guarda todo lo que pide el index", () => {
  assert.ok(SHELL.length > 40 && TROZOS.length > 5 && LIBRERIAS.length > 0);
  assert.deepEqual(SHELL.filter((u) => !hay(u.slice(1))), []);
  assert.deepEqual(TROZOS.concat(LIBRERIAS).filter((f) => !SHELL.includes("./" + f) || !hay("/" + f)), []);
});
for (const falta of ["", "index.html", ...TROZOS, ...LIBRERIAS]) test("instalar sin ./" + falta + " no jubila la versión anterior, se reintenta y un 404 no frena", async () => {
  let corte = true;
  const b = await conAnterior(banco(cae((r) => r === "/" + falta, () => corte), PUBLICO), "micartera-vieja");
  await assert.rejects(b.instala());
  assert.equal(b.cajas.get("micartera-vieja").get(abs("./")).texto, "index anterior entero");
  corte = false; await b.instala();
  assert.ok(b.cajas.get(PROPIA).has(abs("./" + falta)));
  const p = await conAnterior(banco((r) => (r === "/" + falta ? new Response("", { status: 404 }) : da(r)), PUBLICO), "micartera-vieja");
  await p.instala();
});
test("sin versión anterior, o sin un icono, instala con lo que haya", async () => {
  await banco(cae((r) => r === "/" + TROZOS[0]), PUBLICO).instala();
  await (await conAnterior(banco(cae((r) => r === "/icon-32.png"), PUBLICO), "micartera-vieja")).instala();
});
for (const falta of TROZOS) test("la red cae antes de " + falta + ": al reabrir sin red sigue la versión anterior entera", async () => {
  let todo = false;
  const b = await conAnterior(banco(cae((r) => todo || r === "/" + falta), PUBLICO), PROPIA);
  await b.abre("/", "navigate"); todo = true;
  assert.equal(await b.abre("/", "navigate"), "index anterior entero");
});
test("un index que nombra un fichero que no existe se guarda igual, con los trozos que sí", async () => {
  let todo = false; const otro = INDEX + '<script>pide("no-existe.js")</script>';
  const b = await conAnterior(banco((r) => { if (todo) throw new TypeError("sin red"); return r === "/" ? new Response(otro) : da(r); }, PUBLICO), PROPIA);
  await b.abre("/", "navigate"); todo = true;
  assert.ok((await b.abre("/", "navigate")) === otro, "sigue el index anterior");
  for (const f of TROZOS) assert.equal(await b.abre("/" + f), "trozo /" + f);
});

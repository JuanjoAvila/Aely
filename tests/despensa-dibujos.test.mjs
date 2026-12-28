/* Los dibujos de las dos ardillas de la despensa pesan 1,4 MB: solo los baja quien las va a ver, y una vez (28/12/2026). Se ejecutan de
   verdad el `public/sw.js`, el trozo de `public/despensa.js` que los trae y `build-www`, con red y cachés de mentira. */
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, webcrypto } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("..", import.meta.url)), lee = (p) => fs.readFileSync(path.join(RAIZ, p), "utf8");
const JS = lee("public/despensa.js"), SW = lee("public/sw.js");
const NOMBRES = ["triste", "esconde"], fichero = (n) => fs.readFileSync(path.join(RAIZ, "public", `despensa-${n}.bin`));
const huella = (b) => createHash("sha256").update(b).digest("hex");
const PAGES = "https://juanjoavila.github.io/Aely/", BETA = "https://github.com/JuanjoAvila/Aely/releases/download/beta/", WEB = "https://app.test/";

// Cachés compartidas entre «arranques»: lo que queda en el móvil.
const almacen = (cajas = new Map()) => ({
  cajas,
  open: async (n) => { if (!cajas.has(n)) cajas.set(n, new Map()); return { put: async (k, r) => { cajas.get(n).set(k, Buffer.from(await r.arrayBuffer())); } }; },
  match: async (k, o) => { const b = cajas.get(o.cacheName) && cajas.get(o.cacheName).get(k); return b && new Response(b); },
  keys: async () => [...cajas.keys()], delete: async (n) => cajas.delete(n),
});
/* `red(url)` da los bytes, o null si no hay. `lado`: "web", "estable" o "beta" (la app instalada en ese canal). */
function movil(lado, red, caches = almacen()) {
  const pedido = [], a = JS.indexOf("  var SELLOS="), b = JS.indexOf("  // Trae la escena y deja");
  assert.ok(a > 0 && b > a, "public/despensa.js ya no trae los dibujos donde se esperaba");
  const da = (por, url) => { pedido.push(por + " " + url.replace(/\?v=[0-9a-f]{8}$/, "")); return red(url.split("?")[0]); };
  const trae = vm.runInNewContext("(function(){" + JS.slice(a, b) + "return trae; })()", {
    _mcNative: lado !== "web", _mcOtaBASE: PAGES, _mcBetaBASE: BETA, mcChannel: () => (lado === "beta" ? "beta" : "stable"),
    fetch: async (u) => { const x = da("web", new URL(u, WEB).href); if (!x) throw new TypeError("sin red"); return new Response(x); },
    mcNativeHttp: () => ({ request: async (o) => { const x = da("nativo", o.url); return x ? { status: 200, data: x.toString("base64") } : { status: 404, data: "" }; } }),
    b64ToBuf: (t) => { const x = Buffer.from(t, "base64"); return x.buffer.slice(x.byteOffset, x.byteOffset + x.length); },
    caches, crypto: webcrypto, Response, AbortController, setTimeout, clearTimeout, Uint8Array, Promise,
  });
  return { pedido, caches, trae: async (n) => { const r = Buffer.from(await trae(n)); await new Promise((s) => setTimeout(s, 30)); return r; } };
}
const deTodos = (url) => { const n = NOMBRES.find((x) => url.endsWith(`despensa-${x}.bin`)); return n ? fichero(n) : null; };

test("la app lleva la huella de los dibujos publicados", () => {
  for (const n of NOMBRES) assert.ok(JS.includes(huella(fichero(n))), `despensa-${n}.bin ha cambiado sin \`npm run build\``);
});

/* ---- 1. Una versión nueva no los baja ---- */
test("sw.js: instalar una versión no los pide, no los contesta y al activarse no borra los guardados", async () => {
  const pedido = [], oyentes = {}, cajas = new Map([["micartera-vieja", new Map()], ["aely-dibujo-triste-0123456789abcdef", new Map([["x", 1]])]]);
  const index = lee("public/index.html");
  const caches = { keys: async () => [...cajas.keys()], delete: async (n) => cajas.delete(n), match: async () => undefined,
    open: async (n) => { if (!cajas.has(n)) cajas.set(n, new Map()); return { put: async (k) => { cajas.get(n).set(String(k), 1); }, match: async () => undefined, add: async (u) => { pedido.push(u); } }; } };
  vm.runInNewContext(SW, { self: { addEventListener: (n, f) => { oyentes[n] = f; }, clients: { claim() {} } }, caches, URL, Response, console,
    location: { origin: "https://app.test", href: "https://app.test/Aely/sw.js" }, fetch: async (u) => { pedido.push(String(u)); return new Response(/^\.\/(index\.html)?$/.test(u) ? index : "x"); } });
  const corre = async (n) => { let p; oyentes[n]({ waitUntil: (x) => { p = x; } }); await p; };
  await corre("install");
  assert.ok(pedido.includes("./despensa.js"), "la instalación ha corrido"); assert.deepEqual(pedido.filter((u) => u.endsWith(".bin")), []);
  await corre("activate");
  assert.deepEqual([...cajas.keys()].filter((k) => !k.startsWith("micartera-")), ["aely-dibujo-triste-0123456789abcdef"]); assert.ok(!cajas.has("micartera-vieja"));
  let contesta = false; oyentes.fetch({ request: { url: "https://app.test/Aely/despensa-triste.bin?v=1", method: "GET", mode: "cors" }, respondWith: () => { contesta = true; } });
  assert.equal(contesta, false, "los guardaba en la caché de la versión, y sin red daba la portada en su lugar");
});

test("ni bundle.zip ni la app de Android los llevan; la release de beta los publica sueltos", (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dibujos-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  for (const d of ["public", "scripts"]) fs.mkdirSync(path.join(tmp, d));
  fs.writeFileSync(path.join(tmp, "VERSION"), "1.2.3\n");
  for (const [f, x] of [["index.html", 'APP_VERSION: "dev"'], ["sw.js", 'const VERSION = "x";'], ["despensa.js", ""], ["despensa-triste.bin", ""], ["despensa-esconde.bin", ""]]) fs.writeFileSync(path.join(tmp, "public", f), x);
  fs.copyFileSync(path.join(RAIZ, "scripts", "build-www.mjs"), path.join(tmp, "scripts", "build-www.mjs"));
  execFileSync(process.execPath, [path.join(tmp, "scripts", "build-www.mjs")]);
  assert.deepEqual(fs.readdirSync(path.join(tmp, "www")).sort(), ["despensa.js", "index.html", "sw.js"]);
  for (const wf of ["deploy", "beta"]) {
    const orden = lee(`.github/workflows/${wf}.yml`).match(/\(cd public && (zip -qr \.\.\/bundle\.zip \. .*)\)/);
    assert.ok(orden && orden[1].endsWith("-x '*despensa-*.bin'"), wf + ".yml mete los dibujos en bundle.zip");
    // Con el `zip` de verdad donde lo haya: en la CI, sí.
    if (process.platform === "win32" || spawnSync("zip", ["-v"]).error) continue;
    fs.rmSync(path.join(tmp, "bundle.zip"), { force: true });
    execFileSync("sh", ["-c", orden[1]], { cwd: path.join(tmp, "public") });
    assert.deepEqual(execFileSync("unzip", ["-Z1", path.join(tmp, "bundle.zip")], { encoding: "utf8" }).trim().split("\n").filter((f) => !f.endsWith("/")).sort(), ["despensa.js", "index.html", "sw.js"], wf);
  }
  const beta = lee(".github/workflows/beta.yml"), subidas = beta.match(/gh release upload beta .*/g);
  // version.json avisa a los móviles: sola y la última, que una subida cortada no anuncie un dibujo que no está.
  assert.deepEqual(subidas.map((s) => s.replace(/ \\\r?$/, "").slice(23)), ["bundle.zip apk.json public/despensa-*.bin", "version.json"]);
  assert.match(beta, /select\(.*test\("\^despensa-/, "los de la beta anterior no se quitan, y subir encima falla");
});

/* ---- 2. Se bajan una vez y se guardan por su contenido ---- */
for (const [lado, de] of [["web", "web " + WEB], ["estable", "web " + PAGES], ["beta", "nativo " + BETA]])
  test(`${lado}: cada dibujo se baja una vez, de su sitio, y en la versión siguiente sale de lo guardado, sin red`, async () => {
    const a = movil(lado, deTodos);
    for (const n of NOMBRES) assert.equal(huella(await a.trae(n)), huella(fichero(n)));
    assert.deepEqual(a.pedido, NOMBRES.map((n) => de + `despensa-${n}.bin`));
    assert.ok([...a.caches.cajas.keys()].every((k) => !k.startsWith("micartera-")), "con ese nombre lo borra el service worker");
    const b = movil(lado, () => null, a.caches);
    for (const n of NOMBRES) assert.equal(huella(await b.trae(n)), huella(fichero(n)));
    assert.deepEqual(b.pedido, []);
  });

test("beta sin el fichero en su release: lo coge de Pages", async () => {
  const m = movil("beta", (u) => (u.startsWith(BETA) ? null : deTodos(u)));
  assert.equal(huella(await m.trae("triste")), huella(fichero("triste")));
  assert.deepEqual(m.pedido, ["nativo " + BETA + "despensa-triste.bin", "web " + PAGES + "despensa-triste.bin"]);
});

test("al cambiar el dibujo se quita el de antes, y solo el suyo", async () => {
  const m = movil("web", deTodos, almacen(new Map([["aely-dibujo-triste-viejo", new Map()], ["aely-dibujo-esconde-otro", new Map()], ["micartera-1", new Map()]])));
  await m.trae("triste");
  assert.deepEqual([...m.caches.cajas.keys()].sort(), ["aely-dibujo-esconde-otro", "aely-dibujo-triste-" + huella(fichero("triste")).slice(0, 16), "micartera-1"]);
});

/* ---- 3. Lo que no vale ni se usa ni se guarda ---- */
test("una página en su lugar, uno cortado o sin red: falla sin guardar nada, y a la siguiente entra", async () => {
  for (const malo of [Buffer.from("<!doctype html><title>Aely</title>"), fichero("triste").subarray(0, 5000), null]) {
    const m = movil("web", () => malo);
    await assert.rejects(m.trae("triste")); assert.equal(m.caches.cajas.size, 0);
    assert.equal(huella(await movil("web", deTodos, m.caches).trae("triste")), huella(fichero("triste")));
  }
});

test("sin sitio donde guardar se enseña igual", async () => {
  const roto = { open: async () => { throw new Error("sin sitio"); }, match: async () => { throw new Error("sin cachés"); } };
  assert.equal(huella(await movil("web", deTodos, roto).trae("esconde")), huella(fichero("esconde")));
});

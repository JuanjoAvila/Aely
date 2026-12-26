/* El enlace de «recuperar contraseña» (23/12/2026): salía la bienvenida y nunca se pedía la contraseña nueva.
 * Con la librería de verdad (public/vendor) y una nube de mentira: se mide a quién llega el aviso según lo que
 * tarde la app en escuchar, qué pasa con los enlaces que no sirven y que el token no se queda en la dirección.
 * `node tests/nueva-contrasena.test.mjs <commit>` prueba las fuentes de ese commit: así se vio en rojo. */
import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const lee = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
const commit = process.argv[2];
const core = (commit ? execFileSync("git", ["show", commit + ":src/modules/00-core.js"], { encoding: "utf8", maxBuffer: 8e6 }) : lee("src/modules/00-core.js")).replace(/\r\n/g, "\n");
const sdk = lee("public/vendor/supabase.min.js");
const b = core.indexOf("const cloud = (function(){"), z = core.indexOf("    async pullState(){", b);
assert.ok(b > 0 && z > b, "fragmento de cloud");
const fuente = core.slice(b, z) + "  };\n})();\nthis.cloud=cloud;";

const WEB = "https://web.invalid/app/", espera = (ms) => new Promise((r) => setTimeout(r, ms));
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = (id) => b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: id, exp: Math.floor(Date.now() / 1000) + 3600, role: "authenticated" }) + ".x";
const vuelta = (id) => "#access_token=" + jwt(id) + "&expires_in=3600&refresh_token=r-" + id + "&token_type=bearer&type=recovery";
const CLAVE = "sb-nube-auth-token";

/** Abre la app en `ruta`. `red`: lo que tarda la nube en validar el enlace. `escucha`: lo que tarda la app en montarse. */
async function abre(ruta, { red = 0, escucha = 60, disco = new Map(), pestana = new Map() } = {}) {
  const loc = new URL(WEB + ruta), puestas = [], cambios = [];
  const localStorage = { getItem: (k) => (disco.has(k) ? disco.get(k) : null), setItem: (k, v) => { disco.set(k, String(v)); }, removeItem: (k) => { disco.delete(k); } };
  const g = { console, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, URL, URLSearchParams, Headers, Request, Response, TextEncoder, TextDecoder, AbortController, crypto: globalThis.crypto, atob, btoa, queueMicrotask, WebSocket: class {},
    sessionStorage: { getItem: (k) => pestana.get(k) ?? null, setItem: (k, v) => { pestana.set(k, String(v)); }, removeItem: (k) => { pestana.delete(k); } },
    location: loc, localStorage, navigator: { onLine: true }, addEventListener() {}, removeEventListener() {},
    document: { visibilityState: "hidden", baseURI: WEB, addEventListener() {} },
    history: { state: null, replaceState(s, t, u) { puestas.push(u); loc.href = new URL(u, loc.href).href; } },
    CONFIG: { SUPABASE_URL: "https://nube.supabase.co", SUPABASE_ANON_KEY: "publica" },
    mcSesionMarca() {}, bankRenuevaCierra() {},
    store: { get: (k) => (disco.has(k) ? JSON.parse(disco.get(k)) : null), set: (k, v) => { disco.set(k, JSON.stringify(v)); }, del: (k) => { disco.delete(k); } },
    // Cerrar sesión cierra también la renovación del banco, que vive en 08 y aquí no se carga.
    bankRenuevaCierra() {},
    mcDatosFetch: async (url, o) => {
      await espera(red);
      const h = new Headers(o.headers).get("authorization") || "", quien = JSON.parse(Buffer.from((h.split(".")[1] || "e30"), "base64url").toString()).sub;
      if (!/\/auth\/v1\/(user|logout)/.test(url)) return new Response("{}", { status: 200 });
      if (o.method === "PUT") cambios.push(quien);
      return quien === "dos" || quien === "uno" ? new Response(JSON.stringify({ id: quien, email: quien + "@example.invalid" }), { status: 200, headers: { "content-type": "application/json" } })
        : new Response("{}", { status: 401 });
    } };
  g.window = g; g.self = g; g.globalThis = g;
  vm.createContext(g); vm.runInContext(sdk, g); vm.runInContext(fuente, g);
  const alInstante = loc.href, aMedias = new Map(pestana);
  await espera(escucha);
  const oido = []; const off = g.cloud.onAuth((s, ev) => oido.push(ev + ":" + (s ? s.user.id : "-")));
  await espera(red + 60);
  return { oido, off, cloud: g.cloud, loc, disco, pestana, aMedias, alInstante, puestas, cambios };
}
const guardada = (id) => new Map([[CLAVE, JSON.stringify({ access_token: jwt(id), refresh_token: "r-" + id, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id } })]]);
const pide = (x) => x.oido.filter((e) => e.startsWith("PASSWORD_RECOVERY"));
const casos = [];
const caso = (n, f) => casos.push([n, f]);

// La causa: el mismo enlace y el mismo código; lo único que cambia es quién llega antes.
caso("la nube contesta después de que la app escuche", async () => assert.deepEqual(pide(await abre(vuelta("dos"), { red: 150, escucha: 20 })), ["PASSWORD_RECOVERY:dos"]));
caso("la nube contesta antes de que la app escuche", async () => assert.deepEqual(pide(await abre(vuelta("dos"))), ["PASSWORD_RECOVERY:dos"]));
caso("con la sesión de otra cuenta puesta manda la del enlace", async () => {
  const x = await abre(vuelta("dos"), { disco: guardada("uno") });
  assert.deepEqual(pide(x), ["PASSWORD_RECOVERY:dos"]); assert.ok(!x.oido.some((e) => e.endsWith(":uno")), "nada a nombre de la otra"); });
caso("recargar sin haberla puesto la vuelve a pedir; ponerla, no", async () => {
  const x = await abre(vuelta("dos")); x.off();
  const y = await abre("", { disco: x.disco }); assert.deepEqual(pide(y), ["PASSWORD_RECOVERY:dos"]);
  await y.cloud.updatePassword("una-nueva-larga"); assert.deepEqual(y.cambios, ["dos"]);
  assert.deepEqual(pide(await abre("", { disco: y.disco })), []); });
caso("al salir se olvida y no pasa a otra cuenta", async () => {
  const x = await abre(vuelta("dos")); await x.cloud.signOut();
  assert.deepEqual(pide(await abre("", { disco: new Map([...x.disco, ...guardada("dos")]) })), []);
  const y = await abre(vuelta("dos")); assert.deepEqual(pide(await abre("", { disco: new Map([...y.disco, ...guardada("uno")]) })), []); });
caso("el token sale de la dirección al instante, sin esperar a la red", async () => {
  const x = await abre("?canal=beta" + vuelta("dos"), { red: 150 });
  assert.equal(x.alInstante, WEB + "?canal=beta"); assert.equal(x.loc.href.replace(/#$/, ""), WEB + "?canal=beta");
  assert.ok(![...x.disco].some(([k, v]) => k !== CLAVE && /access_token|r-dos|eyJ/.test(v)), "ni se copia a otra clave"); });
const MAL = "error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired";
for (const [n, ruta] of [["caducado, en la almohadilla", "#" + MAL], ["caducado, en la consulta", "?" + MAL], ["con código", "?code=11111111-2222-4333-8444-555555555555"], ["con un token que la nube no reconoce", vuelta("nadie")]])
  for (const uno of [false, true]) caso("enlace " + n + (uno ? ", con otra sesión" : ""), async () => {
    const x = await abre(ruta, { disco: uno ? guardada("uno") : new Map() });
    assert.deepEqual(x.oido, uno ? ["INITIAL_SESSION:uno", "ENLACE_ROTO:uno"] : ["INITIAL_SESSION:-", "ENLACE_ROTO:-"]);
    assert.equal(x.loc.href.replace(/#$/, ""), WEB); });
caso("recargar antes de que la nube conteste: se dice una sola vez, y solo en esa pestaña", async () => {
  const x = await abre(vuelta("dos"), { red: 150, disco: guardada("uno") });
  assert.deepEqual([...x.aMedias.values()], ["1"], "la marca no lleva datos");
  const y = await abre("", { pestana: new Map(x.aMedias), disco: guardada("uno") });
  assert.deepEqual(y.oido, ["INITIAL_SESSION:uno", "ENLACE_ROTO:uno"]);
  const oido = []; y.off(); y.cloud.onAuth((s, ev) => oido.push(ev)); await espera(60); assert.deepEqual(oido, ["INITIAL_SESSION"], "volver a escuchar no lo repite");
  assert.deepEqual((await abre("", { pestana: y.pestana, disco: guardada("uno") })).oido, ["INITIAL_SESSION:uno"], "la siguiente apertura es normal");
  assert.deepEqual((await abre("", { disco: guardada("uno") })).oido, ["INITIAL_SESSION:uno"], "otra pestaña no lo dice");
  assert.deepEqual((await abre("", { pestana: new Map(x.aMedias) })).oido, ["INITIAL_SESSION:-", "ENLACE_ROTO:-"], "sin sesión también se dice"); });
caso("en cuanto la nube contesta, bien o mal, la marca se va; salir no la trae", async () => {
  for (const ruta of [vuelta("dos"), vuelta("nadie"), "#" + MAL, "?code=x"]) { const x = await abre(ruta); assert.equal(x.aMedias.size, 1); assert.equal(x.pestana.size, 0); }
  const x = await abre(vuelta("dos")); await x.cloud.signOut(); assert.equal(x.pestana.size, 0);
  assert.deepEqual((await abre("", { pestana: x.pestana, disco: x.disco })).oido, ["INITIAL_SESSION:-"]); });
caso("un enlace nuevo en la misma pestaña manda sobre la marca del anterior", async () => {
  const x = await abre(vuelta("dos"), { pestana: new Map([["mc_enlace_medias", "1"]]) });
  assert.deepEqual(pide(x), ["PASSWORD_RECOVERY:dos"]); assert.ok(!x.oido.some((e) => e.startsWith("ENLACE_ROTO"))); assert.equal(x.pestana.size, 0); });
caso("abrir sin enlace no toca la dirección ni pide nada", async () => {
  const x = await abre("?bank=ok#a", { disco: guardada("uno") });
  assert.deepEqual(x.oido, ["INITIAL_SESSION:uno"]); assert.deepEqual(x.puestas, []); assert.equal(x.loc.href, WEB + "?bank=ok#a"); });

let mal = 0;
for (const [n, f] of casos) try { await f(); console.log("  ✓ " + n); } catch (e) { mal++; console.log("  ✕ " + n + ": " + String(e.message).split("\n")[0]); }
console.log(mal ? "nueva-contrasena: " + mal + " de " + casos.length + " en rojo" : "nueva-contrasena OK");
process.exit(mal ? 1 : 0);

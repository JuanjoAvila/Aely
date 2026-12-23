/* A QUIÉN AVISA INICIO DE LA SESIÓN CERRADA (23/12/2026): solo a quien la ha perdido sin querer. Con la librería de
 * verdad (public/vendor) y una nube de mentira, y la franja de Inicio de verdad.
 * `node tests/sesion-cerrada.test.mjs <commit>` prueba las fuentes de ese commit: así se vio en rojo. */
import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const commit = process.argv[2];
const lee = (f) => (commit ? execFileSync("git", ["show", commit + ":" + f], { encoding: "utf8", maxBuffer: 16e6 }) : fs.readFileSync(new URL("../" + f, import.meta.url), "utf8")).replace(/\r\n/g, "\n");
const core = lee("src/modules/00-core.js"), ui = lee("src/modules/02-ui-shared.js"), i18n = lee("src/modules/01-i18n.js");
const sdk = fs.readFileSync(new URL("../public/vendor/supabase.min.js", import.meta.url), "utf8");
const trozo = (s, a, z) => { const i = s.indexOf(a), f = s.indexOf(z, i); assert.ok(i >= 0 && f > i, "fragmento: " + a); return s.slice(i, f); };
const fuente = trozo(core, "let _haySesion=null;", "function mcApartado(de)")
  + trozo(core, "const cloud = (function(){", "    async pullState(){") + "  };\n})();\nthis.cloud=cloud;\n"
  + trozo(ui, "function useSesionCerrada(", "\nfunction AvisoBancoFranja(") + trozo(ui, "function AvisoBancoFranja(", "  if(!issues||!issues.length) return null;") + "  return null;\n}";
const textos = vm.createContext({ Intl, NF: new Intl.NumberFormat("es-ES"), DISP: { sym: "€", k: 1 }, SIMPLEMODE: false });
vm.runInContext(i18n + "\n;globalThis.LANG=LANG;", textos);

const CLAVE = "sb-nube-auth-token", ahora = () => Math.floor(Date.now() / 1000);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const sesion = (dura) => ({ access_token: b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: "uno", exp: ahora() + dura }) + ".x", refresh_token: "r", expires_in: 3600, expires_at: ahora() + dura, token_type: "bearer", user: { id: "uno" } });
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });

/** Abre la app con lo guardado en `disco`. `red`: "va", "no" (sin cobertura) o "echa" (la nube ya no acepta la sesión). */
async function abre(disco, red = "va", idioma = {}) {
  const loc = new URL("https://web.invalid/app/"), eventos = [];
  const g = { console: { log() {}, warn() {}, error() {} }, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, URL, URLSearchParams, Headers, Request, Response, TextEncoder, TextDecoder, AbortController, crypto: globalThis.crypto, atob, btoa, WebSocket: class {},
    localStorage: { getItem: (k) => (disco.has(k) ? disco.get(k) : null), setItem: (k, v) => { disco.set(k, String(v)); }, removeItem: (k) => { disco.delete(k); }, key: (i) => [...disco.keys()][i], get length() { return disco.size; } },
    location: loc, navigator: { onLine: true }, addEventListener() {}, removeEventListener() {}, dispatchEvent(e) { eventos.push(e.type); },
    CustomEvent: class { constructor(t) { this.type = t; } }, document: { visibilityState: "hidden", baseURI: loc.href, addEventListener() {} }, history: { state: null, replaceState() {} },
    CONFIG: { SUPABASE_URL: "https://nube.supabase.co", SUPABASE_ANON_KEY: "publica" },
    store: { get: (k) => (disco.has(k) ? JSON.parse(disco.get(k)) : null), set: (k, v) => { disco.set(k, JSON.stringify(v)); }, del: (k) => { disco.delete(k); } },
    statePushCache: new Map(), bankRenuevaCierra() {}, mcSandbox: () => false, mcApartado: () => null, t: (k) => (k in idioma ? idioma[k] : k),
    useState: (v) => [v, () => {}], useEffect() {}, React: { createElement: (tipo, p, ...h) => ({ tipo, p, h }) },
    mcDatosFetch: async (url) => {
      if (app.red === "no") throw new TypeError("Failed to fetch");
      if (/\/logout/.test(url)) return new Response(null, { status: 204 });
      if (/\/token/.test(url)) return app.red === "echa" ? json({ code: 400, error_code: "refresh_token_not_found", msg: "x" }, 400) : json(sesion(3600));
      return json({});
    } };
  const app = { red, disco, g };
  g.window = g; g.self = g; g.globalThis = g;
  vm.createContext(g); vm.runInContext(sdk, g); vm.runInContext(fuente, g);
  // Como en 11-app-main: con cada aviso de la librería y con la primera lectura. La franja se vuelve a mirar en cada «mc-sesion».
  app.asoma = [];
  const mira = (hay) => { const n = eventos.length; g.mcSesionVista(hay); if (eventos.length > n) app.asoma.push(app.franja()); };
  app.franja = () => !!g.AvisoBancoFranja({ issues: [], dueno: "uno" });
  g.cloud.onAuth((s) => mira(!!s));
  mira(!!await g.cloud.session());
  await new Promise((r) => setTimeout(r, 20));
  return app;
}
const caduca = (d) => d.set(CLAVE, JSON.stringify(sesion(-100)));
const conSesion = () => new Map([[CLAVE, JSON.stringify(sesion(3600))]]);
const ES = textos.LANG.es;
let fallos = 0;
const t = async (nombre, fn) => { try { await fn(); console.log("  ✓ " + nombre); } catch (e) { fallos++; console.error("  ✗ " + nombre + "\n      " + String(e.message).split("\n")[0]); } };

console.log("a quién avisa Inicio de la sesión cerrada:");
await t("quien ya estaba fuera al actualizar no lleva aviso, ni al reabrir", async () => {
  const d = new Map();
  for (let i = 0; i < 2; i++) { const a = await abre(d, "va", ES); assert.equal(a.g.mcSesionCerrada("uno"), true, "Mis bancos sí lo dice"); assert.equal(a.franja(), false); }
});
await t("a quien se la cierran sí: al abrir la primera vez tras actualizar, y sigue al reabrir", async () => {
  const d = conSesion(); caduca(d);
  for (let i = 0; i < 2; i++) assert.equal((await abre(d, "echa", ES)).franja(), true);
});
await t("al volver a entrar se va, y si se la vuelven a cerrar vuelve", async () => {
  const d = conSesion(); caduca(d); await abre(d, "echa", ES);
  d.set(CLAVE, JSON.stringify(sesion(3600))); assert.equal((await abre(d, "va", ES)).franja(), false);
  caduca(d); assert.equal((await abre(d, "echa", ES)).franja(), true);
});
await t("quien sale no lleva aviso, ni un momento, ni al reabrir", async () => {
  const a = await abre(conSesion(), "va", ES); await a.g.cloud.signOut();
  assert.equal(a.disco.has(CLAVE), false); assert.deepEqual([a.franja(), a.asoma.includes(true)], [false, false]);
  assert.equal((await abre(a.disco, "va", ES)).franja(), false);
});
await t("quien sale justo cuando el token se renueva, tampoco", async () => {
  const a = await abre(conSesion(), "va", ES); caduca(a.disco); await a.g.cloud.signOut();
  assert.equal(a.disco.has(CLAVE), false); assert.deepEqual([a.franja(), a.asoma.includes(true)], [false, false]);
  assert.equal((await abre(a.disco, "va", ES)).franja(), false);
});
await t("salir sin red no cierra nada: si luego se la cierran, se avisa", async () => {
  const a = await abre(conSesion(), "va", ES); a.red = "no"; await a.g.cloud.signOut();
  assert.equal(a.disco.has(CLAVE), true, "la sesión sigue viva"); assert.equal(a.franja(), false);
  caduca(a.disco); a.red = "echa"; await a.g.cloud.session();
  assert.equal(a.disco.has(CLAVE), false); assert.equal(a.franja(), true);
});
await t("con los idiomas de antes en la caché no sale ninguna clave", async () => {
  for (const l of ["es", "en", "ca"]) {
    const viejo = Object.fromEntries(Object.entries(textos.LANG[l]).filter(([k]) => !k.startsWith("ses_")));
    const d = conSesion(); caduca(d); const a = await abre(d, "echa", viejo);
    assert.equal(a.franja(), false, l + ": la franja espera a sus textos");
    assert.equal(typeof a.g.mcSesTxt, "function", "los botones tienen texto de reserva");
    for (const k of ["ses_cerrada", "ses_cerrada_bancos", "ses_entrar"]) assert.doesNotMatch(a.g.mcSesTxt(k), /_/, l + " " + k);
    a.g.t = (k) => textos.LANG[l][k] || k;
    assert.equal(a.franja(), true, l + ": y sale en cuanto llegan"); assert.equal(a.g.mcSesTxt("ses_entrar"), textos.LANG[l].ses_entrar);
  }
});
if (fallos) { console.error(`\n✗ ${fallos} fallo(s)`); process.exit(1); }
console.log("✓ aviso de sesión cerrada OK"); process.exit(0);

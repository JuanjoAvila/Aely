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
  + trozo(core, "const cloud = (function(){", "    async pullState(){") + trozo(core, "    async deleteAccount(password", "    // ---- Hogar compartido")
  + "  };\n})();\nthis.cloud=cloud;\n" + trozo(core, "function mcApartado(de)", "// El `sub` del JWT") + trozo(core, "function mcOlvidaCuenta(de){", "/* «Contar un problema»")
  + trozo(ui, "function useSesionCerrada(", "\nfunction AvisoBancoFranja(") + trozo(ui, "function AvisoBancoFranja(", "  if(!issues||!issues.length) return null;") + "  return null;\n}";
const textos = vm.createContext({ Intl, NF: new Intl.NumberFormat("es-ES"), DISP: { sym: "€", k: 1 }, SIMPLEMODE: false });
vm.runInContext(i18n + "\n;globalThis.LANG=LANG;", textos);

const CLAVE = "sb-nube-auth-token", ahora = () => Math.floor(Date.now() / 1000);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
// `sid`: como en la nube de verdad, no cambia al renovar y es otro cada vez que se entra.
const sesion = (dura, id = "uno", sid = "s-" + id) => ({ access_token: b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: id, exp: ahora() + dura, session_id: sid }) + ".x", refresh_token: "r", expires_in: 3600, expires_at: ahora() + dura, token_type: "bearer", user: { id } });
const quien = (auth) => JSON.parse(Buffer.from(auth.split(".")[1], "base64url")).sub;
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });

/** Abre la app con lo guardado en `disco`. `red`: "va", "no" (sin cobertura) o "echa" (la nube ya no acepta la sesión). */
async function abre(disco, red = "va", idioma = {}, dueno = "uno") {
  const loc = new URL("https://web.invalid/app/"), eventos = [];
  const g = { console: { log() {}, warn() {}, error() {} }, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, URL, URLSearchParams, Headers, Request, Response, TextEncoder, TextDecoder, AbortController, crypto: globalThis.crypto, atob, btoa, WebSocket: class {},
    localStorage: { getItem: (k) => (disco.has(k) ? disco.get(k) : null), setItem: (k, v) => { disco.set(k, String(v)); }, removeItem: (k) => { disco.delete(k); }, key: (i) => [...disco.keys()][i], get length() { return disco.size; } },
    location: loc, navigator: { onLine: true }, addEventListener() {}, removeEventListener() {}, dispatchEvent(e) { eventos.push(e.type); },
    CustomEvent: class { constructor(t) { this.type = t; } }, document: { visibilityState: "hidden", baseURI: loc.href, addEventListener() {} }, history: { state: null, replaceState() {} },
    CONFIG: { SUPABASE_URL: "https://nube.supabase.co", SUPABASE_ANON_KEY: "publica" },
    store: { get: (k) => (disco.has(k) ? JSON.parse(disco.get(k)) : null), set: (k, v) => { disco.set(k, JSON.stringify(v)); }, del: (k) => { disco.delete(k); } },
    statePushCache: new Map(), bankRenuevaCierra() {}, mcSandbox: () => false, mcStateKey: () => "k", MC_APARTADO_SUFIJO: "_apartado", mcAvisosClaves: () => [], edgeErrorCode: async () => "", t: (k) => (k in idioma ? idioma[k] : k),
    useState: (v) => [v, () => {}], useEffect() {}, React: { createElement: (tipo, p, ...h) => ({ tipo, p, h }) },
    mcDatosFetch: async (url, o) => {
      if (/delete-account|\/logout/.test(url)) app.pide.push((/logout/.test(url) ? "salir " : "borrar ") + quien(new Headers(o.headers).get("authorization")));
      if (/\/logout/.test(url)) await app.salida;
      if (/\/token/.test(url)) await app.renueva;
      if (app.red === "no" || (app.corta && /\/logout/.test(url))) throw new TypeError("Failed to fetch");
      if (/delete-account/.test(url)) { await app.responde; if (app.corta) app.red = "no"; return json({ ok: true }); }
      if (/\/logout/.test(url)) return app.nego ? json({ code: app.nego === true ? 403 : app.nego, error_code: app.nego === true ? "session_not_found" : "x", msg: "x" }, app.nego === true ? 403 : app.nego) : new Response(null, { status: 204 });
      if (/\/token/.test(url)) return app.red === "echa" ? json({ code: 400, error_code: "refresh_token_not_found", msg: "x" }, 400) : json(sesion(3600));
      return json({});
    } };
  const app = { red, disco, g, pide: [] };
  // `disco.tubo`: varias pestañas con el mismo disco se avisan entre ellas, como las del navegador.
  if (disco.tubo) g.BroadcastChannel = class { addEventListener(_, f) { this.f = (m) => f({ data: m }); disco.tubo.push(this.f); } postMessage(m) { disco.tubo.forEach((f) => { if (f !== this.f) setTimeout(f, 0, m); }); } close() {} };
  g.window = g; g.self = g; g.globalThis = g;
  vm.createContext(g); vm.runInContext(sdk, g);
  const crea = vm.runInContext("supabase", g).createClient; g.supabase = { createClient: (...x) => (app.sb = crea(...x)) };
  vm.runInContext(fuente, g);
  // Como en 11-app-main: con cada aviso de la librería y con la primera lectura. La franja se vuelve a mirar en cada «mc-sesion».
  app.asoma = [];
  const mira = (hay) => { const n = eventos.length; g.mcSesionVista(hay); if (eventos.length > n) app.asoma.push(app.franja()); };
  app.franja = () => !!g.AvisoBancoFranja({ issues: [], dueno });
  app.oido = []; g.cloud.onAuth((s, ev) => { app.oido.push(ev + ":" + (s ? s.user.id : "-")); mira(!!s); });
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
/* Borrar la cuenta también es salir queriendo. La invitada tiene delante la cartera de otra persona: esa cuenta no se
   ha borrado, y sin quitar la marca Inicio decía «Se ha cerrado tu sesión» para siempre. */
for (const [cual, dueno] of [["la cuenta propia", "uno"], ["una cuenta invitada", "la-otra"]]) {
  await t("borrar " + cual + ": ni un momento de aviso, ni al reabrir", async () => {
    const a = await abre(conSesion(), "va", ES, dueno); a.asoma.length = 0;
    await a.g.cloud.deleteAccount("x", "uno");
    assert.equal(a.asoma.length > 0, true, "la app se entera de que ya no hay sesión");
    const antes = a.franja(); a.g.mcOlvidaCuenta("uno");
    assert.deepEqual([a.asoma.includes(true), antes, a.franja()], [false, false, false]);
    assert.deepEqual([a.disco.has(CLAVE), a.disco.has("mc_sesion"), a.pide], [false, false, ["borrar uno"]]);
    assert.equal((await abre(a.disco, "echa", ES, dueno)).franja(), false, "al reabrir");
  });
  // Con la cuenta ya borrada no hace falta la red para quedar fuera: antes la app seguía dentro con una cuenta que no existe.
  await t("borrar " + cual + " con la red cortada justo al salir: queda fuera, sin aviso, también al reabrir", async () => {
    const a = await abre(conSesion(), "va", ES, dueno); a.corta = true; a.asoma.length = 0;
    await a.g.cloud.deleteAccount("x", "uno"); a.g.mcOlvidaCuenta("uno");
    assert.deepEqual([a.disco.has(CLAVE), a.disco.has("mc_sesion"), await a.g.cloud.session(), a.asoma, a.franja()], [false, false, null, [false], false]);
    assert.equal((await abre(a.disco, "no", ES, dueno)).franja(), false, "al reabrir");
  });
}
/* Con la respuesta tardando, en otra pestaña entra otra cuenta: el OK es de la de antes, y ni la sesión ni la marca de
   quien acaba de entrar se tocan. */
for (const corta of [false, true])
  await t("otra cuenta entra antes de que conteste el borrado" + (corta ? ", y la red se corta" : "") + ": sigue dentro", async () => {
    const a = await abre(conSesion(), "va", ES); let suelta; a.responde = new Promise((r) => { suelta = r; }); a.corta = corta;
    const borra = a.g.cloud.deleteAccount("x", "uno");
    for (let i = 0; i < 100 && !a.pide.length; i++) await new Promise((r) => setTimeout(r, 2));
    const suya = JSON.stringify(sesion(3600, "dos")); a.disco.set(CLAVE, suya); a.disco.set("mc_sesion", "1");
    let quitada = false; const del = a.g.store.del; a.g.store.del = (k) => { if (k === "mc_sesion") quitada = true; del(k); };
    suelta(); assert.equal((await borra).ok, true);
    assert.deepEqual([a.pide, a.disco.get(CLAVE) === suya, a.disco.get("mc_sesion"), quitada], [["borrar uno"], true, "1", false]);
    assert.equal((await a.g.cloud.session()).user.id, "dos");
    assert.deepEqual([a.g.mcApartado("uno"), a.g.mcApartado("dos")].map((x) => !!(x && x.borrada)), [true, false]);
    // Y si luego se la cierran a ella, a ella sí se le avisa.
    a.corta = false; const b = await abre(new Map([...a.disco, [CLAVE, JSON.stringify(sesion(-100, "dos"))]]), "echa", ES, "dos");
    assert.equal(b.franja(), true);
  });
await t("el borrado sale con la sesión de quien lo pide aunque otra cuenta entre justo antes de enviarlo", async () => {
  const a = await abre(conSesion(), "va", ES), lee = a.g.cloud.session;
  a.g.cloud.session = async () => { const s = await lee(); a.disco.set(CLAVE, JSON.stringify(sesion(3600, "dos"))); return s; };
  await a.g.cloud.deleteAccount("x", "uno");
  assert.deepEqual(a.pide, ["borrar uno"]); assert.equal((await lee()).user.id, "dos");
});
for (const [cual, dueno] of [["propia", "uno"], ["invitada", "la-otra"]])
  await t("si el borrado de la cuenta " + cual + " no llega a hacerse, la sesión sigue; si luego se la cierran, se avisa", async () => {
    const a = await abre(conSesion(), "va", ES, dueno); a.red = "no";
    await assert.rejects(a.g.cloud.deleteAccount("x", "uno"));
    assert.deepEqual([a.disco.has(CLAVE), a.disco.get("mc_sesion"), a.franja()], [true, "1", false]);
    caduca(a.disco); a.red = "echa"; await a.g.cloud.session();
    assert.equal(a.franja(), true);
  });
/* CERRAR SOLO LO SUYO (23/12/2026). Mientras se borra la cuenta o se sale, en otra pestaña puede entrar otra persona, o
   la misma otra vez. La librería borra lo que haya al volver de la red; aquí solo se quita la sesión que se cerraba. */
const hasta = async (f) => { for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 2)); };
const puerta = () => { let suelta; const p = new Promise((r) => { suelta = r; }); return [p, suelta]; };
const OTRO = "sb-otro-auth-token";
for (const [que, pide] of [["borrar", (a) => a.g.cloud.deleteAccount("x", "uno")], ["salir", (a) => a.g.cloud.signOut()]])
  for (const [quien2, id, sid] of [["otra cuenta", "dos", "s-dos"], ["la misma persona", "uno", "s-nueva"]])
    for (const cuando of que === "borrar" ? ["antes de la respuesta", "con la salida empezada"] : ["con la salida empezada"])
      for (const corta of [false, true])
        await t(que + ": " + quien2 + " entra " + cuando + (corta ? " y la red se corta" : "") + ", y sigue dentro", async () => {
          const d = conSesion(); d.tubo = []; d.set(OTRO, "de otro proyecto");
          const a = await abre(d, "va", ES), [r, sueltaR] = puerta(), [s, sueltaS] = puerta(); a.responde = r; a.salida = s; a.corta = corta;
          let fin = false; const p = pide(a).finally(() => { fin = true; });
          await hasta(() => a.pide.length);
          const nueva = JSON.stringify(sesion(3600, id, sid));
          const entra = () => { d.set(CLAVE, nueva); d.set("mc_sesion", "1"); d.tubo.forEach((c) => c({ event: "SIGNED_IN", session: JSON.parse(nueva) })); a.oido.length = 0; };
          if (cuando === "antes de la respuesta") entra();
          sueltaR(); if (cuando !== "antes de la respuesta") { await hasta(() => fin || a.pide.some((x) => /salir/.test(x))); entra(); }
          sueltaS(); await p; await new Promise((x) => setTimeout(x, 10));
          assert.equal(d.get(CLAVE) === nueva, true, "su sesión no se toca"); assert.deepEqual(a.oido, [], "ni se avisa de que se ha cerrado");
          // De la cuenta borrada, aunque haya vuelto a entrar, no se avisará al caducar.
          assert.equal(d.has("mc_sesion"), !(que === "borrar" && id === "uno" && cuando === "antes de la respuesta"));
          assert.equal(d.get(OTRO), "de otro proyecto");
        });
for (const corta of [false, true])
  await t("salir a solas" + (corta ? " con la red cortada: no cierra nada" : ": fuera aquí y en las demás pestañas"), async () => {
    const d = conSesion(); d.tubo = []; const a = await abre(d, "va", ES), b = await abre(d, "va", ES); a.corta = corta; a.oido.length = b.oido.length = 0;
    await a.g.cloud.signOut(); await new Promise((r) => setTimeout(r, 10));
    const ev = corta ? [] : ["SIGNED_OUT:-"];
    assert.deepEqual([d.has(CLAVE), d.has("mc_sesion"), a.oido, b.oido, a.pide], [corta, corta, ev, ev, ["salir uno"]]);
  });
await t("ni borrar ni salir a solas tocan la sesión de otro proyecto guardada en el mismo sitio", async () => {
  for (const pide of [(a) => a.g.cloud.deleteAccount("x", "uno"), (a) => a.g.cloud.signOut()]) {
    const d = conSesion(); d.set(OTRO, "x"); await pide(await abre(d, "va", ES)); assert.deepEqual([d.has(CLAVE), d.get(OTRO)], [false, "x"]);
  }
});
await t("salir cuando la nube ya había cerrado la sesión también sale", async () => {
  const a = await abre(conSesion(), "va", ES); a.nego = true; await a.g.cloud.signOut(); assert.equal(a.disco.has(CLAVE), false);
});
// Sin ese código en la respuesta solo queda el número para saber que allí ya no hay sesión.
for (const estado of [401, 404])
  await t("salir cuando la nube contesta " + estado + " también sale", async () => {
    const a = await abre(conSesion(), "va", ES); a.nego = estado; await a.g.cloud.signOut(); assert.deepEqual([a.disco.has(CLAVE), a.pide], [false, ["salir uno"]]);
  });
await t("salir sin red con el token caducado no cierra nada", async () => {
  const a = await abre(conSesion(), "va", ES); caduca(a.disco); a.red = "no";
  const guardada = a.disco.get(CLAVE);
  a.g.setTimeout = (f, _, ...x) => setTimeout(f, 0, ...x);   // la librería reintenta medio minuto antes de rendirse
  await a.g.cloud.signOut();
  assert.deepEqual([a.disco.get(CLAVE) === guardada, a.disco.has("mc_sesion"), a.pide], [true, true, []]);
});
await t("si al pedir la sesión ya es la de otra cuenta, salir no la cierra", async () => {
  const a = await abre(conSesion(), "va", ES), pide = a.sb.auth.getSession.bind(a.sb.auth), suya = JSON.stringify(sesion(3600, "dos"));
  a.sb.auth.getSession = () => { a.disco.set(CLAVE, suya); return pide(); };
  await a.g.cloud.signOut();
  assert.deepEqual([a.pide, a.disco.get(CLAVE) === suya], [[], true]);
});
// Un token sin `session_id` se distingue entero: si no, volver a entrar parecería la misma sesión.
await t("sin session_id, la misma persona vuelve a entrar mientras sale y sigue dentro", async () => {
  const a = await abre(new Map([[CLAVE, JSON.stringify(sesion(3600, "uno", null))]]), "va", ES), [s, suelta] = puerta(); a.salida = s;
  const p = a.g.cloud.signOut(); await hasta(() => a.pide.length);
  const nueva = JSON.stringify(sesion(7200, "uno", null)); a.disco.set(CLAVE, nueva); suelta(); await p;
  assert.deepEqual([a.pide, a.disco.get(CLAVE) === nueva], [["salir uno"], true]);
});
await t("«sesión cerrada» que llega tarde a la pestaña donde ya ha entrado otra persona no se le entrega", async () => {
  const d = conSesion(); d.tubo = []; const a = await abre(d, "va", ES);
  d.set(CLAVE, JSON.stringify(sesion(3600, "dos"))); a.oido.length = 0; d.tubo.forEach((c) => c({ event: "SIGNED_OUT", session: null }));
  await new Promise((r) => setTimeout(r, 600)); assert.deepEqual(a.oido, []);
  // Y si es que lo quitado por la otra pestaña aún no se veía aquí, sí.
  d.tubo.forEach((c) => c({ event: "SIGNED_OUT", session: null })); d.delete(CLAVE);
  await new Promise((r) => setTimeout(r, 600)); assert.deepEqual(a.oido, ["SIGNED_OUT:-"]);
});
await t("una renovación que vuelve con la cuenta ya borrada no la deja otra vez dentro", async () => {
  const a = await abre(conSesion(), "va", ES), [r, suelta] = puerta(), [n, renueva] = puerta(); a.responde = r; a.renueva = n;
  const p = a.g.cloud.deleteAccount("x", "uno"); await hasta(() => a.pide.length);
  caduca(a.disco); const s = a.g.cloud.session(); await new Promise((x) => setTimeout(x, 10));
  suelta(); await Promise.race([p, new Promise((x) => setTimeout(x, 100))]); assert.equal(a.disco.has(CLAVE), false);
  renueva(); await s; assert.equal(a.disco.has(CLAVE), false);
});
await t("ni si estaba justo guardándose", async () => {
  const a = await abre(conSesion(), "va", ES); caduca(a.disco); const id = a.g.mcSesionLee(a.sb.auth);
  const quita = a.g.localStorage.removeItem; let quitada = null;
  a.g.localStorage.removeItem = (k) => { quita(k); if (quitada === null && /code-verifier/.test(k)) { quitada = false; quitada = a.g.mcSesionQuita(a.sb.auth, id); } };
  await a.g.cloud.session(); assert.deepEqual([quitada, a.disco.has(CLAVE)], [true, false]);
});
await t("si en la pantalla se confirmó con otra cuenta, o ya no hay sesión, no se manda la contraseña", async () => {
  const a = await abre(new Map([[CLAVE, JSON.stringify(sesion(3600, "dos"))]]), "va", ES, "dos");
  await assert.rejects(a.g.cloud.deleteAccount("x", "uno"), /st_delete_acc_otra/); assert.equal(a.disco.has(CLAVE), true);
  // Sin cobertura y con el token caducado, la librería (tras medio minuto de intentos) dice que no hay sesión y la guardada sigue.
  a.g.cloud.session = async () => null; await assert.rejects(a.g.cloud.deleteAccount("x", "uno"), /err_offline/);
  a.disco.delete(CLAVE); await assert.rejects(a.g.cloud.deleteAccount("x", "uno"), /ses_cerrada/);
  assert.deepEqual(a.pide, []);
  const antes = JSON.stringify([...a.disco]); for (const v of [null, undefined, ""]) a.g.mcOlvidaCuenta(v); assert.equal(JSON.stringify([...a.disco]), antes);
});
await t("el globito de la ardilla espera a que se vaya la franja y no se da por visto", async () => {
  const d = conSesion(); caduca(d); let visto = 0; const a = await abre(d, "echa", ES), pinta = () => a.g.GlobitoArdilla({ dueno: "uno", onClick() { visto++; } });
  assert.equal(a.franja(), true); assert.equal(pinta(), null); assert.equal(visto, 0);
  a.g.mcSesionVista(true); assert.equal(pinta().p.className, "globito");
});
await t("«Entrar» se lee sobre la franja en claro (4,5:1)", async () => {
  const css = lee("src/shell.html"), claro = [...css.matchAll(/html\[data-theme="light"\]\{([^}]*)\}/g)].map((m) => m[1]).join(" ");
  const v = (n) => claro.match(new RegExp("--" + n + ":#([0-9A-F]{6})", "i"))[1].match(/../g).map((x) => parseInt(x, 16));
  const luz = (c) => c.map((x) => (x /= 255) <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4).reduce((s, x, i) => s + x * [.2126, .7152, .0722][i], 0);
  const color = (css.match(/html\[data-theme="light"\] \.v4-bank-strip-cta\.ses\{color:var\(--([\w-]+)\)/) || [, "tan"])[1];
  const fondo = v("bg").map((x, i) => x * .86 + v("tan")[i] * .14), [a, b] = [luz(fondo), luz(v(color))].sort((x, y) => y - x);
  assert.ok((a + .05) / (b + .05) >= 4.5, "contraste " + ((a + .05) / (b + .05)).toFixed(2));
});
if (fallos) { console.error(`\n✗ ${fallos} fallo(s)`); process.exit(1); }
console.log("✓ aviso de sesión cerrada OK"); process.exit(0);

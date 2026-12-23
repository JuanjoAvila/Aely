#!/usr/bin/env node
/**
 * RENOVAR UN BANCO QUE FUNCIONA Y NO LLEGAR AL FINAL (23/12/2026).
 *
 * El aviso decía «se quedó a medio conectar» también al banco que seguía leyendo. Tres casos:
 *  · la conexión sigue viva → «No se ha renovado. Sigue funcionando hasta el día X»;
 *  · la conexión se cortó al intentarlo → se dice que ya no trae nada, nunca que sigue funcionando;
 *  · nunca llegó a conectarse → el «a medio conectar» de siempre.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createLogicSandbox, extractPureLogicSource } from "../scripts/load-pure-logic.mjs";

/* Sesión, dueño de los datos y lectura de los enlaces son los de la app; solo se imita el servidor. La
   tabla recibe el dueño por el que filtra la app: con dos carteras, ahí se ve de cuál lee. */
let quien = "u1", lector = async () => [];
const sb = {
  auth: { getSession: async () => ({ data: { session: quien ? { user: { id: quien } } : null } }), signOut: async () => ({}), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
  from: () => ({ select: () => { let du = null; const q = { eq: (k, v) => { du = v; return q; }, then: (a, b) => lector(du).then((r) => ({ data: r, error: null })).then(a, b) }; return q; } }),
};
const cli = createLogicSandbox();
cli.window.supabase = { createClient: () => sb };
vm.runInNewContext(extractPureLogicSource(fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8")), cli, { filename: "pure-logic" });
vm.runInContext("globalThis.__LANG=LANG;globalThis.cloud=cloud;globalThis.__idioma=function(l){CURLANG=l;};", cli);
// El simulacro de la casa no guarda nada: sin uno que guarde, «sin aviso» saldría en verde por no haber marca.
// Y con el dueño de la cartera ya sabido: sin saberlo no se sale al banco (bancos-otra-cartera).
const guardado = new Map([["mc_datos_dueno", '{"u1":"u1","u2":"u2","u3":"u3"}']]);
cli.localStorage = {
  getItem: (k) => (guardado.has(k) ? guardado.get(k) : null),
  setItem: (k, v) => { guardado.set(k, String(v)); },
  removeItem: (k) => { guardado.delete(k); },
};
// Quien usa la app ya preguntó de quién son sus datos: aquí, cada uno los suyos.
for (const u of ["u1", "u2", "u3"]) cli.mcDatosRecordar(u, u);
const MIN = 60_000, DIA = 86_400_000, T0 = Date.UTC(2026, 11, 23, 10);
const VU = new Date(T0 + 30 * DIA).toISOString(), LEIDO = new Date(T0 - MIN).toISOString();
const fila = (x) => Object.assign({ aspsp_name: "CaixaBank", status: "active", valid_until: VU, last_sync: LEIDO, accounts: [{ uid: "c1" }] }, x);
const S = { bankIssues: [], obAccounts: [{ aspsp: "CaixaBank", key: "c1" }], settings: {} };
let fallos = 0;
const limpia = () => guardado.delete("mc_bk_renueva");
const falla = (ms) => cli.bankRenuevaFalla((cli.bankRenuevaMarca() || {}).i, T0 + (ms || 0));
const t = (nombre, fn) => {
  limpia();
  try { fn(); console.log("  ✓ " + nombre); }
  catch (e) { fallos++; console.error("  ✗ " + nombre + "\n      " + e.message); }
};
const sale = (filas, n) => cli.bankRenuevaSale(filas || [fila()], n || "CaixaBank", T0, "u1", "u1");
const ve = (filas, ms, s, leido) => cli.bankNoRenovado(s || S, filas, T0 + ms, T0 + (leido === undefined ? ms : leido), "u1", "u1");

console.log("renovar un banco y no llegar al final");
t("vuelve con error y la conexión sigue viva: se avisa al momento, con su fecha", () => {
  sale(); assert.equal(falla(), true);
  assert.equal(ve([fila()], MIN).valid_until, VU);
  assert.match(cli.bankNoRenovadoTxt(fila()), /^No se ha renovado\. Sigue funcionando hasta el día 2\d /);
});
t("sin fecha, o con una que no se entiende: «—»", () => {
  for (const v of [null, "", "nada"]) {
    limpia(); sale([fila({ valid_until: v })]); falla();
    assert.ok(ve([fila({ valid_until: v })], MIN), String(v));
    assert.equal(cli.bankNoRenovadoTxt(fila({ valid_until: v })), "No se ha renovado. Sigue funcionando hasta el día —");
  }
});

t("sin ninguna cuenta que leer no se dice que siga funcionando", () => {
  sale(); falla();
  for (const x of [{ accounts: [] }, { accounts: null }, { accounts: [{ iban: null }] }]) assert.equal(ve([fila(x)], 1000), null);
  // Enlaces antiguos: sin lista de cuentas, pero con el IBAN de la única que tienen.
  assert.ok(ve([fila({ accounts: null, iban: "ES00" })], 1000));
});
t("no vuelve: calla mientras puede estar en el banco y avisa después", () => {
  sale(); assert.equal(ve([fila()], 9 * MIN), null); assert.ok(ve([fila()], 11 * MIN));
});
// Con la app abierta de fondo, Cartera conserva las filas de antes de salir; el servidor pudo cortarlas después.
t("unas filas leídas antes del intento, o antes del fallo, no dicen que siga funcionando", () => {
  sale(); for (const l of [-MIN, 0, 30_000]) assert.equal(ve([fila()], 11 * MIN, S, l), null, String(l));
  assert.ok(ve([fila()], 11 * MIN, S, 2 * MIN));
  assert.equal(cli.bankNoRenovado(S, [fila()], T0 + 11 * MIN, undefined, "u1", "u1"), null);
  falla(5 * MIN);
  assert.equal(ve([fila()], 6 * MIN, S, 4 * MIN), null); assert.ok(ve([fila()], 6 * MIN, S, 5 * MIN));
});
t("la fila está cortada, caducada o ya no está: nunca dice que sigue funcionando", () => {
  sale(); falla();
  for (const st of ["pending", "expired", "error"]) assert.equal(ve([fila({ status: st })], MIN), null, st);
  assert.equal(ve([], MIN), null);
});
t("el permiso ya venció, o la última lectura lo dio por caído: tampoco", () => {
  sale(); falla();
  assert.equal(ve([fila()], MIN, Object.assign({}, S, { bankIssues: [{ aspsp: "CaixaBank", kind: "expired" }] })), null);
  const pasado = new Date(T0 - DIA).toISOString();
  limpia(); sale([fila({ valid_until: pasado })]); falla();
  assert.equal(ve([fila({ valid_until: pasado })], MIN), null);
});
t("renovado de verdad (fecha nueva, o la app lo confirmó): sin aviso", () => {
  sale(); falla();
  assert.equal(ve([fila({ valid_until: new Date(T0 + 90 * DIA).toISOString() })], MIN), null);
  limpia(); assert.equal(ve([fila()], MIN), null);
});
t("el aviso dura un día", () => {
  sale(); falla();
  assert.ok(ve([fila()], 23 * 60 * MIN)); assert.equal(ve([fila()], 25 * 60 * MIN), null);
});
t("salir a conectar otro banco no deja que su fallo se lo apunte el primero", () => {
  sale(); sale([fila()], "Revolut");
  assert.equal(falla(), false); assert.equal(ve([fila()], MIN), null);
});
t("un banco cortado que ya se intenta reconectar no cuenta como renovación", () => {
  sale([fila({ status: "pending" })]);
  assert.equal(falla(), false);
});

t("a medio autorizar: el que tenía conexión se distingue del que nunca la tuvo", () => {
  const de = (x) => cli.bankIssuesOf([], [Object.assign({ aspsp_name: "CaixaBank", status: "pending", accounts: [] }, x)])[0];
  assert.equal(!!de({}).corto, false);
  // Un banco nuevo al que solo le falta confirmar ya trae sus cuentas y su IBAN, y nunca ha leído nada.
  assert.equal(!!de({ iban: "ES00", accounts: [{ uid: "c1" }] }).corto, false);
  assert.equal(de({ last_sync: VU }).corto, true);
  // También si el aviso llega por la respuesta de la lectura, que no trae las cuentas.
  assert.equal(cli.bankIssuesOf([{ aspsp: "CaixaBank", ok: false, pending: true }], [fila({ status: "pending" })])[0].corto, true);
  assert.equal(!!cli.bankIssuesOf([{ aspsp: "CaixaBank", ok: false, expired: true }], [fila({ status: "expired" })])[0].corto, false);
});
t("el resultado de sincronizar tampoco le dice «no llegó a conectarse»", () => {
  const db = [fila({ status: "pending" })], links = [{ aspsp: "CaixaBank", ok: false, pending: true }];
  const out = cli.filasSyncBancos(S, links, db, [], [], cli.bankIssuesOf(links, db), []).join("\n");
  assert.match(out, /CaixaBank se ha desconectado/); assert.doesNotMatch(out, /no llegó a conectarse/);
});

// La página nueva puede abrirse con los idiomas de antes: el service worker los guarda por separado.
t("con los idiomas de la versión anterior no sale una clave cruda: se queda en el aviso de antes", () => {
  const db = [fila({ status: "pending" })], links = [{ aspsp: "CaixaBank", ok: false, pending: true }];
  for (const l of ["es", "en", "ca"]) {
    const quitadas = {}; for (const k of ["bk_noren", "bk_issue_corto", "bk_issue_corto_sub"]) { quitadas[k] = {}; for (const i of ["es", "en", "ca"]) { quitadas[k][i] = cli.__LANG[i][k]; delete cli.__LANG[i][k]; } }
    cli.__idioma(l);
    try {
      limpia(); sale(); falla(); assert.equal(ve([fila()], MIN), null, l);
      const is = cli.bankIssuesOf(links, db), x = cli.avisoBancoTxt(is[0]);
      const todo = [x.titulo, x.sub, x.cta, x.btn].concat(cli.filasSyncBancos(S, links, db, [], [], is, [])).join(" | ");
      assert.doesNotMatch(todo, /b[kp]_/, l); assert.equal(x.titulo, cli.tf("bk_issue_pending", { bank: "CaixaBank" }));
    } finally { for (const k in quitadas) for (const i in quitadas[k]) cli.__LANG[i][k] = quitadas[k][i]; cli.__idioma("es"); }
  }
});
t("al salir de la cuenta se va la marca: la siguiente no hereda el aviso", () => {
  sale([fila({ valid_until: null })]); cli.cloud.signOut();
  assert.equal(ve([fila({ valid_until: null })], 11 * MIN), null);
});

/* La foto de antes de salir y la mirada de después son ayudas: si esa lectura no contesta, ni frenan
   la salida al banco ni se comen el aviso. */
const nube = cli.cloud, antes = nube.bankConnect, reloj = cli.setTimeout;
const espera = async (nombre, fn) => { limpia(); try { await fn(); console.log("  ✓ " + nombre); } catch (e) { fallos++; console.error("  ✗ " + nombre + "\n      " + e.message); } };
const enSeguida = (p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("se quedó esperando")), 1500))]);
cli.setTimeout = (f, ms) => setTimeout(f, ms > 4000 ? 9e6 : ms / 50);
lector = () => new Promise(() => {});
await espera("la lectura no contesta: se sale igual al banco, y el segundo intento también", async () => {
  nube.bankConnect = async () => ({ url: "https://bank.invalid/" });
  for (let i = 0; i < 2; i++) assert.equal((await enSeguida(cli.bankConnectOnce("CaixaBank", "ES", quien))).url, "https://bank.invalid/");
});
await espera("la lectura no contesta tras el fallo: sale el aviso de siempre, una vez", async () => {
  sale(); let dicho = [];
  await enSeguida(new Promise((ok) => cli.bankAvisaFallo(S, (m) => { dicho.push(m); ok(); }, "genérico")));
  await new Promise((r) => setTimeout(r, 120)); assert.deepEqual(dicho, ["genérico"]);
});
// Fallo de red: la petición puede llegar después y cortar el enlace. Ni se afirma nada ni se da por fallada.
await espera("la petición se queda sin respuesta: aviso de siempre, aunque la fila siga viva al mirar", async () => {
  const red = Object.assign(new Error("Failed to send a request to the Edge Function"), { name: "FunctionsFetchError" });
  const f = fila({ valid_until: new Date(Date.now() + 30 * DIA).toISOString() }); lector = async () => [f];
  const di = (e) => enSeguida(new Promise((ok) => cli.bankAvisaFallo(S, ok, "genérico", e)));
  cli.bankRenuevaFuera(cli.bankRenuevaSale([f], "CaixaBank", Date.now(), "u1", "u1"));
  assert.equal(await di(red), "genérico"); assert.equal(cli.bankRenuevaMarca().f, undefined);
  assert.match(await di(new Error("bank")), /Sigue funcionando hasta/);
});
await espera("la lectura llega tarde: no deja marca ni repite el aviso", async () => {
  let suelta; lector = () => new Promise((ok) => { suelta = ok; });
  await enSeguida(cli.bankConnectOnce("CaixaBank", "ES", quien)); suelta([fila()]); await new Promise((r) => setTimeout(r, 20));
  assert.equal(falla(), false);
});

/* DOS VIAJES AL BANCO A LA VEZ: el error del primero llega con el segundo todavía en marcha. Decía
   «Revolut: No se ha renovado» de un Revolut que no había fallado. Van con dos bancos ACTIVOS: con el
   segundo sin conectar no había marca y el fallo no se veía. */
const relojApp = cli.Date; let ahora = T0;
cli.Date = class extends Date { constructor(...a) { super(...(a.length ? a : [ahora])); } static now() { return ahora; } };
cli.setTimeout = () => 0;
const caixa = fila(), revolut = fila({ aspsp_name: "Revolut", accounts: [{ uid: "r1" }] }), DOS = [caixa, revolut];
const S2 = { bankIssues: [], obAccounts: [{ aspsp: "CaixaBank", key: "c1" }, { aspsp: "Revolut", key: "r1" }], settings: {} };
const viaja = async (n, falla) => { lector = async () => DOS; nube.bankConnect = async () => { if (falla) throw falla; return { url: "https://bank.invalid/" }; }; return cli.bankConnectOnce(n, "ES", quien); };
const vuelveMal = (e, txt) => new Promise((ok) => cli.bankAvisaFallo(S2, ok, txt || "genérico", e));
const enCartera = (filas) => { const l = cli.bankNoRenovado(S2, filas || DOS, ahora, ahora, quien, cli.mcDataUidDe(quien)); return l ? l.aspsp_name : null; };
const carrera = (nombre, fn) => espera(nombre, async () => { limpia(); ahora = T0; quien = "u1"; await enSeguida(fn()); });

await carrera("★ el error de un banco llega con otro en marcha: aviso de siempre y no se acusa a ninguno", async () => {
  await viaja("CaixaBank"); ahora += 2 * MIN; await viaja("Revolut"); ahora += 1000;
  assert.equal(await vuelveMal(), "genérico"); assert.equal(enCartera(), null);
  // El segundo conserva su plazo: si a los diez minutos no ha vuelto, entonces sí se mira.
  ahora += 9 * MIN; assert.equal(enCartera(), null); ahora += 2 * MIN; assert.equal(enCartera(), "Revolut");
});
await carrera("★ la lectura de un fallo acaba después de salir a otro banco: se descarta", async () => {
  await viaja("CaixaBank"); let suelta; lector = () => new Promise((ok) => { suelta = ok; });
  const dicho = vuelveMal(); await new Promise((r) => setImmediate(r)); const tarde = suelta;
  ahora += 2 * MIN; await viaja("Revolut"); ahora += 11 * MIN; tarde(DOS);
  assert.equal(await dicho, "genérico");
});
await carrera("lo mismo, y el móvil atrasa su reloj entre medias: manda el intento, no la hora", async () => {
  await viaja("CaixaBank"); let suelta; lector = () => new Promise((ok) => { suelta = ok; });
  const dicho = vuelveMal(); await new Promise((r) => setImmediate(r)); const tarde = suelta;
  ahora -= 120 * MIN; await viaja("Revolut"); ahora += 11 * MIN; tarde(DOS);
  assert.equal(await dicho, "genérico");
});
await carrera("un solo viaje que falla sí dice su banco, y el que falla sin llegar a salir también", async () => {
  await viaja("CaixaBank"); ahora += MIN;
  assert.match(await vuelveMal(), /^⚠ CaixaBank: No se ha renovado\./); assert.equal(enCartera(), "CaixaBank");
  // Con otra salida pendiente, el que falla aquí mismo sigue siendo suyo: no depende de la vuelta.
  const e = await viaja("Revolut", new Error("el banco no responde")).then(() => null, (x) => x);
  assert.match(await vuelveMal(e), /^⚠ Revolut: No se ha renovado\./); assert.equal(enCartera(), "Revolut");
});
await carrera("antes de tener la dirección del banco nadie ha salido: un error que llega no es suyo", async () => {
  await viaja("CaixaBank"); ahora += MIN; let deja; nube.bankConnect = () => new Promise((ok) => { deja = ok; });
  const v = cli.bankConnectOnce("Revolut", "ES", quien); await new Promise((r) => setTimeout(r, 5));
  assert.equal(await vuelveMal(), "genérico"); assert.equal(enCartera(), null); deja({ url: "x" }); await v;
  limpia(); nube.bankConnect = () => new Promise((ok) => { deja = ok; });
  const w = cli.bankConnectOnce("Revolut", "ES", quien); await new Promise((r) => setTimeout(r, 5));
  assert.equal(await vuelveMal(), "genérico"); assert.equal(enCartera(), null); deja({ url: "x" }); await w;
});
await carrera("el mismo banco dos veces: el error puede ser del primer viaje, no se afirma nada del segundo", async () => {
  await viaja("CaixaBank"); ahora += 2 * MIN; await viaja("CaixaBank"); ahora += 1000;
  assert.equal(await vuelveMal(), "genérico"); assert.equal(enCartera(), null);
});
await carrera("un banco nuevo también es una salida: su error no se lo apunta el siguiente", async () => {
  await viaja("Banco Nuevo"); ahora += 2 * MIN; await viaja("Revolut"); ahora += 1000;
  assert.equal(await vuelveMal(), "genérico"); assert.equal(enCartera(), null);
});
await carrera("la duda dura un día", async () => {
  await viaja("CaixaBank"); ahora += DIA - MIN; await viaja("Revolut"); ahora += 2 * MIN;
  const otra = fila({ aspsp_name: "Revolut", accounts: [{ uid: "r1" }] }); lector = async () => [otra];
  assert.match(await vuelveMal(), /^⚠ Revolut: /);
});
await carrera("el servidor dice que la vuelta no es la de ahora: aviso de siempre", async () => {
  await viaja("CaixaBank"); const m = cli.bankCallbackErrorToast("state");
  assert.equal(await vuelveMal(null, m), m); assert.equal(cli.bankRenuevaMarca().f, undefined);
});
await carrera("éxito tardío: el del primero no cierra el segundo; el suyo, sí", async () => {
  await viaja("CaixaBank"); ahora += 2 * MIN; await viaja("Revolut");
  cli.bankRenuevaLlego("CaixaBank"); assert.equal(cli.bankRenuevaMarca().n, "Revolut");
  // El «ok» antiguo no dice de cuál es: decide la fecha de la fila.
  cli.bankRenuevaLlego(); ahora += 11 * MIN; assert.equal(enCartera(), "Revolut");
  assert.equal(enCartera([caixa, Object.assign({}, revolut, { valid_until: new Date(T0 + 90 * DIA).toISOString() })]), null);
  cli.bankRenuevaLlego("Revolut"); assert.equal(enCartera(), null);
  // El primero aún puede volver con error: tampoco se le carga al siguiente.
  await viaja("Revolut"); assert.equal(await vuelveMal(), "genérico");
  limpia(); await viaja("CaixaBank"); cli.bankRenuevaLlego(); assert.equal(cli.bankRenuevaMarca(), null);
});
await carrera("cerrar sesión con la marca puesta: ni banco ni titular se quedan, y el error tardío no pasa al siguiente", async () => {
  await viaja("CaixaBank"); await nube.signOut(); assert.deepEqual(Object.keys(cli.bankRenuevaMarca()), ["d"]);
  quien = "u2"; ahora += MIN; await viaja("Revolut"); ahora += 1000;
  assert.equal(await vuelveMal(), "genérico"); assert.equal(enCartera(), null);
  // La sesión puede cambiar sin pasar por ahí: la marca de uno no habla en la cuenta de otro.
  limpia(); await viaja("CaixaBank"); quien = "u3"; assert.equal(await vuelveMal(), "genérico"); assert.equal(enCartera(), null);
});
await carrera("cerrar sesión mientras se lee: se descarta", async () => {
  await viaja("CaixaBank"); let suelta; lector = () => new Promise((ok) => { suelta = ok; });
  const dicho = vuelveMal(); await new Promise((r) => setImmediate(r)); await nube.signOut(); suelta(DOS);
  assert.equal(await dicho, "genérico");
});
await carrera("cuenta la hora en que se pidió la lectura, no la de la respuesta", async () => {
  await viaja("CaixaBank"); let suelta; lector = () => new Promise((ok) => { suelta = ok; });
  const dicho = vuelveMal(); await new Promise((r) => setImmediate(r));
  // El mismo intento vuelve a fallar mientras se lee: estas filas son de antes de ese fallo.
  ahora += MIN; cli.bankRenuevaFalla(cli.bankRenuevaMarca().i, ahora); suelta(DOS);
  assert.equal(await dicho, "genérico");
});
await carrera("sin sitio para guardar la salida, no vale la marca del viaje anterior", async () => {
  await viaja("CaixaBank"); ahora += 2 * MIN; const pon = cli.localStorage.setItem;
  cli.localStorage.setItem = () => { throw new Error("lleno"); };
  try { await viaja("Revolut"); } finally { cli.localStorage.setItem = pon; }
  assert.equal(await vuelveMal(), "genérico"); ahora += 11 * MIN; assert.equal(enCartera(), null);
});
/* DOS CARTERAS EN LA MISMA SESIÓN: quien comparte cartera pasa de la suya a la compartida, o al revés, sin
   salir. El mismo banco con la misma fecha en las dos, y el intento de una salía en la otra. */
const YO = "00000000-0000-4000-8000-000000000001", ELLA = "00000000-0000-4000-8000-000000000002", OTRA = "00000000-0000-4000-8000-000000000003";
const TABLA = { [YO]: [fila({ accounts: [{ uid: "mia" }] })], [ELLA]: [fila({ accounts: [{ uid: "suya" }] })], [OTRA]: [fila({ accounts: [{ uid: "otra" }] })] };
const SC = { bankIssues: [], obAccounts: ["mia", "suya", "otra"].map((key) => ({ aspsp: "CaixaBank", key })), settings: {} };
const pasaA = (du) => cli.mcDatosRecordar(quien, du);
const lee = async () => { const t = ahora, x = await cli.bankFilasDe(); return () => { const l = cli.bankNoRenovado(SC, x.r, ahora, t, x.u, x.o); return l ? l.accounts[0].uid : null; }; };
const mira = async () => (await lee())();
const fallo = () => new Promise((ok) => cli.bankAvisaFallo(SC, ok, "genérico"));
const cartera = (nombre, de, fn) => carrera(nombre, async () => {
  quien = YO; for (const u of [YO, ELLA, OTRA]) cli.mcDatosRecordar(u, u);
  pasaA(de); lector = async (du) => TABLA[du] || []; nube.bankConnect = async () => ({ url: "https://bank.invalid/" });
  await fn(() => cli.bankConnectOnce("CaixaBank", "ES", quien));
});
for (const [n, de, a, uid] of [["de la mía a la compartida", YO, ELLA, "mia"], ["de la compartida a la mía", ELLA, YO, "suya"]]) {
  await cartera("★ " + n + ", y no vuelve del banco: el aviso no sale en la otra", de, async (sale) => {
    await sale(); pasaA(a); ahora += 11 * MIN; assert.equal(await mira(), null);
    // Al volver a la suya sí es verdad, y ahí se dice.
    pasaA(de); assert.equal(await mira(), uid);
  });
  await cartera("★ " + n + ", y el error llega tarde: aviso de siempre y no se marca ningún banco", de, async (sale) => {
    await sale(); pasaA(a); ahora += MIN; assert.equal(await fallo(), "genérico");
    assert.equal(cli.bankRenuevaMarca().f, undefined); assert.equal(await mira(), null);
  });
  await cartera("★ " + n + " con Cartera abierta: lo leído antes tampoco vale", de, async (sale) => {
    await sale(); ahora += 11 * MIN; const ve = await lee(); assert.equal(ve(), uid); pasaA(a); assert.equal(ve(), null);
  });
  await cartera("★ " + n + " mientras se lee el fallo: se descarta", de, async (sale) => {
    await sale(); ahora += MIN; let suelta; lector = (du) => new Promise((ok) => { suelta = () => ok(TABLA[du]); });
    const dicho = fallo(); await new Promise((r) => setImmediate(r)); pasaA(a); suelta(); assert.equal(await dicho, "genérico");
  });
  // Ida y vuelta mientras se lee: al empezar y al acabar es la misma cartera, pero las filas son de la otra.
  await cartera("★ " + n + " y vuelta a mitad de lectura: manda de quién se pidieron las filas", de, async (sale) => {
    await sale(); ahora += 11 * MIN; pasaA(a); let suelta; lector = (du) => new Promise((ok) => { suelta = () => ok(TABLA[du]); });
    const v = lee(); await new Promise((r) => setImmediate(r)); pasaA(de); suelta(); assert.equal((await v)(), null);
  });
  await cartera("★ " + n + " mientras se prepara la salida: no sale, y no se le apunta a ninguna", de, async (sale) => {
    let suelta; lector = (du) => new Promise((ok) => { suelta = () => ok(TABLA[du]); });
    const v = sale(); await new Promise((r) => setImmediate(r)); pasaA(a); suelta(); assert.equal((await v.catch((e) => e)).code, "cartera"); assert.equal(cli.bankRenuevaMarca(), null); lector = async (du) => TABLA[du];
    ahora += 11 * MIN; assert.equal(await mira(), null); assert.equal(await fallo(), "genérico"); pasaA(de); assert.equal(await mira(), null);
  });
  // Al tocar y al salir es la misma cartera, pero las filas de en medio son de la otra: el intento no es de ella.
  await cartera("★ " + n + " y vuelta mientras se prepara la salida: no se le apunta a la otra", de, async (sale) => {
    let suelta; lector = (du) => new Promise((ok) => { suelta = () => ok(TABLA[du]); });
    const v = sale(); pasaA(a); await new Promise((r) => setImmediate(r)); pasaA(de); suelta(); await v; lector = async (du) => TABLA[du];
    ahora += 11 * MIN; pasaA(a); assert.equal(await mira(), null); assert.equal(await fallo(), "genérico");
  });
}
await cartera("★ sin saber de quién son los datos no se dice nada, y al saberlo sí", YO, async (sale) => {
  await sale(); cli.mcDatosRecordar(YO, null); ahora += MIN; assert.equal(await fallo(), "genérico"); assert.equal(cli.bankRenuevaMarca().f, undefined);
  ahora += 10 * MIN; assert.equal(await mira(), null); pasaA(YO); assert.equal(await mira(), "mia");
});
await cartera("★ sin saberlo no se sale, ni se le apunta a nadie después", YO, async (sale) => {
  cli.mcDatosRecordar(YO, null); assert.equal((await sale().catch((e) => e)).code, "cartera"); ahora += 11 * MIN;
  for (const du of [YO, ELLA]) { pasaA(du); assert.equal(await mira(), null); assert.equal(await fallo(), "genérico"); }
});
await cartera("★ una marca de antes de este arreglo, sin dueño: nada", YO, async (sale) => {
  await sale(); const m = cli.bankRenuevaMarca(); delete m.o; guardado.set("mc_bk_renueva", JSON.stringify(m));
  ahora += 11 * MIN; assert.equal(await mira(), null); assert.equal(await fallo(), "genérico"); assert.equal(cli.bankRenuevaMarca().f, undefined);
});
await cartera("en la compartida, sin cambiar: el aviso sale igual que siempre", ELLA, async (sale) => {
  await sale(); ahora += MIN; assert.match(await fallo(), /CaixaBank: No se ha renovado/); assert.equal(await mira(), "suya");
});
await cartera("otra persona en el mismo móvil, aunque mire la misma cartera: nada", ELLA, async (sale) => {
  await sale(); ahora += 11 * MIN; for (const du of [OTRA, ELLA]) { quien = OTRA; pasaA(du); assert.equal(await mira(), null); assert.equal(await fallo(), "genérico"); }
});
await cartera("cerrar sesión en una cartera y entrar en la otra: nada", YO, async (sale) => {
  await sale(); await nube.signOut(); pasaA(ELLA); ahora += 11 * MIN; assert.equal(await mira(), null); assert.equal(await fallo(), "genérico");
});
await cartera("sale en una y vuelve a salir en la otra: el error no se sabe de cuál es", YO, async (sale) => {
  await sale(); pasaA(ELLA); ahora += 2 * MIN; await sale(); ahora += 1000; assert.equal(await fallo(), "genérico"); assert.equal(await mira(), null);
  ahora += 11 * MIN; assert.equal(await mira(), "suya");
});
/* «Empezar de nuevo»: el servidor no contestó y el candado seguía echado hasta recargar. */
await carrera("empezar de nuevo: el intento colgado ni sale al banco ni suelta el candado del nuevo", async () => {
  lector = async () => DOS; const deja = []; nube.bankConnect = () => new Promise((ok) => { deja.push(ok); });
  const un = (x) => new Promise((r) => setTimeout(r, x || 5));
  const uno = cli.bankConnectOnce("CaixaBank", "ES", quien).then(() => "sale", (e) => e.code); await un();
  assert.equal(await cli.bankConnectOnce("CaixaBank", "ES", quien).catch((e) => e.code), "busy");
  const dos = cli.bankConnectOnce("CaixaBank", "ES", quien, true); await un();
  assert.equal(deja.length, 2);
  deja[0]({ url: "viejo" }); assert.equal(await uno, "no");
  assert.equal(await cli.bankConnectOnce("CaixaBank", "ES", quien).catch((e) => e.code), "busy", "el nuevo sigue en marcha");
  deja[1]({ url: "nuevo" }); assert.equal((await dos).url, "nuevo");
  nube.bankConnect = async () => ({ url: "otro" });
  assert.equal((await cli.bankConnectOnce("CaixaBank", "ES", quien)).url, "otro", "al contestar el nuevo, libre");
});
await carrera("empezar de nuevo antes de pedir nada: el primero no llega a llamar al servidor", async () => {
  let lee, veces = 0; lector = () => new Promise((ok) => { lee = ok; }); nube.bankConnect = async () => { veces++; return { url: "x" }; };
  const uno = cli.bankConnectOnce("CaixaBank", "ES", quien).then(() => "sale", (e) => e.code); await new Promise((r) => setTimeout(r, 5));
  const lee1 = lee; lector = async () => DOS;
  await cli.bankConnectOnce("CaixaBank", "ES", quien, true); lee1(DOS);
  assert.equal(await uno, "no"); assert.equal(veces, 1);
});
cli.Date = relojApp;
nube.bankConnect = antes; cli.setTimeout = reloj;

if (fallos) { console.error(fallos + " fallo(s)"); process.exit(1); }
console.log("bancos-no-renovado: OK");

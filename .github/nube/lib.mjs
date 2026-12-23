// Renovar un banco que FUNCIONA no lo toca hasta tener el permiso nuevo guardado (23/12/2026).
// Antes, pulsar «Renovar» ya dejaba el enlace en `pending`: si el banco fallaba, o la vuelta no se
// confirmaba, se paraban saldo y movimientos de un permiso al que le quedaban semanas.
// Handlers REALES de bank-connect, bank-callback, bank-confirm, bank-disconnect y bank-sync sobre
// la misma tabla sintética; Enable Banking es un doble que rechaza lo que no se espera. Sin red.
import assert from "node:assert/strict";
// REN = arbol con las funciones que se subirian (tres ramas claude/renovar-prod-*) y las pruebas.
const REN = process.env.REN; if (!REN) throw new Error("falta REN");
// Dos carteras y la misma sesion: el titular de TIT ve tambien la de PAR. Los datos de otro van por uuid.
export const TIT = "11111111-1111-4111-8111-111111111111", PAR = "22222222-2222-4222-8222-222222222222";
export const duenoDe = (m) => { const d = JSON.parse(m.st.mc_datos_dueno || "{}")[m.user]; return { du: d || m.user, sabe: !!d }; };
const { E, Entrada, CONNECT: CONNECT_N, CALLBACK: CALLBACK_N, SYNC, baseDatos, handlerSrc, read, FakeDate, reloj, banco, llama, MS, DAY } = await import("file:///" + REN + "/tests/helpers/banco-sintetico.mjs");

const CONFIRM_N = handlerSrc(read("supabase/functions/bank-confirm/index.ts"));
const DISCONNECT_N = handlerSrc(read("supabase/functions/bank-disconnect/index.ts"));
import { execFileSync } from "node:child_process";
// De una sola vez, fuera del repo: mezcla las funciones publicadas (su SHA real, una a una) con las nuevas.
const PUB = { "bank-connect": "eff0c5a88", "bank-disconnect": "eff0c5a88", "bank-confirm": "eff0c5a88", "bank-callback": "f2221405e" };
const vieja = (f, ...v) => handlerSrc(execFileSync("git", ["-C", process.env.REPO || process.cwd(), "show", PUB[f] + ":supabase/functions/" + f + "/index.ts"], { encoding: "utf8" }), ...v);
const V = { connect: vieja("bank-connect"), callback: vieja("bank-callback", read("supabase/functions/bank-callback/reconnect.ts")), confirm: vieja("bank-confirm"), disconnect: vieja("bank-disconnect") };
const N = { connect: CONNECT_N, callback: CALLBACK_N, confirm: CONFIRM_N, disconnect: DISCONNECT_N };
let CONNECT, CALLBACK, CONFIRM, DISCONNECT;
const usa = (m) => { CONNECT = m.connect; CALLBACK = m.callback; CONFIRM = m.confirm; DISCONNECT = m.disconnect; };
const IBAN = "ES" + "0".repeat(22), OTRO = "ES" + "1".repeat(22);
const cuentaEB = (uid, iban = IBAN) => ({ uid, account_id: { iban }, currency: "EUR" });
const iso = (ms) => new Date(ms).toISOString();
const MIN = 60000;
let pass = 0;
async function t(name, fn) { reloj.ms = MS; await fn(); pass++; console.log("  ok " + name); }

const ENV = { SUPABASE_URL: "https://sb.invalid", APP_URL: "https://app.invalid/" };
const deno = (onServe) => ({ serve: onServe, env: { get: (k) => ENV[k] } });

function vivo(extra = {}) {
  return Object.assign({
    id: "L1", user_id: TIT, aspsp_name: "CaixaBank", aspsp_country: "ES", status: "active", state: null,
    session_id: "enc:v1:vieja", account_uid: "cx", iban: IBAN, state_issued_at: iso(MS - 30 * DAY),
    valid_until: iso(MS + 59 * DAY), last_sync: iso(MS - DAY), renov_issued_at: null, renov: null,
    accounts: [{ uid: "cx", iban: IBAN, name: null, currency: "EUR", hash: null }],
  }, extra);
}
// Lo que hace que el banco siga entrando. `state` y la marca de la renovación pueden cambiar; esto no.
const FUNCIONA = ["status", "session_id", "account_uid", "iban", "accounts", "valid_until", "last_sync", "state_issued_at"];
const foto = (r) => JSON.stringify(FUNCIONA.map((c) => r[c]));

/** Banco sintético: sesiones creadas y revocadas. `falla` tira el /auth. */
function proveedor({ accounts = [cuentaEB("nuevo")], falla = false, validUntil = iso(MS + 80 * DAY), get } = {}) {
  const p = { creadas: [], revocadas: [], auth: 0, trasCanje: null };
  p.api = async (_jwt, path, init) => {
    if (path === "/auth") { p.auth++; if (falla) throw new Error("EB 503"); return { url: "https://bank.invalid/login" }; }
    if (path === "/sessions") {
      const id = "S" + (p.creadas.length + 1); p.creadas.push(id);
      if (p.trasCanje) await p.trasCanje();
      return { session_id: id, accounts, ...(validUntil ? { access: { valid_until: validUntil } } : {}) };
    }
    if (init?.method === "DELETE") { p.revocadas.push(decodeURIComponent(path.split("/")[2])); return {}; }
    if (get) return get();
    return { accounts };
  };
  return p;
}
const claro = (s) => String(s || "").replace(/^enc:v1:/, "");
const revocar = (p) => async (id) => { await p.api("jwt", "/sessions/" + encodeURIComponent(claro(id)), { method: "DELETE" }); return { ok: true }; };

async function conecta(rows, p, body = {}, { user = TIT, ...opts } = {}) {
  let h;
  new Function("Deno", "createClient", "ebApi", "ebConfig", "ebFailure", "jsonResp", "makeJWT", "withCors", "Date", "revocarSesionGuardada", CONNECT)(
    deno((f) => { h = f; }), () => baseDatos(rows, { user, ...opts }), p.api, () => ({}), E.ebFailure, E.jsonResp, async () => "jwt", (f) => f, FakeDate, revocar(p));
  const res = await h(new Request("https://sb.invalid/functions/v1/bank-connect", { method: "POST", body: JSON.stringify({ aspsp_name: "CaixaBank", ...body }) }));
  return { status: res.status, body: await res.json(), state: rows.find((r) => r.aspsp_name === "CaixaBank")?.state };
}
async function vuelve(rows, p, state, { error = false, ...opts } = {}) {
  let h;
  new Function("Deno", "createClient", "ebApi", "ebConfig", "makeJWT", "encryptSessionId", "CallbackFallo", "codigoCallback", "codigoNolink", "Date", "console", "setTimeout",
    "CONFIRM_PREFIX", "huellaConfirmacion", "nuevoTokenConfirmacion", "stateConConfirmacion", "revocarSesionEB", CALLBACK)(
    deno((f) => { h = f; }), () => baseDatos(rows, opts), p.api, () => ({}), async () => "jwt", async (id) => (id ? "enc:v1:" + id : null),
    Entrada.CallbackFallo, Entrada.codigoCallback, Entrada.codigoNolink, FakeDate, { error() {} }, (f) => setTimeout(f, 0),
    Entrada.CONFIRM_PREFIX, Entrada.huellaConfirmacion, Entrada.nuevoTokenConfirmacion, Entrada.stateConConfirmacion, revocar(p));
  const res = await h(new Request("https://sb.invalid/functions/v1/bank-callback?" + (error ? "error=access_denied" : "code=x") + "&state=" + encodeURIComponent(state)));
  assert.equal(res.status, 302);
  const loc = new URL(res.headers.get("location"));
  return { loc, msg: loc.searchParams.get("msg"), token: loc.searchParams.get("t") || loc.searchParams.get("confirm") };
}
async function confirma(rows, token, { user = TIT, ...opts } = {}) {
  let h;
  new Function("Deno", "createClient", "jsonResp", "withCors", "confirmacionCaducada", "huellaConfirmacion", "Date", "console", CONFIRM)(
    deno((f) => { h = f; }), () => baseDatos(rows, { user, ...opts }), E.jsonResp, (f) => f, Entrada.confirmacionCaducada, Entrada.huellaConfirmacion, FakeDate, { error() {} });
  const res = await h(new Request("https://sb.invalid/functions/v1/bank-confirm", { method: "POST", body: JSON.stringify({ token }) }));
  return { status: res.status, body: await res.json() };
}
async function quita(rows, p, opts = {}) {
  let h;
  new Function("Deno", "createClient", "ebApi", "ebConfig", "ebFailure", "jsonResp", "makeJWT", "decryptSessionId", "withCors", "revocarSesionGuardada", DISCONNECT)(
    deno((f) => { h = f; }), () => baseDatos(rows, { user: TIT, ...opts }), p.api, () => ({}), E.ebFailure, E.jsonResp, async () => "jwt", async (x) => claro(x), (f) => f, revocar(p));
  const res = await h(new Request("https://sb.invalid/functions/v1/bank-disconnect", { method: "POST", body: JSON.stringify({ aspsp_name: "CaixaBank" }) }));
  return res.status;
}

// ---------------------------------------------------------------- LA APP (codigo real de cada version)
import os from "node:os"; try { os.setPriority(os.constants.priority.PRIORITY_LOW); } catch {}
import fs from "node:fs"; import vm from "node:vm";
const COLS = ["aspsp_name", "aspsp_country", "iban", "status", "valid_until", "last_sync", "accounts"];
export const SERV = { hoy: V, nuevo: N };
export { usa, conecta, vuelve, confirma, quita, proveedor, vivo, cuentaEB, iso, reloj, MS, DAY, MIN, IBAN, OTRO, foto };
let vuelo = 0; const dentro = async (p) => { vuelo++; try { return await p; } finally { vuelo--; } };
import { createHash } from "node:crypto"; // la huella, sin otro hilo: asi ninguna respuesta se cuela en el paso siguiente
globalThis.crypto.subtle.digest = async (_a, d) => { const h = createHash("sha256").update(new Uint8Array(d.buffer || d, d.byteOffset || 0, d.byteLength)).digest(); return h.buffer.slice(h.byteOffset, h.byteOffset + h.length); };
const tic = async (n = 12) => { for (let i = 0; i < n || vuelo; i++) await new Promise((r) => setImmediate(r)); };
export const copia = (x) => JSON.parse(JSON.stringify(x));
/** Lectura del banco con el bank-sync real: dos movimientos y 100 EUR por cuenta. */
export async function lee(rows, user = TIT, falla = null) {
  const dia = iso(reloj.ms).slice(0, 10);
  const bank = { reply: (uid) => ({ transactions: [1, 2].map((i) => ({ entry_reference: uid + i, booking_date: dia, value_date: dia, status: "BOOK", transaction_amount: { amount: String(i) }, credit_debit_indicator: "DBIT", creditor: { name: "Compra " + i } })) }) };
  return (await llama(SYNC, rows, bank, { recoverGaps: true }, falla, { user })).data;
}
export async function version(DIR, { cambia = (x) => x, idioma = (x) => x } = {}) {
  const L = await import("file:///" + DIR + "/scripts/load-pure-logic.mjs");
  const html = fs.readFileSync(DIR + "/public/index.html", "utf8"), main = cambia(fs.readFileSync(DIR + "/src/modules/11-app-main.js", "utf8").replaceAll("\r\n", "\n"));
  const corte = main.slice(main.indexOf("  const limpiaCartelReconectado=function(){"), main.indexOf("  const handleGoto=function(g){"));
  const goto1 = main.slice(main.indexOf("  const handleGoto=function(g){"), main.indexOf("    // APK ANTES que el gen")) + "  };\n";
  const rec = main.slice(main.indexOf("  const reconnectBank=function(aspsp){")), recon = rec.slice(0, rec.indexOf("\n  };") + 5);
  assert.ok(corte.length > 500 && goto1.length > 300 && recon.length > 200);
  const W = { m: null };              // el movil que esta usando esta version ahora mismo
  const ls = { getItem: (k) => (k in W.m.st ? W.m.st[k] : null), setItem: (k, v) => { W.m.st[k] = String(v); }, removeItem: (k) => { delete W.m.st[k]; } };
  const auth = [];
  const sb = {
    auth: { getSession: async () => ({ data: { session: W.m.ses() } }), signOut: async () => ({ error: null }), onAuthStateChange: (f) => { auth.push(f); return { data: { subscription: { unsubscribe() {} } } }; } },
    functions: { invoke: (fn, { body }) => { const m = W.m; return (async () => {
      m.cuerpos.push(fn); let r;
      if (m.red.fn === "mudo") return new Promise(() => {});
      if (m.red.fn === "caida") return { data: null, error: Object.assign(new Error("Failed to send"), { name: "FunctionsFetchError" }) };
      if (m.red.fn === "tarde") { m.tarde = () => dentro(conecta(m.rows, m.p, body, { user: duenoDe(m).du })); return { data: null, error: Object.assign(new Error("Failed to send"), { name: "FunctionsFetchError" }) }; }
      if (fn === "bank-connect") { const c = await dentro(conecta(m.rows, m.p, body, { user: duenoDe(m).du })); r = { status: c.status, body: c.body }; }
      else if (fn === "bank-confirm") r = await dentro(confirma(m.rows, body.token, { user: duenoDe(m).du }));
      else throw new Error("no esperada " + fn);
      return r.status === 200 ? { data: r.body, error: null } : { data: null, error: Object.assign(new Error("non-2xx"), { name: "FunctionsHttpError" }) };
    })(); } },
    from: (tabla) => { assert.equal(tabla, "bank_links"); const m = W.m; return { select(c) { const cols = c.split(","); assert.ok(cols.every((x) => COLS.includes(x)), "columna sin permiso");
      let f = () => true; const q = { eq(k, v) { f = (r) => r[k] === v; return q; }, then: (a, b) => { m.lecturas++;
        const da = () => ({ data: m.rows.filter((r) => r.user_id === m.user || m.user === TIT).filter(f).map((r) => Object.fromEntries(cols.map((k) => [k, structuredClone(r[k])]))), error: null });
        const x = m.red.tabla; if (x === "mudo") return new Promise(() => {}).then(a, b);
        if (x === "caida") return Promise.resolve({ data: null, error: new Error("Failed to fetch") }).then(a, b);
        if (typeof x === "number") return new Promise((ok) => m.relojes.push({ at: reloj.ms + x, f: () => ok(da()) })).then(a, b);
        return Promise.resolve(da()).then(a, b); } }; return q; } }; },
  };
  // React minimo: huecos de estado y efectos de verdad, para montar el aviso de Cartera.
  let R = null; const ev = {}; const on = (n, f) => { (ev[n] = ev[n] || []).push(f); }, off = (n, f) => { ev[n] = (ev[n] || []).filter((x) => x !== f); };
  const React = { createElement: (type, props, ...k) => ({ type, props: props || {}, k }), Component: class {}, memo: (f) => f, Fragment: "F", useDeferredValue: (v) => v,
    useState: (i) => { if (!R) return [typeof i === "function" ? i() : i, () => {}]; const r = R, n = r.i++; if (!(n in r.s)) r.s[n] = typeof i === "function" ? i() : i; return [r.s[n], (v) => { r.s[n] = typeof v === "function" ? v(r.s[n]) : v; }]; },
    useEffect: (f) => { if (!R) return; const n = R.i++; if (!(n in R.s)) { R.s[n] = 1; R.fx.push(f); } }, useLayoutEffect: () => {}, useRef: (v) => ({ current: v }), useMemo: (f) => f(), useCallback: (f) => f };
  const box = L.createLogicSandbox({ React, localStorage: ls, sessionStorage: ls, URLSearchParams, Headers, Date: FakeDate, structuredClone, CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } },
    setTimeout: (f, ms) => { const m = W.m; if (!m) return 0; m.relojes.push({ at: reloj.ms + (ms || 0), f, id: ++m.nt }); return m.nt; }, clearTimeout: (id) => { if (W.m) W.m.relojes = W.m.relojes.filter((x) => x.id !== id); },
    fetch: async () => ({ ok: true, text: async () => 'x "confirm:" x' }), _mcOtaBASE: "https://x.invalid/" });
  Object.assign(box.window, { localStorage: ls, supabase: { createClient: () => sb }, addEventListener: on, removeEventListener: off, dispatchEvent: (e) => (ev[e.type] || []).slice().forEach((f) => f(e)) });
  Object.assign(box.document, { addEventListener: on, removeEventListener: off, visibilityState: "visible" });
  let src = cambia(L.extractPureLogicSource(html).replaceAll("\r\n", "\n"));
  src += `\n;globalThis.__app=function(W){ const stateRef={get current(){return W.m.state;}}, sessionRef={get current(){return W.m.ses();}}, bankJustConnected={current:false};
    const set=function(f){ W.m.state=f(W.m.state); }, showToast=function(m){ W.m.toasts.push(m); }, runBankSync=function(){ W.m.syncs++; return Promise.resolve(); }, runBrokerSync=runBankSync, vueltaDelBanco=function(){};
    const state=new Proxy({}, { get:(_,k)=>W.m.state[k] });
    ${corte}\n${goto1}\n${recon}
    return {reconnectBank:reconnectBank, handleGoto:handleGoto, confirma:vueltaBancoConfirma, ok:vueltaBancoOk, error:function(m){ ${main.includes("falloBanco(bankCallbackErrorToast(params") ? "falloBanco" : "showToast"}(bankCallbackErrorToast(m)); }}; };
    globalThis.__cloud=cloud; globalThis.__pag=function(){ _bankConnectBusy=null; }; globalThis.__cad=AvisosCaducidadBanco; globalThis.__txt=avisoBancoTxt; globalThis.__lang=function(l){ CURLANG=l; }; globalThis.__LANG=LANG;`;
  vm.runInNewContext(src, box); idioma(box.__LANG);
  W.m = { st: {}, relojes: [], nt: 0, ses: () => ({ user: { id: TIT }, access_token: "x" }) };
  if (typeof box.__cloud.init === "function") box.__cloud.init();
  const ui = box.__app(W);
  const X = { DIR, box, W, ui, auth };
  /** Todo lo que sale en Cartera sobre bancos: avisos del estado y los de caducidad/renovacion, con su texto. */
  X.cartera = async (m, { vuelveAVer = false } = {}) => { W.m = m;
    if (!m.R || m.R.v !== X) m.R = { v: X, s: [], i: 0, fx: [] };
    const pinta = () => { R = m.R; R.i = 0; const e = box.__cad({ state: m.state, onReconnect: () => {} }); R = null; return e; };
    pinta(); m.R.fx.splice(0).forEach((f) => f()); if (vuelveAVer) (ev.visibilitychange || []).slice().forEach((f) => f());
    await X.calma(m); const e = pinta(), ex = (e.props.issues || []);
    return [...(m.state.bankIssues || []), ...ex].map((i) => { const x = box.__txt(i); return { b: i.aspsp, k: i.kind, corto: !!i.corto, t: x.titulo, s: x.sub, btn: x.btn, link: i.link }; }); };
  X.calma = async (m) => { W.m = m; await tic(); };
  X.pasa = async (m, ms) => { W.m = m; const fin = reloj.ms + ms; for (;;) { await tic(); const q = m.relojes.filter((x) => x.at <= fin).sort((a, b) => a.at - b.at)[0]; if (!q) break; m.relojes.splice(m.relojes.indexOf(q), 1); reloj.ms = Math.max(reloj.ms, q.at); q.f(); } reloj.ms = fin; await tic(); };
  X.pagina = (m) => { W.m = m; m.relojes = []; m.R = null; Object.keys(ev).forEach((k) => { if (k.startsWith("mc-") || k === "visibilitychange") ev[k] = []; }); box.location.href = "https://test/"; box.__pag(); };
  /** Pulsa Reconectar/Renovar en Cartera. Dice si salio al banco. */
  X.pulsa = async (m, banco = "CaixaBank", espera = 4000) => { W.m = m; box.location.href = "https://test/"; ui.reconnectBank(banco); await tic(20); await X.pasa(m, espera); return box.location.href === "https://bank.invalid/login"; };
  X.vuelta = async (m, v, apk) => { W.m = m; const q = v.loc.searchParams, b = q.get("bank");
    if (apk) { const c = q.get("confirm") || (b === "confirm" && q.get("t")); ui.handleGoto(c ? "bank|error|confirm:" + c : b === "ok" || q.get("ok") ? "bank|ok" : "bank|error|" + (q.get("msg") || "")); }
    else if (b === "ok") ui.ok(); else if (b === "confirm") ui.confirma(q.get("t")); else ui.error(q.get("msg") || "");
    await tic(20); await X.pasa(m, 4000); };
  /** Lo que hace runBankSync con la respuesta real de bank-sync y las filas. */
  X.sync = async (m, falla = null) => { W.m = m; if (m.red.tabla || m.red.fn) return false; const d = await lee(m.rows, duenoDe(m).du, falla), db = await box.__cloud.bankLinks(); await tic();
    const prev = m.state, r = box.applyBankBalances(prev, d.links);
    m.state = Object.assign({}, r.state, { hasBankLink: d.links.length ? true : prev.hasBankLink, bankIssues: box.bankIssuesTrasLeer(prev.bankIssues, d.links, db) });
    if (box.window.dispatchEvent) box.window.dispatchEvent({ type: "mc-bank-links-changed" }); return d; };
  /** La misma sesion pasa a ver otra cartera (o deja de saberse cual es: null). */
  X.pasaA = async (m, du) => { W.m = m; assert.equal(typeof box.mcDatosRecordar, "function"); box.mcDatosRecordar(m.user, du); await tic(); };
  X.sale = async (m) => { W.m = m; await box.__cloud.signOut(); await tic(); };
  return X;
}
export function movil(rows, p, extra = {}) {
  const m = Object.assign({ rows, p, st: { mc_datos_dueno: JSON.stringify({ [TIT]: TIT, [PAR]: PAR }) }, user: TIT, red: {}, relojes: [], nt: 0, toasts: [], cuerpos: [], lecturas: 0, syncs: 0, state: copia(estado0()) }, extra);
  m.ses = () => ({ user: { id: m.user }, access_token: "x" }); return m;
}
export const estado0 = () => ({ accounts: [{ id: "cx", ent: "caixabank", role: "ambos", value: 1000, bankIban: IBAN }], investments: [], fixed: [], debts: [], goals: [], oneoffs: [], flows: [], expenses: [], bankTx: [], deleted: [], assets: [], aportaciones: [], obAccounts: [], budget: 500, settings: { expenseBanks: ["caixabank"] }, bankIssues: [], hasBankLink: true });

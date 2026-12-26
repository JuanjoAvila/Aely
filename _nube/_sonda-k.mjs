import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  CLIENTES, DAY, Demand, FLOOR, MS, NOW, Reconnect, SYNC, WINDOW, acuseDe, banco, conecta, cuenta, day, haceDias, handlerSrc, limpio,
  llama, movil, read, recibe, reloj, vuelve, ctx} from "./helpers/banco-sintetico.mjs";

// Reconectar un banco conserva el cursor (decisión del 11/10/2026). Los tres handlers REALES
// (`bank-connect`, `bank-callback`, `bank-sync`) contra el importador real del cliente: lo que
// se mira es qué acaba guardado en el móvil después de reconectar.
// Antes `bank-callback` ponía `last_sync` a null y lo que el banco apuntó entre la última
// sincronización y la reconexión, si caía antes de la ventana de siempre, no se pedía nunca.

// Lo que entrega Enable Banking en POST /sessions. El `uid` es de la sesión: una autorización
// nueva trae OTRO para la misma cuenta. Lo que no cambia es el IBAN (o el hash).
const cuentaEB = (uid, iban, extra) => Object.assign({ uid, account_id: { iban }, currency: "EUR" }, extra);
const sesion = (id, cuentas) => ({ session_id: id, accounts: cuentas });
const IBAN_A = "ES7620770024003102575766", IBAN_B = "ES9121000418450200051332", IBAN_C = "ES6000491500051234567892";

// Banco conectado por primera vez hace 70 días y leído por última vez hace `gap`.
async function conectado(gap, cuentas = [cuentaEB("cx", IBAN_A)], aspsp = "CaixaBank", tabla = []) {
  reloj.ms = MS - 70 * DAY;
  const state = await conecta(tabla, aspsp);
  assert.equal(await vuelve(tabla, state, sesion("s1", cuentas)), "https://app.invalid/?bank=ok");
  const link = tabla.find((r) => r.aspsp_name === aspsp);
  assert.equal(link.status, "active");
  assert.equal(link.last_sync, null, "la primera vez no hay cursor que conservar");
  assert.equal(link.state, null, "el state se gasta");
  link.last_sync = gap == null ? null : haceDias(gap);
  reloj.ms = MS;
  return { tabla, link };
}
// El permiso caduca y el usuario vuelve a autorizar el MISMO banco, un minuto antes de «ahora».
// Con `--vivo` el permiso NO ha caducado: se renueva un enlace que funciona y, hasta tener el nuevo,
// nada de lo suyo cambia (23/12). Las mismas pruebas tienen que valer en los dos casos.
// `get` es lo que responde GET /sessions/{id} cuando el POST vuelve sin cuentas (ver `vuelve`).
const VIVO = process.argv.includes("--vivo");
const PULSADO = VIVO ? "active" : "pending";
async function reconecta(tabla, cuentas, aspsp = "CaixaBank", cuando = MS - 60000, get = undefined) {
  reloj.ms = cuando;
  const antes = tabla.find((r) => r.aspsp_name === aspsp);
  const id = antes && antes.id;
  if (antes && !VIVO) antes.status = "expired";
  const state = await conecta(tabla, aspsp);
  const link = tabla.find((r) => r.aspsp_name === aspsp);
  if (id) assert.equal(link.id, id, "reconectar no crea otra fila: es el mismo enlace");
  assert.equal(link.status, id ? PULSADO : "pending");
  const url = await vuelve(tabla, state, sesion("s2", cuentas), get);
  reloj.ms = MS;
  return { link, url };
}
// Pulsa hasta que el cursor llega a «ahora».
async function pulsa(tabla, link, bank, state, tipo, src = SYNC) {
  let presses = 0;
  while (presses < 80 && link.last_sync !== NOW) {
    presses++;
    const before = link.last_sync ? Date.parse(link.last_sync) : 0;
    const r = await llama(src, tabla, bank, CLIENTES[tipo](state));
    assert.ok(!link.last_sync || Date.parse(link.last_sync) >= before, "last_sync retrocedió");
    recibe(state, r.data.links, tipo);
  }
  assert.equal(link.last_sync, NOW, "sin converger tras " + presses + " pulsaciones (last_sync " + link.last_sync + ")");
  return presses;
}

let failures = 0;
async function t(name, fn) {
  try { const extra = await fn(); console.log("  ✓ " + name + (extra ? " · " + extra : "")); }
  catch (e) { failures++; console.error("  ✗ " + name + ": " + e.message); }
  finally { reloj.ms = MS; }
}

console.log("bank-reconnect");

// ── Mismas cuentas: el cursor se conserva y el hueco se recupera ─────────────────────
for (const [gap, min] of [[10, 40], [60, 250]]) {
  for (const tipo of ["nuevo", "beta116"]) {
    await t("mismas cuentas · " + gap + " días entre la última sincronización y la reconexión · cliente " + tipo + ": cero perdidos y cero repetidos", async () => {
      const bank = banco();
      const { tabla, link } = await conectado(gap);
      const cursor = link.last_sync;
      // La autorización nueva trae otro uid para la misma cuenta.
      bank.alias("cx-b", "cx");
      const r = await reconecta(tabla, [cuentaEB("cx-b", IBAN_A)]);
      assert.equal(r.url, "https://app.invalid/?bank=ok");
      assert.equal(link.status, "active");
      assert.equal(link.last_sync, cursor, "el cursor de antes de reconectar sigue ahí");
      assert.deepEqual(link.accounts.map((a) => a.uid), ["cx-b"], "y las cuentas son las de la autorización nueva");
      assert.equal(link.session_id, "enc:v1:s2");
      const state = movil();
      const presses = await pulsa(tabla, link, bank, state, tipo);
      return limpio(Object.assign({ presses }, cuenta(state, bank, day(-gap))), min);
    });
  }
}

const FX=process.argv[2]; const CUR=process.argv[3]||"GBP"; const EXTRA=+process.argv[4]||0;
const bank=banco(); const {tabla,link}=await conectado(60);
Object.assign(link,{accounts:[],account_uid:"cx",iban:IBAN_A});
bank.alias("cx-b","cx");
await reconecta(tabla,[cuentaEB("cx-b",IBAN_A,{identification_hash:"h2",currency:CUR})]);
const state=movil();
const pon=()=>{ state.fxRates={GBP:1.2}; };
if(FX==="desde-inicio") pon();
const paso=async()=>{ const r=await llama(SYNC,tabla,bank,CLIENTES.nuevo(state)); const txs=ctx.flattenBankTx(r.data.links,state.bankTx,state); recibe(state,r.data.links,"nuevo"); state.bankTx=txs; return cuenta(state,bank,day(-60)); };
let r=await paso(); console.log(FX,CUR,"1a lectura",JSON.stringify(r));
for(let k=0;k<EXTRA;k++){ r=await paso(); }
if(EXTRA) console.log("  tras",EXTRA,"lecturas mas sin cambio",JSON.stringify(r));
pon(); for(let k=0;k<4;k++){ r=await paso(); } console.log("  con cambio, 4 lecturas mas",JSON.stringify(r), "bankTx",(state.bankTx||[]).length);

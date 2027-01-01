// F-10: «Actualizar» con la lectura automática de los bancos aún en marcha.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

/* i547: ahora el toque manual durante la automatica se conserva y se ejecuta
   despues. Nunca dos lectores simultaneos; el propietario debe seguir siendo
   el mismo. Se prueba la funcion real en tres idiomas con banco ficticio. */
const root = new URL("../", import.meta.url);
const read = p => fs.readFileSync(new URL(p, root), "utf8");
const main = read("src/modules/11-app-main.js");
const LANG = vm.runInNewContext(read("src/modules/01-i18n.js") + ";LANG;", { NF: new Intl.NumberFormat("es-ES"), DISP: { sym: "€", k: 1 }, SIMPLEMODE: false });
const extract = (s, from, to) => { const a = s.indexOf(from), b = s.indexOf(to, a); assert.ok(a >= 0 && b > a, from); return s.slice(a, b); };
const sync = extract(main, "  const runBankSync=function(opts){", "  /* EL ACUSE SE GUARDA");
let count = 0, failed = 0;
async function test(name, run) { try { await run(); count++; console.log("  ✓ " + name); } catch (e) { failed++; console.error("  ✗ " + name + ": " + e.message); } }

function harness(lang) {
  const toasts = [], calls = [];
  let release;
  const gate = new Promise(r => { release = r; });
  const t = k => LANG[lang][k] || LANG.es[k] || k;
  const env = { cloud: { enabled: () => true, bankLinks: async () => [], bankSync: async () => { calls.push("sync"); await gate; throw new Error("fixture-network"); }, logEvent() {} },
    sessionRef: { current: {user:{id:"synthetic-owner"}} }, bankSyncing: { current: false }, bankSyncEnCurso: { current: null }, pullOkRef: { current: Promise.resolve(true) },
    syncCloudExpenses: async () => {}, SYNC_SIN_NUBE: {}, obAckLoad: () => ({}), navigator: { onLine: true },
    window: { dispatchEvent() {} }, CustomEvent: function () {},
    showToast: x => toasts.push(x), avisoSync: { current: null }, avisaSync: (opts, x) => opts?.collect ? opts.collect.push(x) : toasts.push(x),
    t, bankRateLimited: () => false };
  const fn = Function(...Object.keys(env), sync + ";return runBankSync;")(...Object.values(env));
  return { fn, toasts, calls, release, lock: env.bankSyncing, sessionRef:env.sessionRef };
}

for (const lang of ["es", "en", "ca"]) await test("pulsar con la lectura sola en marcha avisa en " + lang, async () => {
  const h = harness(lang);
  const auto = h.fn({ auto: true });
  await new Promise(setImmediate);
  assert.equal(h.calls.length, 1, "la automática ya llamó al banco");
  let manualDone = false;
  const manual = h.fn({ manual: true, collect: [] }).then(() => { manualDone = true; });
  await new Promise(setImmediate);
  assert.deepEqual(h.toasts, [LANG[lang].bank_auto_leyendo_general,LANG[lang].bank_sync_cola], "avisa al momento y confirma cola");
  assert.ok(LANG[lang].bank_sync_cola, "la clave existe en " + lang);
  assert.equal(h.calls.length, 1, "no lanza otra lectura encima");
  assert.equal(manualDone, false, "espera a la que ya estaba en marcha");
  h.release();
  await Promise.all([auto, manual]);
  assert.equal(manualDone, true);
  assert.equal(h.calls.length,2,"la peticion manual se ejecuta despues, no se pierde");
  assert.equal(h.lock.current, false);
});

await test("una automática encima de otra sigue callada", async () => {
  const h = harness("es");
  const a = h.fn({ auto: true });
  await new Promise(setImmediate);
  const b = h.fn({});
  await new Promise(setImmediate);
  assert.deepEqual(h.toasts, [LANG.es.bank_auto_leyendo_general]);
  assert.equal(h.calls.length, 1);
  h.release(); await Promise.all([a, b]);
});

await test("dos toques manuales en la misma cola se unen",async()=>{
  const h=harness("es"), primero=h.fn({auto:true});await new Promise(setImmediate);
  const a=h.fn({manual:true}), b=h.fn({manual:true}); assert.equal(a,b);
  h.release();await Promise.all([primero,a,b]);assert.equal(h.calls.length,2);
});
await test("cambio de cuenta cancela la peticion en cola, no lee la otra",async()=>{
  const h=harness("es"), primero=h.fn({auto:true});await new Promise(setImmediate);
  const a=h.fn({manual:true});h.sessionRef.current={user:{id:"synthetic-other"}};
  h.release();await Promise.all([primero,a]);assert.equal(h.calls.length,1);
});
console.log(`\n${count} OK, ${failed} fallos`);
if (failed) process.exit(1);

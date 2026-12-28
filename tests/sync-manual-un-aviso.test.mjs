#!/usr/bin/env node
/**
 * ACTUALIZAR A MANO DICE QUÉ HA PASADO, EN UNA HOJA CON FILAS (16/9).
 *
 * Su queja (12/9): «si actualizo saldo de un banco… por ejemplo Trade Republic, no me dice nada
 * que se ha actualizado correctamente». Y el rechazo viejo `tr-reactivo` (8/9): «sale conectado
 * pero no te avisa ni nada».
 *
 * Tres causas que se sumaban: bancos y brókers sacaban cada uno su toast y ganaba el último; el
 * temporizador del primero borraba el segundo; y con un banco a medias se callaba el «✓ al día»
 * de los demás. Aquí se vigila la función que deja cada resultado en su fila, y en el código que el botón ya no
 * lanza dos toasts ni el temporizador se queda sin cancelar.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const ctx = loadPureLogicFromFile();
let fallos = 0;
const t = (n, fn) => { try { fn(); console.log("  ✓ " + n); } catch (e) { fallos++; console.error("  ✗ " + n + "\n      " + (e && e.message)); } };

console.log("sync-manual-un-aviso");

t("el resumen conserva cada resultado en su propia fila y elimina duplicados", () => {
  assert.deepEqual(Array.from(ctx.listaAvisosSync(["⚠ Caixa", "✓ Sabadell", "⚠ Caixa"])), ["⚠ Caixa", "✓ Sabadell"]);
});

/* UNA FILA POR BANCO CONECTADO (2/12/2026). Su captura de las 08:13: «Sabadell al día» y del efectivo
   de Trade Republic por Open Banking ni rastro, porque su saldo lo pone el puente del bróker y el
   resumen solo nombraba a los bancos que re-anclaban una cuenta. */
const bal = (v) => [{ type: "CLBD", amount: String(v), currency: "EUR" }];
const HACE = (h) => Date.now() - h * 3600000;
const conPuente = { lastTrSync: HACE(3), accounts: [{ id: "sb", ent: "sabadell", value: 700 }, { id: "tr", ent: "trade_republic", value: 8645.66 }],
  investments: [{ id: "i1", ent: "trade_republic", name: "ETF" }], settings: {} };
const sab = { aspsp: "Banco de Sabadell", ok: true, accountPhases: 1, accounts: [{ uid: "s1", balanceOk: true, balances: bal(728) }] };
const tr = { aspsp: "Trade Republic", ok: true, accountPhases: 1, accounts: [{ uid: "t1", balanceOk: true, balances: bal(8645.66) }] };
const filas = (s, links, db, synced, added) => {
  const issues = ctx.bankIssuesOf(links, db), w = ctx.bankReadWarnings(links, db);
  return Array.from(ctx.filasSyncBancos(s, links, db, synced, added || [], issues, w));
};

t("el efectivo de TR por Open Banking sale en el resultado aunque su saldo lo ponga el bróker", () => {
  const rows = filas(conPuente, [sab, tr], [], [{ ent: "sabadell", bal: 728 }], [{ id: "x", ent: "sabadell" }]);
  assert.equal(rows.length, 2, JSON.stringify(rows));
  assert.ok(rows[0].startsWith("✓ Sabadell") && rows[0].includes("1 movimiento nuevo"), rows[0]);
  assert.equal(rows[1], ctx.tf("bank_upd_puente", { bank: "Trade Republic" }));
});

// 24/12/2026: «Inversiones de Trade Republic: sesión caducada» y, debajo, «✓ Trade Republic al día». Con la sesión
// caducada ese saldo es el de la última vez: se dice de cuándo es.
t("con la sesión de TR caducada no dice «al día»: dice de cuándo es el saldo", () => {
  const antes = ctx.trAuthExpiredSaved;
  ctx.trAuthExpiredSaved = () => true;
  try {
    const rows = filas(conPuente, [tr], [], [], [{ id: "x", ent: "trade_republic" }]);
    assert.ok(rows[0].startsWith(ctx.tf("bank_upd_puente_de", { bank: "Trade Republic", x: "" })) && rows[0].includes("1 movimiento nuevo"), rows[0]);
  } finally { ctx.trAuthExpiredSaved = antes; }
});

t("dos bancos al día salen cada uno en su fila, no «2 bancos al día»", () => {
  const s = { accounts: [{ id: "sb", ent: "sabadell" }, { id: "cx", ent: "caixabank" }], investments: [], settings: {} };
  const cx = { aspsp: "CaixaBank", ok: true, accountPhases: 1, accounts: [{ uid: "c1", balanceOk: true, balances: bal(100) }] };
  const rows = filas(s, [sab, cx], [], [{ ent: "sabadell", bal: 728 }, { ent: "caixabank", bal: 60 }, { ent: "caixabank", bal: 40 }]);
  assert.equal(rows.length, 2, JSON.stringify(rows));
  assert.ok(rows[1].startsWith("✓ CaixaBank") && rows[1].includes("100"), rows[1]);
});

t("un banco que tarda o no da saldo tiene su fila con el motivo, y los demás siguen al día", () => {
  const s = { accounts: [{ id: "sb", ent: "sabadell" }, { id: "cx", ent: "caixabank" }], investments: [], settings: {} };
  const lento = { aspsp: "CaixaBank", ok: true, accountPhases: 1, readReason: "time_limit", accounts: [{ uid: "c1", ok: true, balanceOk: true, balances: bal(100), readReason: "time_limit" }] };
  let rows = filas(s, [sab, lento], [], [{ ent: "sabadell", bal: 728 }]);
  assert.equal(rows.length, 2, JSON.stringify(rows));
  assert.ok(rows[0].startsWith("✓ Sabadell"), rows[0]);
  assert.equal(rows[1], "⚠ " + ctx.tf("bank_read_timeout", { bank: "CaixaBank" }));
  const sinSaldo = { aspsp: "CaixaBank", ok: true, accountPhases: 1, accounts: [{ uid: "c1", balanceOk: true, balances: [] }] };
  rows = filas(s, [sab, sinSaldo], [], [{ ent: "sabadell", bal: 728 }]);
  assert.equal(rows[1], "⚠ " + ctx.tf("bank_upd_sin_saldo", { bank: "CaixaBank" }));
});

t("un banco caducado que el servidor no devuelve también sale", () => {
  const s = { accounts: [{ id: "sb", ent: "sabadell" }], investments: [], settings: {} };
  const rows = filas(s, [sab], [{ aspsp_name: "CaixaBank", status: "expired" }], [{ ent: "sabadell", bal: 728 }]);
  assert.equal(rows.length, 2, JSON.stringify(rows));
  assert.equal(rows[1], "⚠ " + ctx.tf("bk_notif_one", { bank: "CaixaBank" }));
});

/* DE CUÁNDO ES EL EFECTIVO DEL PUENTE (22/12/2026). «Al día · su saldo llega con el bróker» salía igual con
   el puente recién leído que con uno que llevaba días sin leer. Desde el primer día, la fila dice la fecha. */
const TR = "Trade Republic", filaTR = (mas, added) => filas({ ...conPuente, ...mas }, [tr], [], [], added)[0];
t("con el puente sin leer desde hace días, la fila de TR dice de cuándo es su saldo, en los tres idiomas", () => {
  try {
    for (const [lang, alDia, ayer, dias] of [
      ["es", "✓ Trade Republic al día · su saldo llega con el bróker", "✓ Trade Republic: saldo del bróker, leído ayer", "✓ Trade Republic: saldo del bróker, leído hace 12 días"],
      ["en", "✓ Trade Republic up to date · its balance comes with the broker", "✓ Trade Republic: balance from the broker, read yesterday", "✓ Trade Republic: balance from the broker, read 12 days ago"],
      ["ca", "✓ Trade Republic al dia · el saldo arriba amb el broker", "✓ Trade Republic: saldo del broker, llegit ahir", "✓ Trade Republic: saldo del broker, llegit fa 12 dies"]]) {
      if (lang !== "es") vm.runInContext(`LANG.${lang}=` + fs.readFileSync(new URL(`../public/i18n/${lang}.json`, import.meta.url), "utf8"), ctx);
      vm.runInContext("CURLANG=" + JSON.stringify(lang), ctx);
      for (const como of [(ms) => ms, (ms) => new Date(ms).toISOString()]) {
        assert.equal(filaTR({ lastTrSync: como(HACE(23)) }), alDia);
        assert.equal(filaTR({ lastTrSync: como(HACE(25)) }), ayer);
        assert.equal(filaTR({ lastTrSync: como(HACE(12 * 24 + 1)) }), dias);
      }
    }
  } finally { vm.runInContext('CURLANG="es"', ctx); }
});
t("la fecha es la del saldo que se ve, y detrás siguen contando los movimientos nuevos", () => {
  // El puente ha leído hoy las posiciones, pero el efectivo es el de hace cinco días.
  const accounts = [{ id: "tr", ent: "trade_republic", value: 8645.66, saldoLeidoAt: new Date(HACE(5 * 24 + 1)).toISOString() }];
  assert.equal(filaTR({ accounts, lastTrSync: HACE(1) }, [{ id: "x", ent: "trade_republic" }]), "✓ Trade Republic: saldo del bróker, leído hace 5 días · 1 movimiento nuevo");
});

const src = fs.readFileSync(new URL("../src/modules/11-app-main.js", import.meta.url), "utf8");
t("el botón Actualizar ya no lanza bancos y brókers con un toast cada uno", () => {
  assert.equal(/onBankSync:function\(\)\{ return Promise\.all\(\[runBankSync\(\{manual:true\}\), runBrokerSync\(\{manual:true\}\)\]\); \}/.test(src), false);
  assert.ok((src.match(/onBankSync:sincronizarAMano/g) || []).length >= 2, "Cartera y Ajustes pasan por sincronizarAMano");
  const manual=src.slice(src.indexOf("const sincronizarAMano="),src.indexOf("const runBrokerSync="));
  assert.ok(manual.includes("setSyncReport(rows)"),"el resultado abre la hoja estructurada");
  assert.equal(manual.includes("showToast(m)"),false,"no vuelve el toast kilométrico de la captura real");
});

// Banco y bróker se leen a la vez, y aquí el banco contesta antes de que el puente traiga el efectivo.
const pulsa = async (delBanco, delBroker) => {
  let rows;
  const lee = (filas, ms) => ({ collect }) => new Promise((ok) => setTimeout(() => { collect.push(...filas); ok(); }, ms));
  await new Function("runBankSync", "runBrokerSync", "setSyncReport", "listaAvisosSync", "filasConPuenteLeido",
    src.slice(src.indexOf("const sincronizarAMano="), src.indexOf("const runBrokerSync=")) + "return sincronizarAMano();")(
    lee(delBanco, 0), lee(delBroker, 20), (r) => { rows = Array.from(r); }, ctx.listaAvisosSync, ctx.filasConPuenteLeido);
  return rows;
};
const vieja = filaTR({ lastTrSync: HACE(12 * 24 + 1) }), alDia = filaTR(), leido = ctx.tf("v4_sync_broker_ok", { b: TR });
const sinEfectivo = "⚠ " + ctx.tf("v4_sync_broker_sin_efectivo", { b: TR }), movs = " · 2 movimientos nuevos";
const casos = [
  ["el puente acaba de leer", await pulsa(["✓ Sabadell", vieja + movs], [leido]), ["✓ Sabadell", alDia + movs, leido]],
  ["ha leído, pero sin efectivo", await pulsa([vieja], [leido, sinEfectivo]), [vieja, leido, sinEfectivo]],
  ["no ha leído", await pulsa([vieja], ["📈 MyInvestor al día"]), [vieja, "📈 MyInvestor al día"]],
];
t("si el puente lee en ese mismo «Actualizar», su fila no se queda con la fecha de antes", () => {
  for (const [que, da, espera] of casos) assert.deepEqual(da, espera, que);
});

/* EL BANCO NO DA EL SALDO Y EL PUENTE SÍ (24/12/2026, captura con la 355): «Trade Republic al día» y, debajo, en rojo,
   «no se ha podido actualizar algún saldo». Guarda el `applyBrokerPositions` de la app y se mira el estado que queda. */
{
  const rojo = (bank) => "⚠ " + ctx.tf("bank_read_balance", { bank }), puente = ctx.tf("bank_upd_puente", { bank: TR });
  const cuenta = (id) => ({ id, ent: "trade_republic", name: "TR", value: 100, saldoLeidoAt: new Date(HACE(48)).toISOString() });
  const antes = (mas) => ({ ...conPuente, accounts: [cuenta("tr")], lastTrCash: HACE(48), ...mas });
  const una = (s, mas) => ({ ...s, accounts: s.accounts.map((a) => ({ ...a, ...mas })) });
  const totales = { paidNetByBank: {}, spentByBank: {} }, otro = "⚠ " + ctx.tf("bank_read_partial", { bank: TR });
  const desde = src.indexOf("  const applyBrokerPositions="), cuerpo = src.slice(desde, src.indexOf("\n  };", desde) + 5);
  const guarda = (s, cash, totals, recibo) => {
    let queda = s;
    new Function("set", "uid", "huellaTr", "brkSyncCandidates", "brokerSuggest", "fromEurAmt", "marcaTrSinCasar", "applyTrCash", "totals", cuerpo + "return applyBrokerPositions;")(
      (f) => { queda = f(queda); }, "u1", ctx.huellaTr, () => [], () => null, () => null, ctx.marcaTrSinCasar, ctx.applyTrCash, totals)([], "lastTrSync", cash, recibo);
    return queda;
  };
  const pinta = (s, { cash = 25, totals = totales, luego = (x) => x, quien = "u1", filas: f = [rojo(TR), "✓ Sabadell", leido] } = {}) => {
    const rows = Array.from(f); rows.recibo = [];
    return Array.from(ctx.filasSinAvisoTr(rows, luego(guarda(s, cash, totals, rows.recibo)), quien));
  };
  t("el aviso rojo del saldo de TR se va solo si el que se ve es el que guardó esta pulsación", () => {
    for (const [que, da, espera] of [
      ["el puente trae el efectivo y se guarda", pinta(antes()), puente],
      ["cero también es efectivo", pinta(antes(), { cash: 0 }), puente],
      ["no trae efectivo", pinta(antes(), { cash: null }), rojo(TR)],
      ["una cadena vacía no es cero", pinta(antes(), { cash: "" }), rojo(TR)],
      ["no se llegó a guardar (sin totales)", pinta(antes(), { totals: null }), rojo(TR)],
      ["nunca se apuntó su hora y tampoco se guardó ahora", pinta(antes({ lastTrCash: undefined }), { totals: null }), rojo(TR)],
      ["dos cuentas de TR: no se sabe cuál", pinta(antes({ accounts: [cuenta("a"), cuenta("b")] })), rojo(TR)],
      ["el puente está apagado", pinta(antes({ settings: { brokersOn: [] } })), rojo(TR)],
      ["otro usuario, con su lectura recién hecha", pinta(antes(), { luego: (x) => antes({ lastTrCash: x.lastTrCash + 1 }) }), rojo(TR)],
      ["otro usuario, con la fecha en el futuro", pinta(antes(), { luego: () => antes({ lastTrCash: HACE(-24) }) }), rojo(TR)],
      ["otro titular con los mismos datos y la misma hora", pinta(antes(), { quien: "u2" }), rojo(TR)],
      ["sin titular", pinta(antes(), { quien: null }), rojo(TR)],
      ["otra cuenta con el mismo sello", pinta(antes(), { luego: (x) => una(x, { id: "otra" }) }), rojo(TR)],
      ["otro saldo con el mismo sello", pinta(antes(), { luego: (x) => una(x, { value: 999 }) }), rojo(TR)],
      ["la cuenta ya no dice cuándo se leyó", pinta(antes(), { luego: (x) => una(x, { saldoLeidoAt: undefined }) }), rojo(TR)],
      ["la cuenta trae otra hora de lectura", pinta(antes(), { luego: (x) => una(x, { saldoLeidoAt: new Date(HACE(-24)).toISOString() }) }), rojo(TR)],
      ["cambia algo que no es el saldo, como el nombre", pinta(antes(), { luego: (x) => una(x, { name: "Mi TR" }) }), puente],
      ["otra lectura posterior", pinta(antes(), { luego: (x) => ({ ...x, lastTrCash: x.lastTrCash + 5000 }) }), rojo(TR)],
      ["una lectura guardada en el mismo instante, pero sin aplicar la de ahora", pinta(antes({ lastTrCash: Date.now() }), { totals: null }), rojo(TR)],
    ]) assert.deepEqual(da, [espera, "✓ Sabadell", leido], que);
    assert.deepEqual(pinta(antes(), { filas: [rojo("Sabadell"), otro] }), [rojo("Sabadell"), otro], "el saldo de otro banco y los movimientos cortados siguen avisando");
  });
}
t("la hoja se pinta con el recibo de la pulsación y el estado de ahora", () => {
  assert.ok(src.includes("items:filasSinAvisoTr(syncReport,state,uid)"));
  assert.ok(src.includes('applyBrokerPositions(res.positions, "lastTrSync", res.cash, opts.collect)'));
});

t("showToast cancela el temporizador del aviso anterior", () => {
  const i = src.indexOf("const showToast=");
  assert.ok(i > 0);
  assert.ok(/clearTimeout\(toastTimer\.current\)/.test(src.slice(i, i + 400)), "si no, el primer temporizador borra el segundo toast");
});

if (fallos) { console.error(`sync-manual-un-aviso: ${fallos} fallo(s)`); process.exit(1); }
console.log("sync-manual-un-aviso: OK");

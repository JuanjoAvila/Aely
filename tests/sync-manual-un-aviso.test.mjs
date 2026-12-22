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
const conPuente = { accounts: [{ id: "sb", ent: "sabadell", value: 700 }, { id: "tr", ent: "trade_republic", value: 8645.66 }],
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

const src = fs.readFileSync(new URL("../src/modules/11-app-main.js", import.meta.url), "utf8");
t("el botón Actualizar ya no lanza bancos y brókers con un toast cada uno", () => {
  assert.equal(/onBankSync:function\(\)\{ return Promise\.all\(\[runBankSync\(\{manual:true\}\), runBrokerSync\(\{manual:true\}\)\]\); \}/.test(src), false);
  assert.ok((src.match(/onBankSync:sincronizarAMano/g) || []).length >= 2, "Cartera y Ajustes pasan por sincronizarAMano");
  const manual=src.slice(src.indexOf("const sincronizarAMano="),src.indexOf("const runBrokerSync="));
  assert.ok(manual.includes("setSyncReport(rows)"),"el resultado abre la hoja estructurada");
  assert.equal(manual.includes("showToast(m)"),false,"no vuelve el toast kilométrico de la captura real");
});

t("showToast cancela el temporizador del aviso anterior", () => {
  const i = src.indexOf("const showToast=");
  assert.ok(i > 0);
  assert.ok(/clearTimeout\(toastTimer\.current\)/.test(src.slice(i, i + 400)), "si no, el primer temporizador borra el segundo toast");
});

if (fallos) { console.error(`sync-manual-un-aviso: ${fallos} fallo(s)`); process.exit(1); }
console.log("sync-manual-un-aviso: OK");

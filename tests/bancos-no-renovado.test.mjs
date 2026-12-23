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
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const cli = loadPureLogicFromFile();
// El simulacro de la casa no guarda nada: sin uno que guarde, «sin aviso» saldría en verde por no haber marca.
const guardado = new Map();
cli.localStorage = {
  getItem: (k) => (guardado.has(k) ? guardado.get(k) : null),
  setItem: (k, v) => { guardado.set(k, String(v)); },
  removeItem: (k) => { guardado.delete(k); },
};
const MIN = 60_000, DIA = 86_400_000, T0 = Date.UTC(2026, 11, 23, 10);
const VU = new Date(T0 + 30 * DIA).toISOString(), LEIDO = new Date(T0 - MIN).toISOString();
const fila = (x) => Object.assign({ aspsp_name: "CaixaBank", status: "active", valid_until: VU, last_sync: LEIDO, accounts: [{ uid: "c1" }] }, x);
const S = { bankIssues: [], obAccounts: [{ aspsp: "CaixaBank", key: "c1" }], settings: {} };
let fallos = 0;
const t = (nombre, fn) => {
  cli.bankRenuevaCierra && cli.bankRenuevaCierra();
  try { fn(); console.log("  ✓ " + nombre); }
  catch (e) { fallos++; console.error("  ✗ " + nombre + "\n      " + e.message); }
};
const sale = (filas, n) => cli.bankRenuevaSale(filas || [fila()], n || "CaixaBank", T0);
const ve = (filas, ms, s) => cli.bankNoRenovado(s || S, filas, T0 + ms);

console.log("renovar un banco y no llegar al final");
t("vuelve con error y la conexión sigue viva: se avisa al momento, con su fecha", () => {
  sale(); assert.equal(cli.bankRenuevaFalla(), true);
  assert.equal(ve([fila()], MIN).valid_until, VU);
  assert.match(cli.bankNoRenovadoTxt(fila()), /^No se ha renovado\. Sigue funcionando hasta el día 2\d /);
});
t("sin fecha, o con una que no se entiende: «—»", () => {
  for (const v of [null, "", "nada"]) {
    cli.bankRenuevaCierra(); sale([fila({ valid_until: v })]); cli.bankRenuevaFalla();
    assert.ok(ve([fila({ valid_until: v })], MIN), String(v));
    assert.equal(cli.bankNoRenovadoTxt(fila({ valid_until: v })), "No se ha renovado. Sigue funcionando hasta el día —");
  }
});
t("no vuelve: calla mientras puede estar en el banco y avisa después", () => {
  sale(); assert.equal(ve([fila()], 9 * MIN), null); assert.ok(ve([fila()], 11 * MIN));
});
t("la fila está cortada, caducada o ya no está: nunca dice que sigue funcionando", () => {
  sale(); cli.bankRenuevaFalla();
  for (const st of ["pending", "expired", "error"]) assert.equal(ve([fila({ status: st })], MIN), null, st);
  assert.equal(ve([], MIN), null);
});
t("el permiso ya venció, o la última lectura lo dio por caído: tampoco", () => {
  sale(); cli.bankRenuevaFalla();
  assert.equal(ve([fila()], MIN, Object.assign({}, S, { bankIssues: [{ aspsp: "CaixaBank", kind: "expired" }] })), null);
  const pasado = new Date(T0 - DIA).toISOString();
  cli.bankRenuevaCierra(); sale([fila({ valid_until: pasado })]); cli.bankRenuevaFalla();
  assert.equal(ve([fila({ valid_until: pasado })], MIN), null);
});
t("renovado de verdad (fecha nueva, o la app lo confirmó): sin aviso", () => {
  sale(); cli.bankRenuevaFalla();
  assert.equal(ve([fila({ valid_until: new Date(T0 + 90 * DIA).toISOString() })], MIN), null);
  cli.bankRenuevaCierra(); assert.equal(ve([fila()], MIN), null);
});
t("el aviso dura un día", () => {
  sale(); cli.bankRenuevaFalla();
  assert.ok(ve([fila()], 23 * 60 * MIN)); assert.equal(ve([fila()], 25 * 60 * MIN), null);
});
t("salir a conectar otro banco no deja que su fallo se lo apunte el primero", () => {
  sale(); sale([fila()], "Revolut");
  assert.equal(cli.bankRenuevaFalla(), false); assert.equal(ve([fila()], MIN), null);
});
t("un banco cortado que ya se intenta reconectar no cuenta como renovación", () => {
  sale([fila({ status: "pending" })]);
  assert.equal(cli.bankRenuevaFalla(), false);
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

if (fallos) { console.error(fallos + " fallo(s)"); process.exit(1); }
console.log("bancos-no-renovado: OK");

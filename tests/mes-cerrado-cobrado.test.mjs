#!/usr/bin/env node
/** «Mes cerrado» (Plan › Recibos, del 1 al 7) cuenta lo que cobró el banco, como «Ya pagados» (26/12/2026).
 *  Sumaba lo previsto: 750,00 en la tarjeta y 720,00 en «Ya pagados», en la misma pantalla. Y el recibo que se
 *  borraba para apuntarlo como deuda salía dos veces, porque la foto del mes guarda lo pagado. Todo inventado. */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const c = loadPureLogicFromFile();
vm.runInNewContext(fs.readFileSync(new URL("../src/modules/14-v4-screens.js", import.meta.url), "utf8"), c);
let reloj;
const pon = (iso) => { reloj = new Date(iso); };
c.Date = class extends Date {
  constructor(...a){ super(...(a.length ? a : [reloj.getTime()])); }
  static now(){ return reloj.getTime(); }
};
const cent = (n) => Math.round(Number(n) * 100);
const cargo = (id, merchant, date, amount, extra) => Object.assign({ id, merchant, date, amount, ent: "sabadell", category: "otros", source: "ob", status: "BOOK" }, extra || {});
const estado = (o) => Object.assign({ accounts: [{ id: "sb", ent: "sabadell", role: "fijos", value: 3000 }], fixed: [], debts: [], oneoffs: [], flows: [], bankTx: [], expenses: [], settings: {} }, o);
const recibo = (id, name, amount, day, extra) => Object.assign({ id, name, amount, freq: "mes", day, account: "sabadell" }, extra || {});
// Lo que pinta Plan el último día del mes: «Ya pagados» y la foto que se guarda.
const ultimoDia = (s, y, m) => {
  const fin = new Date(y, m, 0).getDate();
  pon(y + "-" + String(m).padStart(2, "0") + "-" + fin + "T12:00:00Z");
  const pack = c.planChargesMonth(s, m, y, fin), proof = c.paymentEvidenceUI(s, y, m, fin);
  return { ya: cent(c.planRecibosVista(pack, proof, fin, {}, {}).paidTotal), s: c.planRecibosConFoto(s, y, m, fin, pack, proof) };
};
const cerrado = (s) => { pon("2027-01-02T12:00:00Z"); return c.planRecibosMesCerrado(s, 2027, 1); };

// 1 · El caso de la orden: previstos 750,00, cobrados 720,00. Y la comparación, con lo cobrado en noviembre.
{
  let s = estado({
    fixed: [recibo("alq", "Alquiler Sol", 600, 3), recibo("luz", "Luz Norte", 150, 10, { variable: true })],
    expenses: [cargo("n1", "ALQUILER SOL", "2026-11-03", 600), cargo("n2", "LUZ NORTE", "2026-11-10", 160),
      cargo("d1", "ALQUILER SOL", "2026-12-03", 600), cargo("d2", "LUZ NORTE", "2026-12-10", 120), cargo("d3", "MERCADO", "2026-12-30", 9, { category: "super" })],
  });
  pon("2026-12-31T12:00:00Z");
  for (const [e, r, m, fin] of [["n1", "alq", 11, 30], ["n2", "luz", 11, 30], ["d1", "alq", 12, 31], ["d2", "luz", 12, 31]]) s = c.linkFixedPayment(s, e, r, 2026, m, fin);
  const nov = ultimoDia(s, 2026, 11), dic = ultimoDia(nov.s, 2026, 12), r = cerrado(dic.s);
  assert.equal(dic.ya, 72000, "«Ya pagados» de diciembre");
  assert.equal(r.cent, 72000, "la tarjeta dice lo cobrado");
  assert.equal(nov.ya, 76000);
  assert.equal(r.prev.cent, 76000, "y noviembre también");
}
// 2 · Compartido: el banco cobra 33,00 de 30,00 y tu parte es 20,00 → 23,00, no 33,00 ni 20,00.
{
  let s = estado({ fixed: [recibo("agua", "Agua Clara", 20, 15, { bankAmount: 30 })], expenses: [cargo("a", "AGUA CLARA", "2026-12-15", 33), cargo("z", "MERCADO", "2026-12-30", 9)] });
  pon("2026-12-31T12:00:00Z");
  s = c.linkFixedPayment(s, "a", "agua", 2026, 12, 31);
  const dic = ultimoDia(s, 2026, 12);
  assert.equal(dic.ya, 2300);
  assert.equal(cerrado(dic.s).cent, 2300, "tu parte más lo que cobró de más");
}
/* 3 · El recibo que pasa a ser deuda: mismo cargo de 95,00 el día 8. La foto lo tenía como recibo pagado. */
const comoDeuda = (extra, bankTx, previsto) => {
  let s = estado({ fixed: [recibo("sofa", "Sofa Azul", previsto || 95, 8)], expenses: [cargo("x1", "SOFA AZUL", "2026-12-08", 95), cargo("z", "MERCADO", "2026-12-30", 9)].concat(extra || []), bankTx: bankTx || [] });
  pon("2026-12-31T12:00:00Z");
  s = c.linkFixedPayment(s, "x1", "sofa", 2026, 12, 31);
  s = ultimoDia(s, 2026, 12).s;
  assert.equal(cerrado(s).cent, 9500, "como recibo, una vez");
  return Object.assign({}, s, {
    fixed: [], debts: [{ id: "ds", name: "Sofa Azul", monthly: 95, value: 950, original: 1140, months: 10, day: 8, account: "sabadell" }],
    expenses: s.expenses.map((x) => x.id === "x1" ? Object.assign({}, x, { reciboId: undefined, category: "deudas", debtId: "ds" }) : x),
  });
};
{
  const dic = ultimoDia(comoDeuda(), 2026, 12);
  assert.equal(dic.ya, 9500);
  assert.equal(cerrado(dic.s).cent, 9500, "borrado y apuntado como deuda: el cargo sigue siendo uno");
}
// 4 · Dos cargos iguales el mismo día, uno de un recibo que ya no está: salieron los dos, cuentan los dos.
{
  const dic = ultimoDia(comoDeuda([cargo("x2", "TALLER RUEDA", "2026-12-08", 95)]), 2026, 12);
  assert.equal(cerrado(dic.s).cent, 19000, "dos cargos: no se quita ninguno");
}
// 4 bis · Ahí no se sabe si uno sobra: el mes suma lo previsto (90 + 95), como antes, y no lo cobrado dos veces (190).
{
  const dos = ultimoDia(comoDeuda([cargo("x2", "TALLER RUEDA", "2026-12-08", 95)], [], 90), 2026, 12);
  assert.equal(cerrado(dos.s).cent, 18500, "con la duda, no se aleja más que antes");
  assert.equal(cerrado(ultimoDia(comoDeuda([], [], 90), 2026, 12).s).cent, 9500, "con un solo cargo, lo cobrado");
}
// 5 · Un recibo pagado y borrado, sin deuda: el dinero salió y se queda.
{
  let s = comoDeuda();
  s = Object.assign({}, s, { debts: [] });
  assert.equal(cerrado(s).cent, 9500, "borrarlo no borra lo que pagó");
}
console.log("mes-cerrado-cobrado: OK");

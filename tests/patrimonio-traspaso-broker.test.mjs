import assert from "node:assert/strict";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

/* #342 (01/12/2026): «+5.591 de patrimonio con +3.541 de verdad». 2.050 € del banco a Trade Republic
 * sumaban dos veces: la llegada a la cuenta de TR (fila «Movimiento» que el móvil dejó en «ingreso»,
 * así que no casaba como pareja de traspaso) contaba como entrada, y la salida del banco, enlazada al
 * bróker por el nombre, quedaba neutra al no subir ninguna foto de inversiones. Si el bróker tiene su
 * cuenta en la app y la llegada está en sus movimientos, esa cuenta ya la recoge: la salida resta.
 * Datos sintéticos. */
const c = loadPureLogicFromFile();
const today = "2026-12-01";
const plain = x => JSON.parse(JSON.stringify(x));
const at = (s, day) => s.find(p => p.day === day).value;
const fotos = ["2026-11-01", "2026-11-15", "2026-11-29", "2026-11-30"].map(d => ({ d, v: 5000 }));

function cartera({ trCat = "ingreso", trDia = "2026-11-30", sinLlegada = false, sinCuentaTR = false } = {}) {
  const expenses = [
    { id: "alta-s", date: "2026-11-01T12:00:00Z", amount: 1, ent: "sabadell", category: "super", merchant: "Panaderia", source: "ob", status: "BOOK" },
    { id: "alta-t", date: "2026-11-01T12:00:00Z", amount: 1, ent: "trade_republic", category: "super", merchant: "Panaderia", source: "ob", status: "BOOK" },
    { id: "sale", date: "2026-12-01T09:00:00Z", amount: 2050, ent: "sabadell", category: "traspaso", merchant: "Transferencia a Trade Republic", source: "ob", status: "BOOK" },
  ];
  if (!sinLlegada) expenses.push({ id: "llega", date: trDia + "T18:00:00Z", amount: -2050, ent: "trade_republic", category: trCat, merchant: "Movimiento", source: "ob", status: "BOOK" });
  return {
    accounts: [{ id: "s", ent: "sabadell", name: "Banco", value: 10000, role: "fijos", bankIban: "synthetic-s" }]
      .concat(sinCuentaTR ? [] : [{ id: "t", ent: "trade_republic", name: "TR efectivo", value: 3000, role: "diario", bankIban: "synthetic-t" }]),
    investments: [{ id: "tri", ent: "trade_republic", name: "Cartera sintética", value: 5000 }],
    aportaciones: [], invHistory: fotos, assets: [], debts: [], expenses,
  };
}
const S = st => plain(c.netWorthSeries(st, { today, liquid: st.accounts.reduce((n, a) => n + a.value, 0), invested: 5000, debtTotal: 0 }));
let n = 0; const caso = (t, fn) => { fn(); n++; console.log("  ok " + t); };

caso("el caso: llegada a TR en «ingreso» un día antes; el patrimonio no salta", () => {
  const s = S(cartera());
  assert.equal(at(s, today) - at(s, "2026-11-29"), 0, "solo cambió de sitio");
  assert.equal(at(s, today), 18000);
});
caso("las dos patas en «traspaso» y en días distintos siguen neutras", () => {
  const s = S(cartera({ trCat: "traspaso" }));
  assert.equal(at(s, today) - at(s, "2026-11-29"), 0);
});
caso("el mismo día y en «ingreso», también", () => {
  const s = S(cartera({ trDia: "2026-12-01" }));
  assert.equal(at(s, today) - at(s, "2026-11-29"), 0);
});
caso("sin la llegada en TR la salida enlazada sigue neutra, como antes", () => {
  const s = S(cartera({ sinLlegada: true }));
  assert.equal(at(s, today) - at(s, "2026-11-29"), 0);
});
caso("bróker sin cuenta propia: el traspaso enlazado sin foto sigue neutro", () => {
  const s = S(cartera({ sinLlegada: true, sinCuentaTR: true }));
  assert.equal(at(s, today) - at(s, "2026-11-29"), 0);
});
console.log("patrimonio-traspaso-broker: " + n + " casos PASS");

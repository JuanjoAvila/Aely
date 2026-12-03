import assert from "node:assert/strict";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

/* #342 (02/12/2026): la misma regla en dos sitios. Gastos y Mi ciclo reconocen un traspaso propio
 * con `traspasoPropioDerivado` (08), que acepta la llegada en «ingreso» y la salida en «otros»; la
 * serie de patrimonio (netWorthSeries, 02) tenía su propio emparejado y exigía que una pata dijera
 * «traspaso». Resultado: Gastos lo daba por traspaso y la gráfica pintaba un escalón de 2.050 € el
 * día que el dinero estaba en las dos cuentas a la vez. Ahora la serie casa primero los pares que
 * reconoce el motor de Gastos. Datos sintéticos. */
const c = loadPureLogicFromFile();
const today = "2026-12-01";
const plain = x => JSON.parse(JSON.stringify(x));
const at = (s, day) => s.find(p => p.day === day).value;

function cartera({ salidaA = "Transferencia a Trade Republic", salCat = "otros" } = {}) {
  const expenses = [
    { id: "alta-s", date: "2026-11-01T12:00:00Z", amount: 1, ent: "sabadell", category: "super", merchant: "Panaderia", source: "ob", status: "BOOK" },
    { id: "alta-t", date: "2026-11-01T12:00:00Z", amount: 1, ent: "trade_republic", category: "super", merchant: "Panaderia", source: "ob", status: "BOOK" },
    { id: "llega", date: "2026-11-30T18:00:00Z", amount: -2050, ent: "trade_republic", category: "ingreso", merchant: "Movimiento", source: "ob", status: "BOOK" },
    { id: "sale", date: "2026-12-01T09:00:00Z", amount: 2050, ent: "sabadell", category: salCat, merchant: salidaA, source: "ob", status: "BOOK" },
  ];
  return {
    accounts: [
      { id: "s", ent: "sabadell", name: "Banco", value: 10000, role: "fijos", bankIban: "synthetic-s" },
      { id: "t", ent: "trade_republic", name: "TR efectivo", value: 3000, role: "diario", bankIban: "synthetic-t" },
    ],
    investments: [], aportaciones: [], invHistory: [], assets: [], debts: [], expenses,
    settings: { profile: { fullName: "Persona Sintetica" } },
  };
}
const S = st => plain(c.netWorthSeries(st, { today, liquid: st.accounts.reduce((n, a) => n + a.value, 0), invested: 0, debtTotal: 0 }));
let n = 0; const caso = (t, fn) => { fn(); n++; console.log("  ok " + t); };

caso("Gastos lo ve traspaso (llegada «ingreso», salida «otros»): la gráfica no pinta el escalón", () => {
  const st = cartera();
  assert.ok(st.expenses.slice(2).every(e => c.traspasoPropioDerivado(e, st)), "premisa: el motor de Gastos los casa");
  const s = S(st);
  assert.equal(at(s, "2026-11-30") - at(s, "2026-11-29"), 0, "el día del viaje no sube");
  assert.equal(at(s, today) - at(s, "2026-11-29"), 0);
});
caso("la salida en «traspaso» y la llegada en «ingreso» casan igual", () => {
  const s = S(cartera({ salCat: "traspaso" }));
  assert.equal(at(s, "2026-11-30") - at(s, "2026-11-29"), 0);
});
caso("a un tercero no es traspaso propio: la serie sigue contando las dos patas", () => {
  const st = cartera({ salidaA: "Transferencia a Fulano Perez" });
  assert.ok(!c.traspasoPropioDerivado(st.expenses[3], st), "premisa: Gastos no lo casa");
  const s = S(st);
  assert.equal(at(s, "2026-11-30") - at(s, "2026-11-29"), 2050, "la entrada de TR es dinero que llega");
  assert.equal(at(s, today) - at(s, "2026-11-30"), -2050, "y la salida es dinero que se va");
});
console.log("patrimonio-traspaso-unico: " + n + " casos PASS");

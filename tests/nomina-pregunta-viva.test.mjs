#!/usr/bin/env node
/**
 * MIENTRAS NO CONTESTE, LA CIFRA NO SE MUEVE Y LA PREGUNTA SIGUE VIVA (28/12/2026).
 * Una nómina que llega antes puede ser la de hoy o la del mes que viene. La app lo decidía sola al cerrar el mes: la pregunta desaparecía
 * y, con dos sueldos en casa, enseñaba 1.500 € de más sin avisar. Aquí se anda el banco mes a mes, con varias lecturas y cambios de mes,
 * y se mira en cada paso lo que enseña la cuenta menos lo que hay de verdad en el banco, y qué queda por contestar.
 * Las cifras de «nada» son las de la 4.26.394, la última que no adivinaba: si cambian sin que él conteste, es un fallo. Todo inventado.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const raiz = new URL("../", import.meta.url), lee = (f) => fs.readFileSync(new URL(f, raiz), "utf8").replaceAll("\r\n", "\n");
const MODULOS = Object.fromEntries(JSON.parse(lee("src/build-order.json")).map((f) => [f, lee("src/modules/" + f)]));
const carga = (q) => conReloj(loadPureLogic(lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->", () => Object.values(q).join("\n"))));
let ahora = 0;
const conReloj = (c) => { c.Date = class extends Date { constructor(...a) { super(...(a.length ? a : [ahora])); } static now() { return ahora; } }; return c; };
const copia = (o) => JSON.parse(JSON.stringify(o)), dos = (n) => String(n).padStart(2, "0"), at = (d, h) => Date.parse(d + "T" + dos(h) + ":00:00");
const ROLES = {
  fijos: [{ id: "s", ent: "sabadell", role: "fijos" }],
  ambos: [{ id: "s", ent: "sabadell", role: "ambos", spendFrom: true }],
  "dos de recibos": [{ id: "s", ent: "sabadell", role: "fijos" }, { id: "s2", ent: "sabadell", role: "fijos" }],
  aparte: [{ id: "s", ent: "sabadell", role: "fijos" }, { id: "z", ent: "revolut", role: "diario", spendFrom: true }],
};
const ymDe = (m) => Math.floor((m - 1) / 12) + "-" + dos((m - 1) % 12 + 1);
/* Un banco inventado: `entran`, [nombre, importe, día]; `banco`, [fecha, importe, texto, de qué entrada, de qué mes]; `pasos`, «r» lee el
   banco, «m» trae los movimientos sin el saldo y «o» solo abre. Contesta `modo`: nada; la verdad en cuanto pregunta; la verdad solo al final; siempre «no». En cada paso, lo que
   enseña menos lo que hay en el banco, y tras «?» lo que queda por contestar. Al final, Deshacer lo contestado y lo que enseña. */
function anda(x, { rol, entran, banco, pasos }, modo) {
  const cuentas = ROLES[rol], desde = pasos[0].slice(1, 8), resp = [];
  let s = {
    accounts: cuentas.map((a) => ({ name: a.id, value: 3000, balSaldo: 3000, bankIban: "I" + a.id, spendFrom: false, ...a })),
    flows: entran.map(([name, amount, day], i) => ({ id: "f" + i, kind: "income", name, amount, to: "sabadell", day })),
    fixed: [], debts: [], oneoffs: [], expenses: [], deleted: [], investments: [], assets: [], obAccounts: [], bankTx: [], gemelos: [],
    settings: { expenseBanks: ["sabadell", "revolut"], profile: { fullName: "Carlos Prueba Ejemplo" } }, _netoUnaCuenta: true, trAnchor: desde, cierreSinDiaria: desde, trasAbonoDesde: 20261101,
  };
  anda.dichas = [];
  const hay = () => +banco.filter((m) => at(m[0], 6) <= ahora).reduce((n, m) => n + m[1], 3000).toFixed(2);
  const abre = (d) => { const q = d.split("-").map(Number); s = copia(x.reconcileEarlyIncomeAnchors(x.reconcileTR(copia(s)), q[0], q[1], q[2])); };
  const pon = (parche) => { s = copia({ ...s, ...parche }); };
  const ve = () => +(x.saldoCuentaMostrada(s.accounts[0], x.insumosSaldoGasto(s)) - hay()).toFixed(2);
  const sale = pasos.map((p, i) => {
    const lee = p[0] !== "o", d = p.slice(1); ahora = at(d, !lee ? 9 : i ? 20 : 7); abre(d);
    if (lee) {
      const hoy = new Date(ahora).toISOString(), nuevas = banco.map((m, k) => ({ id: "n" + k, ent: "sabadell", date: m[0] + "T06:00:00.000Z", amount: -m[1], merchant: m[2], obName: m[2], category: "ingreso", source: "ob", status: "BOOK", obAcc: "Is", extId: "Xn" + k })).filter((e) => at(e.date.slice(0, 10), 6) <= ahora && !s.expenses.some((o) => o.id === e.id));
      pon({ expenses: s.expenses.concat(nuevas), bankTx: s.bankTx.concat(nuevas.map((e) => ({ id: "b" + e.id, ent: e.ent, date: e.date.slice(0, 10), amount: e.amount, merchant: e.merchant, status: "BOOK" }))) });
      s = copia(x.applyBankBalances(s, cuentas.map((a) => ({ aspsp: a.ent === "sabadell" ? "Sabadell" : a.ent, ok: true, accountPhases: 1, balanceAt: hoy,
        accounts: [{ uid: "I" + a.id, iban: "I" + a.id, balanceOk: p[0] === "r", balanceAt: hoy, balances: p[0] === "m" ? [] : [{ type: "CLBD", amount: a.id === "s" ? hay() : 3000 }] }] }))).state);
      abre(d);
    }
    for (let k = 0; modo !== "nada" && (modo !== "al final" || i === pasos.length - 1) && k < 9; k++) {
      const q = x.adelantoPreguntas(s, ahora)[0]; if (!q) break;
      const de = banco[Number(q.e.id.slice(1))], r = modo === "sí" || modo !== "no" && q.f.id === "f" + de[3] && ymDe(q.m) === de[4] ? "si" : "no", e = s.expenses.find((o) => o.id === q.e.id);
      pon(x.adelantoDice(s, e, r, q.f.id, q.m, ahora + k)); resp.push(e.id); anda.dichas.push(q.e.id + ">" + q.f.id + "@" + ymDe(q.m).slice(5) + " " + r);
    }
    return ve() + x.adelantoPreguntas(s, ahora).map((q) => "?" + q.e.id + ">" + q.f.id + "@" + ymDe(q.m).slice(5)).join("");
  });
  if (resp.length) {
    [...new Set(resp)].reverse().forEach((id, k) => { for (let j = 0; j < 9; j++) { const p = x.adelantoDeshace(s, s.expenses.find((o) => o.id === id), ahora + 20 + k * 9 + j); if (!p) break; pon(p); if (!x.adelantoDicha(s, s.expenses.find((o) => o.id === id), ahora)) break; } });
    sale.push("deshecho " + ve());
  }
  return sale.join(" ");
}
const MODOS = ["nada", "verdad", "al final", "no", "sí"];

// [qué pasa, la casa, lo que enseña en cada paso según lo que conteste (mismo orden que MODOS)]
const CASOS = [
  ["casa_77: la del día 2 llega el 22 y la otra cobra de más",
    { rol: "fijos", entran: [["Nomina", 1500, 2], ["Nomina pareja", 1485, 30]],
    banco: [["2027-06-22", 1500, "NOMINA ROBLE SL", 0, "2027-07"], ["2027-06-30", 1544, "NOMINA GLOBEX SA", 1, "2027-06"]],
    pasos: ["r2027-06-01", "r2027-06-30", "o2027-07-02"] },
    ["0 0?n0>f0@07?n1>f0@07 0?n0>f0@07?n1>f0@07",
      "0 0 0 deshecho 0",
      "0 0?n0>f0@07?n1>f0@07 0 deshecho 0",
      "0 0 1500 deshecho 0",
      "0 0 0 deshecho 0"]],
  ["dos_1313: llega antes con 96 € de más, y la otra no llega",
    { rol: "fijos", entran: [["Nomina 2", 1200, 2], ["Nomina Roble", 1029, 7]],
    banco: [["2027-01-26", 1296, "NOMINA ROBLE SL", 0, "2027-02"]],
    pasos: ["r2026-12-01", "r2027-01-31", "o2027-02-08"] },
    ["0 0?n0>f0@02 1200?n0>f0@02",
      "0 0 1029 deshecho 1200",
      "0 0?n0>f0@02 1029 deshecho 1200",
      "0 0 2229 deshecho 1200",
      "0 0 1029 deshecho 1200"]],
  ["dos_8086: 140 € menos de lo previsto, con la otra aún sin leer",
    { rol: "ambos", entran: [["Nomina Globex", 2000, 14], ["Nomina Roble", 2207, 17]],
    banco: [["2027-02-16", 1860, "NOMINA ROBLE SL", 0, "2027-02"], ["2026-11-17", 2207, "NOMINA ACME SL", 1, "2026-11"], ["2027-02-11", 2538, "NOMINA ACME SL", 1, "2027-02"]],
    pasos: ["r2026-11-01", "r2027-02-15", "o2027-02-19"] },
    ["0 0?n2>f1@02 347?n2>f1@02",
      "0 0 -1860 deshecho 347",
      "0 0?n2>f1@02 -1860 deshecho 347",
      "0 0 347 deshecho 347",
      "0 0 -1860 deshecho 347"]],
  ["las dos del día 2, iguales: una el 30 y otra el 1",
    { rol: "fijos", entran: [["Nomina", 2000, 2], ["Nomina pareja", 2000, 2]],
    banco: [["2026-12-30", 2000, "NOMINA ROBLE SL", 0, "2027-01"], ["2027-01-01", 2000, "NOMINA GLOBEX SA", 1, "2027-01"]],
    pasos: ["r2026-12-01", "r2026-12-31", "r2027-01-01", "o2027-01-09"] },
    ["0 0?n0>f0@01 0?n1>f1@01?n0>f1@01 2000?n1>f1@01?n0>f1@01",
      "0 0 0 0 deshecho 2000",
      "0 0?n0>f0@01 0?n1>f1@01?n0>f1@01 0 deshecho 2000",
      "0 0 0 4000 deshecho 4000",
      "0 0 0 0 deshecho 2000"]],
  ["quien pagó otra cosa el mes pasado",
    { rol: "fijos", entran: [["Nomina Globex", 2000, 5], ["Sueldo pareja", 2200, 10]],
    banco: [["2027-02-01", 2000, "NOMINA GLOBEX SA", 0, "2027-02"], ["2027-02-06", 2211, "ACME 2020", 1, "2027-02"], ["2027-02-22", 2000, "NOMINA GLOBEX SA", 0, "2027-03"], ["2027-03-10", 2200, "ACME 2020", 1, "2027-03"]],
    pasos: ["r2027-01-01", "m2027-01-24", "r2027-01-28", "r2027-02-01", "o2027-02-07"] },
    ["0 4200 0 0?n0>f1@02 -2211?n0>f1@02",
      "0 4200 0 0 -2211 deshecho -2211",
      "0 4200 0 0?n0>f1@02 -2211 deshecho -2211",
      "0 4200 0 0 -2211 deshecho -2211",
      "0 4200 0 0 -211 deshecho -2211"]],
  ["las dos el día 1, con los pagadores cruzados",
    { rol: "fijos", entran: [["Sueldo pareja", 1500, 1], ["Nomina pareja", 1200, 1]],
    banco: [["2026-11-21", 1395, "ACME 2020", 0, "2026-12"], ["2026-11-24", 1500, "NOMINA GLOBEX SA", 1, "2026-12"], ["2026-12-25", 1116, "NOMINA GLOBEX SA", 1, "2027-01"], ["2026-12-30", 1200, "ACME 2020", 0, "2027-01"], ["2027-01-20", 1200, "NOMINA GLOBEX SA", 1, "2027-02"], ["2027-02-01", 1500, "NOMINA ACME SL", 0, "2027-02"]],
    pasos: ["r2026-11-01", "m2026-12-19", "m2026-12-25", "r2026-12-30", "m2027-01-01", "o2027-01-09", "o2027-01-10"] },
    ["0 -195 -1311 0?n2>f0@01 1500?n3>f1@01?n2>f0@01 1500?n3>f1@01?n2>f0@01 1500?n3>f1@01?n2>f0@01",
      "0 -195 -1311 0 0 0 0 deshecho 0",
      "0 -195 -1311 0?n2>f0@01 1500?n3>f1@01?n2>f0@01 1500?n3>f1@01?n2>f0@01 1500 deshecho 1500",
      "0 -195 -1311 0 1500 1500 1500 deshecho 1500",
      "0 -195 -1311 0 0 0 0 deshecho 300"]],
  ["tres entradas iguales",
    { rol: "ambos", entran: [["Nomina Acme", 2000, 31], ["Nomina 2", 2000, 28], ["Nomina Roble", 2000, 1]],
    banco: [["2026-11-20", 2000, "NOMINA ACME SL", 0, "2026-11"], ["2026-11-21", 1600, "NOMINA ACME SL", 1, "2026-11"], ["2026-11-22", 2500, "ACME 2020", 2, "2026-12"], ["2026-12-14", 2000, "NOMINA ACME SL", 1, "2026-12"], ["2026-12-31", 2500, "NOMINA ROBLE SL", 2, "2027-01"], ["2027-01-21", 1600, "NOMINA ROBLE SL", 1, "2027-01"], ["2027-01-23", 2010, "NOMINA ACME SL", 0, "2027-01"]],
    pasos: ["r2026-11-01", "r2026-11-30", "o2026-12-02", "m2026-12-17", "r2027-01-23"] },
    ["0 0?n0>f2@12?n1>f2@12 2000?n0>f2@12?n1>f2@12 2000?n0>f2@12?n1>f2@12 0?n6>f0@01?n5>f1@01",
      "0 0 0 0 0 deshecho 0",
      "0 0?n0>f2@12?n1>f2@12 2000?n0>f2@12?n1>f2@12 2000?n0>f2@12?n1>f2@12 0 deshecho 0",
      "0 0 2000 2000 0 deshecho 0",
      "0 0 0 0 0 deshecho 0"]],
  ["tres, dos el mismo día",
    { rol: "ambos", entran: [["Sueldo", 2200, 14], ["Nomina pareja", 1500, 14], ["Sueldo pareja", 1500, 15]],
    banco: [["2026-11-10", 1320, "NOMINA ACME SL", 0, "2026-11"], ["2026-11-14", 1500, "NOMINA ACME SL", 1, "2026-11"], ["2026-11-15", 1507, "ACME 2020", 2, "2026-11"], ["2027-01-09", 1200, "NOMINA GLOBEX SA", 1, "2027-01"], ["2027-01-12", 1500, "ACME 2020", 2, "2027-01"]],
    pasos: ["r2026-10-01", "m2026-11-03", "r2026-11-11", "m2026-12-08", "o2026-12-27"] },
    ["0 5200 0?n0>f1@11 693?n0>f1@11 5893?n0>f1@11",
      "0 5200 0 2193 7393 deshecho 5893",
      "0 5200 0?n0>f1@11 693?n0>f1@11 7393 deshecho 5893",
      "0 5200 0 2193 7393 deshecho 5893",
      "0 5200 0 693 5893 deshecho 5893"]],
  ["una sola, siempre adelantada",
    { rol: "ambos", entran: [["Sueldo", 2000, 5]],
    banco: [["2026-11-29", 1600, "ROBLE INDUSTRIAL", 0, "2026-12"], ["2026-12-31", 2300, "ROBLE INDUSTRIAL", 0, "2027-01"]],
    pasos: ["r2026-10-01", "r2026-11-12", "r2026-11-29", "o2026-12-01", "o2026-12-04"] },
    ["0 0 0?n0>f0@12 0?n0>f0@12 0?n0>f0@12",
      "0 0 0 0 0 deshecho 0",
      "0 0 0?n0>f0@12 0?n0>f0@12 0 deshecho 0",
      "0 0 0 0 0 deshecho 0",
      "0 0 0 0 0 deshecho 0"]],
  ["dos del mismo pagador el mismo día",
    { rol: "fijos", entran: [["Nomina Globex", 1200, 5], ["Nomina Globex", 900, 5], ["Nomina", 1200, 1]],
    banco: [["2027-01-05", 1200, "NOMINA GLOBEX SA", 0, "2027-01"], ["2027-01-25", 904, "NOMINA GLOBEX SA", 1, "2027-02"], ["2027-02-25", 1200, "NOMINA ACME SL", 2, "2027-03"], ["2027-03-02", 900, "NOMINA GLOBEX SA", 1, "2027-03"]],
    pasos: ["r2027-01-01", "r2027-01-11", "r2027-01-14", "r2027-01-28", "r2027-02-01", "o2027-02-05", "o2027-02-21"] },
    ["0 0 0 0?n1>f1@02 0?n1>f0@02 1200?n1>f0@02 1200?n1>f0@02",
      "0 0 0 0 0 1200 1200 deshecho 1200",
      "0 0 0 0?n1>f1@02 0?n1>f0@02 1200?n1>f0@02 1200 deshecho 1200",
      "0 0 0 0 0 2100 2100 deshecho 2100",
      "0 0 0 0 0 1200 1200 deshecho 1200"]],
  ["otro ingreso que no es nómina, y una lectura sin saldo",
    { rol: "fijos", entran: [["Nomina", 2200, 14], ["Nomina Acme", 900, 25]],
    banco: [["2026-10-16", 900, "NOMINA ACME SL", 1, "2026-10"], ["2026-11-04", 2046, "NOMINA ROBLE SL", 0, "2026-11"], ["2026-11-18", 900, "NOMINA ACME SL", 1, "2026-11"], ["2026-12-07", 1760, "NOMINA ROBLE SL", 0, "2026-12"], ["2026-12-11", 900, "ALQUILER PISO"], ["2026-12-17", 904, "NOMINA ACME SL", 1, "2026-12"]],
    pasos: ["r2026-10-01", "r2026-11-04", "r2026-11-10", "r2026-11-11", "m2026-11-23", "o2026-12-22"] },
    ["0 0?n1>f0@11 0?n1>f0@11 0?n1>f0@11 1300?n1>f0@11 -2264?n1>f0@11",
      "0 0 0 0 -900 -2264 deshecho -2264",
      "0 0?n1>f0@11 0?n1>f0@11 0?n1>f0@11 1300?n1>f0@11 -2264 deshecho -2264",
      "0 0 0 0 1300 -64 deshecho -2264",
      "0 0 0 0 -900 -2264 deshecho -2264"]],
  ["dicha la verdad y deshecha en otra lectura: la que ancla el banco no se descuenta otra vez",
    { rol: "fijos", entran: [["Nomina Globex", 2000, 25], ["Sueldo", 1500, 26]],
    banco: [["2026-12-12", 1500, "ROBLE INDUSTRIAL", 1, "2026-12"], ["2026-12-21", 2000, "NOMINA GLOBEX SA", 0, "2026-12"], ["2027-01-17", 1725, "ROBLE INDUSTRIAL", 1, "2027-01"], ["2027-01-20", 2000, "NOMINA GLOBEX SA", 0, "2027-01"], ["2027-01-21", 900, "PAGA EXTRA ROBLE SL"]],
    pasos: ["r2026-12-01", "r2026-12-07", "r2026-12-24", "o2027-01-02", "o2027-01-15", "r2027-01-21"] },
    ["0 0 0?n0>f1@12 1500?n0>f1@12 1500?n0>f1@12 0",
      "0 0 0 0 0 0 deshecho 0",
      "0 0 0?n0>f1@12 1500?n0>f1@12 1500?n0>f1@12 0",
      "0 0 0 1500 1500 0 deshecho 0",
      "0 0 0 0 0 0 deshecho 0"]],
  ["las dos del día 1, iguales y el mismo día",
    { rol: "fijos", entran: [["Nomina", 2000, 1], ["Nomina pareja", 2000, 1]],
    banco: [["2026-12-27", 2000, "ROBLE INDUSTRIAL", 0, "2027-01"], ["2026-12-27", 2000, "GLOBEX SA", 1, "2027-01"]],
    pasos: ["r2026-12-01", "r2026-12-27", "o2027-01-01", "o2027-02-03"] },
    ["0 0?n0>f1@01?n1>f0@01 0?n0>f1@01?n1>f0@01 4000?n0>f1@01?n1>f0@01",
      "0 0 0 4000 deshecho 4000",
      "0 0?n0>f1@01?n1>f0@01 0?n0>f1@01?n1>f0@01 4000 deshecho 4000",
      "0 0 0 4000 deshecho 4000",
      "0 0 0 4000 deshecho 4000"]],
  ["dos del mismo pagador, iguales y el mismo día: el «sí» a una no calla la otra",
    { rol: "fijos", entran: [["Sueldo pareja", 1200, 23], ["Nomina pareja", 1200, 21]],
    banco: [["2027-01-17", 1200, "NOMINA ACME SL", 0, "2027-01"], ["2027-01-17", 1200, "NOMINA ACME SL", 1, "2027-01"]],
    pasos: ["r2027-01-01", "r2027-01-17", "o2027-01-25", "o2027-02-01"] },
    ["0 0?n1>f1@01?n0>f0@01 2400?n1>f1@01?n0>f0@01 0?n1>f1@01?n0>f0@01",
      "0 0 0 0 deshecho 0",
      "0 0?n1>f1@01?n0>f0@01 2400?n1>f1@01?n0>f0@01 0 deshecho 0",
      "0 0 2400 1200 deshecho 0",
      "0 0 0 0 deshecho 0"]],
  ["las mismas, con la primera pregunta negada y otra lectura el día 1",
    { rol: "fijos", entran: [["Sueldo pareja", 1200, 23], ["Nomina pareja", 1200, 21]],
    banco: [["2027-01-17", 1200, "NOMINA ACME SL", 1, "2027-01"], ["2027-01-17", 1200, "NOMINA ACME SL", 0, "2027-01"]],
    pasos: ["r2027-01-01", "r2027-01-17", "o2027-01-25", "r2027-02-01"] },
    ["0 0?n1>f1@01?n0>f0@01 2400?n1>f1@01?n0>f0@01 0",
      "0 0 0 0 deshecho 0",
      "0 0?n1>f1@01?n0>f0@01 2400?n1>f1@01?n0>f0@01 0",
      "0 0 2400 0 deshecho 0",
      "0 0 0 0 deshecho 0"]]
];
const x = carga(MODULOS), sinPregunta = (t) => t.replace(/\?\S*/g, "").split(" "), fallos = [];
for (const [que, casa, sale] of CASOS) {
  MODOS.forEach((m, k) => { const da = anda(x, casa, m); if (da !== sale[k]) fallos.push(que + ", contestando «" + m + "»:\n    da     " + da + "\n    espera " + sale[k]); });
  // Deshacer lo que acaba de contestar deja la cifra de quien nunca contestó.
  const [nada, , alFinal] = sale.map(sinPregunta);
  if (alFinal.includes("deshecho")) assert.equal(alFinal.at(-1), nada.at(-1), que + ": deshacer no lo deja como estaba");
}

/* Y NO CANSA: dicho que lo de Globex no es la de Roble, el mes siguiente no se vuelve a preguntar. Pero solo calla si no puede ser ella: cada
   casa trae el freno que, quitado, la deja mal. [qué pasa, la casa, lo que pregunta y lo que enseña diciendo la verdad, el freno] */
const REPITE = [
  ["lo de Globex no es la de Roble", { rol: "aparte", entran: [["Nomina Roble", 1500, 2], ["Nomina Globex", 1200, 25]],
    banco: [["2027-04-25", 1416, "NOMINA GLOBEX SA", 1, "2027-04"], ["2027-04-26", 1500, "NOMINA ROBLE SL", 0, "2027-05"], ["2027-05-25", 1200, "NOMINA GLOBEX SA", 1, "2027-05"], ["2027-05-31", 1500, "NOMINA ROBLE SL", 0, "2027-06"]],
    pasos: ["r2027-04-01", "r2027-04-25", "r2027-04-26", "r2027-05-27", "r2027-05-31", "o2027-06-02"] }, "n0>f0@05 no, n1>f0@05 si | 0 0 0 0 0 0 deshecho 0", ["&&!yaNo(c,x)&&(", "&&("]],
  ["una entrada sin pagador en el nombre puede ser de cualquiera", { rol: "ambos", entran: [["Nomina", 1500, 1], ["Nomina Roble", 1500, 30]],
    banco: [["2027-06-19", 1500, "NOMINA ROBLE SL", 0, "2027-07"], ["2027-06-30", 1500, "NOMINA ROBLE SL", 1, "2027-06"], ["2027-07-30", 1395, "NOMINA ROBLE SL", 1, "2027-07"], ["2027-08-01", 1500, "NOMINA ROBLE SL", 0, "2027-08"]],
    pasos: ["r2027-06-01", "r2027-06-30", "o2027-07-01", "o2027-07-31"] }, "n1>f0@07 no, n0>f0@07 si | 0 0 0 105 deshecho 1605", ["nominaPalabras(c.f.name).length>0&&", ""]],
  ["si la pagó el mes pasado, puede ser ella", { rol: "ambos", entran: [["Nomina Luis", 1276, 29], ["Nomina Globex", 1200, 24]],
    banco: [["2027-03-24", 1200, "NOMINA GLOBEX SA", 1, "2027-03"], ["2027-03-28", 1276, "NOMINA GLOBEX SA", 0, "2027-03"], ["2027-04-22", 1296, "NOMINA GLOBEX SA", 1, "2027-04"], ["2027-04-27", 1378, "NOMINA GLOBEX SA", 0, "2027-04"], ["2027-05-21", 1467, "NOMINA GLOBEX SA", 0, "2027-05"], ["2027-05-23", 1200, "NOMINA GLOBEX SA", 1, "2027-05"]],
    pasos: ["r2027-03-01", "r2027-03-28", "o2027-04-01", "o2027-04-29", "r2027-05-23", "o2027-05-29", "r2027-05-31"] }, "n5>f0@05 no, n4>f0@05 si | 0 0 0 -198 0 0 0 deshecho 0", ["return !c.paga&&", "return "]],
  ["si nadie más cobra de ese pagador, puede ser ella", { rol: "ambos", entran: [["Nomina Roble", 1500, 1]],
    banco: [["2027-04-27", 1480, "ACME SL", 9, ""], ["2027-05-01", 1500, "NOMINA ROBLE SL", 0, "2027-05"], ["2027-05-27", 1560, "ACME SL", 0, "2027-06"]],
    pasos: ["r2027-04-01", "r2027-04-28", "r2027-05-01", "r2027-05-28", "o2027-06-01"] }, "n0>f0@05 no, n2>f0@06 si | 0 0 0 0 0 deshecho 1500", ["&&suyas.some(es)&&", "&&"]]
];
const preguntadas = (y, casa) => { const da = anda(y, casa, "verdad"); return anda.dichas.join(", ") + " | " + da; };
for (const [que, casa, sale, [de, a]] of REPITE) {
  const f = "08-motor-bank.js"; assert.equal(MODULOS[f].split(de).length, 2, "sin ancla: " + de);
  assert.equal(preguntadas(x, casa), sale, que);
  assert.notEqual(preguntadas(carga({ ...MODULOS, [f]: MODULOS[f].replace(de, () => a) }), casa), sale, "mutante vivo: " + de);
}

/* EL CASO QUE LO DESTAPÓ: la de Roble, del día 1, llega el 28 con otro importe, casi el de la pareja. O la cifra del 1 es la del banco, o la
   pregunta sigue ahí el 15 de enero. Y dicha la verdad, el 1 enseña lo que hay. */
const NOMBRES = [["Nomina Roble", "Nomina pareja"], ["Nomina", "Nomina pareja"], ["Nomina Roble", "Nomina Globex"], ["Sueldo", "Sueldo pareja"], ["Nomina Ana", "Nomina Luis"], ["Ana", "Luis"]];
let variantes = 0;
for (const rol of ["fijos", "ambos"]) for (const dia of [5, 10, 20]) for (const imp of [1500, 1900]) for (const [a, b] of NOMBRES) {
  const casa = { rol, entran: [[a, 2000, 1], [b, imp, dia]], pasos: ["r2026-10-01", "r2026-11-03", "r2026-11-27", "r2026-11-28", "o2026-12-01", "o2026-12-" + dos(dia + 1), "o2027-01-01", "o2027-01-15"],
    banco: [["2026-11-01", 2000, "NOMINA ROBLE SL", 0, "2026-11"], ["2026-11-" + dos(dia), imp, "NOMINA GLOBEX SA", 1, "2026-11"], ["2026-11-28", imp, "NOMINA ROBLE SL", 0, "2026-12"]] };
  const que = [rol, dia, imp, a, b].join(" / "), nada = anda(x, casa, "nada").split(" "), si = anda(x, casa, "verdad").split(" ");
  if (nada[4] !== "0" && nada.slice(4).some((t) => !t.includes("?"))) fallos.push(que + ": se equivoca y no pregunta: " + nada.join(" "));
  if (si[4] !== "0") fallos.push(que + ": dicha la verdad, el 1 sigue mal: " + si.join(" "));
  variantes++;
}
assert.deepEqual(fallos, [], "\n" + fallos.join("\n"));

// Cada freno, quitado de uno en uno: si ninguna casa lo nota, no protege a nadie.
const B = "08-motor-bank.js", P = "07-tab-patri-fijos.js", MUTANTES = [
  [B,"if(dif>want*(paga?0.5:0.25)||!(","if(!("],
  [B,"want*(paga?0.5:0.25)","want*0.25"],
  [B,"d>= -FLOW_ADELANTO||dicho||paga","d>= -FLOW_ADELANTO||paga"],
  [B,"||paga&&!otroMes(x))",")"],
  [B,"falta=!ya&&vale(f)&&(o===sig||o===este&&p>l.d);","falta=!ya&&vale(f)&&o===este&&p>l.d;"],
  [B,"falta=!ya&&vale(f)&&(o===sig","falta=vale(f)&&(o===sig"],
  [B,"lejos:falta&&o===este&&d< -FLOW_ADELANTO&&!(g&&g.r===\"no\")","lejos:false"],
  [B,"return !dicho&&(c.paga||!k.paga)&&","return (c.paga||!k.paga)&&"],
  [B,"return !dicho&&(c.paga||!k.paga)&&","return !dicho&&"],
  [B,"(c.casi&&!k.casi||c.pal&&!k.pal&&!k.casi)","(c.pal&&!k.pal&&!k.casi)"],
  [B,"(c.casi&&!k.casi||c.pal&&!k.pal&&!k.casi)","(c.casi&&!k.casi)"],
  [B,"if(suya&&!otras.length&&(v.sig||!suya.falta)) return;",""],
  [B,"c!=null&&!(o===sig&&c===1)||","c!=null||"],
  [B,"&&casa(f)&&flowFilaLibre(z,del)&&!suyas.some(function(h){ return h!==f&&casa(h); });","&&casa(f)&&flowFilaLibre(z,del);"],
  [B,"return f&&!flowFilaVetada(s,f,x)?f.id+\"|\"+g.v.m:null; });","return null; });"],
  [B,"(accDaily(a)&&expenseCountsCash(x,s)||d<leido||d===leido&&!a.balanceStale);","true;"],
  [B,"const g=adelantoDe(s,nominaFila(x)); return !(g&&g.r===\"no\");","return true;"],
  [B,"if(p.k!==k||visto.has(p.x)) return false;","if(p.k!==k||visto.has(p.x)||de.has(p.x)) return false;"],
  [B,"return y===l.y&&m===l.m&&flowDay(f,y,m)>l.d?Number(f.amount):0;","return 0;"],
  [B,"cerro=dia>1?[]:","cerro=true?[]:"],
  [B,"if(no===flowNoDicho(n,f,e,ent)) return f;\n","return f;\n"],
  [B,"if(!tx||c==null&&flowEarlyBankTx(s,f,y,m,l.d)) return f;\n","return f;\n"],
  [B,"if(!tx||c==null&&flowEarlyBankTx(s,f,y,m,l.d)) return f;\n","if(!tx) return f;\n"],
  [B,"if(no?tx||flowEarlyBankMatches(n,f,y,m,l.d).length<2:c!==dia||!flowFilaCasa(s,f,e,y,m)) return f;","if(no) return f;"],
  [B,"if(no?tx||flowEarlyBankMatches(n,f,y,m,l.d).length<2:c!==dia||!flowFilaCasa(s,f,e,y,m)) return f;","if(!no) return f;"],
  [B,"eur+=a.eur-b.eur;",""],
  [B,"a.sig.has(f.id)===b.sig.has(f.id)) return f;","true) return f;"],
  [B,"&&adelantoDe(s,v.e).r===v.r&&!otra(v);","&&adelantoDe(s,v.e).r===v.r;"],
  [B,"&&(!!fila||flowQuien(z)!==q&&","&&(flowQuien(z)!==q&&"]
], vivos = [];
for (const [f, de, a] of MUTANTES) {
  if (MODULOS[f].split(de).length !== 2) { vivos.push("sin ancla: " + de); continue; }
  const y = carga({ ...MODULOS, [f]: MODULOS[f].replace(de, () => a) });
  if (CASOS.every(([, casa, sale]) => MODOS.every((m, k) => { try { return anda(y, casa, m) === sale[k]; } catch { return false; } }))) vivos.push(de + " → " + a);
}
assert.deepEqual(vivos, [], "mutantes vivos");
console.log("Sin contestar no se mueve y la pregunta sigue: " + CASOS.length + " casas, " + variantes + " variantes y " + MUTANTES.length + " mutantes cazados");

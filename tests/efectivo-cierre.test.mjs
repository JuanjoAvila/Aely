#!/usr/bin/env node
/**
 * FIN-01 — EL CIERRE DE MES REPARTE EL GASTO POR BANCO.
 *
 * Fallo que cubre (auditoría 2026-09-09, contrastado en código): `reconcileTR` sumaba TODOS los
 * gastos del mes cerrado y se los restaba a la cuenta de gasto diario, sin mirar `e.ent`. Una
 * compra pagada del sobre de efectivo bajaba Trade Republic y dejaba el sobre intacto — y el
 * sobre no arrastraba nada, porque `monthNetForAccount` recorre fijos/deudas/puntuales/flujos y
 * NO mira `s.expenses`.
 *
 * Lo malo es que el patrimonio TOTAL seguía cuadrando: los dos saldos por separado mentían y
 * nadie lo notaba. Durante el mes `saldoCuentaMostrada` sí reparte bien, así que el saldo del
 * sobre bajaba durante el mes y REBOTABA hacia arriba el día 1.
 *
 * La regla de reparto es la misma de `gastoDelMesPorBanco` (00-core), a propósito: si el cierre
 * usa un criterio y el saldo mostrado otro, vuelve el bug de «la app y el widget no dicen lo
 * mismo» por otra puerta.
 */
import assert from "node:assert/strict";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const ctx = loadPureLogicFromFile();

let failed = 0;
function t(name, fn) {
  try { fn(); console.log("  ✓ " + name); }
  catch (e) { failed++; console.error("  ✗ " + name + "\n      " + e.message); }
}

// Mes anterior al reloj real, sin depender de en qué día se ejecute la suite.
function mesAtras(n) {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - n);
  // `mk`/`mkOf` no salen del cargador de lógica pura; misma fórmula que 01-i18n.js:2288.
  const key = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  return { key: key, y: d.getFullYear(), m: d.getMonth() + 1 };
}
function diaDe(mes, dia) {
  return new Date(mes.y + "-" + String(mes.m).padStart(2, "0") + "-" + String(dia).padStart(2, "0") + "T12:00:00").toISOString();
}

function estado(o) {
  o = o || {};
  return {
    accounts: [
      { id: "tr1", ent: "trade_republic", name: "Trade Republic", value: o.tr != null ? o.tr : 1000, role: "diario", spendFrom: true, inject: 0 },
      { id: "ef1", ent: "efectivo", name: "Efectivo", value: o.cash != null ? o.cash : 100, role: "fijos" },
    ],
    expenses: o.expenses || [],
    fixed: [], debts: [], oneoffs: [], flows: [], investments: [],
    settings: { expenseBanks: ["efectivo"] },
    trAnchor: o.anchor,
  };
}
const cuenta = (s, ent) => s.accounts.find((a) => a.ent === ent);

console.log("efectivo-cierre");

const prev = mesAtras(1);

t("★ una compra en efectivo del mes cerrado baja el SOBRE, no Trade Republic", () => {
  const s = estado({
    anchor: prev.key,
    expenses: [{ id: "e1", amount: 20, ent: "efectivo", source: "manual", category: "bares", date: diaDe(prev, 12) }],
  });
  const ns = ctx.reconcileTR(s);
  assert.equal(cuenta(ns, "trade_republic").value, 1000, "TR no debe moverse: esa compra no salió de TR");
  assert.equal(cuenta(ns, "efectivo").value, 80, "el sobre tiene que arrastrar sus propias compras");
});

t("el patrimonio total no cambia con el arreglo (lo que cambia es de quién sale)", () => {
  const s = estado({
    anchor: prev.key,
    expenses: [{ id: "e1", amount: 20, ent: "efectivo", source: "manual", category: "bares", date: diaDe(prev, 12) }],
  });
  const ns = ctx.reconcileTR(s);
  const total = ns.accounts.reduce((a, x) => a + x.value, 0);
  assert.equal(total, 1080, "1100 − 20; el fallo antiguo también daba 1080 con los dos saldos torcidos");
});

t("las compras de la cuenta diaria se le siguen restando a ella", () => {
  const s = estado({
    anchor: prev.key,
    expenses: [{ id: "e1", amount: 30, ent: "trade_republic", source: "macrodroid", category: "super", date: diaDe(prev, 5) }],
  });
  const ns = ctx.reconcileTR(s);
  assert.equal(cuenta(ns, "trade_republic").value, 970);
  assert.equal(cuenta(ns, "efectivo").value, 100);
});

t("un gasto SIN banco sigue cayendo en la cuenta de gasto diario (no cambia el comportamiento)", () => {
  const s = estado({
    anchor: prev.key,
    expenses: [{ id: "e1", amount: 15, source: "manual", category: "otros", date: diaDe(prev, 8) }],
  });
  const ns = ctx.reconcileTR(s);
  assert.equal(cuenta(ns, "trade_republic").value, 985);
  assert.equal(cuenta(ns, "efectivo").value, 100);
});

t("gasto de un banco que NO es de gasto diario no toca ni TR ni el sobre", () => {
  const s = estado({
    anchor: prev.key,
    expenses: [{ id: "e1", amount: 40, ent: "sabadell", source: "ob:sabadell", category: "recibos", date: diaDe(prev, 9) }],
  });
  const ns = ctx.reconcileTR(s);
  assert.equal(cuenta(ns, "trade_republic").value, 1000, "un recibo de Sabadell no sale del efectivo de TR");
  assert.equal(cuenta(ns, "efectivo").value, 100);
});

t("entra dinero en el sobre (importe negativo): el sobre SUBE al cerrar", () => {
  const s = estado({
    anchor: prev.key,
    expenses: [{ id: "e1", amount: -25, ent: "efectivo", source: "manual", category: "ingreso", date: diaDe(prev, 3) }],
  });
  const ns = ctx.reconcileTR(s);
  assert.equal(cuenta(ns, "efectivo").value, 125);
  assert.equal(cuenta(ns, "trade_republic").value, 1000);
});

t("saque de cajero: neutro para el patrimonio, no descuadra ninguna de las dos", () => {
  // Un saque guardado antes del 24/12/2026: bajó el `value` de TR, subió el sobre y dejó un traspaso con ent del BANCO.
  // Al cerrar el mes ese apunte NO puede volver a restarse del sobre.
  const s = estado({
    tr: 950, cash: 150, anchor: prev.key,
    expenses: [{ id: "e1", amount: 50, ent: "trade_republic", source: "manual", category: "traspaso", noCard: true, merchant: "Cajero", date: diaDe(prev, 4) }],
  });
  const ns = ctx.reconcileTR(s);
  assert.equal(cuenta(ns, "efectivo").value, 150, "el sobre ya recibió el dinero: no se le resta nada");
  assert.equal(cuenta(ns, "trade_republic").value, 900, "TR arrastra su propio apunte de cajero");
});

t("dos meses sin abrir la app: cada mes va a su banco", () => {
  const p1 = mesAtras(1), p2 = mesAtras(2);
  const s = estado({
    anchor: p2.key,
    expenses: [
      { id: "e1", amount: 10, ent: "efectivo", source: "manual", category: "bares", date: diaDe(p2, 10) },
      { id: "e2", amount: 30, ent: "efectivo", source: "manual", category: "bares", date: diaDe(p1, 10) },
      { id: "e3", amount: 5, ent: "trade_republic", source: "macrodroid", category: "super", date: diaDe(p1, 11) },
    ],
  });
  const ns = ctx.reconcileTR(s);
  assert.equal(cuenta(ns, "efectivo").value, 60, "100 − 10 − 30");
  assert.equal(cuenta(ns, "trade_republic").value, 995, "1000 − 5");
});

t("sobre creado a mitad de camino: solo arrastra los gastos del mes que se cierra", () => {
  const p1 = mesAtras(1), p2 = mesAtras(2);
  const s = estado({
    anchor: p1.key,   // el ancla empieza en el mes pasado: el de hace dos NO se recorre
    expenses: [
      { id: "e1", amount: 40, ent: "efectivo", source: "manual", category: "bares", date: diaDe(p2, 10) },
      { id: "e2", amount: 15, ent: "efectivo", source: "manual", category: "bares", date: diaDe(p1, 10) },
    ],
  });
  const ns = ctx.reconcileTR(s);
  assert.equal(cuenta(ns, "efectivo").value, 85, "100 − 15; el mes anterior al ancla no se toca");
});

t("el mes EN CURSO no se cierra (lo pinta saldoCuentaMostrada, no reconcileTR)", () => {
  const hoy = mesAtras(0);
  const s = estado({
    anchor: hoy.key,
    expenses: [{ id: "e1", amount: 20, ent: "efectivo", source: "manual", category: "bares", date: diaDe(hoy, 1) }],
  });
  const ns = ctx.reconcileTR(s);
  assert.equal(cuenta(ns, "efectivo").value, 100, "restarlo aquí Y en el saldo mostrado sería contarlo dos veces");
  assert.equal(cuenta(ns, "trade_republic").value, 1000);
});

t("cierre y saldo mostrado coinciden: el sobre no rebota el día 1", () => {
  // Durante el mes el sobre se pinta con `saldoCuentaMostrada`; al cerrarlo, `reconcileTR` deja
  // ese mismo número en `value`. Si los dos no coinciden, el saldo pega un salto el día 1.
  const gastos = [{ id: "e1", amount: 20, ent: "efectivo", source: "manual", category: "bares", date: diaDe(prev, 12) }];
  const spentByBank = ctx.gastoDelMesPorBanco(gastos, "trade_republic");
  const durante = ctx.saldoCuentaMostrada({ id: "ef1", ent: "efectivo", value: 100, role: "fijos" }, { spentByBank: spentByBank, paidNetByBank: {} });
  const ns = ctx.reconcileTR(estado({ anchor: prev.key, expenses: gastos }));
  assert.equal(durante, 80);
  assert.equal(cuenta(ns, "efectivo").value, durante, "el cierre tiene que dejar el saldo que ya se estaba pintando");
});

t("el round-up del cierre mira los mismos gastos que el de la pantalla", () => {
  // Durante el mes, `11-app-main.js:1483` estima el round-up sobre gastos ya filtrados por
  // `expenseCountsCash`. Al cerrar se calculaba sobre el mes ENTERO: una compra con tarjeta de un
  // banco que NO es de gasto diario inflaba el round-up y el saldo de TR pegaba un salto el día 1.
  const s = estado({
    anchor: prev.key,
    expenses: [{ id: "e1", amount: 10.5, ent: "sabadell", source: "ob:sabadell", category: "super", date: diaDe(prev, 7) }],
  });
  s.accounts[0].roundup = 1;   // multiplicador x1
  const ns = ctx.reconcileTR(s);
  assert.equal(cuenta(ns, "trade_republic").value, 1000, "ni el gasto ni su calderilla salen de TR");
});

t("y sí cuenta la calderilla de las compras que la pantalla sí suma", () => {
  const s = estado({
    anchor: prev.key,
    expenses: [{ id: "e1", amount: 10.5, ent: "trade_republic", source: "macrodroid", category: "super", date: diaDe(prev, 7) }],
  });
  s.accounts[0].roundup = 1;
  const ns = ctx.reconcileTR(s);
  // 1000 − 10,50 de la compra − 0,50 de round-up
  assert.equal(cuenta(ns, "trade_republic").value, 989, "la compra de TR sí redondea");
});

/* SIN CUENTA DE GASTO DIARIO EL MES TAMBIÉN SE CIERRA (24/12/2026). `reconcileTR` salía al no encontrarla: el sobre
   volvía a 100 el día 1 y los recibos del mes cerrado dejaban de restar. */
const hoy = mesAtras(0);
const gasto = (mes, eur) => ({ id: "g" + mes.key + eur, amount: eur, ent: "efectivo", source: "manual", category: "bares", date: diaDe(mes, 12) });
function sinDiaria(o) {
  const s = estado(o);
  s.accounts = [s.accounts[1], { id: "sb", ent: "sabadell", name: "Recibos", value: 500, role: "fijos" }];
  s.fixed = [{ id: "luz", name: "Luz", amount: 30, account: "sabadell", freq: "mes", day: 1 }];
  s._netoUnaCuenta = true;
  s.cierreSinDiaria = o.anchor;
  return Object.assign(s, o.extra);
}
const valores = (s) => [cuenta(s, "efectivo").value, cuenta(s, "sabadell").value];

t("sin diaria: el mes pasado cierra el sobre (100 − 20) y los recibos (500 − 30)", () => {
  const ns = ctx.reconcileTR(sinDiaria({ anchor: prev.key, expenses: [gasto(prev, 20)] }));
  assert.deepEqual(valores(ns), [80, 470]);
  assert.equal(ns.trAnchor, hoy.key);
  assert.deepEqual(valores(ctx.reconcileTR(JSON.parse(JSON.stringify(ns)))), [80, 470], "abrir otra vez no lo resta de nuevo");
});

t("sin diaria: dos meses sin abrir cierran los dos", () => {
  const p2 = mesAtras(2);
  const ns = ctx.reconcileTR(sinDiaria({ anchor: p2.key, expenses: [gasto(p2, 10), gasto(prev, 20)] }));
  assert.deepEqual(valores(ns), [70, 440]);
});

t("sin diaria: al actualizar no se resta de golpe lo de antes, y desde hoy cierra", () => {
  // Con la versión anterior el ancla se quedaba parada: sin su marca, o con una de otro mes, no se sabe qué corrigió a mano.
  const p3 = mesAtras(3);
  for (const [anchor, marca] of [[prev.key, undefined], [p3.key, undefined], [p3.key, mesAtras(4).key]]) {
    const ns = ctx.reconcileTR(sinDiaria({ anchor: anchor, expenses: [gasto(p3, 10), gasto(prev, 20)], extra: { cierreSinDiaria: marca } }));
    assert.deepEqual(valores(ns), [100, 500]);
    assert.equal(ns.trAnchor, hoy.key);
    assert.equal(ns.cierreSinDiaria, hoy.key);
  }
});

t("sin diaria: un saldo tecleado este mes ya lleva dentro el pasado", () => {
  const s = sinDiaria({ anchor: prev.key, expenses: [gasto(prev, 20)] });
  cuenta(s, "efectivo").saldoLeidoAt = new Date().toISOString();
  assert.deepEqual(valores(ctx.reconcileTR(s)), [100, 470]);
});

t("sin diaria: el mes en curso no se cierra", () => {
  assert.deepEqual(valores(ctx.reconcileTR(sinDiaria({ anchor: hoy.key, expenses: [gasto(hoy, 20)] }))), [100, 500]);
});

t("sin diaria: lo que no tiene día no se resta de golpe al cerrar (nunca se vio restado)", () => {
  const s = sinDiaria({ anchor: prev.key });
  s.fixed.push({ id: "agua", name: "Agua", amount: 45, account: "sabadell", freq: "mes", day: null });
  s.flows = [{ id: "tras", kind: "income", name: "Ayuda", amount: 200, to: "sabadell", day: null }];
  assert.deepEqual(valores(ctx.reconcileTR(s)), [100, 470]);
});

t("quien deja de tener cuenta diaria a mitad de mes también cierra ese mes", () => {
  // Con diaria, el arranque de este mes deja la marca; luego la quita y no vuelve a abrir hasta el mes siguiente.
  const antes = ctx.reconcileTR(estado({ anchor: hoy.key }));
  assert.equal(antes.cierreSinDiaria, hoy.key);
  const s = sinDiaria({ anchor: prev.key, expenses: [gasto(prev, 20)], extra: { cierreSinDiaria: prev.key } });
  assert.deepEqual(valores(ctx.reconcileTR(s)), [80, 470]);
});

/* Orden 324 (26/12/2026): lo mismo con el reloj de fin de año, abriendo antes y sin abrir, y poniendo una cuenta como
   diaria después. Cuatro meses de recibos viejos se restaban de golpe al reabrir. */
t("sin diaria: el 1 de enero los saldos no suben, y poner una cuenta como diaria no quita dinero", () => {
  const c = loadPureLogicFromFile(), reloj = { ms: 0 };
  c.Date = class extends Date { constructor(...a) { super(...(a.length ? a : [reloj.ms])); } static now() { return reloj.ms; } };
  const abre = (s, d) => { reloj.ms = Date.parse(d + "T12:00:00Z"); return c.reconcileTR(JSON.parse(JSON.stringify(s))); };
  const ve = (s) => s.accounts.map((a) => c.saldoCuentaMostrada(a, c.insumosSaldoGasto(s)));
  const pone = (s) => { const i = c.insumosSaldoGasto(s); return c.applyAccountRole(s, { ...i, roundupThisMonth: i.roundup, monthlyInvestThisMonth: i.monthlyInvest }, "sb", "ambos"); };
  const guardado = () => {
    const s = sinDiaria({ anchor: "2026-08", expenses: [{ id: "g", amount: 20, ent: "efectivo", source: "manual", category: "bares", date: "2026-12-10T12:00:00.000Z" }] });
    delete s.cierreSinDiaria;
    return s;
  };
  for (const dias of [["2026-12-28", "2026-12-31", "2027-01-01", "2027-01-02"], ["2026-12-31", "2027-01-01"], ["2026-12-28", "2027-01-02"]]) {
    let s = guardado();
    reloj.ms = Date.parse("2026-12-28T12:00:00Z");
    const antes = ve(s);
    for (const d of dias) { s = abre(s, d); assert.deepEqual(ve(s), antes.map((v, i) => v - (i === 1 && d >= "2027" ? 30 : 0)), d + " de " + dias); }
    const con = pone(s);
    assert.deepEqual(ve(con), ve(s), "cambiar el rol no mueve lo pintado");
    assert.deepEqual(ve(abre(con, "2027-01-02")), ve(s), "ni al reabrir");
  }
  // Sin haber abierto antes del cambio de mes no se sabe qué corrigió a mano: se queda, y tampoco pierde al cambiar el rol.
  const tarde = abre(guardado(), "2027-01-01"), con = pone(tarde);
  assert.deepEqual(ve(abre(con, "2027-01-02")), ve(tarde));
});

/* La nómina del día 1 que llega el 30 o el 31 (27/12/2026): el saldo leído ya la traía y el 1 de enero el calendario la sumaba otra
   vez. Se lee el banco el último día y se abre en enero sin volver a leer: lo pintado tiene que ser lo del banco, y el día previsto
   (el 1, el 2 o el 5) no puede moverlo. `cifra`: lo que dice el banco, a mano. */
t("la nómina que llega antes de su día no se suma otra vez al cerrar el mes", () => {
  const c = loadPureLogicFromFile(), reloj = { ms: 0 };
  c.Date = class extends Date { constructor(...a) { super(...(a.length ? a : [reloj.ms])); } static now() { return reloj.ms; } };
  const abre = (s, d) => { reloj.ms = Date.parse(d + "T12:00:00Z"); const q = d.split("-").map(Number); return c.reconcileEarlyIncomeAnchors(c.reconcileTR(JSON.parse(JSON.stringify(s))), q[0], q[1], q[2]); };
  const ve = (s) => c.saldoCuentaMostrada(s.accounts[0], c.insumosSaldoGasto(s));
  const lee = (s, d, saldo) => { s = abre(s, d); return c.applyBankBalances(s, [{ aspsp: "Sabadell", ok: true, accountPhases: 1, balanceAt: new Date(reloj.ms).toISOString(), accounts: [{ uid: "S1", iban: "S1", balanceOk: true, balanceAt: new Date(reloj.ms).toISOString(), balances: [{ type: "CLBD", amount: saldo }] }] }]).state; };
  const fila = (id, dia, eur, merchant, x) => ({ id, ent: "sabadell", date: "2026-12-" + dia + "T12:00:00.000Z", amount: -eur, merchant, obName: merchant, category: eur > 0 ? "ingreso" : "super", source: "ob", status: "BOOK", obAcc: "S1", extId: "X" + id, ...x });
  const prevista = (id, name, amount, day, x) => ({ id, kind: "income", name, amount, to: "sabadell", day, ...x });
  const monta = (role, spendFrom, flows, expenses, x) => ({ accounts: [{ id: "s", ent: "sabadell", name: "N", role, spendFrom, value: 2000, bankIban: "S1", ...x }], flows, expenses, fixed: [], debts: [], oneoffs: [], deleted: [], investments: [], assets: [], obAccounts: [], bankTx: expenses.map(({ id, ent, date, amount, merchant }) => ({ id: "b" + id, ent, date: date.slice(0, 10), amount, merchant, status: "BOOK" })), gemelos: [], settings: { expenseBanks: ["sabadell"] }, _netoUnaCuenta: true, trAnchor: "2026-12", cierreSinDiaria: "2026-12", trasAbonoDesde: 20261101 });
  const compra = fila("g", "10", -300, "SUPER ENCINA"), nom = (dia, x) => fila("n", dia, 1500, "NOMINA ACME SL", x);
  const CASOS = [
    // [qué, entradas previstas, movimientos, día de la lectura, cifra]
    ["la del 1, el 31", [prevista("f", "Nomina", 1500, 1)], [nom("31")], "31", 3200],
    ["la del 1, el 30", [prevista("f", "Nomina", 1500, 1)], [nom("30")], "31", 3200],
    ["la del 5, el 30", [prevista("f", "Nomina", 1500, 5)], [nom("30")], "31", 3200],
    ["la del 28, el 25", [prevista("f", "Nomina", 1500, 28)], [nom("25")], "25", 3200],
    ["la del 1 subida", [prevista("f", "Nomina", 1500, 1)], [nom("31", { amount: -1620 })], "31", 3320],
    ["con la paga extra el mismo día", [prevista("f", "Nomina", 1500, 1)], [nom("31"), fila("p", "31", 1500, "PAGA EXTRA ACME SL")], "31", 4700],
    ["dos nóminas del día 1", [prevista("f", "Nomina Acme", 1500, 1), prevista("h", "Nomina Globex", 900, 1)], [nom("31"), fila("m", "31", 900, "NOMINA GLOBEX SA")], "31", 4100],
  ];
  for (const [role, spendFrom] of [["fijos", false], ["ambos", false], ["ambos", true]]) for (const [que, flows, filas, dia, cifra] of CASOS) {
    const quien = que + ", " + role + (spendFrom ? " con gasto diario" : "");
    const s = lee(monta(role, spendFrom, flows, [compra, ...filas]), "2026-12-" + dia, cifra);
    assert.equal(ve(s), cifra, quien + ", al leer");
    let e = s;
    for (const d of ["2026-12-31", "2027-01-01", "2027-01-02", "2027-01-06"]) { e = abre(e, d); assert.equal(ve(e), cifra, quien + ", el " + d); }
    assert.equal(ve(abre(s, "2027-01-06")), cifra, quien + ", sin abrir hasta el 6");
    // El móvil que cierra el mes antes de bajar los movimientos solo tiene la cuenta: vale lo que apuntó el que leyó.
    if (!spendFrom && role === "fijos") {
      const sinFilas = abre({ ...s, expenses: [] }, "2027-01-01");
      assert.equal(ve(sinFilas), cifra, quien + ", sin los movimientos");
      assert.equal(ve(abre({ ...sinFilas, expenses: s.expenses }, "2027-01-06")), cifra, quien + ", al llegarle");
    }
  }
  // La de Navidad, más de una semana antes, con y sin la de diciembre cobrada en su día: 1.500 de más del 1 de enero a la primera lectura.
  for (const role of ["fijos", "ambos"]) for (const [dia, previsto] of [["24", 1], ["20", 1], ["21", 2], ["24", 5]]) for (const dos of [false, true]) {
    const filas = [nom(dia)], cifra = dos ? 4700 : 3200;
    if (dos) filas.push(fila("d", "0" + previsto, 1500, "NOMINA ACME SL"));
    let e = lee(monta(role, false, [prevista("f", "Nomina", 1500, previsto)], [compra, ...filas]), "2026-12-31", cifra);
    for (const d of ["2026-12-31", "2027-01-01", "2027-01-06", "2027-01-12"]) { e = abre(e, d); assert.equal(ve(e), cifra, role + ", la del " + previsto + " cobrada el " + dia + (dos ? " y la de diciembre" : "") + ", el " + d); }
  }
  // Más de una semana antes no vale la que es de otro mes ni la que otra entrada parecida cobró en su día (28/12/2026).
  for (const role of ["fijos", "ambos"]) {
    const en = (flows, filas, leido, cifra, d) => ve(abre(lee(monta(role, false, flows, filas), "2026-12-" + leido, cifra), d));
    const suya = fila("p", "30", 1500, "NOMINA ROBLE SL"), yPareja = [prevista("f", "Nomina", 1500, 28), prevista("h", "Nomina pareja", 1500, 30)];
    for (const [d, cifra] of [["2027-01-27", 5000], ["2027-01-28", 6500], ["2027-01-30", 8000]])
      assert.equal(en(yPareja, [nom("28"), suya], "31", 5000, d), cifra, role + ": la de la pareja del 30 no es la suya de enero, el " + d);
    assert.equal(en([prevista("f", "Nomina", 1500, 10), prevista("h", "Nomina 2", 1500, 25)], [nom("10"), fila("p", "25", 1500, "NOMINA ACME SL")], "31", 5000, "2027-01-10"), 6500, role + ": ni la del 25 la del 10 de enero");
    assert.equal(en([prevista("f", "Nomina", 1500, 10), prevista("h", "Nomina pareja", 1500, 30)], [nom("10"), suya], "31", 5000, "2027-01-10"), 6500, role + ": ni la del 30, a 11 días");
    assert.equal(en([prevista("f", "Nomina", 1500, 28)], [nom("15")], "16", 3500, "2027-01-01"), 5000, role + ": ni una segunda paga del 15, a 13 días, la del 28");
    assert.equal(en([prevista("f", "Nomina", 1500, 28)], [nom("28"), suya], "31", 5000, "2027-01-28"), 6500, role + ": ni un segundo abono del 30 la del 28 de enero");
    assert.equal(en([prevista("f", "Nomina", 1500, 30)], [nom("01")], "02", 3500, "2027-01-01"), 5000, role + ": la de noviembre cobrada el 1 no es la de diciembre");
  }
  // Lo que no es ella se sigue sumando en su día: un anticipo, y la que aún no estaba al leer.
  const otra = (filas, leido, cifra) => ve(abre(lee(monta("fijos", false, [prevista("f", "Nomina", 1500, 1)], filas), "2026-12-" + leido, cifra), "2027-01-01"));
  assert.equal(otra([fila("a", "30", 400, "ANTICIPO NOMINA ACME SL")], "31", 2400), 3900, "un anticipo no es la nómina");
  assert.equal(otra([fila("a", "22", 1500, "ALQUILER PISO")], "31", 3500), 5000, "ni un ingreso igual, sin su nombre, de hace más de una semana");
  assert.equal(otra([nom("31")], "28", 2000), 3500, "leído antes de que llegara: el saldo no la trae");
  // Con dos nóminas casi iguales manda el nombre entero: la extra de Acme no es la de Roble, que aún no ha llegado; y la que Acme cobró
  // el 2 es la suya, no un «Sueldo», que llegó el 27 y no se suma otra vez el día 1.
  for (const role of ["fijos", "ambos"]) {
    const dos = (flows, filas, leido, cifra, d) => ve(abre(lee(monta(role, false, flows, filas), "2026-12-" + leido, cifra), d));
    const roble = [[prevista("f", "Nomina Acme", 1500, 2), prevista("h", "Nomina Roble", 1510, 2)], [nom("26"), fila("p", "26", 1500, "NOMINA ACME SL")], "28", 5000];
    assert.equal(dos(...roble, "2027-01-01"), 5000, role + ": ninguna ha llegado a su día");
    assert.equal(dos(...roble, "2027-01-02"), 6510, role + ": falta la de Roble");
    const sueldo = [[prevista("f", "Nomina Acme", 1500, 5), prevista("h", "Sueldo", 1500, 1)], [nom("02"), fila("m", "27", 1500, "NOMINA ROBLE SA")], "31", 5000];
    assert.equal(dos(...sueldo, "2027-01-01"), 5000, role + ": el sueldo ya había llegado");
    assert.equal(dos(...sueldo, "2027-01-05"), 6500, role + ": falta la de Acme");
  }
});

t("sin diaria: el sobre creado antes de cerrar el mes pasado se queda en lo contado", () => {
  // 25/12/2026: los 100 se cuentan hoy, y los 20 del mes pasado ya no estaban en la cartera. El cierre los volvía a restar.
  const s = sinDiaria({ anchor: prev.key, expenses: [gasto(prev, 20)] });
  s.accounts = s.accounts.filter((a) => a.ent !== "efectivo");
  const con = ctx.ensureEfectivoAccount(s, 100);
  const ve = (x) => ctx.saldoCuentaMostrada(cuenta(x, "efectivo"), ctx.insumosSaldoGasto(x));
  assert.equal(ve(con), 100);
  const ns = ctx.reconcileTR(JSON.parse(JSON.stringify(con)));
  assert.equal(ve(ns), 100);
  assert.equal(cuenta(ns, "sabadell").value, 470, "los recibos del mes sí se cierran");
});

if (failed) { console.error("\nefectivo-cierre: " + failed + " fallo(s)"); process.exit(1); }
console.log("efectivo-cierre: OK");

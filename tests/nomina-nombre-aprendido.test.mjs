#!/usr/bin/env node
/**
 * LA NÓMINA QUE LLEGA ANTES, CON OTRO NOMBRE Y OTRO IMPORTE, SE PREGUNTA (28/12/2026).
 * «Sueldo», 2.000 el 31, llegó el 30 con 2.160 de «ROBLE INDUSTRIAL»: ni el nombre ni el importe casaban y del 31 a la siguiente
 * lectura sobraban 2.000. Darla por ella adivinando fallaba en otras casas, y callando: mientras no conteste, cada cifra es la de la
 * 4.26.394 y la pregunta está a la vista; solo su respuesta la cambia.
 * La verdad es un banco inventado: el saldo inicial más sus movimientos. Cada cifra es la distancia a él, sin volver a leer. Las que no
 * son 0 son las de la 4.26.394, sacadas de su código.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

let ahora = 0;
const conReloj = (c) => { c.Date = class extends Date { constructor(...a) { super(...(a.length ? a : [ahora])); } static now() { return ahora; } }; return c; };
const raiz = new URL("../", import.meta.url), lee = (f) => fs.readFileSync(new URL(f, raiz), "utf8").replaceAll("\r\n", "\n");
const fuente = JSON.parse(lee("src/build-order.json")).map((f) => lee("src/modules/" + f)).join("\n");
const carga = (codigo) => conReloj(loadPureLogic(lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->", () => codigo)));
let x = carga(fuente);

const copia = (o) => JSON.parse(JSON.stringify(o)), dos = (n) => String(n).padStart(2, "0");
const at = (d, h) => Date.parse(d + "T" + dos(h) + ":00:00");
const ultimo = (ym) => { const [y, m] = ym.split("-").map(Number); return new Date(y, m, 0).getDate(); };
const mesMas = (ym, k) => { const [y, m] = ym.split("-").map(Number), d = new Date(y, m - 1 + k, 1); return d.getFullYear() + "-" + dos(d.getMonth() + 1); };
const enMes = (ym, dia) => ym + "-" + dos(Math.min(dia, ultimo(ym)));
const suma = (d, n) => { const [y, m, q] = d.split("-").map(Number), e = new Date(y, m - 1, q + n); return e.getFullYear() + "-" + dos(e.getMonth() + 1) + "-" + dos(e.getDate()); };
const entrada = (id, name, amount, day) => ({ id, kind: "income", name, amount, to: "sabadell", day });
const mov = (id, d, eur, m, cta) => ({ id, d, eur, m, cta: cta || "s" });

// Los tres repartos de cuentas: solo fijos; todo en una; y los fijos en un banco con el gasto diario en otro.
const ROLES = {
  fijos: [{ id: "s", ent: "sabadell", role: "fijos" }],
  ambos: [{ id: "s", ent: "sabadell", role: "ambos", spendFrom: true }],
  "fijos y diario aparte": [{ id: "s", ent: "sabadell", role: "fijos" }, { id: "z", ent: "revolut", role: "diario", spendFrom: true }],
};
const INI = 3000;
function casa({ rol, flows, tx, desde, extracto = true }) {
  const cuentas = ROLES[rol];
  let s = {
    accounts: cuentas.map((a) => ({ name: a.id, value: INI, balSaldo: INI, bankIban: "I" + a.id, spendFrom: false, ...a })), flows,
    fixed: [], debts: [], oneoffs: [], expenses: [], deleted: [], investments: [], assets: [], obAccounts: [], bankTx: [], gemelos: [],
    settings: { expenseBanks: ["sabadell", "revolut"], profile: { fullName: "Carlos Prueba Ejemplo" } },
    _netoUnaCuenta: true, trAnchor: desde, cierreSinDiaria: desde, trasAbonoDesde: 20261101,
  };
  const banco = (cta, t) => +tx.filter((m) => m.cta === cta && at(m.d, 6) <= t).reduce((n, m) => n + m.eur, INI).toFixed(2);
  const yo = {
    abre(d, h = 9) {
      ahora = at(d, h); const q = d.split("-").map(Number);
      s = copia(x.reconcileEarlyIncomeAnchors(x.reconcileTR(copia(s)), q[0], q[1], q[2])); return yo;
    },
    lee(d, h = 20) {
      yo.abre(d, h);
      const hoy = new Date(ahora).toISOString();
      const nuevas = tx.filter((m) => at(m.d, 6) <= ahora && !s.expenses.some((e) => e.id === m.id)).map((m) => {
        const a = cuentas.find((c) => c.id === m.cta);
        return { id: m.id, ent: a.ent, date: m.d + "T06:00:00.000Z", amount: -m.eur, merchant: m.m, obName: m.m, category: m.eur > 0 ? "ingreso" : "super", source: "ob", status: "BOOK", obAcc: "I" + a.id, extId: "X" + m.id };
      });
      s.expenses = s.expenses.concat(nuevas);
      if (extracto) s.bankTx = s.bankTx.concat(nuevas.map((e) => ({ id: "b" + e.id, ent: e.ent, date: e.date.slice(0, 10), amount: e.amount, merchant: e.merchant, status: "BOOK" })));
      s = copia(x.applyBankBalances(s, cuentas.map((a) => ({
        aspsp: a.ent === "sabadell" ? "Sabadell" : a.ent, ok: true, accountPhases: 1, balanceAt: hoy,
        accounts: [{ uid: "I" + a.id, iban: "I" + a.id, balanceOk: true, balanceAt: hoy, balances: [{ type: "CLBD", amount: banco(a.id, ahora) }] }],
      }))).state);
      return yo.abre(d, h);
    },
    preguntas: () => x.adelantoPreguntas(s, ahora),
    reconocida(id, ym) { const [y, m] = ym.split("-").map(Number); return !!x.flowFilaAuto(s, s.flows.find((f) => f.id === id), y, m, new Date(ahora).getDate()); },
    dice(id, r, f, ym) { const [y, m] = ym.split("-").map(Number); s = copia({ ...s, ...x.adelantoDice(s, s.expenses.find((e) => e.id === id), r, f, y * 12 + m, ahora) }); return yo; },
    // Contesta la verdad a todo lo que pregunte: `suyas`, de qué entrada y mes es cada movimiento.
    contesta(suyas) { for (let k = 0; k < 9; k++) { const p = yo.preguntas()[0]; if (!p) return yo; const de = suyas[p.e.id] || [], ym = Math.floor((p.m - 1) / 12) + "-" + dos((p.m - 1) % 12 + 1); yo.dice(p.e.id, de[0] === p.f.id && de[1] === ym ? "si" : "no", p.f.id, ym); } throw new Error("no deja de preguntar"); },
    quien: () => yo.preguntas().map((p) => p.e.id + ">" + p.f.id).join(),
    // Lo que viaja de un móvil a otro al contestar: las marcas, unidas como las une la nube.
    marcas: () => copia({ reciboNo: s.reciboNo || [], reciboNoAt: s.reciboNoAt || {} }),
    recibe(o) { s = copia({ ...s, ...x.reciboNoUnion(s, o) }); return yo; },
    // Lo que enseña la cuenta de fijos menos lo que tiene en el banco, cada uno de esos días, sin volver a leer.
    lejos: (dias) => dias.map((d) => { yo.abre(d); return +(x.saldoCuentaMostrada(s.accounts[0], x.insumosSaldoGasto(s)) - banco("s", ahora)).toFixed(2); }),
  };
  return yo;
}
let n = 0, fallos = 0;
const igual = (a, b, q) => { n++; try { assert.deepEqual(a, b, q); } catch { fallos++; console.error("  ✗ " + q + ": " + JSON.stringify(a) + ", y tenía que ser " + JSON.stringify(b)); } };
const bloque = (q, f) => { const antes = fallos; f(); console.log((fallos > antes ? "  ✗ " : "  ✓ ") + q); };

console.log("nomina-nombre-aprendido");

// «Sueldo» el último día; tres meses cobrado de Roble en su día, y este llega `antes` días antes con `eur`.
function sueldo({ rol, ym, antes, eur, extracto = true, meses = 3, m = "ROBLE INDUSTRIAL SL", viejo = m, previsto = 31, nombre = "Sueldo" }) {
  const desde = mesMas(ym, -Math.max(meses, 1)), dia = suma(enMes(ym, previsto), -antes), tx = [mov("n", dia, eur, m)];
  for (let k = 1; k <= meses; k++) tx.push(mov("h" + k, enMes(mesMas(ym, -k), previsto), 2000, viejo));
  const c = casa({ rol, flows: [entrada("f", nombre, 2000, previsto)], tx, desde, extracto });
  for (let k = meses; k >= 1; k--) c.lee(enMes(mesMas(ym, -k), 3)).lee(enMes(mesMas(ym, -k), 31));
  return { c: c.lee(dia), dias: [enMes(ym, 31), mesMas(ym, 1) + "-01", mesMas(ym, 1) + "-02"] };
}

bloque("lo que llega antes con el nombre de otros meses se pregunta, y mientras no conteste la cifra es la de siempre", () => {
  for (const rol of Object.keys(ROLES)) for (const ym of ["2026-12", "2026-11", "2027-02"]) for (const eur of [2000, 2160, 2360])
    for (const antes of [1, 7, 8, 9, 12, 13, 15]) for (const extracto of [true, false]) {
      const nueva = () => sueldo({ rol, ym, antes, eur, extracto }), { c, dias } = nueva(), q = [rol, ym, eur, antes + " días antes", extracto ? "" : "sin extracto"].join(" ");
      // Al céntimo y en la última semana la reconoce el extracto. Sin él, el cierre: el 31 aún se suma, y por eso se pregunta.
      const sola = eur === 2000 && antes <= 7, pregunta = !sola || !extracto;
      igual(c.preguntas().length, pregunta ? 1 : 0, q + ", preguntas");
      igual(c.lejos(dias), sola ? [extracto ? 0 : 2000, 0, 0] : [2000, 2000, 2000], q);
      igual(c.preguntas().length, pregunta ? 1 : 0, q + ", cambiado el mes sigue igual");
      if (!pregunta) continue;
      igual(nueva().c.dice("n", "si", "f", ym).lejos(dias), [0, 0, 0], q + ", contesta sí");
      // Contestado tarde, con el mes ya cerrado, da lo mismo.
      igual(c.dice("n", "si", "f", ym).lejos(dias.slice(2)), [0], q + ", contesta sí el mes siguiente");
    }
});

// A 13 días o más cabe una segunda paga: un abono igual el 15 y la nómina el 28.
bloque("un abono igual el 15 no se da por la nómina del 28", () => {
  for (const rol of Object.keys(ROLES)) for (const nombre of ["Nomina", "Sueldo"]) {
    const c = casa({ rol, desde: "2026-11", flows: [entrada("f", nombre, 1500, 28)], tx: [mov("a", "2026-11-28", 1500, "NOMINA ACME SL"), mov("b", "2026-12-15", 1500, "NOMINA ACME SL"), mov("n", "2026-12-28", 1500, "NOMINA ACME SL")] });
    igual(c.lee("2026-11-02").lee("2026-12-02").lee("2026-12-16").lejos(["2026-12-28", "2027-01-01"]), [0, 0], rol + " " + nombre);
  }
});

/* LO CONTESTADO AQUÍ NO MUEVE LA CIFRA DEL MÓVIL SIN ACTUALIZAR (28/12/2026). La 4.26.394 ya descuenta sola la que llega hasta 7 días antes, y
   leer además el «sí» le quitaba 2.000 dos veces. Esas respuestas van con otra marca. Aquí el móvil viejo es esta app leyendo solo la
   de entonces, que es lo que cambia; la de 8 días o más la sigue leyendo, y con ella acierta. */
{
  const ancla = 'const ADELANTO_DICHO=TRASPASO_NO+"|adelanto",';
  assert.equal(fuente.split(ancla).length, 2, "ancla de la marca");
  const nuevo = x, viejo = carga(fuente.replace(ancla, () => ancla.replace('adelanto"', 'adelanto|"')));
  const casos = [["sin historia", { meses: 0, eur: 2160 }], ["de menos", { meses: 1, eur: 1400, nombre: "Nomina Roble", m: "NOMINA ROBLE SL" }], ["del mes que viene", { meses: 1, eur: 1400, previsto: 1, nombre: "Nomina Roble", m: "NOMINA ROBLE SL" }]];
  bloque("un «sí» o un «no» hasta 7 días antes no cambia nada en el móvil sin actualizar", () => {
    let contestadas = 0;
    for (const rol of ["fijos", "ambos"]) for (const [cual, o] of casos) for (const antes of [1, 3, 7, 8]) for (const r of ["si", "no"]) {
      const monta = () => sueldo({ rol, ym: o.previsto === 1 ? "2027-01" : "2026-12", antes, ...o }), dias = ["2026-12-31", "2027-01-01", "2027-01-02"], q = [rol, cual, antes + " días antes", r].join(" ");
      x = nuevo;
      const a = monta().c, p = a.preguntas()[0];
      if (!p) continue;
      contestadas++;
      const m = a.dice(p.e.id, r, p.f.id, o.previsto === 1 ? "2027-01" : "2026-12").marcas(), dicha = m.reciboNo.filter((k) => k.startsWith("traspasoNo|adelanto"));
      igual(dicha.map((k) => k.startsWith("traspasoNo|adelanto7|{")), [antes <= 7], q + ", la marca");
      igual(a.preguntas().length, 0, q + ", contestada");
      x = viejo;
      const antesDe = monta().c.lejos(dias), con = monta().c.recibe(m);
      igual(con.marcas().reciboNo.includes(dicha[0]), true, q + ", la conserva y la devuelve");
      if (antes <= 7) igual(con.lejos(dias), antesDe, q + ", el móvil sin actualizar");
      x = nuevo;
    }
    igual(contestadas >= 40, true, "respuestas comparadas: " + contestadas);
  });
  bloque("quien corrige una respuesta de antes lo hace con la marca de antes, y las dos versiones ven la última", () => {
    x = viejo;
    const v = sueldo({ rol: "ambos", ym: "2026-12", antes: 3, eur: 2160, meses: 0 });
    x = nuevo;
    const n0 = sueldo({ rol: "ambos", ym: "2026-12", antes: 3, eur: 2160, meses: 0 }).c;
    x = viejo; const suya = v.c.dice("n", "si", "f", "2026-12").marcas();
    x = nuevo; const mia = n0.recibe(suya).dice("n", "no", "f", "2026-12").marcas();
    igual(mia.reciboNo.filter((k) => k.startsWith("traspasoNo|adelanto|")).length, 2, "las dos, con la marca de antes");
    igual(n0.lejos(v.dias), [2000, 2000, 2000], "aquí manda el «no»");
    x = viejo; v.c.recibe(mia);
    igual(v.c.preguntas().length, 0, "en el móvil sin actualizar también está contestada");
    x = nuevo;
  });
}

bloque("un «no» se respeta siempre, y lo de otra empresa se suma como antes", () => {
  for (const rol of Object.keys(ROLES)) for (const antes of [1, 8, 9, 12]) {
    const { c, dias } = sueldo({ rol, ym: "2026-12", antes, eur: 2160 });
    igual(c.dice("n", "no", "f", "2026-12").lejos(dias), [2000, 2000, 2000], rol + " «no» a " + antes + " días");
    const o = sueldo({ rol, ym: "2026-12", antes, eur: 2160, m: "PINARES DEL SUR SL", viejo: "ROBLE INDUSTRIAL SL" });
    igual(o.c.lejos(o.dias), [2000, 2000, 2000], rol + " de otra empresa, " + antes + " días antes");
  }
});

bloque("sin meses de donde aprenderlo se pregunta, y manda lo que conteste", () => {
  for (const rol of Object.keys(ROLES)) for (const [r, d] of [["si", 0], ["no", 2000]]) {
    const { c, dias } = sueldo({ rol, ym: "2026-12", antes: 1, eur: 2160, meses: 0 });
    const q = c.preguntas();
    igual(copia(q.map((p) => p.f.id)), ["f"], rol + " sin historia, pregunta");
    igual(c.dice("n", r, "f", "2026-12").lejos(dias), [d, d, d], rol + " sin historia, contesta " + r);
  }
});

// La del día 1 que ya entró en diciembre, de menos: si el cierre no se la da sola, se suma y se pregunta.
bloque("la de enero cobrada en diciembre de menos", () => {
  for (const rol of ["fijos", "fijos y diario aparte"]) for (const eur of [1200, 1237.49, 1237.5]) for (const antes of [1, 3, 7, 8, 12]) {
    const nueva = (m) => casa({ rol, flows: [entrada("f", "Nomina Roble", 1650, 1)], desde: "2026-12",
      tx: [mov("d", "2026-12-01", 1650, "NOMINA ROBLE SL"), mov("n", suma("2027-01-01", -antes), eur, m)] }).lee("2026-12-02").lee("2026-12-31");
    const dias = ["2026-12-31", "2027-01-01", "2027-01-05", "2027-01-12"], c = nueva("NOMINA ROBLE SL"), q = [rol, eur, antes + " días antes"].join(" ");
    // En la última semana, o sin cuenta de diario, el cierre se la da sola: tres cuartos de 1.650 son 1.237,50.
    const sola = eur === 1237.5 && (antes <= 7 || rol === "fijos");
    igual(c.preguntas().length, sola ? 0 : 1, q + ", preguntas");
    igual(c.lejos(dias), sola ? [0, 0, 0, 0] : [0, 1650, 1650, 1650], q);
    igual(c.preguntas().length, sola ? 0 : 1, q + ", el 12 sigue igual");
    if (!sola) for (const r of ["si", "no"]) igual(nueva("NOMINA ROBLE SL").dice("n", r, "f", "2027-01").lejos(dias), r === "si" ? [0, 0, 0, 0] : [0, 1650, 1650, 1650], q + ", contesta " + r);
    // Lo que no es la nómina, aunque sea de la misma empresa, ni se da por ella ni se pregunta.
    for (const texto of ["ANTICIPO NOMINA ROBLE SL", "PAGA EXTRA NOMINA ROBLE SL"]) if (antes > 7 || eur < 1237.5) {
      const o = nueva(texto);
      igual(o.preguntas().length, 0, q + " " + texto + ", preguntas");
      igual(o.lejos(dias), [0, 1650, 1650, 1650], q + " " + texto);
    }
  }
});

bloque("dos nóminas: cada una, la suya", () => {
  const dias = ["2026-12-31", "2027-01-01", "2027-01-02", "2027-01-05"];
  const flows = [entrada("r", "Nomina Roble", 1500, 31), entrada("a", "Nomina Acme Dos", 1480, 2)];
  const pasado = [mov("r0", "2026-11-30", 1500, "NOMINA ROBLE SL"), mov("a0", "2026-12-02", 1480, "NOMINA ACME DOS SL")];
  // La de enero de Acme entra el 22, antes que la de Roble: el 31 falta la de Roble y el 2 no falta nada más.
  const una = () => casa({ rol: "fijos", flows, desde: "2026-11", tx: [...pasado, mov("a1", "2026-12-22", 1480, "NOMINA ACME DOS SL")] }).lee("2026-11-02").lee("2026-12-03").lee("2026-12-23");
  igual(una().quien(), "a1>a", "la de Acme el 22, pregunta");
  igual(una().lejos(dias), [1500, 1500, 2980, 2980], "la de Acme el 22");
  igual(una().contesta({ a1: ["a", "2027-01"] }).lejos(dias), [1500, 1500, 1500, 1500], "la de Acme el 22, contesta");
  // Y al revés: la de Roble entra el 22, y solo falta la de Acme desde el 2.
  const otra = () => casa({ rol: "fijos", flows, desde: "2026-11", tx: [...pasado, mov("r1", "2026-12-22", 1500, "NOMINA ROBLE SL")] }).lee("2026-11-02").lee("2026-12-03").lee("2026-12-23");
  igual(otra().quien(), "r1>r", "la de Roble el 22, pregunta");
  igual(otra().lejos(dias), [1500, 0, 1480, 1480], "la de Roble el 22");
  igual(otra().contesta({ r1: ["r", "2026-12"] }).lejos(dias), [0, 0, 1480, 1480], "la de Roble el 22, contesta");
  // Dos entradas del mismo pagador, cobradas el 30 las dos o solo la primera: se pregunta de una en una.
  for (const rol of Object.keys(ROLES)) for (const llegan of [2, 1]) {
    const h = ["2026-10-31", "2026-11-30"].flatMap((d, i) => [mov("p" + i, d, 2000, "ROBLE INDUSTRIAL SL"), mov("q" + i, d, 900, "ROBLE INDUSTRIAL SL")]);
    const par = () => casa({ rol, desde: "2026-10", flows: [entrada("f", "Sueldo", 2000, 31), entrada("g", "Complemento", 900, 31)],
      tx: [...h, mov("n", "2026-12-30", 2160, "ROBLE INDUSTRIAL SL"), mov("m", "2026-12-30", 940, "ROBLE INDUSTRIAL SL")].slice(0, 4 + llegan) }).lee("2026-10-02").lee("2026-11-02").lee("2026-12-02").lee("2026-12-30");
    const d3 = ["2026-12-31", "2027-01-01", "2027-01-02"], falta = llegan === 2 ? 0 : 900, q = rol + ", llegan " + llegan + " del mismo pagador";
    igual(par().preguntas().length, llegan, q + ", preguntas");
    igual(par().lejos(d3), [2900, 2900, 2900], q);
    igual(par().contesta({ n: ["f", "2026-12"], m: ["g", "2026-12"] }).lejos(d3), [falta, falta, falta], q + ", contesta");
  }
});

// Lo que la 4.26.394 ya hacía bien no se pierde por aprender el nombre: faltaban 1.500 y no se preguntaba.
bloque("dos entradas del mismo pagador: la que ya ha llegado no se lleva la otra", () => {
  for (const rol of ["ambos", "fijos y diario aparte"]) {
    // La del 1 llega con menos; la del 10 no se ha leído todavía.
    const menos = casa({ rol, desde: "2026-12", flows: [entrada("r", "Nomina Roble", 1500, 10), entrada("t", "Nomina Roble 2", 900, 1)], tx: [mov("a", "2026-12-01", 720, "NOMINA ROBLE SL"), mov("b", "2026-12-10", 1500, "NOMINA ROBLE SL")] });
    igual(menos.lee("2026-12-01").lejos(["2026-12-10", "2026-12-19"]), [0, 0], rol + ", la del 1 no es la del 10");
    // Dos iguales: la del 28 entra el 23 y la del 1 de julio, el 28, sin leer. El 28 entra una sola más.
    const iguales = casa({ rol, desde: "2026-06", flows: [entrada("r", "Nomina", 1500, 1), entrada("t", "Nomina 2", 1500, 28)], tx: [mov("a", "2026-06-23", 1500, "NOMINA ACME SL"), mov("b", "2026-06-28", 1500, "NOMINA ACME SL")] });
    igual(iguales.lee("2026-06-01").lee("2026-06-23").lejos(["2026-06-28"]), [0], rol + ", dos iguales");
  }
});

// Carteras sacadas del banco inventado al azar: en cada una fallaba, y callando, quitar uno de los frenos de `entradasAdelantadasAlCerrar`.
bloque("dos nóminas en el banco: lo que ya salía bien sigue bien, y si hay duda se pregunta", () => {
  const cta = (flows, tx, leidas, desde) => { const c = casa({ rol: "fijos y diario aparte", desde, flows: flows.map((f, i) => entrada("f" + i, ...f)), tx: tx.map(([d, eur, m], i) => mov("n" + i, d, eur, m)) }); leidas.forEach((d) => c.lee(d)); return c; };
  const R = "NOMINA ROBLE SL", A = "NOMINA ACME SL", quien = (c) => c.preguntas().map((p) => p.e.id + ">" + p.f.id).join();
  igual(cta([["Sueldo", 1500, 2], ["Sueldo 2", 1500, 1]], [["2027-01-01", 1500, "SUELDO ACME SL"], ["2027-01-02", 1500, "SUELDO ACME SL"]], ["2027-01-01"], "2027-01").lejos(["2027-01-09"]), [0], "la segunda del mismo pagador no se da por llegada");
  igual(cta([["Nomina Roble", 1500, 28], ["Nomina Globex", 1200, 1]], [["2027-05-28", 1500, R], ["2027-06-28", 1200, R]], ["2027-06-01", "2027-06-25", "2027-06-30"], "2027-05").lejos(["2027-07-01"]), [1200], "la de Roble con menos no es la de Globex");
  igual(cta([["Nomina Acme", 1500, 1], ["Nomina Acme 2", 1500, 5]], [["2027-06-01", 1500, A], ["2027-06-18", 1725, A], ["2027-06-23", 1200, A], ["2027-06-24", 1500, "BIZUM ANA NOMINA"]], ["2027-06-07", "2027-06-28", "2027-06-30"], "2027-06").lejos(["2027-07-01"]), [0], "las dos de julio llegaron en junio");
  igual(quien(cta([["Nomina", 1500, 1]], [["2026-12-21", 1560, A], ["2027-01-20", 1480, A]], ["2026-12-01", "2026-12-31", "2027-01-23"], "2026-12")), "n1>f0", "la de febrero se pregunta aunque la de enero ya esté cobrada");
  igual(quien(cta([["Nomina", 1500, 25], ["Nomina 2", 1200, 1]], [["2026-11-23", 1500, A], ["2026-12-01", 1200, A], ["2026-12-25", 1200, A]], ["2026-12-18", "2026-12-23", "2026-12-31"], "2026-11")), "n2>f1", "la del 25 con menos podría ser la del 1");
  igual(quien(cta([["Nomina Roble", 1500, 31], ["Nomina", 1480, 10]], [["2026-12-30", 1480, "NOMINA GLOBEX SA"]], ["2026-12-01", "2026-12-28", "2026-12-31"], "2026-12")), "n0>f1", "once días antes y con otra en el banco");
});

/* DOS SUELDOS EN EL MISMO BANCO Y CON DÍAS PEGADOS (28/12/2026). «Nomina», 2.000 el 2, y «Nomina pareja», 1.980 el 1: el 1 entran los
   1.841 de la pareja y la del 2, que se llama solo «Nomina», se los apuntaba como suyos por adelantado. El 2 faltaban 2.000 sin preguntar. */
bloque("dos sueldos en el banco: el que llega no paga la previsión del otro", () => {
  const dos = (rol, flows, tx, leidas, desde) => { const c = casa({ rol, desde, flows: flows.map((f, i) => entrada("f" + i, ...f)), tx: tx.map(([d, eur, m], i) => mov("n" + i, d, eur, m)) }); leidas.forEach((d) => c.lee(d)); return c; };
  const R = "NOMINA ROBLE SL", G = "NOMINA GLOBEX SA", A = "NOMINA ACME SL";
  for (const rol of Object.keys(ROLES)) for (const alReves of [false, true]) {
    const o = (l) => (alReves ? [...l].reverse() : l);
    for (const [suya, prevista, llega] of [["Nomina pareja", 1980, 1841], ["Nomina pareja", 1980, 1980], ["Nomina pareja", 1500, 1500], ["Nomina pareja", 1500, 1725], ["Sueldo pareja", 1500, 1725]])
      igual(dos(rol, o([["Nomina", 2000, 2], [suya, prevista, 1]]), [["2026-12-01", llega, G], ["2026-12-02", 2000, R]], ["2026-12-01"], "2026-12").lejos(["2026-12-01", "2026-12-02", "2026-12-06"]), [0, 0, 0], [rol, suya, prevista, llega, alReves].join(" "));
    // Con meses de los que aprender el nombre, igual.
    for (const llega of [1841, 1980]) igual(dos(rol, o([["Nomina", 2000, 2], ["Nomina pareja", 1980, 1]]), [["2026-11-01", 1980, G], ["2026-11-02", 2000, R], ["2026-12-01", llega, G], ["2026-12-02", 2000, R]], ["2026-11-01", "2026-11-03", "2026-12-01"], "2026-11").lejos(["2026-12-02", "2026-12-06"]), [0, 0], rol + " con historia " + llega + " " + alReves);
  }
  // Otras parejas de sueldos sacadas del banco inventado al azar.
  const rol = "ambos";
  igual(dos(rol, [["Nomina pareja", 1500, 1], ["Sueldo", 1500, 28]], [["2026-12-01", 1500, G], ["2026-12-25", 1500, G], ["2026-12-28", 1500, "SUELDO ACME SL"]], ["2026-12-01", "2026-12-26"], "2026-12").lejos(["2026-12-29"]), [0], "la de la pareja del 1 llega el 25 y la del 28, en su día");
  igual(dos(rol, [["Nomina Roble", 2000, 5], ["Sueldo pareja", 2000, 10]], [["2027-01-10", 2000, A], ["2027-01-29", 2000, A], ["2027-02-08", 2000, R]], ["2027-01-01", "2027-01-31"], "2027-01").lejos(["2027-02-08"]), [0], "la otra no cobró en enero: la que llega el 29 no es la suya de febrero");
  igual(dos("fijos", [["Nomina", 1500, 31], ["Nomina", 1480, 1]], [["2027-04-04", 1480, G], ["2027-04-18", 1480, G], ["2027-04-25", 1500, A]], ["2027-04-01", "2027-04-11", "2027-04-24"], "2027-04").lejos(["2027-05-02", "2027-05-13"]), [-20, -20], "la que ya cobró en abril no se queda también la del 18: se sumaban 1.500 de más");
  // Donde solo encaja una entrada: la que llega el 30 con más se suma el 31 hasta que conteste, y los 500 del día 1, siempre.
  for (const r of Object.keys(ROLES)) {
    const casa500 = () => dos(r, [["Nomina", 3000, 31], ["Pension", 500, 1]], [["2026-12-30", 3240, R], ["2027-01-01", 500, "PENSION SEG SOCIAL"]], ["2026-12-01", "2026-12-30"], "2026-12"), d3 = ["2026-12-31", "2027-01-01", "2027-01-02"], q = r + ", nómina de 3.000 y otra de 500";
    igual(casa500().quien(), "n0>f0", q + ", pregunta");
    igual(casa500().lejos(d3), [3000, 0, 0], q);
    igual(casa500().contesta({ n0: ["f0", "2026-12"] }).lejos(d3), [0, 0, 0], q + ", contesta");
  }
});

// Un abono de la misma empresa diez días antes, casi igual, no se distingue de la nómina hasta que llega ella: se pregunta.
bloque("un abono de su empresa diez días antes de la nómina no se la quita sin preguntar", () => {
  for (const rol of ["ambos", "fijos y diario aparte"]) {
    const c = casa({ rol, desde: "2027-01", flows: [entrada("f", "Nomina", 1500, 1)], tx: [mov("a", "2027-01-01", 1500, "NOMINA ACME SL"), mov("b", "2027-01-21", 1480, "NOMINA ACME SL"), mov("n", "2027-02-01", 1500, "NOMINA ACME SL")] });
    c.lee("2027-01-01").lee("2027-01-29");
    igual(c.preguntas().map((p) => p.e.id).join(), "b", rol + ", lo pregunta");
    igual(c.dice("b", "no", "f", "2027-02").lejos(["2027-02-01"]), [0], rol + ", contesta no");
  }
});

// Prevista el 5 y cobrada el 31: la lectura del 4 de enero ya la lleva, y el calendario suma otra (7.500 en vez de 6.000) mientras no lo diga.
bloque("la del 5 que entró el 31 del mes anterior", () => {
  const c = () => casa({ rol: "fijos", desde: "2026-12", flows: [entrada("f", "Nomina", 1500, 5)], tx: [mov("d", "2026-12-05", 1500, "NOMINA ACME SL"), mov("n", "2026-12-31", 1500, "NOMINA ACME SL")] }).lee("2026-12-01", 7).lee("2027-01-04");
  const dias = ["2027-01-05", "2027-01-31", "2027-02-01", "2027-02-20"];
  igual(c().quien(), "n>f", "se pregunta");
  igual(c().lejos(dias), [1500, 1500, 1500, 3000], "del 5 de enero al 20 de febrero");
  igual(c().contesta({ n: ["f", "2027-01"] }).lejos(dias), [0, 0, 0, 1500], "del 5 de enero al 20 de febrero, contesta");
});

if (fallos) { console.error("\nnomina-nombre-aprendido: " + fallos + " de " + n + " no cuadran con el banco"); process.exit(1); }
console.log("nomina-nombre-aprendido: " + n + " comprobaciones contra el banco");

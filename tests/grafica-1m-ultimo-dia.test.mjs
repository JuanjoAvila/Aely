/* EL ÚLTIMO DÍA DE LA GRÁFICA DE PATRIMONIO NO PEGA SALTOS QUE NO PASARON HOY (30/11/2026).
 *
 * Captura del dueño: la gráfica 1M de Inicio plana todo el mes y, el último día, un salto vertical
 * con «6.031 € más que el mes pasado». Dos causas en `netWorthSeries`:
 *  1. Hoy sale de los valores en vivo y los días de antes de la última foto del bróker (o del último
 *     cierre de una cuenta manual). Con la foto de hace semanas, todo lo que cambió entre medias caía
 *     de golpe en hoy.
 *  2. Un bien dado de alta desde Bienes (`born`) valía 0 antes de su alta, aunque fuera un coche que
 *     ya tenía: un salto de su valor entero.
 * Lo que sí pasó hoy (una nómina en la cuenta del banco) se tiene que seguir viendo entero.
 * Todo con datos inventados. */
import assert from "node:assert/strict";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const c = loadPureLogicFromFile(), plain = x => JSON.parse(JSON.stringify(x));
const today = "2026-11-30";
const dayOf = ms => new Date(ms).toISOString().slice(0, 10);
const days = (from, to) => { const out = []; for (let ms = Date.parse(from + "T12:00:00Z"); ms <= Date.parse(to + "T12:00:00Z"); ms += 864e5) out.push(dayOf(ms)); return out; };
const entry = (id, date, amount, category = "super") => ({ id, date: date + "T12:00:00Z", amount, ent: "sabadell", category, merchant: "Movimiento inventado" });
// Una cuenta del banco con movimientos desde el 1/10: la serie tiene 61 días y el 1M existe.
const base = (extra = {}) => ({
  accounts: [{ id: "a", ent: "sabadell", name: "Cuenta inventada", value: 5000, role: "fijos", bankIban: "synthetic-a" }],
  investments: [], assets: [], debts: [], accountBalanceHistory: {},
  expenses: [entry("cover", "2026-10-01", 0)], ...extra,
});
const serie = (s, o = {}) => { c.netWorthSeries.cache = []; return c.netWorthSeries(s, { today, liquid: 5000, invested: 0, debtTotal: 0, ...o }); };
const salto = s => Math.round((s.at(-1).value - s.at(-2).value) * 100) / 100;
const delta = s => c.netWorthCompare(s, "1m", today, 0).delta;

// 1. Bróker con la última foto el 20/10 (54.000) y hoy en vivo 60.000.
const broker = base({ investments: [{ id: "f", ent: "myinvestor", name: "Fondo inventado", value: 60000, cur: "EUR" }],
  invHistory: days("2026-10-01", "2026-10-20").map(d => ({ d, v: 54000 })) });
const sb = serie(broker, { invested: 60000 });
assert.equal(sb.at(-1).value, 65000, "hoy sigue siendo el patrimonio en vivo, al céntimo");
assert.equal(sb.find(p => p.day === "2026-10-20").value, 59000, "el día de la última foto vale lo que dice la foto");
assert.ok(Math.abs(salto(sb)) < 200, "sin escalón el último día por una foto atrasada: " + salto(sb));
assert.equal(sb.find(p => p.day === "2026-11-09").value, 59000 + Math.round(600000 * 20 / 41) / 100, "entre la foto y hoy, en línea recta");
// 1M compara con el 30/10, dentro del hueco: solo cuenta lo que le toca de esos 41 días.
assert.equal(delta(sb), Math.round((6000 - 6000 * 10 / 41) * 100) / 100, "el 1M no se queda con la subida entera de 41 días");
assert.deepEqual(plain(sb.coverage.filter(g => g.kind === "bridge")), [{ kind: "bridge", of: "investment", day: "2026-10-20" }], "y la «i» sabe desde qué día va recta");
// Con la foto de ayer no hay hueco: lo que la bolsa movió hoy se ve entero.
const ayer = serie({ ...broker, invHistory: days("2026-10-01", "2026-11-29").map(d => ({ d, v: 54000 })) }, { invested: 60000 });
assert.equal(salto(ayer), 6000, "con la foto de ayer, el cambio de hoy es de hoy");
assert.equal(ayer.coverage.filter(g => g.kind === "bridge").length, 0);

// 2. Bien dado de alta hoy desde Bienes, sin pago en el banco: ya lo tenía.
const coche = base({ assets: [{ id: "car", name: "Coche inventado", value: 6031 }],
  assetValueHistory: { car: [{ day: today, value: 6031, born: true }] } });
const sc = serie(coche);
assert.equal(sc.at(-1).value, 11031);
assert.equal(salto(sc), 0, "el alta del bien no es un salto de su valor entero");
assert.equal(delta(sc), 0, "ni cuenta como «más que el mes pasado»");
assert.ok(sc.every(p => p.value === 11031), "se rellena hacia atrás con su primer valor, como un bien sin alta");
// Si el banco enseña el pago, el dinero sale de la cuenta y entra en el coche: sin duplicar.
const pagado = serie(base({ ...coche, accounts: [{ ...coche.accounts[0], value: 5000 }], expenses: coche.expenses.concat(entry("pago", "2026-11-28", 6031, "otros")) }));
assert.ok(pagado.every(p => p.value === 11031), "comprado con la cuenta: plano, ni salto ni bache");

// 3. Nómina real hoy en la cuenta del banco: se ve entera, también con el bróker atrasado.
const nomina = serie({ ...broker, expenses: broker.expenses.concat(entry("nomina", today, -2000, "ingreso")) }, { invested: 60000 });
assert.ok(salto(nomina) >= 2000, "la nómina de hoy sí sube hoy: " + salto(nomina));
assert.equal(Math.round((salto(nomina) - salto(sb)) * 100) / 100, 2000, "exactamente los 2.000 €");

// 4. Cuenta manual con el último cierre el 10/11 (1.000) y hoy 1.300: misma regla que el bróker.
const manual = base({ accounts: base().accounts.concat({ id: "m", ent: "efectivo", name: "Hucha inventada", value: 1300, role: "fijos" }),
  accountBalanceHistory: { "acc:m": [{ day: "2026-10-01", value: 1000 }, { day: "2026-11-10", value: 1000 }] } });
const sm = serie(manual, { liquid: 6300 });
assert.ok(Math.abs(salto(sm)) < 50, "cuenta manual con cierre viejo: sin escalón el último día");
assert.equal(sm.at(-1).value, 6300);
// Y con el cierre de ayer, el cambio de hoy se ve entero.
const sm2 = serie({ ...manual, accountBalanceHistory: { "acc:m": [{ day: "2026-10-01", value: 1000 }, { day: "2026-11-29", value: 1000 }] } }, { liquid: 6300 });
assert.equal(salto(sm2), 300);

// 5. La «i» lo cuenta en corto (los tres idiomas los vigila `i18n-keys`).
const fila = c.netWorthInfoRows(sb, { format: ms => dayOf(ms) }, "1m").find(r => /2026-10-20/.test(r.k));
assert.deepEqual(plain(fila), { k: "Desde el 2026-10-20", v: "Inversiones: sin datos hasta hoy, la línea va recta" });

console.log("grafica-1m-ultimo-dia: foto atrasada sin escalón, bien dado de alta sin salto, nómina de hoy entera y la «i» lo explica OK");

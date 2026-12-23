/* C2, C3 y C5: la candidata contra la 4.26.337 publicada. node rejilla.mjs <337> <candidata> <k/n> <azar N> [salto]. Datos inventados. */
import { pathToFileURL } from "node:url"; import path from "node:path"; import vm from "node:vm";
const [,, VIE, NUE, TROZO = "1/1", AZAR = "6000", SALTO = "1"] = process.argv, [k0, n0] = TROZO.split("/").map(Number);
const lib = async d => import(pathToFileURL(path.resolve(d, "tests/helpers/plan-reparto-fixture.mjs")).href);
const V = await lib(VIE), N = await lib(NUE), { base, mov } = N, D = 864e5, M = {};
const motor = t => M[t] || (M[t] = [V.cargarMotor(null, t), N.cargarMotor(null, t)]);
const iso = (y, m, d, h = 10) => new Date(Date.UTC(y, m - 1, d, h)).toISOString(), fin = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const mas = (y, m, j) => { const x = y * 12 + m - 1 + j; return [Math.floor(x / 12), x % 12 + 1]; };
const R = { casos: 0, proponen: 0, masAlta: 0, nuloDistinto: 0, sumandos: 0, regla: 0, linea: 0, muta: 0, plan: 0, unaVez: 0, ida: 0, bajan: 0, igual: 0, conMetas: 0, bajoMinimo: 0, peor: 0 }, ejemplos = {}, tipos = {};
const falla = (q, x) => { R[q]++; if (!ejemplos[q]) ejemplos[q] = x; };
const J = JSON.stringify, viaje = (c, s) => { const r = JSON.parse(J(c.slimForCloud(s))); r.expenses = JSON.parse(J(s.expenses)); return r; };
const ini = (c, s, t) => { const p = c.planReparto(s, { nowMs: t, unMes: true }); return p.presupuestoRaw - p.despensa; };
// Lo que enseña fuera de la hoja: el Plan (con y sin «unMes») y las cifras de Inicio.
const fuera = (c, s, t) => J([c.planReparto(s, { nowMs: t }), c.planReparto(s, { nowMs: t, unMes: true }), c.dashboardBudgetStats(s)]);
function mira(s, t, dice, op = {}) {
  const [v, n] = motor(t), foto = J(s); R.casos++;
  const a = v.limiteSugerido(s, t), b = n.limiteSugerido(s, t); if (J(s) !== foto) falla("muta", dice);
  if (!a !== !b) return falla("nuloDistinto", dice + " " + J([a, b]));
  if (R.casos % (op.cada || 5) === 0 && fuera(v, s, t) !== fuera(n, s, t)) falla("plan", dice);
  if (!a) return; R.proponen++; tipos[op.tipo || "azar"] = (tipos[op.tipo || "azar"] || 0) + 1;
  if (b.c > a.c) falla("masAlta", dice + " " + J([a, b])); if (b.c < a.c) R.bajan++; else R.igual++;
  if (a.sueldos !== b.sueldos || a.rec !== b.rec || a.deudas !== b.deudas) falla("sumandos", dice + " " + J([a, b]));
  const e = c => Math.round(c / 100); if (b.c % 1000 || b.c < 10000 || e(b.sueldos) - e(b.rec) - e(b.deudas) - e(b.c) < 0) falla("linea", dice + " " + J(b));
  if (op.unaVez != null && b.rec !== op.unaVez) falla("unaVez", dice + " resta " + b.rec + " y es " + op.unaVez);
  // La regla, calculada aquí: 20 % para ahorrar, o lo que quepa dejando 100 € en Inicio.
  const p = n.planReparto(s, { nowMs: t, unMes: true }), restar = Object.values(p.porDeuda).reduce((x, y) => x + y, 0), queda = b.sueldos - b.rec - b.deudas;
  if (!op.metas) { const q = Math.floor(Math.min(queda, Math.max(queda - b.sueldos / 5, 10000 + restar)) / 1000 + 1e-9) * 1000; if (Math.abs(q - b.c) > (b.rec % 100 || b.deudas % 100 || b.sueldos % 100 ? 1000 : 0)) falla("regla", dice + " da " + b.c + " y es " + q); }
  else { // guardada la propuesta, lo que de verdad queda para gastar deja el 20 %, o las metas ya apartan más, o no cabía
    R.conMetas++; const g = n.applyReservaMensual(Object.assign({}, s, { budget: b.c / 100, reservaLog: (s.reservaLog || []).filter(x => !x.mensual) }), t), i = ini(n, g, t), ahorra = queda - restar - i;
    if (ahorra < b.sueldos / 5 - 1 && i > 10000 + 1 && op.exacta) falla("regla", dice + " ahorra " + ahorra + " de " + b.sueldos + " y deja " + i);
    if (i < 10000 - 1000) { R.bajoMinimo++; if (b.c < a.c) falla("peor", dice + " deja " + i + " con " + b.c + "; la 337 " + a.c); } }
  // Ida y vuelta: el límite guardado con la nueva se lee igual en la 337, y ninguna lectura alterna ni cambia lo guardado.
  if (R.casos % (op.vuelta || 20) === 0) for (const c0 of [a.c, b.c]) {
    let x = v.applyReservaMensual(Object.assign({}, s, { budget: c0 / 100 }), t); const pri = {};
    for (let j = 0; j < 8; j++) { const c = j % 2 ? n : v; x = viaje(c, c.applyReservaMensual(x, t)); const o = J([c.limiteSugerido(x, t), x.budget]); if (pri[j % 2] == null) pri[j % 2] = o; if (pri[j % 2] !== o || x.budget !== c0 / 100 || fuera(v, x, t) !== fuera(n, x, t)) { falla("ida", dice + " lectura " + (j + 1)); break; } }
  }
}
const nom = (y, m, d, eur, q = "Empresa SL", id = "n") => mov(id + y + "_" + m, 1, -eur, { date: iso(y, m, d), category: "ingreso", merchant: "Nómina " + q, source: "ob:sabadell", obAcc: "SB-A" });
const vieja = (y, m) => mov("vieja", 1, 20, { date: iso(...mas(y, m, -5), 1), category: "super", source: "ob:sabadell", merchant: "Compra de prueba" });
/* REJILLA: 2 periodos × nómina 27 a 31 × día 1, 2, 5, 17, 28 a 31 × relojes de febrero, mes de 30, de 31 y diciembre a enero × tipos. */
const RELOJ = [[2027, 2, 10], [2027, 2, 27], [2027, 3, 1], [2026, 11, 21], [2026, 11, 30], [2026, 12, 22], [2027, 1, 5], [2026, 7, 31], [2028, 2, 29]];
const deu = (d, cur, x) => Object.assign({ id: "d1", name: "Préstamo sintético", value: 60000, monthly: 300, months: 200, day: d, asOf: cur - 7, account: "sabadell" }, x);
const TIPOS = {
  mensual: d => [{ day: d }], bimestral: d => [{ day: d, freq: "bimestral" }], trimestral: (d, y, m) => [{ day: d, freq: "trimestral", months: [m, mas(y, m, 3)[1], mas(y, m, 6)[1], mas(y, m, 9)[1]] }], semestral: (d, y, m) => [{ day: d, freq: "semestral", months: [m, mas(y, m, 6)[1]] }],
  anual: (d, y, m) => [{ day: d, freq: "anual", months: [m] }], anualSig: (d, y, m) => [{ day: d, freq: "anual", months: [mas(y, m, 1)[1]] }],
  pausa: (d, y, m) => [{ day: d, pausedFrom: y * 12 + m, pausedUntil: y * 12 + m + 1 }], vuelve: (d, y, m) => [{ day: d, pausedFrom: y * 12 + m - 2, pausedUntil: y * 12 + m }], pruebaGratis: (d, y, m) => [{ day: d, pruebaHasta: iso(...mas(y, m, 1), Math.min(d, 28)).slice(0, 10) }], pruebaAcaba: (d, y, m) => [{ day: d, pruebaHasta: iso(y, m, Math.min(d, 28)).slice(0, 10) }],
  soloMes: (d, y, m) => [{ day: d, soloMes: { [y * 12 + m]: { day: d > 15 ? 3 : 29 } } }], soloMesSig: (d, y, m) => { const q = mas(y, m, 1); return [{ day: d, soloMes: { [q[0] * 12 + q[1]]: { day: d > 15 ? 3 : 29, amt: 700 } } }]; },
  plazos: (d, y, m) => [{ day: d, freq: "anual", schedule: [{ m, day: d, amt: 250 }, { m: mas(y, m, 1)[1], day: d > 15 ? 2 : 30, amt: 390 }].sort((a, b) => a.m - b.m) }],
  cobroAntes: d => [{ day: d }], cobroDespues: d => [{ day: d }], abonos2: d => [{ day: d }], abonos3: d => [{ day: d }],
  deuda: d => [null, {}], deudaSinPlazo: d => [null, { months: null }], pagoFinal: (d, y, m) => [null, { value: 900, months: 1, monthly: 300, balloon: 600, asOf: y * 12 + m - 2 }], ultimaParcial: (d, y, m) => [null, { value: 120, months: 1, asOf: y * 12 + m - 2 }], restar: d => [null, { restarPres: true }], todo: d => [{ day: d }, { restarPres: true, day: d > 15 ? 5 : 28 }],
};
let i = 0;
for (const [y, m, h] of RELOJ) for (const ciclo of [false, true]) for (const p of [27, 28, 29, 30, 31]) for (const d of [1, 2, 5, 17, 28, 29, 30, 31]) for (const tipo in TIPOS) {
  if (++i % n0 !== k0 - 1 || Math.floor(i / n0) % +SALTO) continue;
  const t = Date.UTC(y, m - 1, h, 11), cur = y * 12 + m, [f, x] = TIPOS[tipo](d, y, m), gastos = [vieja(y, m)], ab = tipo === "abonos2" ? 2 : tipo === "abonos3" ? 3 : 1;
  for (let j = -4; j <= 0; j++) { const [yy, mm] = mas(y, m, j), dd = Math.min(p, fin(yy, mm)); if (Date.UTC(yy, mm - 1, dd, 10) > t) continue; ["Empresa SL", "Taller Norte SL", "Escuela Sur SA"].slice(0, ab).forEach((q, w) => gastos.push(nom(yy, mm, dd, w ? 900 : 2100, q, "n" + w + "_"))); }
  if (tipo === "cobroAntes" || tipo === "cobroDespues") gastos.push(mov("cargo", 1, 640, { date: new Date(t + (tipo === "cobroAntes" ? -2 : 2) * 36e5).toISOString(), category: "vivienda", merchant: "Alquiler sintético", source: "ob:sabadell", obAcc: "SB-A" }));
  const s = base({ budget: 0, expenses: gastos, settings: { expenseBanks: ["sabadell"], budgetCycle: ciclo }, accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta de prueba", role: "diario", spendFrom: true, value: 2380, obAt: iso(y, m, h, 10) }],
    fixed: f ? [Object.assign({ id: "r1", name: "Alquiler sintético", amount: 640, freq: "mes", account: "sabadell" }, f)] : [], debts: x ? [deu(d, cur, x)] : [] });
  mira(s, t, [tipo, ciclo ? "ciclo" : "mes", "hoy " + iso(y, m, h).slice(0, 10), "nómina " + p, "día " + d].join(" · "), { tipo, unaVez: tipo === "mensual" ? 64000 : null });
}
const nRej = R.casos; console.log("REJILLA " + TROZO + ": " + nRej + " casos · " + J(tipos));
/* AL AZAR: recibos, deudas, metas fijas, en % y por ingreso, «Restar», despensa y céntimos. */
let a = 1000 * k0 + 23; const u = () => { a = (a + 0x6D2B79F5) >>> 0; let x = a; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
const n = q => Math.floor(u() * q), de = l => l[n(l.length)], si = q => u() < q, eur = (l, h) => si(.5) ? Math.round(l + u() * (h - l)) : Math.round((l + u() * (h - l)) * 100) / 100;
for (let q = 0; q < +AZAR / n0; q++) {
  const [y, m, h] = de(RELOJ), t = Date.UTC(y, m - 1, h, 11), cur = y * 12 + m, sueldo = eur(1100, 2900), p = de([1, 15, 27, 28, 29, 30, 31]), gastos = [vieja(y, m)], dos = si(.25);
  for (let j = -4; j <= 0; j++) { const [yy, mm] = mas(y, m, j), dd = Math.min(p, fin(yy, mm)); if (Date.UTC(yy, mm - 1, dd, 10) > t) continue; gastos.push(nom(yy, mm, dd, sueldo)); if (dos) gastos.push(nom(yy, mm, dd, 900, "Taller Norte SL", "t")); }
  const fixed = [], debts = []; for (let j = n(4); j--;) { const tp = de(Object.keys(TIPOS)), [f] = TIPOS[tp](1 + n(31), y, m); if (f) fixed.push(Object.assign({ id: "r" + j, name: "Recibo " + "ABCD"[j] + " sintético", amount: eur(20, 700), freq: "mes", account: "sabadell" }, f)); }
  for (let j = n(3); j--;) { const mo = eur(50, 600); debts.push(deu(1 + n(31), cur, { id: "d" + j, name: "Préstamo " + "AB"[j], monthly: mo, value: Math.round(mo * 60 * 100) / 100, months: 60, restarPres: si(.35) })); }
  const reglas = [], log = []; let ingreso = false; for (let j = n(3); j--;) { const kind = si(.35) ? "pct" : "fixed", mensual = si(.75), v = kind === "pct" ? 1 + n(45) : eur(10, 700); reglas.push({ id: "k" + j, name: "", kind, value: v, goalId: "g1", ...(mensual ? { mensual: true } : {}) }); if (!mensual) { ingreso = true; if (si(.6)) log.push({ id: "x" + j, ruleId: "k" + j, goalId: "g1", amount: eur(10, 500), date: iso(y, m, Math.max(1, h - 1)), incomeKey: "i" + j }); } }
  const desp = si(.15); if (desp) log.push({ id: "dp", amount: -eur(20, 150), date: iso(y, m, h), despensa: 1 });
  const s0 = base({ budget: si(.5) ? 0 : 10 * (10 + n(150)), expenses: gastos, fixed, debts, goals: [{ id: "g1", name: "Viaje sintético", target: 90000, saved: 0, ...(si(.1) ? { done: true } : {}) }], reservaLog: log, settings: { expenseBanks: ["sabadell"], budgetCycle: si(.6), reservaRules: reglas } });
  const s = motor(t)[0].applyReservaMensual(s0, t), natural = !s.settings.budgetCycle;
  mira(s, t, "azar " + TROZO + " " + q + " " + J({ t: iso(y, m, h), sueldo, p, dos, fixed, debts, reglas, log, ciclo: s.settings.budgetCycle }), { metas: !!(reglas.length || log.length), exacta: natural && !ingreso && !desp, cada: 3, vuelta: 10 });
}
const mal = ["masAlta", "nuloDistinto", "sumandos", "regla", "linea", "muta", "plan", "unaVez", "ida", "peor"].filter(q => R[q]);
console.log("AZAR: " + (R.casos - nRej) + " estados\nTOTAL " + J(R)); for (const q of mal) console.log("FALLA " + q + ": " + ejemplos[q].slice(0, 1500));
process.exit(mal.length || !R.proponen ? 1 : 0);

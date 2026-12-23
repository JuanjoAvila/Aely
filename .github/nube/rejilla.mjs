/* C2, C3 y C5: la candidata contra la 4.26.337 publicada. node rejilla.mjs <337> <candidata> <k/n> <azar N> [salto] [semilla de «tope de meta»]. Datos inventados. */
import { pathToFileURL } from "node:url"; import path from "node:path"; import vm from "node:vm";
const [,, VIE, NUE, TROZO = "1/1", AZAR = "6000", SALTO = "1", SEM = "0"] = process.argv, [k0, n0] = TROZO.split("/").map(Number);
const lib = async d => import(pathToFileURL(path.resolve(d, "tests/helpers/plan-reparto-fixture.mjs")).href);
const V = await lib(VIE), N = await lib(NUE), { base, mov } = N, D = 864e5, M = {};
const motor = t => M[t] || (M[t] = [V.cargarMotor(null, t), N.cargarMotor(null, t)]);
const iso = (y, m, d, h = 10) => new Date(Date.UTC(y, m - 1, d, h)).toISOString(), fin = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const mas = (y, m, j) => { const x = y * 12 + m - 1 + j; return [Math.floor(x / 12), x % 12 + 1]; };
const R = { casos: 0, proponen: 0, masAlta: 0, nuloDistinto: 0, sumandos: 0, regla: 0, linea: 0, muta: 0, plan: 0, unaVez: 0, ida: 0, bajan: 0, igual: 0, conMetas: 0, bajoMinimo: 0, peor: 0, deMas: 0, mandanMal: 0, mandan: 0, reabre: 0, previstas: 0, cumplidas: 0, dosMoviles: 0, fusion: 0, caballo: 0, dia1: 0, dia1Aparta: 0, dia1Mueve: 0, dia1Max: 0, dia1Cuenta: 0, dia1Inicio: 0, dia1Motores: 0, sinCifra: 0, sinEstable: 0, callaMal: 0, momentos: 0, nuloLuego: 0 }, ejemplos = {}, tipos = {};
const falla = (q, x) => { R[q]++; if (!ejemplos[q]) ejemplos[q] = x; };
const J = JSON.stringify, viaje = (c, s) => { const r = JSON.parse(J(c.slimForCloud(s))); r.expenses = JSON.parse(J(s.expenses)); return r; };
const ini = (c, s, t) => { const p = c.planReparto(s, { nowMs: t, unMes: true }); return p.presupuestoRaw - p.despensa; };
// Lo que enseña fuera de la hoja: el Plan (con y sin «unMes») y las cifras de Inicio.
const fuera = (c, s, t) => J([c.planReparto(s, { nowMs: t }), c.planReparto(s, { nowMs: t, unMes: true }), c.dashboardBudgetStats(s)]);
/* Guardar la propuesta y volver a apartar con las funciones de la app: lo apartado es lo que dicen los apuntes del periodo una vez guardada, ni una
   regla más (la que ya asentó este mes en el ciclo de antes no aparta otra vez). ahorro = al menos el 20 % o lo que quepa, y NUNCA más que el mayor
   de los dos: eso es restar dos veces. */
/* Y EL DÍA 1: si cae dentro del ciclo (antes de la próxima nómina), ese día la app vuelve a apartar, en el orden real y con las funciones de la app. El 20 % y
   el «nunca de más» se miran con todo lo del ciclo ya apartado, y ese día la propuesta tiene que ser la misma. Si ese día cambian también los sueldos, los
   recibos o las deudas, la cuenta es otra (también en la 337) y se cuenta aparte, en `dia1Cuenta`. */
function metasOk(n, s, t, dice, a, b, queda, restar) {
  R.conMetas++; const g = n.applyReservaMensual(Object.assign({}, s, { budget: b.c / 100 }), t), p = n.planReparto(g, { nowMs: t, unMes: true }), P = p.periodo;
  const dentro = (g.reservaLog || []).filter(x => { const q = Date.parse(x.date); return q >= P.startMs && q < P.gastoEndMs; }), real = Math.max(0, dentro.filter(x => !x.despensa).reduce((q, x) => q + Math.round(x.amount * 100), 0));
  const y1 = P.hoy.m === 12 ? P.hoy.y + 1 : P.hoy.y, m1 = P.hoy.m % 12 + 1, t1 = P.cycle && P.fin.y * 372 + P.fin.m * 31 + P.fin.d > y1 * 372 + m1 * 31 + 1 ? Date.UTC(y1, m1 - 1, 1, 11) : null; let luego = 0;
  if (t1) { R.dia1++; const [v1, n1] = motor(t1), h = n1.applyReservaMensual(g, t1), nuevos = (h.reservaLog || []).slice((g.reservaLog || []).length); luego = nuevos.reduce((q, x) => q + Math.round(x.amount * 100), 0); if (luego) R.dia1Aparta++;
    const otro = v1.applyReservaMensual(g, t1), llano = x => J([x.reservaLog, x.goals]).replace(/"doneAt":"[^"]*"/g, ""); if (llano(otro) !== llano(h)) falla("dia1Motores", dice);
    const z = n1.limiteSugerido(h, t1), w = v1.limiteSugerido(h, t1), igual = w && w.sueldos === a.sueldos && w.rec === a.rec && w.deudas === a.deudas;
    if (!igual) R.dia1Cuenta++; else { if (!z || z.c !== b.c) { R.dia1Max = Math.max(R.dia1Max, Math.abs((z ? z.c : 0) - b.c)); falla("dia1Mueve", dice + " · propone " + b.c + " (337 " + a.c + ") y el día 1 " + (z && z.c) + ", ese día se apartan " + luego); }
      const p1 = n1.planReparto(h, { nowMs: t1, unMes: true }); if (p1.presupuestoRaw - p1.despensa !== p.presupuestoRaw - p.despensa - luego) falla("dia1Inicio", dice); } }
  const aparta = Math.max(0, real + luego), i = p.presupuestoRaw - p.despensa - luego, ahorra = queda - restar - i, veinte = b.sueldos / 5; if ((g.reservaLog || []).length > (s.reservaLog || []).length) R.previstas++; if ((g.goals || []).some(x => x.done) && real) R.cumplidas++; if (aparta >= veinte) R.mandan++;
  const d = dice + " · propone " + b.c + " (337 " + a.c + "), Inicio " + i + ", ahorra " + ahorra + ", ahorra con el día 1 " + luego + ", apartado " + aparta + " de " + veinte;
  if (ahorra > Math.max(veinte, aparta) + 1101) falla("deMas", d);
  if (ahorra < veinte - 1 && i > 10001) falla("regla", d);
  // Si las metas ya apartan el 20 %, lo mismo que la 337, al céntimo.
  if (aparta >= veinte && b.c !== a.c) falla("mandanMal", d);
  if (i < 9000) { R.bajoMinimo++; if (b.c < a.c) falla("peor", d); }
  const otra = n.limiteSugerido(g, t); if (!otra || otra.c !== b.c) falla("reabre", d + "; al reabrir " + (otra && otra.c));
}
/* Qué cifras cuadran, contado aquí sin preguntar a `limiteSugerido`: guardada `c` y con todo lo del ciclo apartado por la app, `c` tiene que ser lo que queda menos lo que falta
   hasta el 20 % (a la baja a 10 €) y nunca más que en la 337. Lo que aparta depende de `c` y se corta al cumplirse la meta: puede haber varias, o ninguna. */
const dia1De = P => { const y1 = P.hoy.m === 12 ? P.hoy.y + 1 : P.hoy.y, m1 = P.hoy.m % 12 + 1; return P.cycle && P.fin.y * 372 + P.fin.m * 31 + P.fin.d > y1 * 372 + m1 * 31 + 1 ? Date.UTC(y1, m1 - 1, 1, 11) : null; };
function cuadran(n, s, t, a) {
  const p = n.planReparto(s, { nowMs: t, unMes: true }), P = p.periodo, t1 = dia1De(P), restar = Object.values(p.porDeuda).reduce((x, y) => x + y, 0), queda = a.sueldos - a.rec - a.deudas, base20 = Math.max(queda - a.sueldos / 5, 10000 + restar), out = [];
  for (let c = 10000; c <= a.c; c += 1000) { let g = n.applyReservaMensual(Object.assign({}, s, { budget: c / 100 }), t); if (t1) g = n.applyReservaMensual(g, t1);
    const ap = Math.max(0, (g.reservaLog || []).filter(x => { const q = Date.parse(x.date); return !x.despensa && q >= P.startMs && (q < P.gastoEndMs || t1 && q <= t1); }).reduce((q, x) => q + Math.round(x.amount * 100), 0));
    if (Math.min(a.c, Math.floor((base20 + ap) / 1000 + 1e-9) * 1000) === c) out.push(c); }
  return out;
}
// Si no propone, que sea porque ninguna cuadra, o porque todas las que cuadran cambiarían al reabrir (con lo de hoy ya apartado, cuadra otra más alta).
function callar(n, s, t, dice, a) {
  const cc = cuadran(n, s, t, a); if (!cc.length) return void R.sinCifra++;
  const buena = cc.find(c => Math.max(...cuadran(n, n.applyReservaMensual(Object.assign({}, s, { budget: c / 100 }), t), t, a)) === c);
  if (buena) return falla("callaMal", dice + " · no propone, y " + buena + " cuadra y no cambia"); R.sinEstable++;
}
/* Los cinco momentos: al abrir, guardada, apartado lo de hoy y reabierta, el día 1 sin apartar y el día 1 apartado. */
function momentos(n, s, t, dice, b) {
  const P = n.planReparto(s, { nowMs: t, unMes: true }).periodo, t1 = dia1De(P), s1 = Object.assign({}, s, { budget: b.c / 100 }), g = n.applyReservaMensual(s1, t), v = [n.limiteSugerido(s1, t), n.limiteSugerido(g, t)];
  if (t1) { const n1 = motor(t1)[1], h = n1.applyReservaMensual(g, t1), w = [n1.limiteSugerido(g, t1), n1.limiteSugerido(h, t1)]; if (w.every(x => x && x.sueldos === b.sueldos && x.rec === b.rec && x.deudas === b.deudas)) v.push(...w); else if (w.some(x => !x) && motor(t1)[0].limiteSugerido(h, t1)) R.nuloLuego++; }
  if (v.some(x => !x || x.c !== b.c)) falla("momentos", dice + " · al abrir " + b.c + " y luego " + J(v.map(x => x && x.c)));
}
function mira(s, t, dice, op = {}) {
  const [v, n] = motor(t), foto = J(s); R.casos++;
  const a = v.limiteSugerido(s, t), b = n.limiteSugerido(s, t); if (J(s) !== foto) falla("muta", dice);
  if (!a && b || a && !b && !op.metas) return falla("nuloDistinto", dice + " " + J([a, b]));
  if (a && !b) { if (fuera(v, s, t) !== fuera(n, s, t)) falla("plan", dice); return callar(n, s, t, dice, a); }
  if (R.casos % (op.cada || 5) === 0 && fuera(v, s, t) !== fuera(n, s, t)) falla("plan", dice);
  if (!a) return; R.proponen++; tipos[op.tipo || "azar"] = (tipos[op.tipo || "azar"] || 0) + 1;
  if (b.c > a.c) falla("masAlta", dice + " " + J([a, b])); if (b.c < a.c) R.bajan++; else R.igual++;
  if (a.sueldos !== b.sueldos || a.rec !== b.rec || a.deudas !== b.deudas) falla("sumandos", dice + " " + J([a, b]));
  if (b.c % 1000 || b.c < 10000) falla("linea", dice + " " + J(b));
  /* La línea: suma, cada cifra es la suya (a un euro) y solo dice «ahorro» si se ha quitado algo para ahorrar. */
  for (const k of [1, 1.2453]) { const e = c => Math.round(c / 100 * k), l = n.limiteCuenta ? n.limiteCuenta(b, k) : (() => { const x = [b.sueldos, b.rec, b.deudas].map(e); x[0] = Math.max(x[0], x[1] + x[2] + e(b.c)); return { s: x[0], r: x[1], d: x[2], q: x[0] - x[1] - x[2], a: x[0] - x[1] - x[2] - e(b.c) }; })();
    if (l.s - l.r - l.d !== l.q || [[l.s, b.sueldos], [l.r, b.rec], [l.d, b.deudas]].some(x => Math.abs(x[0] - x[1] / 100 * k) > 1.5) || l.q < e(b.c) || (l.a && l.q - l.a !== e(b.c)) || (l.a ? b.c === a.c : l.q - e(b.c) > 10 * k + 1)) falla("linea", dice + " " + J([k, b, l])); }
  if (op.unaVez != null && b.rec !== op.unaVez) falla("unaVez", dice + " resta " + b.rec + " y es " + op.unaVez);
  // La regla, calculada aquí: 20 % para ahorrar, o lo que quepa dejando 100 € en Inicio.
  const p = n.planReparto(s, { nowMs: t, unMes: true }), restar = Object.values(p.porDeuda).reduce((x, y) => x + y, 0), queda = b.sueldos - b.rec - b.deudas;
  if (!op.metas) { const q = Math.floor(Math.min(queda, Math.max(queda - b.sueldos / 5, 10000 + restar)) / 1000 + 1e-9) * 1000; if (q !== b.c) falla("regla", dice + " da " + b.c + " y es " + q); }
  else { metasOk(n, s, t, dice, a, b, queda, restar); momentos(n, s, t, dice, b); }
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
  const s = motor(t)[0].applyReservaMensual(s0, t);
  mira(s, t, "azar " + TROZO + " " + q + " " + J({ t: iso(y, m, h), sueldo, p, dos, fixed, debts, reglas, log, ciclo: s.settings.budgetCycle }), { metas: !!(reglas.length || log.length), cada: 3, vuelta: 10 });
}
/* ORDEN REAL: la app se abre un día (aparta), pasa algo con la meta o su regla, se abre otro día (aparta), se abre la hoja, se guarda y se reabre. Todo con las
   funciones de la app; cumplir a mano y borrar la meta, con lo mismo que escriben `addToGoal` y `delGoal`. Al final, dos móviles sin red que se juntan. */
/* Y A CABALLO: en «Mi ciclo», se aparta otro día (del mes de antes, o de este en el ciclo de antes) y la hoja se abre SIN que se haya apartado aún lo de
   este mes; luego se guarda, se aparta y se reabre. Con dos reglas para la misma meta a veces. */
const nAz = R.casos, pasos = {};
for (const caballo of [false, true]) for (let q = 0; q < +AZAR / n0; q++) {
  const [y, m, h] = de(RELOJ), t = Date.UTC(y, m - 1, h, 11), cur = y * 12 + m, sueldo = eur(1300, 2900), p = de(caballo ? [24, 26, 27, 28, 29, 30, 31] : [1, 15, 27, 28, 29, 30, 31]), ciclo = caballo || si(.6), gastos = [vieja(y, m)], c = motor(t)[1]; let ult = null;
  for (let j = -4; j <= 0; j++) { const [yy, mm] = mas(y, m, j), dd = Math.min(p, fin(yy, mm)); if (Date.UTC(yy, mm - 1, dd, 10) > t) continue; ult = nom(yy, mm, dd, sueldo); gastos.push(ult); }
  const goals = [], reglas = [], valor = k => k === "pct" ? 1 + n(45) : si(.4) ? Math.round(sueldo * de([.05, .1, .2, .3, .4])) : eur(20, 900);
  for (let j = 0, z = 1 + n(3); j < z; j++) { const kind = si(.35) ? "pct" : "fixed", value = valor(kind); goals.push({ id: "g" + j, name: "Meta " + "ABC"[j], saved: 0, target: si(.45) ? (kind === "pct" ? 5 : value) : 90000 }); reglas.push({ id: "k" + j, name: "", kind, value, goalId: "g" + (caballo && j && si(.4) ? j - 1 : j), ...(si(.85) ? { mensual: true } : {}) }); }
  let s = base({ budget: de([0, 900, 5000, 10 * (10 + n(150))]), expenses: gastos, fixed: [{ id: "r1", name: "Alquiler sintético", amount: eur(200, 800), day: 1 + n(31), freq: "mes", account: "sabadell" }], debts: si(.6) ? [deu(1 + n(31), cur, { monthly: eur(50, 400), restarPres: si(.35) })] : [], goals, settings: { expenseBanks: ["sabadell"], budgetCycle: ciclo, reservaRules: reglas } });
  const hace = caballo ? 1 + n(35) : de([0, 1, 3, 10, 25, 33]), t0 = t - hace * D, dicho = [];
  const PASO = {
    nada: x => x, quita: (x, k) => c.removeReservaRule(x, "k" + k), edita: (x, k, w) => { const r = x.settings.reservaRules.find(z => z.id === "k" + k); return r ? c.editReservaRule(x, r, { name: "", kind: r.kind, value: r.kind === "pct" ? 5 + n(30) : eur(20, 700), goalId: r.goalId }, w) : x; },
    cumple: (x, k) => Object.assign({}, x, { goals: x.goals.map(g => g.id !== "g" + k ? g : Object.assign({}, g, { saved: g.target, done: true, doneAt: iso(y, m, 1) })) }), borra: (x, k) => Object.assign({}, x, { goals: x.goals.filter(g => g.id !== "g" + k) }),
    repone: (x, k, w) => c.addReservaRule(c.removeReservaRule(x, "k" + k), { id: "o" + k, name: "", kind: "fixed", value: eur(20, 700), goalId: "g" + k, mensual: true }, w), limite: x => Object.assign({}, x, { budget: 10 * (10 + n(300)) }),
    ingreso: (x, k) => { const r = x.settings.reservaRules.find(z => z.id === "k" + k && !z.mensual); return r && ult ? c.applyReserva(x, ult, [{ ruleId: r.id, goalId: r.goalId, name: "", amount: r.kind === "pct" ? Math.round(sueldo * r.value) / 100 : r.value }]) : x; },
    despensa: x => Object.assign({}, x, { reservaLog: (x.reservaLog || []).concat([{ id: "dp" + n(1e6), amount: -eur(20, 150), date: iso(y, m, h), despensa: 1 }]) }) };
  const anda = (x, w) => { const nombre = de(Object.keys(PASO)), k = n(goals.length); dicho.push(nombre + k); pasos[nombre] = (pasos[nombre] || 0) + 1; return PASO[nombre](x, k, w); };
  s = c.applyReservaMensual(s, t0); for (let j = n(3); j--;) s = anda(s, t0); s = c.liberarReservasHuerfanas(s); if (!caballo) s = c.applyReservaMensual(s, t);
  if (caballo) { const P = c.planReparto(s, { nowMs: t }).periodo, hay = new Set((s.reservaLog || []).filter(x => Date.parse(x.date) >= P.startMs).map(x => x.ruleId)); if ((c.applyReservaMensual(s, t).reservaLog || []).slice((s.reservaLog || []).length).some(x => hay.has(x.ruleId))) R.caballo++; }
  const D0 = () => (caballo ? "a caballo " : "real ") + TROZO + " " + q + " " + J({ t: iso(y, m, h), hace, sueldo, p, ciclo, pasos: dicho, budget: s.budget, fixed: s.fixed, debts: s.debts, goals: s.goals, reglas: s.settings.reservaRules, log: s.reservaLog });
  mira(s, t, D0(), { metas: true, tipo: caballo ? "a caballo" : "orden real", cada: 5, vuelta: 15 });
  if (q % 3) continue;
  // Dos móviles sin red desde el mismo estado: uno guarda la propuesta y aparta; en el otro pasa otra cosa. Al juntarse, en los dos órdenes, lo mismo.
  const s1 = Object.assign({}, s, { _savedAt: 1 }), l = c.limiteSugerido(s1, t); let A = l ? c.applyReservaMensual(Object.assign({}, s1, { budget: l.c / 100 }), t) : s1, B = c.applyReservaMensual(anda(s1, t), t);
  A = Object.assign({}, JSON.parse(J(A)), { _savedAt: 2 }); B = Object.assign({}, JSON.parse(J(B)), { _savedAt: 3 }); const O = JSON.parse(J(s1)), f1 = c.fusionarEstado3(O, A, B, { localNewer: false }).estado, f2 = c.fusionarEstado3(O, B, A, { localNewer: true }).estado; R.dosMoviles++;
  const abre = x => c.applyReservaMensual(c.liberarReservasHuerfanas(x), t), j1 = abre(f1), j2 = abre(f2); if (J(c.limiteSugerido(j1, t)) !== J(c.limiteSugerido(j2, t))) falla("fusion", D0() + " " + J([c.limiteSugerido(j1, t), c.limiteSugerido(j2, t)]));
  mira(j1, t, "dos móviles " + D0(), { metas: true, tipo: "dos móviles", cada: 5, vuelta: 15 });
}
console.log("ORDEN REAL: " + (R.casos - nAz) + " estados · " + J(pasos));
/* TOPE DE META (23/12/2026, el NO del verificador): el % depende del límite y el límite de lo apartado, y la meta lo corta. Aquí arriba las metas con % son de 5 € o de 90.000 €: el primer
   apunte las cumple siempre o ninguno las cumple, y no se veía. Aquí le falta a la meta lo que apartan uno, dos o ningún apunte, con una a tres reglas, fijas, en % o juntas. */
const nTope = R.casos, clase = {}; let sem = 7919 * (+SEM + 1) + k0; const w = () => { sem = (sem + 0x6D2B79F5) >>> 0; let x = sem; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
const wd = l => l[Math.floor(w() * l.length)], we = (l, h) => w() < .5 ? Math.round(l + w() * (h - l)) : Math.round((l + w() * (h - l)) * 100) / 100;
for (let q = 0; q < +AZAR / n0; q++) {
  const [y, m, h] = wd(RELOJ.concat([[2026, 10, 31], [2026, 11, 29]])), t = Date.UTC(y, m - 1, h, 11), cur = y * 12 + m, sueldo = we(1300, 2900), p = wd([15, 24, 26, 27, 28, 29, 30, 31]), ciclo = w() < .85, gastos = [vieja(y, m)];
  for (let j = -4; j <= 0; j++) { const [yy, mm] = mas(y, m, j), dd = Math.min(p, fin(yy, mm)); if (Date.UTC(yy, mm - 1, dd, 10) > t) continue; gastos.push(nom(yy, mm, dd, sueldo)); }
  const fijo = we(sueldo * .1, sueldo * .75), cree = Math.max(100, w() < .5 ? sueldo * .8 - fijo : sueldo - fijo), z = wd([1, 1, 2, 2, 3]), una = w() < .7, reglas = [], por = {};
  for (let j = 0; j < z; j++) { const kind = w() < .7 ? "pct" : "fixed", value = kind === "pct" ? wd([1, 2, 5, 8, 10, 15, 20, 25, 33, 40, 50, 75, 100]) : we(10, 500), goalId = una ? "g0" : "g" + j; reglas.push({ id: "k" + j, name: "", kind, value, goalId, mensual: true }); por[goalId] = (por[goalId] || 0) + (kind === "pct" ? cree * value / 100 : value); }
  const cuando = wd(["casi", "primero", "borde1", "segundo", "borde2", "ninguno"]), falta = { casi: [0, .3], primero: [.3, .9], borde1: [.85, 1.15], segundo: [1.1, 1.9], borde2: [1.8, 2.2], ninguno: [5, 40] }[cuando];
  const goals = Object.keys(por).map(id => { const f = Math.max(1, Math.round(por[id] * (falta[0] + w() * (falta[1] - falta[0])))), ya = wd([0, 0, 50, 137.5, 900]); return { id, name: "Meta " + id, saved: ya, target: ya + f }; });
  let s = base({ budget: wd([0, 700, 900]), expenses: gastos, fixed: [{ id: "r1", name: "Alquiler sintético", amount: fijo, day: 1 + Math.floor(w() * 28), freq: "mes", account: "sabadell" }], debts: w() < .3 ? [deu(1 + Math.floor(w() * 28), cur, { monthly: we(50, 300), restarPres: w() < .35 })] : [], goals, settings: { expenseBanks: ["sabadell"], budgetCycle: ciclo, reservaRules: reglas } });
  const antes = w() < .35 ? wd([1, 3, 10, 25]) : 0; if (antes) s = motor(t)[1].applyReservaMensual(Object.assign({}, s, { budget: s.budget || 900 }), t - antes * D);
  const k = cuando + (reglas.some(x => x.kind === "pct") ? reglas.some(x => x.kind === "fixed") ? " fija y %" : " %" : " fija"), mov0 = R.momentos, nul0 = R.sinCifra + R.sinEstable;
  mira(s, t, "tope " + TROZO + " sem " + SEM + " " + q + " " + J({ t: iso(y, m, h), sueldo, p, ciclo, fijo, debts: s.debts, goals: s.goals, reglas, antes, log: s.reservaLog }), { metas: true, tipo: "tope de meta", cada: 9, vuelta: 25 });
  const o = clase[k] = clase[k] || [0, 0, 0]; o[0]++; if (R.momentos > mov0) o[1]++; if (R.sinCifra + R.sinEstable > nul0) o[2]++;
}
console.log("TOPE DE META (semilla " + SEM + "): " + (R.casos - nTope) + " estados · [estados, cambian, sin propuesta] " + J(clase));
const mal = ["callaMal", "momentos", "nuloLuego", "masAlta", "nuloDistinto", "sumandos", "regla", "linea", "muta", "plan", "unaVez", "ida", "peor", "deMas", "mandanMal", "reabre", "fusion", "dia1Mueve", "dia1Inicio", "dia1Motores"].filter(q => R[q]);
console.log("AZAR: " + (R.casos - nRej) + " estados\nTOTAL " + J(R)); for (const q of mal) console.log("FALLA " + q + ": " + ejemplos[q].slice(0, 1500));
if (R.dia1Aparta < 100 && +AZAR / n0 >= 1000) { console.log("POCA MUESTRA del día 1: " + R.dia1Aparta); process.exit(1); }
if (R.caballo < 50 && +AZAR / n0 >= 1000) { console.log("POCA MUESTRA a caballo: " + R.caballo); process.exit(1); }
process.exit(mal.length || !R.proponen ? 1 : 0);

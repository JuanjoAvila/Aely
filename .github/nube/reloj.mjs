// i20: las cifras de dinero de la rama CON SUS MEMOS LLENOS, moviendo el reloj, contra la beta base recién abierta en cada
// instante. node reloj.mjs <base> <nueva> <semillas> <zona>. Datos inventados.
import fs from "node:fs"; import path from "node:path"; import vm from "node:vm"; import { pathToFileURL } from "node:url";
process.env.TZ = process.argv[5] || "Europe/Madrid";
const [,, BASE, NUEVA, N = "40"] = process.argv, Z = (t) => Date.parse(t);
async function carga(root) {
  const { loadPureLogic } = await import(pathToFileURL(path.join(root, "scripts/load-pure-logic.mjs")).href);
  const lee = (f) => fs.readFileSync(path.join(root, f), "utf8").replaceAll("\r\n", "\n");
  const orden = JSON.parse(lee("src/build-order.json")), A = lee("src/modules/11-app-main.js");
  const html = lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->", () => orden.map((f) => lee("src/modules/" + f)).join("\n"));
  const c = loadPureLogic(html); c.__ahora = 0;
  c.Date = class extends Date { constructor(...a) { super(...(a.length ? a : [c.__ahora])); } static now() { return c.__ahora; } };
  const x = "const totals=useMemo(()=>{", i = A.indexOf(x), j = A.indexOf("\n  },[", i);
  c.__totales = vm.runInContext("(function(state){" + A.slice(i + x.length, j) + "\n})", c);
  c.__reglas = (r) => { c.__r = r; vm.runInContext("USER_CAT_RULES=__r", c); };
  return c;
}
const copia = (x) => JSON.parse(JSON.stringify(x));
const MAL = [];
const plano = (x) => JSON.stringify(x, (k, v) => v instanceof Map ? [...v] : typeof v === "number" && !Number.isFinite(v) ? String(v) : v && typeof v === "object" && typeof v.getTime === "function" ? +v : v);
const CIFRAS = {
  gastoReal: (c, s) => c.gastoRealMedio(s),
  ciclo: (c, s) => { const p = c.budgetPaydayOf(s); return p && [+p.start, p.inc.id, p.incs.map((e) => e.id)]; },
  presupuesto: (c, s) => c.dashboardBudgetStats(s),
  mes: (c, s) => c.monthBudgetStats(s),
  cerrado: (c, s) => { const e = c.inicioDeMesMs(c.__ahora); return c.closedMonthBudgetStats(s, c.inicioDeMesMs(e - 1), e); },
  reparto: (c, s) => c.planReparto(s, {}),
  sueldo: (c, s) => c.repSueldoHabitual(s, c.__ahora),
  sinMarca: (c, s) => { const p = c.madridYmdParts(c.__ahora), k = (y, m) => y + "-" + String(m).padStart(2, "0");
    return [k(p.y, p.m), p.m > 1 ? k(p.y, p.m - 1) : k(p.y - 1, 12)].map((ym) => [...c.recibosSinMarcaDeMes(s, ym)].map(([e, r]) => [e.id, r.f.id, r.y, r.m, r.today])); },
  cuotas: (c, s) => { const d = new Date(c.__ahora); return s.debts.map((x) => [0, 1].map((n) => { const m = d.getFullYear() * 12 + d.getMonth() - n; return c.debtPaymentState(s, x, Math.floor(m / 12), m % 12 + 1, n ? 31 : d.getDate()); })); },
  recibos: (c, s) => { const d = new Date(c.__ahora); return s.fixed.map((x) => [c.fixedPaymentState(s, x, d.getFullYear(), d.getMonth() + 1, d.getDate()), c.fixedReciboVariable(x)]); },
  tr: (c, s) => c.saldoLoMandaPuenteNativo(s, "trade_republic"),
  totales: (c, s) => c.__totales(s),
  serie: (c, s) => { const t = c.__totales(s), r = c.netWorthSeries(s, { today: c.netWorthDay(), liquid: t.liquid, invested: t.invested, debtTotal: t.debtTotal, balanceInputs: t }); return [r, r.coverage, r.fresh]; },
  meta: (c, s) => s.goals.map((g) => c.metaObjetivo(g, s)),
};
let sem = 1; const az = () => (sem = (sem * 48271) % 2147483647) / 2147483647, uno = (l) => l[Math.floor(az() * l.length)];
const iso = (ms) => new Date(ms).toISOString();
function estado(ref) {
  const D = 864e5, es = [], ents = ["sabadell", "caixabank", "trade_republic"];
  const REC = [["Alquiler Piso Sur", 640, "vivienda", 1], ["Luz Solar Sintética", 61.4, "hogar", 28], ["Gimnasio Norte", 29.9, "ocio", 31], ["Seguro Hogar Beta", 18.25, "seguros", 15]];
  const fixed = REC.map(([name, amount, category, day], i) => ({ id: "f" + i, name, amount, category, day, freq: i === 3 ? "tri" : "mes", month: 3, account: "sabadell", variable: false }));
  const debts = [["Coche Rojo", 210, 5], ["Préstamo Lima", 133.33, 30]].map(([name, monthly, day], i) => ({ id: "d" + i, name, value: 5000 + i * 900, monthly, months: i ? null : 30, day, asOf: 2026 * 12 + 3, account: "sabadell" }));
  const fila = (o) => es.push(Object.assign({ id: "e" + es.length, category: "otros", ent: "sabadell", source: "ob:sabadell#ref" + es.length }, o));
  for (let m = 0; m < 9; m++) {
    const base = new Date(ref); base.setMonth(base.getMonth() - m, 1); base.setHours(12, 0, 0, 0);
    const dia = (d, h = 12) => { const x = new Date(base); x.setDate(d); x.setHours(h); return iso(+x); };
    if (az() < 0.85) fila({ date: dia(uno([1, 27, 28]), uno([0, 9, 12])), amount: -1800 - m, category: "nomina", merchant: "Nómina Empresa Falsa" });
    if (az() < 0.3) fila({ date: dia(uno([2, 5, 29])), amount: -900, category: uno(["nomina", "ingreso"]), merchant: "Nómina Otra Falsa" });
    REC.forEach(([n, a, cat, d], i) => { if (az() < 0.8) fila({ date: dia(Math.min(28, d) + uno([0, 0, 1, -0])), amount: uno([a, a, a + 1]), merchant: uno([n, n.toUpperCase(), "Cargo " + n]), category: uno([cat, "otros"]), reciboId: az() < 0.25 ? "f" + i : undefined, source: az() < 0.2 ? "manual" : "ob:sabadell#r" + es.length }); });
    debts.forEach((d) => { if (az() < 0.8) fila({ date: dia(Math.min(28, d.day)), amount: d.monthly, merchant: az() < 0.6 ? d.name : "Cuota préstamo", category: uno(["deuda", "otros"]), debtId: az() < 0.5 ? d.id : undefined }); });
    for (let i = 0; i < 12; i++) { const ent = uno(ents); fila({ date: dia(1 + Math.floor(az() * 28), Math.floor(az() * 24)), amount: Math.round(az() * 9000) / 100 + 0.01, ent, source: uno(["manual", "ob:" + ent + "#x" + es.length]), merchant: uno(["Mercadona", "Bar Pepe", "Transferencia a Broker Falso", "Cine", "Traspaso a cuenta"]), category: uno(["super", "ocio", "otros", "traspaso", "inversion"]), possibleDup: az() < 0.04 || undefined }); }
  }
  // Filas de alrededor de los instantes: lo de dentro de un rato y lo que vence a su hora.
  for (const d of [0, 1, 30, 40, 45, 110]) if (az() < 0.6) fila({ date: iso(ref - d * D + uno([-1, 1, 5]) * 1000 * uno([1, 60, 3600])), amount: uno([-1500, -250, 44.4]), merchant: uno(["Nómina Empresa Falsa", "Súper Falso"]), category: uno(["nomina", "super"]) });
  const s = { fx: null, history: [], assets: [], shared: [], obAccounts: [], obLabels: {}, catRules: {}, categoryBudgets: {}, monthStartNet: 0, _netoUnaCuenta: true, _historyOwner: "u1", _savedAt: 1, lastSync: 1, expenses: es, fixed, debts, budget: uno([900, 0]), budgetByMonth: {}, deleted: [], deletedAt: {}, gemelos: [], flows: [], oneoffs: [], reservaLog: [], aportaciones: [], catOverrides: {}, bankTx: [],
    accounts: [{ id: "a", ent: "sabadell", name: "Diaria", role: "diario", spendFrom: true, value: 2300 }, { id: "b", ent: "caixabank", name: "Dos", role: "ahorro", value: 800 }, { id: "t", ent: "trade_republic", name: "Tr", role: "ahorro", value: 400, balSaldo: 410 }],
    investments: [{ id: "i1", ent: "trade_republic", name: "Broker Falso", shares: 2, price: 50, value: 100, cost: 80 }], bankOff: {},
    goals: [{ id: "g1", name: "Colchón", kind: "emergencia", meses: 3, saved: 100, target: 1000 }, { id: "g2", name: "Libre", kind: "libertad", tasa: 4, saved: 0, target: 1 }],
    settings: { lang: "es", expenseBanks: uno([["sabadell"], ["sabadell", "caixabank"], ["sabadell", "trade_republic"]]), budgetCycle: az() < 0.7, gTotalMode: uno(["net", "spent"]), trNative: true, reservaRules: [{ id: "r1", goalId: "g1", kind: "eur", value: 50 }] },
    lastTrSync: ref - uno([1, 30]) * D + uno([-2000, 2000, 60000]), accountBalanceHistory: {}, netWorthHistory: {} };
  if (az() < 0.5) s.lastTrCash = s.lastTrSync;
  for (let m = 1; m < 7; m++) { const d = new Date(ref); d.setMonth(d.getMonth() - m, 1); s.budgetByMonth[d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0")] = 800 + m * 10; }
  return s;
}
const REFS = [["45 días a su hora", "2026-12-04T11:00:00Z"], ["fin de mes Madrid", "2026-11-30T23:00:00Z"], ["fin de mes Canarias", "2026-12-01T00:00:00Z"], ["fin de año", "2026-12-31T23:00:00Z"], ["un día cualquiera", "2026-12-11T00:00:00Z"], ["cambio de hora", "2026-10-25T01:00:00Z"], ["febrero", "2027-02-28T23:00:00Z"]];
const PASOS = [-3 * 36e5, -36e5, -30 * 6e4, -6e4, -5000, -1000, 0, 1000, 5000, 6e4, 30 * 6e4, 36e5, 3 * 36e5, 13 * 36e5, 26 * 36e5];
const A = await carga(BASE), B = await carga(NUEVA); let n = 0, vivos = {}; const faltan = new Set();
for (let k = 0; k < +N; k++) for (const [nom, t] of REFS) {
  sem = 7919 * (k + 1) + REFS.findIndex((r) => r[0] === nom) * 101; const ref = Z(t); let s = estado(ref), reglas = {}, antes = {};
  A.__reglas(reglas); B.__reglas(reglas);
  for (const p of PASOS) {
    A.__ahora = B.__ahora = ref + p;
    const q = az();   // lo que hace una lectura: nada, solo sellos, porciones iguales en objetos nuevos, o reglas nuevas
    if (q < 0.45) s = Object.assign({}, s, { _savedAt: ref + p, lastSync: ref + p }); else if (q < 0.55) s = Object.assign({}, s, { expenses: copia(s.expenses), _savedAt: ref + p });
    else if (q < 0.62) { reglas = { "bar pepe|sabadell|1": { cat: "ocio", at: ref + p } }; A.__reglas(reglas); B.__reglas(reglas); }
    const fria = copia(s);
    for (const [que, f] of Object.entries(CIFRAS)) {
      let a, b; try { a = plano(f(A, copia(fria))); } catch (e) { faltan.add(que + ": " + e.message); continue; } try { b = plano(f(B, s)); } catch (e) { b = "ERROR " + e.message; }
      n++; if (antes[que] !== undefined && antes[que] !== a) vivos[que] = (vivos[que] || 0) + 1; antes[que] = a;
      if (a !== b) MAL.push([que, nom, p / 1000, k, a, b]);
    }
  }
}
const por = {}; MAL.forEach((m) => por[m[0]] = (por[m[0]] || 0) + 1);
console.log(process.env.TZ, "comparadas", n, "distintas", MAL.length, "por error", MAL.filter((m) => String(m[5]).startsWith("ERROR ")).length, JSON.stringify(por), "\n  cambian solas con el reloj:", JSON.stringify(vivos), "\n  sin poder calcular:", [...faltan].join(" | ") || "ninguna");
const dif = (a, b) => { let i = 0; while (a && b && a[i] === b[i] && i < a.length) i++; return "\n   beta: " + String(a).slice(Math.max(0, i - 60), i + 120) + "\n   rama: " + String(b).slice(Math.max(0, i - 60), i + 120); };
for (const q of Object.keys(por)) { const m = MAL.find((x) => x[0] === q); console.log("  ", m.slice(0, 4).join(" · "), dif(m[4], m[5])); }
process.exit(MAL.length || faltan.size ? 1 : 0);

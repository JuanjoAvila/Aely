// El 16 caso a caso: node casos16.mjs BASE NUEVA [--muta]. Lo esperado, a mano. Todo inventado.
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
const [BASE, NUEVA] = process.argv.slice(2), reloj = { ms: 0 };
class FakeDate extends Date { constructor(...a) { a.length ? super(...a) : super(reloj.ms); } static now() { return reloj.ms; } }
const { loadPureLogic } = await import(pathToFileURL(path.join(NUEVA, "scripts/load-pure-logic.mjs")).href);
const carga = (R, a, b) => { const L = p => fs.readFileSync(path.join(R, p), "utf8").replaceAll("\r\n", "\n");
  const c = loadPureLogic(L("src/shell.html").replace("<!--MC_APP_SCRIPT-->", () => JSON.parse(L("src/build-order.json")).map(f => { let t = L("src/modules/" + f); if (a && f === "02-ui-shared.js") { if (t.split(a).length !== 2) throw Error("mutante sin ancla: " + a); t = t.replace(a, () => b); } return t; }).join("\n"))); c.Date = FakeDate; return c; };
const dia = d => "2026-12-" + d;
let n = 0;
const fila = (d, amount, merchant, ent, o) => Object.assign({ id: "f" + (++n), date: dia(d) + "T12:00:00.000Z", amount, merchant, category: "traspaso", ent, source: "ob", extId: "e" + n, status: "BOOK" }, o);
const caj = (d, eur) => fila(d, eur, "REINTEGRO CAJERO 4B", "caixabank");
const boton = (d, eur) => fila(d, eur, "Cajero", "caixabank", { source: "manual", extId: undefined });
const compra = (d, eur) => fila(d, eur, "MERCADILLO", "efectivo", { source: "manual", category: "super", extId: undefined });
// `banco` y `sobre`: lo que se VE hoy. La compra del día 2 solo fija dónde empieza la serie.
function grafica(c, hoy, banco, movs, { sobre = 20, cierres = [], cuenta = {}, cash = {}, otras = [] } = {}) {
  reloj.ms = Date.parse(dia(hoy) + "T18:00:00Z");
  const s = { accounts: [Object.assign({ id: "cx", ent: "caixabank", role: "diario", spendFrom: true, bankIban: "ES00SINTETICA", bankUid: "u1", balanceAt: dia(hoy) + "T07:00:00Z", value: 0 }, cuenta)].concat(sobre == null ? [] : [Object.assign({ id: "sobre", ent: "efectivo", role: "fijos", value: 0 }, cash)], otras),
    accountBalanceHistory: { "acc:sobre": cierres.map(([d, value]) => ({ day: dia(d), value })) }, settings: { expenseBanks: ["caixabank"] }, expenses: [fila("02", 10, "PANADERIA SOL", "caixabank", { category: "otros" })].concat(movs),
    obAccounts: [], gemelos: [], deleted: [], fixed: [], debts: [], oneoffs: [], flows: [], investments: [], goals: [], assets: [], budget: 1000, bankTx: [] };
  const i = c.insumosSaldoGasto(s), o = { injTR: i.injTR, spentByBank: i.spentByBank, paidNetByBank: i.paidNetByBank, roundup: i.roundup, monthlyInvest: i.monthlyInvest };
  s.accounts = s.accounts.map(a => a.id === "cx" || a.id === "sobre" ? { ...a, value: Math.round(((a.id === "sobre" ? sobre : banco) - c.saldoCuentaMostrada(a, o)) * 100) / 100 } : a);
  const liquid = s.accounts.reduce((t, a) => t + c.saldoCuentaMostrada(a, o), 0); c.netWorthSeries.cache = [];
  return Object.fromEntries(Array.from(c.netWorthSeries(s, { today: dia(hoy), liquid, invested: 0, debtTotal: 0, balanceInputs: { ...i, roundupThisMonth: i.roundup, monthlyInvestThisMonth: i.monthlyInvest } }), p => [p.day.slice(8), p.value]));
}
export const CASOS = [
  ["PC5: saca 100 sin apuntarlos y gasta 35", c => grafica(c, "12", 9890, [caj("09", 100), compra("10", 35)], { sobre: -15 }), { "02": 10010, "08": 10010, "09": 9910, "10": 9875, "12": 9875 }],
  ["sin apuntar, con cierres iguales", c => grafica(c, "12", 9890, [caj("09", 100)], { cierres: [["01", 20], ["11", 20]] }), { "02": 10010, "08": 10010, "09": 9910, "12": 9910 }],
  ["BT1: Cartera abierta el mismo día", c => grafica(c, "12", 9890, [caj("09", 100)], { sobre: 120, cierres: [["01", 20], ["09", 120]] }), { "02": 10010, "08": 10010, "09": 10010, "12": 10010 }],
  ["BT2: el cierre llega dos días después", c => grafica(c, "12", 9890, [caj("09", 100)], { sobre: 120, cierres: [["01", 20], ["11", 120]] }), { "02": 10010, "08": 10010, "11": 10010, "12": 10010 }],
  ["Cartera abierta doce días después", c => grafica(c, "22", 9890, [caj("09", 100)], { sobre: 120, cierres: [["08", 20], ["21", 120]] }), { "02": 10010, "09": 10010, "15": 10010, "22": 10010 }],
  ["hoy, sin cierre desde hace once días", c => grafica(c, "12", 9890, [caj("09", 100)], { sobre: 120, cierres: [["01", 20]] }), { "02": 10010, "06": 10010, "09": 10010, "11": 10010, "12": 10010 }],
  ["50 que te dan dos días después", c => grafica(c, "12", 9890, [caj("09", 100)], { sobre: 70, cierres: [["01", 20], ["09", 20], ["10", 20], ["11", 70]] }), { "08": 10010, "09": 9910, "10": 9910, "11": 9960, "12": 9960 }],
  ["99 tampoco son los 100", c => grafica(c, "12", 9890, [caj("09", 100)], { sobre: 119, cierres: [["01", 20], ["09", 20], ["11", 119]] }), { "08": 10010, "09": 9910, "11": 10009, "12": 10009 }],
  ["entran 100 y paga 30 en metálico", c => grafica(c, "12", 9890, [caj("09", 100), compra("10", 30)], { sobre: 90, cierres: [["08", 20], ["11", 90]] }), { "08": 10010, "09": 10010, "10": 10010, "11": 9980, "12": 9980 }],
  ["dos de 100 y una sola subida", c => grafica(c, "12", 9790, [caj("09", 100), caj("10", 100)], { sobre: 120, cierres: [["01", 20], ["09", 20], ["10", 20], ["11", 120]] }), { "08": 10010, "09": 9910, "10": 9910, "11": 9910, "12": 9910 }],
  ["la subida de tres semanas después no es esa", c => grafica(c, "24", 9890, [caj("03", 100)], { sobre: 120, cierres: [["02", 20], ["21", 20], ["22", 120]] }), { "02": 10010, "03": 9910, "21": 9910, "22": 10010, "24": 10010 }],
  ["la sube antes de que el banco la apunte", c => grafica(c, "12", 9890, [caj("09", 100)], { sobre: 120, cierres: [["05", 20], ["06", 20], ["07", 120]] }), { "06": 10010, "07": 10010, "09": 10010, "12": 10010 }],
  ["cuatro de 200, todas en el sobre", c => grafica(c, "20", 9090, ["04", "08", "12", "16"].map(d => caj(d, 200)), { sobre: 820, cierres: [["01", 20], ["04", 220], ["08", 420], ["12", 620], ["16", 820]] }), { "02": 9910, "04": 9910, "08": 9910, "15": 9910, "20": 9910 }],
  ["cuatro de 200, ninguna", c => grafica(c, "20", 9090, ["04", "08", "12", "16"].map(d => caj(d, 200))), { "03": 9910, "04": 9710, "08": 9510, "12": 9310, "16": 9110, "20": 9110 }],
  ["sin cierres y cabe: neutra", c => grafica(c, "12", 9890, [caj("09", 100)], { sobre: 120 }), { "02": 10010, "08": 10010, "12": 10010 }],
  ["sin cierres, dos de 100 y solo cabe la última", c => grafica(c, "12", 9790, [caj("05", 100), caj("09", 100)], { sobre: 120 }), { "04": 10010, "05": 9910, "09": 9910, "12": 9910 }],
  ["sin sobre", c => grafica(c, "12", 9890, [caj("09", 100)], { sobre: null }), { "02": 9990, "08": 9990, "09": 9890, "12": 9890 }],
  ["botón y fila del banco: una retirada", c => grafica(c, "12", 9890, [caj("10", 100), boton("09", 100)], { sobre: 120, cierres: [["01", 20], ["09", 120]] }), { "02": 10010, "08": 10010, "09": 10010, "12": 10010 }],
  ["botón y fila, con el sobre sin subir", c => grafica(c, "12", 9890, [caj("10", 100), boton("09", 100)], { cierres: [["01", 20], ["11", 20]] }), { "02": 10010, "08": 10010, "10": 9910, "12": 9910 }],
  ["dos botones y el banco solo trae una", c => grafica(c, "12", 9790, [caj("09", 100), boton("09", 100), boton("10", 100)], { cierres: [["01", 20], ["11", 20]] }), { "08": 10010, "09": 9910, "10": 9810, "12": 9810 }],
  ["botón que el banco no trae en una semana", c => grafica(c, "20", 9890, [boton("09", 100)], { cierres: [["01", 20], ["18", 20]] }), { "02": 9910, "09": 9910, "20": 9910 }],
  ["botón y banco sin leer desde entonces", c => grafica(c, "20", 9890, [boton("09", 100)], { sobre: 120, cierres: [["01", 20], ["09", 120]], cuenta: { balanceAt: dia("08") + "T07:00:00Z" } }), { "02": 10010, "08": 10010, "09": 10010, "20": 10010 }],
  ["botón en cuenta con IBAN que no es la diaria", c => grafica(c, "12", 9990, [boton("11", 100)], { sobre: 120, cierres: [["01", 20], ["11", 120]], cuenta: { role: "fijos", spendFrom: false } }), { "02": 10010, "10": 10010, "11": 10110, "12": 10110 }],
  ["sobre que es la cuenta diaria, subido", c => grafica(c, "12", 9890, [caj("09", 100), compra("11", 5)], { sobre: 115, cierres: [["06", 20], ["09", 120]], cuenta: { role: "fijos", spendFrom: false }, cash: { role: "diario", spendFrom: true } }), { "02": 10010, "08": 10010, "09": 10010, "11": 10005, "12": 10005 }],
  ["sobre que es la cuenta diaria, sin subir", c => grafica(c, "12", 9890, [caj("09", 100), compra("11", 5)], { sobre: 15, cierres: [["05", 20], ["09", 20]], cuenta: { role: "fijos", spendFrom: false }, cash: { role: "diario", spendFrom: true } }), { "02": 10010, "08": 10010, "09": 9910, "11": 9905, "12": 9905 }],
  ["sobre llevado por sus compras, subido", c => grafica(c, "12", 9890, [caj("09", 100), compra("10", 35)], { sobre: 85 }), { "02": 10010, "08": 10010, "09": 10010, "10": 9975, "12": 9975 }],
];
const cb = BASE && carga(BASE), prueba = (c, [, f, dias]) => { const g = f(c); return Object.keys(dias).filter(d => g[d] !== dias[d]).map(d => d + ": " + g[d] + " y no " + dias[d]); };
const cn = carga(NUEVA); let mal = 0, rojos = 0;
for (const k of CASOS) { const b = cb ? prueba(cb, k) : [], x = prueba(cn, k); if (b.length) rojos++; if (x.length) { mal++; console.log("MAL " + k[0] + " | " + x.join(", ")); } }
console.log(CASOS.length + " casos: base " + rojos + " mal, nueva " + mal + " mal");
if (process.argv.includes("--muta")) for (const [q, a, b] of [
  ["la mitad de la subida", "c.room>=pide(s)&&", "c.room*2>=pide(s)&&"],
  ["no gasta la subida", "        k.c.room-=pide(k.s);\n", ""],
  ["ventana de 30 días", "const V=TRASPASO_VENTANA_DIAS,", "const V=30,"],
  ["hoy sin la retirada en la recta", "+(s.saque||0),", ","],
  ["no gasta los billetes", "        if(s) s.dentro+=pide(s);\n", ""],
  ["dos botones con la misma fila", "l.pop().boton=r;", "l[0].boton=r;"],
  ["sin mirar una semana", "if(!cta||Date.parse(cta.balanceAt||0)/864e5>r.civil+8)", "if(!cta)"],
  ["sin mirar la lectura", "Date.parse(cta.balanceAt||0)/864e5>r.civil+8", "hoy>r.civil+8"],
  ["sin mirar la cuenta", "if(!cta||Date.parse(cta.balanceAt||0)", "if(cta&&Date.parse(cta.balanceAt||0)"],
  ["sin lo pagado en metálico", "c.room=c.cents-a.cents+(s.paga?gastado(a.civil,c.civil):0);", "c.room=c.cents-a.cents;"],
  ["sin distancia al hueco", "Math.max(0,c.antes+1-dia)", "Math.max(0,c.civil-dia)"],
  ["sobre por compras como si tuviera escalón", "if(k.s.manual){", "if(k.s.manual||true){"],
  ["de la más vieja a la más nueva", ".sort((a,b)=>b.ms-a.ms);\n    // El", ".sort((a,b)=>a.ms-b.ms);\n    // El"],
  ["nunca cabe", "if(!recoge()&&!cabe())", "if(!recoge())"],
  ["el botón no se empareja", "const l=r.sobra?null:", "const l=r?null:"],
]) { let m, e = []; try { m = carga(NUEVA, a, b); CASOS.forEach(k => { let r; try { r = prueba(m, k).length; } catch { r = 1; } if (r) e.push(k[0]); }); } catch (x) { e = null; console.log(x.message); } if (e && !e.length) mal++; console.log((e && e.length ? "CAZADO " : "VIVO   ") + q + (e && e.length ? " <- " + e[0] : "")); }
process.exitCode = mal ? 1 : 0;

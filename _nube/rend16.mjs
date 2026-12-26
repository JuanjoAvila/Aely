// Lo que tarda la gráfica con muchas retiradas: node rend16.mjs ARBOL... Todo inventado.
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
const R = process.argv.slice(2), { loadPureLogic } = await import(pathToFileURL(path.join(R[0], "scripts/load-pure-logic.mjs")).href);
const hoy = new Date().toISOString().slice(0, 10), f = k => new Date(Date.now() - (1 + k % 1400) * 864e5).toISOString().slice(0, 10);
const C = R.map(r => { const L = p => fs.readFileSync(path.join(r, p), "utf8").replaceAll("\r\n", "\n"); return loadPureLogic(L("src/shell.html").replace("<!--MC_APP_SCRIPT-->", () => JSON.parse(L("src/build-order.json")).map(x => L("src/modules/" + x)).join("\n"))); });
for (const [q, nb, nm] of [["sin retiradas", 0, 0], ["500 del banco", 500, 0], ["2.000 mitad a mano", 1000, 1000], ["2.000 a mano", 0, 2000]]) {
  const ex = []; for (let k = 0; k < 20000 - nb - nm; k++) ex.push({ id: "g" + k, date: f(k * 7) + "T10:00:00.000Z", amount: 1 + k % 90, merchant: "SUPER SOL " + k % 40, category: "super", ent: k % 9 ? "caixabank" : "efectivo", source: k % 9 ? "ob" : "manual", extId: k % 9 ? "e" + k : undefined, status: "BOOK" });
  for (let k = 0; k < nb; k++) ex.push({ id: "b" + k, date: f(k) + "T12:00:00.000Z", amount: 50, merchant: "REINTEGRO CAJERO 4B", category: "traspaso", ent: "caixabank", source: "ob", extId: "c" + k, status: "BOOK" });
  for (let k = 0; k < nm; k++) ex.push({ id: "m" + k, date: f(k) + "T11:00:00.000Z", amount: 50, merchant: "Cajero", category: "traspaso", ent: "caixabank", source: "manual" });
  const cierres = Array.from({ length: 399 }, (_, i) => ({ day: new Date(Date.now() - (399 - i) * 864e5).toISOString().slice(0, 10), value: 20 + 50 * (i % 3) }));
  const s = { accounts: [{ id: "cx", ent: "caixabank", role: "diario", spendFrom: true, bankIban: "ES00", bankUid: "u", balanceAt: hoy + "T00:00:00Z", value: 90000 }, { id: "sobre", ent: "efectivo", role: "fijos", value: 9000 }], accountBalanceHistory: { "acc:sobre": cierres }, settings: { expenseBanks: ["caixabank"] }, expenses: ex, obAccounts: [], gemelos: [], deleted: [], fixed: [], debts: [], oneoffs: [], flows: [], investments: [], goals: [], assets: [], budget: 1000, bankTx: [] };
  const mide = c => { const t = []; for (let i = 0; i < 9; i++) { c.netWorthSeries.cache = []; const a = performance.now(); c.netWorthSeries(s, { today: hoy, liquid: 99000, invested: 0, debtTotal: 0 }); t.push(performance.now() - a); } return t.sort((a, b) => a - b)[4]; };
  console.log(q + ": " + C.map(c => mide(c).toFixed(0) + " ms").join(" / "));
}

// La cuenta a mano del oráculo contra la serie nueva, en pequeño: node oraculo-ligero.mjs ARBOL. No es la prueba del repo.
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url"; import assert from "node:assert/strict";
const R = process.argv[2], L = p => fs.readFileSync(path.join(R, p), "utf8").replaceAll("\r\n", "\n"), { loadPureLogic } = await import(pathToFileURL(path.join(R, "scripts/load-pure-logic.mjs")).href);
const html = L("src/shell.html").replace("<!--MC_APP_SCRIPT-->", () => JSON.parse(L("src/build-order.json")).map(f => L("src/modules/" + f)).join("\n"));
const t = L("tests/patrimonio-serie-oraculo.test.mjs"), corta = (a, b) => t.slice(t.indexOf(a), t.indexOf(b, t.indexOf(a)));
const viejoSrc = L("tests/helpers/net-worth-series-oraculo.txt"), estadoHeredado = null;
const piezas = corta("const INI =", "assert.ok(!/netWorthSeries") + corta("// La de antes dice", "const plain") .replace("const nuevo = loadPureLogic(html);", "const nuevo = loadPureLogic(html);") + corta("const plain", "// ---------- Estados") + corta("const rnd", "// 1) La cartera");
const F = new Function("assert", "loadPureLogic", "html", "viejoSrc", piezas + "; return {igual, cartera, historico, HOY, comoInicio, cuenta:()=>[comparadas,puntos,bajadas]};");
const o = F(assert, loadPureLogic, html, viejoSrc);
let mal = 0;
for (const [q, s] of [["tres bancos", o.cartera(o.historico(700, 7))], ["un banco", o.cartera(o.historico(200, 11, ["sabadell"]), { obAccounts: [] })], ["sin cuentas", o.cartera(o.historico(100, 13), { accounts: [], obAccounts: [] })], ["azar a", o.cartera(o.historico(400, 101))], ["azar b", o.cartera(o.historico(300, 102))], ["sin cierres", o.cartera(o.historico(300, 103), { accountBalanceHistory: {} })]]) for (const [m, op] of [["", { today: o.HOY }], [" como Inicio", null]])
  try { o.igual(s, op || o.comoInicio(s), q + m); console.log("bien " + q + m); } catch (e) { mal++; console.log("MAL " + String(e.message).slice(0, 300)); }
console.log("series, puntos, puntos que cambia el cajero", o.cuenta().join(" ")); process.exitCode = mal ? 1 : 0;

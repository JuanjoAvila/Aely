// AZAR DEL 18: node azar18.mjs BASE NUEVA semilla segundos [--ej] [--nuevo: en la pareja mixta todo se pulsa en el movil nuevo] [--saca: solo los saques]. La verdad es una libreta aparte (enteros en centimos): sacar = banco - n, sobre + n; borrarlo = no paso; corregirlo = el nuevo importe.
import { version, movil, limpio, nubeDe, enlaza, sube, hace, baja, soloA } from "./comun18.mjs";
const [, , B, N, sem, seg] = process.argv, EJ = process.argv.includes("--ej"), NUEVO = process.argv.includes("--nuevo"), SACA = process.argv.includes("--saca");
const VB = await version(B), VC = await version(N), VA = await version(N, soloA);
let x = +sem || 1; const r = () => { x = (x + 0x6D2B79F5) | 0; let t = Math.imul(x ^ x >>> 15, 1 | x); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const ent = (a, b) => a + Math.floor(r() * (b - a + 1)), de = l => l[ent(0, l.length - 1)];
const ROL = { diario: "trade_republic", ambos: "sabadell", fijos: "caixabank" };
function guion() {
  const roles = de([["diario"], ["ambos"], ["fijos"], ["diario", "fijos"], ["ambos", "fijos"]]);
  const g = { cuentas: roles.map(rol => ({ rol, c: ent(20000, 500000) })), sobre: ent(0, 30000), pasos: [] };
  let n = 0; const vivos = [];
  for (let i = ent(1, 9); i > 0; i--) {
    const q = r(), quien = ent(0, 1);
    if (!vivos.length || q < .4) { vivos.push(n); g.pasos.push({ que: "saca", i: n++, cta: ent(0, roles.length - 1), c: de([2000, 5000, 5000, 10000, ent(1, 30000)]), quien }); }
    else if (q < .55) { const i = de(vivos); vivos.splice(vivos.indexOf(i), 1); g.pasos.push({ que: "borra", i, quien }); }
    else if (q < .7) g.pasos.push({ que: "borraydeshace", i: de(vivos), quien });
    else if (q < .85) g.pasos.push({ que: "corrige", i: de(vivos), c: de([2000, 3000, ent(1, 30000)]), quien });
    else if (q < .93) g.pasos.push({ que: "metalico", c: ent(50, 3000), quien });
    else g.pasos.push({ que: "tarjeta", c: ent(50, 9000), quien });
  }
  return g;
}
function corre(g, par) {
  const s0 = { _dataVer: 6, _netoUnaCuenta: true, settings: { expenseBanks: [] }, expenses: [], investments: [],
    accounts: g.cuentas.map((q, i) => ({ id: "c" + i, ent: ROL[q.rol], name: q.rol, value: q.c / 100, role: q.rol, spendFrom: q.rol !== "fijos", inject: 0 })).concat([{ id: "zz", ent: "efectivo", name: "Efectivo", value: g.sobre / 100, role: "fijos" }]) };
  const V = limpio(Object.fromEntries(g.cuentas.map((q, i) => ["c" + i, q.c]).concat([["zz", g.sobre]])));
  const nube = nubeDe(par[0].c.slimForCloud(s0)), M = par.map(v => enlaza(v, s0, nube)), saq = {}, ids = {}, dif = []; let k = 0;
  const gasto = (m, e, c) => m.set(x => Object.assign({}, x, { expenses: [{ id: "g" + (++k), amount: c / 100, ent: e, source: "manual", category: "bares", merchant: "Bar", date: new Date().toISOString() }].concat(x.expenses) }));
  for (const p of g.pasos) {
    const cual = M.length > 1 && (NUEVO || SACA && p.que === "saca") && par.includes(VC) && par.includes(VB) ? par.indexOf(VC) : p.quien % M.length, m = M[cual], q = saq[p.i], di = g.cuentas.findIndex(c => c.rol !== "fijos");
    hace(nube, m, () => {
      if (p.que === "saca") { ids[p.i] = m.saca(ROL[g.cuentas[p.cta].rol], p.c / 100); saq[p.i] = { cta: "c" + p.cta, c: p.c }; V["c" + p.cta] -= p.c; V.zz += p.c; }
      else if (p.que === "borra") { if (m.fila(ids[p.i])) m.borra(ids[p.i]); V[q.cta] += q.c; V.zz -= q.c; }
      else if (p.que === "borraydeshace") { if (m.fila(ids[p.i])) m.borra(ids[p.i]).deshace(); }
      else if (p.que === "corrige") { if (m.fila(ids[p.i])) m.edita(ids[p.i], { amount: String(p.c / 100) }); V[q.cta] += q.c - p.c; V.zz -= q.c - p.c; q.c = p.c; }
      else if (p.que === "metalico") { gasto(m, "efectivo", p.c); V.zz -= p.c; }
      else if (di >= 0) { gasto(m, ROL[g.cuentas[di].rol], p.c); V["c" + di] -= p.c; }
    });
    if (M.length > 1) { const o = M[1 - cual]; sube(nube, m); baja(nube, o); sube(nube, o); baja(nube, m); }
    M.forEach(w => { const v = w.ve(); dif.push(Object.keys(V).reduce((n, a) => n + Math.abs(v[a] - V[a]), 0)); });
  }
  const tot = w => Object.values(w.ve()).reduce((a, b) => a + b, 0), real = Object.values(V).reduce((a, b) => a + b, 0);
  return { dif, fin: dif.slice(-M.length).some(Boolean), total: M.some(w => tot(w) !== real), ve: M.map(w => w.ve()), V };
}
const PAR = { "uno base": [VB], "uno A": [VA], "uno C": [VC], "base+base": [VB, VB], "A+A": [VA, VA], "C+C": [VC, VC], "C+base": [VC, VB], "base+C": [VB, VC] }, contra = { "uno A": "uno base", "uno C": "uno base", "A+A": "base+base", "C+C": "base+base", "C+base": "base+base", "base+C": "base+base" };
const R = {}, ej = {}; for (const q in PAR) R[q] = { momentosMal: 0, finMal: 0, patrimonioMal: 0, peores: 0, peoresPatrimonio: 0, enElNuevoMal: 0 };
let n = 0; const fin = performance.now() + 1000 * (+seg || 10);
while (performance.now() < fin) { const g = guion(), w = {}; n++;
  for (const q in PAR) { w[q] = corre(g, PAR[q]); const a = R[q]; a.momentosMal += w[q].dif.filter(Boolean).length; a.finMal += w[q].fin; a.patrimonioMal += w[q].total; if (PAR[q].length > 1) a.enElNuevoMal += PAR[q].some((v, j) => v === VC && w[q].dif.some((d, i) => i % 2 === j && d));
    const b = w[contra[q]]; if (!b) continue;
    if (w[q].dif.some((d, i) => d > b.dif[i])) { a.peores++; if (!ej[q] || g.pasos.length < ej[q].g.pasos.length) ej[q] = { g, V: w[q].V, nueva: w[q].ve, base: b.ve }; }
    if (w[q].total && !b.total) a.peoresPatrimonio++; } }
console.log("semilla", sem, "carteras", n); console.table(R); if (EJ) for (const q in ej) console.log(q, JSON.stringify(ej[q]));

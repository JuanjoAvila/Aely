// AZAR DEL SOBRE QUE NACE: node azarsobre.mjs BASE NUEVA semilla segundos [--ej]. De noviembre a enero, con cambios de mes: se paga en metalico antes de tener sobre,
// se crea contando lo que hay o al sacar, se saca, se borra, se paga. La verdad es una libreta aparte en centimos: el sobre vale lo contado, y desde ahi suma lo sacado y resta lo pagado.
import { version, movil, limpio, nubeDe, enlaza, sube, hace, baja } from "./comun18.mjs";
const [, , B, N, sem, seg] = process.argv, EJ = process.argv.includes("--ej"), reloj = { ms: 0 };
class D extends Date { constructor(...a) { super(...(a.length ? a : [reloj.ms])); } static now() { return reloj.ms; } }
const VB = await version(B), VC = await version(N); VB.c.Date = VC.c.Date = D;
let x = +sem || 1; const r = () => { x = (x + 0x6D2B79F5) | 0; let t = Math.imul(x ^ x >>> 15, 1 | x); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const ent = (a, b) => a + Math.floor(r() * (b - a + 1)), de = l => l[ent(0, l.length - 1)], ROL = { diario: "trade_republic", ambos: "sabadell", fijos: "caixabank" };
function guion() {
  const roles = de([["diario"], ["ambos"], ["fijos"], ["diario", "fijos"]]), g = { roles, c: roles.map(() => ent(50000, 500000)), pasos: [] }; let h = 0, n = 0;
  for (let i = ent(3, 14); i > 0; i--) { h += de([0, 1, 3, 30, 100, 400, 700]); if (h > 65 * 24) break;
    g.pasos.push({ h, quien: ent(0, 1), abre: r() < (process.argv.includes("--abre") ? 2 : .9), que: de(["metalico", "metalico", "metalico", "crea", "saca", "saca", "borra", "tarjeta", "nada"]), c: ent(50, 9000), v: de([0, 0, 2000, 10000, ent(1, 30000)]), cta: ent(0, roles.length - 1), n: n++ }); }
  return g;
}
const T0 = Date.UTC(2026, 10, 3, 12);
function corre(g, par) {
  reloj.ms = T0;
  const s0 = { _dataVer: 6, _netoUnaCuenta: true, trAnchor: "2026-11", cierreSinDiaria: "2026-11", settings: { expenseBanks: [] }, expenses: [], investments: [],
    accounts: g.roles.map((rol, i) => ({ id: "c" + i, ent: ROL[rol], name: rol, value: g.c[i] / 100, role: rol, spendFrom: rol !== "fijos", inject: 0 })) };
  const nube = nubeDe(par[0].c.slimForCloud(s0)), M = par.map(v => enlaza(v, s0, nube)), V = Object.fromEntries(g.c.map((c, i) => ["c" + i, c])), vivos = []; let sobre = null, mal = 0, total = 0;
  const gasto = (m, e, p) => m.set(s => Object.assign({}, s, { expenses: [{ id: "g" + p.n, amount: p.c / 100, ent: e, source: "manual", category: "bares", merchant: "Bar", date: new Date(reloj.ms).toISOString() }].concat(s.expenses) }));
  for (const p of g.pasos) {
    reloj.ms = T0 + p.h * 36e5 + p.n; const mes = new Date(reloj.ms).getMonth(), cual = p.quien % M.length, m = M[cual], di = g.roles.findIndex(q => q !== "fijos");
    if (p.abre) M.forEach(w => { w.set(s => w.V.c.reconcileTR(limpio(s)), false); });
    hace(nube, m, () => {
      if (p.que === "metalico") { gasto(m, "efectivo", p); if (sobre != null) sobre -= p.c; }
      else if (p.que === "tarjeta" && di >= 0) { gasto(m, ROL[g.roles[di]], p); V["c" + di] -= p.c; }
      else if (p.que === "crea" && sobre == null) { m.set(s => m.V.c.ensureEfectivoAccount(s, p.v / 100)); sobre = p.v; }
      else if (p.que === "saca") { const id = m.saca(ROL[g.roles[p.cta]], p.c / 100); sobre = (sobre || 0) + p.c; V["c" + p.cta] -= p.c; vivos.push({ id, p, mes }); }
      else if (p.que === "borra") { const i = vivos.findIndex(q => q.mes === mes); if (i >= 0) { const q = vivos.splice(i, 1)[0]; if (m.fila(q.id)) m.borra(q.id); sobre -= q.p.c; V["c" + q.p.cta] += q.p.c; } }
    });
    if (M.length > 1) { const o = M[1 - cual]; sube(nube, m); baja(nube, o); sube(nube, o); baja(nube, m); }
    M.forEach(w => { const v = w.ve(), s = w.caja.s.accounts.find(a => a.ent === "efectivo"); mal += Object.keys(V).reduce((n, a) => n + Math.abs(v[a] - V[a]), Math.abs((s ? v[s.id] : 0) - (sobre || 0))); });
  }
  const real = Object.values(V).reduce((a, b) => a + b, sobre || 0); total = M.some(w => Object.values(w.ve()).reduce((a, b) => a + b, 0) !== real);
  return { mal, total, ve: M.map(w => w.ve()), V, sobre };
}
const PAR = { "uno base": [VB], "uno nueva": [VC], "base+base": [VB, VB], "nueva+nueva": [VC, VC], "nueva+base": [VC, VB] }, contra = { "uno nueva": "uno base", "nueva+nueva": "base+base", "nueva+base": "base+base" };
const R = {}, ej = {}; for (const q in PAR) R[q] = { mal: 0, patrimonioMal: 0, peores: 0, estabaBien: 0 };
let n = 0; const fin = performance.now() + 1000 * (+seg || 10);
while (performance.now() < fin) { const g = guion(), w = {}; n++; for (const q in PAR) { w[q] = corre(g, PAR[q]); const a = R[q]; a.mal += !!w[q].mal; a.patrimonioMal += w[q].total; const b = w[contra[q]]; if (!b) continue;
  a.estabaBien += !!w[q].mal && !b.mal; if (w[q].mal > b.mal) { a.peores++; } if (w[q].mal > (process.argv.includes("--peor") ? b.mal : 0) && (!ej[q] || g.pasos.length < ej[q].g.pasos.length)) ej[q] = { g, w: w[q], b }; } }
console.log("semilla", sem, "carteras", n); console.table(R); if (EJ) for (const q in ej) console.log(q, JSON.stringify(ej[q]));

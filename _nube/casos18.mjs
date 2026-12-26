// CASOS CON MES del 18: node casos18.mjs BASE NUEVA. Cada caso con su cuenta a mano al lado; base y nueva, un movil o dos.
import { version, movil, limpio, nubeDe, enlaza, sube, hace, baja, bajaEstado, bajaFilas } from "./comun18.mjs";
const VB = await version(process.argv[2]), VC = await version(process.argv[3]);
const mes = n => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() - n, 1, 12); }, ym = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"), P = mes(1);
const cta = (id, ent, role, x) => Object.assign({ id, ent, name: id, value: 1000, role, spendFrom: role !== "fijos", inject: 0 }, x), TR = x => cta("tr", "trade_republic", "diario", x), SB = x => cta("sb", "sabadell", "fijos", x), AM = x => cta("am", "sabadell", "ambos", x);
const ini = (cs, x) => Object.assign({ _dataVer: 6, _netoUnaCuenta: true, settings: { expenseBanks: [] }, expenses: [], investments: [], accounts: cs.concat([{ id: "zz", ent: "efectivo", name: "Efectivo", value: 100, role: "fijos" }]) }, x);
let mal = 0, malB = 0; const txt = o => Object.entries(o).map(([k, v]) => k + " " + v / 100).join(", ");
const dice = (caso, sale, espera) => { const [b, n] = sale.map(q => (Array.isArray(q) ? q : [q]).map(txt).join(" / ")), e = (Array.isArray(sale[1]) ? sale[1] : [sale[1]]).map(() => espera).join(" / "); if (n !== e) mal++; if (b !== e) malB++; console.log(n === e ? "bien" : "MAL ", caso, "| a mano:", espera, "| base:", b === e ? "igual" : b, n === e ? "" : "| nueva: " + n); };
const uno = (s, fn) => [VB, VC].map(V => { const m = movil(V, limpio(s)); fn(m); return m.ve(); });
const NOM = { tr: TR, sb: SB, am: AM };
for (const id of ["tr", "am", "sb"]) { const c = NOM[id](), s = ini([c]);
  dice(id + " saca 50", uno(s, m => m.saca(c.ent, 50)), id + " 950, zz 150");
  dice(id + " saca 50, borra, deshace, borra", uno(s, m => { const i = m.saca(c.ent, 50); m.borra(i).deshace(); m.borra(i); }), id + " 1000, zz 100");
  dice(id + " saca 50, corrige a 30", uno(s, m => m.edita(m.saca(c.ent, 50), { amount: "30" })), id + " 970, zz 130");
  dice(id + " saca 50 y lo pasa al mes pasado", uno(s, m => m.edita(m.saca(c.ent, 50), { date: P.toISOString().slice(0, 10) })), id + " 950, zz 150");
  dice(id + " saca 50, al mes pasado, y borra", uno(s, m => { const i = m.saca(c.ent, 50); m.edita(i, { date: P.toISOString().slice(0, 10) }); m.borra(i); }), id + " 1000, zz 100"); }
const atrasa = (s, k) => JSON.parse(JSON.stringify(s).split(new Date().toISOString().slice(0, 10)).join(P.toISOString().slice(0, 10)));
dice("tr sacado el mes pasado, cierra el mes", uno(ini([TR()]), m => { m.saca("trade_republic", 50); m.caja.s = Object.assign(atrasa(m.caja.s), { trAnchor: ym(P) }); m.caja.s = m.V.c.reconcileTR(limpio(m.caja.s)); }), "tr 950, zz 150");
dice("tr mes cerrado por otro movil, saca 50", uno(ini([TR()], { trAnchor: ym(mes(-1)) }), m => m.saca("trade_republic", 50)), "tr 950, zz 150");
dice("tr mes cerrado, lo borra (el banco no lo devuelve)", uno(ini([TR()]), m => { const i = m.saca("trade_republic", 50); m.caja.s = Object.assign(atrasa(m.caja.s), { trAnchor: ym(P) }); m.caja.s = m.V.c.reconcileTR(limpio(m.caja.s)); m.borra(i); }), "tr 950, zz 150");
dice("recibos con IBAN: saca y borra, el banco no se toca", uno(ini([SB({ bankIban: "IBAN-FICTICIO" })]), m => m.borra(m.saca("sabadell", 50))), "sb 1000, zz 100");
dice("lista a medias sin lapida", uno(ini([SB()]), m => { m.saca("sabadell", 50); m.set(x => Object.assign({}, x, { expenses: [] })); }), "sb 950, zz 150");
dice("dos cuentas de recibos a mano del mismo banco", uno(ini([SB(), cta("s2", "sabadell", "fijos")]), m => m.saca("sabadell", 50)), "sb 950, s2 1000, zz 150");
{ const s = ini([TR()]); const viejo = m => { m.saca("trade_republic", 50); m.caja.s = limpio(m.caja.s); }; const g = movil(VB, limpio(s)); viejo(g); // guardado por la publicada, ya con el doble dentro
  const m = movil(VC, limpio(g.caja.s)); console.log("info  saque de antes guardado por la publicada, abierto en la nueva:", txt(m.ve()), "(no se repara)"); m.borra(m.caja.s.expenses[0].id); console.log("info  y borrado alli:", txt(m.ve())); }
// Dos moviles
const dos = (cs, fn) => [VB, VC].map(V => { const s = ini(cs), nube = nubeDe(V.c.slimForCloud(s)), A = enlaza(V, s, nube), B = enlaza(V, s, nube); fn({ A, B, nube, hace: (m, f) => hace(nube, m, f), sube: m => sube(nube, m), baja: m => baja(nube, m), estado: m => bajaEstado(nube, m), filas: m => bajaFilas(nube, m) });
  for (let i = 0; i < 3; i++) for (const m of [A, B]) { baja(nube, m); sube(nube, m); } return [A.ve(), B.ve()]; });
for (const id of ["tr", "am", "sb"]) for (const antes of [false, true]) { const c = NOM[id](), t = antes ? ", llega antes la tabla" : ", llega antes el estado";
  const caso = (que, fn, e) => dice("dos moviles " + id + " " + que + t, dos([c], d => { const i = d.hace(d.A, m => m.saca(c.ent, 50)); d.sube(d.A); d.baja(d.B); fn(d, i); d.sube(d.B); if (antes) d.filas(d.A); d.baja(d.A); d.sube(d.A); d.baja(d.B); }), e);
  caso("B borra", (d, i) => d.hace(d.B, m => m.borra(i)), id + " 1000, zz 100");
  caso("B borra y deshace", (d, i) => { const g = d.hace(d.B, m => m.borra(i)); d.hace(d.B, () => g.deshace()); }, id + " 950, zz 150");
  caso("B corrige a 30", (d, i) => d.hace(d.B, m => m.edita(i, { amount: "30" })), id + " 970, zz 130");
  caso("B lo pasa al mes pasado", (d, i) => d.hace(d.B, m => m.edita(i, { date: P.toISOString().slice(0, 10) })), id + " 950, zz 150"); }
for (const primero of [true, false]) dice("dos moviles tr, B borra a fin de mes y A cierra sin saberlo" + (primero ? ", A sube antes" : ""), dos([TR()], d => { const i = d.hace(d.A, m => m.saca("trade_republic", 50)); d.sube(d.A); d.baja(d.B); d.hace(d.B, m => m.borra(i));
  for (const m of [d.A, d.B]) { m.caja.s = atrasa(m.caja.s); m.caja.s.trAnchor = ym(P); m.caja.s._stateSync.base.trAnchor = ym(P); } d.nube.estado = Object.assign(atrasa(d.nube.estado), { trAnchor: ym(P) }); d.nube.filas = new Map(atrasa([...d.nube.filas]));
  d.A.caja.s = d.A.V.c.reconcileTR(limpio(d.A.caja.s)); if (primero) { d.sube(d.A); d.baja(d.B); } d.sube(d.B); d.baja(d.A); }), "tr 950, zz 150");
console.log("MAL en la base", malB, "| MAL en la nueva", mal); process.exit(mal ? 1 : 0);

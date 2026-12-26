/* LO QUE UNO APORTA EN UN MÓVIL SIN ACTUALIZAR NO SE PIERDE PORQUE EL OTRO ESTÉ AL DÍA (26/12/2026). La 330 y la 352 (y la 14, que lleva el
   mismo código de metas) tiran lo que tengan sin subir si en la nube se han movido lo guardado, el objetivo, si está cumplida o las
   reservas. Entre dos de ellas eso pasa menos, porque la que choca tampoco sube lo suyo: la nueva sí lo unía y lo subía, y con ese
   movimiento le costaba 20 € al otro. La misma historia se corre con dos móviles viejos y con uno de cada, y se exige aporte a aporte: lo
   que llega entre dos viejos tiene que llegar también con uno nuevo, en lo que enseña cada uno. `--mutante=<n>` rompe una regla y tiene que
   salir rojo; `AELY_FUENTES=<carpeta>` o `commit:<sha>` corre otra versión. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { DUENO, V330, V352, asienta, leeFuentes, leida, movil, nube, uuid } from "./helpers/metas-moviles-fixture.mjs";

const MUT = [
  // Al unir, se suben los cuatro campos como si se hubieran escrito aquí: el fallo de partida.
  ["metas[g.id]=goalJuntos(g);", ""],
  ["res:r1.sigue&&(tira||!resSuyas)?r1.local:null", "res:null"],
  ["if(!tira&&b.has(g.id)&&l.has(g.id)&&suya(g.id)&&!movio(g.id)) return;", "if(b.has(g.id)&&l.has(g.id)&&suya(g.id)&&!movio(g.id)) return;"],
  ["if(!tira&&b.has(g.id)&&l.has(g.id)&&suya(g.id)&&!movio(g.id)) return;", ""],
  ["if(!tira&&(a?goalSyncEqual(a,ahora)", "if((a?goalSyncEqual(a,ahora)"],
  ["prestadas[g.id]=ahora;", ""],
  ["(enLista.has(id)||sigueQuitada.has(id))", "enLista.has(id)"],
  ["goalSyncPrestadas(meta,vuelven), unaVez", "goalSyncPrestadas(meta,vuelven.filter(g=>{ const b=(meta.base||[]).find(x=>x&&x.id===g.id); return !b||goalMismosJuntos(g,b); })), unaVez"],
  ["return b&&!goalMismosJuntos(g,b); }).map(g=>g.id);", "return false; }).map(g=>g.id);"],
  ["if(goalSyncEqual(a,ahora)) sueltas.push(g.id); return; }", "return; }"],
  ["if(unaVez.length) ya.unaVez=unaVez;", ""],
  ["res=res.filter(c=>!suelta((c.v||c.de).goalId));", ""],
  ["return faltan.length?", "return false?"],
  ["goalNubeSinMeta({data:cloudState},sameOwner&&!sinBase?prev._goalSync:null).data", "cloudState"],
  ["const c=goalResCambios(base,nube); if(!c) return false;", "return false;"],
  ["if(viva) m.a=(viva.a||[]).concat(viva.id).slice(-40);", ""],
  ["const suelto=lw&&", "const suelto=false&&"],
  ["left.q?!(ru||sube&&!c.otroNuevo)", "left.q?!ru"],
  ["right.q?!(lu||viejo)", "right.q?!lu"],
  ["if(left&&!left.q&&!c.choque) Object.keys(left.g)", "if(false) Object.keys(left.g)"],
  ["j.saved=goalSyncNum(Math.max(0,(Number(g.saved)||0)+(Number(a.saved)||0)-(Number(a.de.saved)||0)));", ""],
  ["if(goalSyncEqual(g.target,a.de.target)) j.target=a.target;", ""],
  ["return i<0||!goalSyncEqual(goalResSinFecha(k,l[i]),goalResSinFecha(k,c.de))?l:", "return i<0?l:"],
  ["if(devueltas.length) meta.devueltas=devueltas;", ""],
  ["if(!(q&&enLista.has(g.id))) crudas", "crudas"],
  ["if(unidas[id]&&!movio(id)&&goalMismosJuntos(y,unidas[id])) return false;", ""],
  ["if(prestadas.length) ya.prestadas", "if(false) ya.prestadas"],
  ["if(misma&&c.a&&goalSyncEqual((c.a.res||[]).map(x=>x.id),suyas.map(x=>x.id))) return goalConJuntos(g,c.j,c.a);", ""],
  ["if(res&&!entero){ res=res.filter(c=>prestada((c.v||c.de).goalId)); if(!res.length) res=null; }", "if(res&&!entero) res=null;"],
  // El otro móvil está al día: no saberlo nunca, darlo por hecho y no desdecirse.
  ["sube&&!c.otroNuevo", "sube"],
  ["let hay=!!kept.otroNuevo;", "let hay=true;"],
  ["(kept.reserves||{}).log,g.id))) hay=false; return;", "(kept.reserves||{}).log,g.id))); return;"],
];
const nMut = (process.argv.find((a) => a.startsWith("--mutante=")) || "").slice(10);
let mutado = nMut === "";
const NUEVO = leeFuentes(process.env.AELY_FUENTES || undefined, (f, s) => {
  if (nMut === "" || !s.includes(MUT[+nMut][0])) return s;
  mutado = true; return s.replace(MUT[+nMut][0], () => MUT[+nMut][1]);
});
assert.ok(mutado, "el mutante no encuentra su línea");
const VIEJOS = { 330: leeFuentes(V330), 352: leeFuentes(V352) };
const meta = (id, saved, target) => ({ id, name: "Meta " + id, emoji: "🎯", target, saved, deadline: null, monthly: null, color: "#5FD08A", createdAt: "2026-10-01T10:00:00.000Z", done: false, doneAt: null });
const semilla = (saved, target, log = []) => ({ _historyOwner: DUENO, _savedAt: 1000, accounts: [], debts: [], investments: [], fixed: [], assets: [], oneoffs: [], flows: [], budget: 1000,
  goals: [meta("v", saved, target), meta("o", 120, target)], settings: { reservaRules: [{ id: "r-x", goalId: "v", kind: "fixed", value: 50, name: "Reserva" }] }, deleted: [], deletedAt: {}, reservaLog: log });
const deV = (data) => data.goals.find((g) => g.id === "v");
const ensena = (m) => deV(m.estado());

/* B cambia algo de la meta sin red mientras A, sin actualizar, aporta 5; al leerlo B choca, y A aporta otros 20 antes de enterarse. */
const OTRA = (m) => m.reparte("o", 50, "k");
for (const v of [330, 352]) for (const [que, cambia, aporta, suyo] of [
  ["el objetivo", { target: "900" }, (m) => m.suma("v", 20), 175],
  ["el objetivo y el nombre", { name: "Otra", target: "900" }, (m) => m.suma("v", 20), 175],
  ["el objetivo, y A reserva además en otra meta", { target: "900" }, (m) => { OTRA(m); m.suma("v", 20); }, 175],
  ["el objetivo, y lo de A es una reserva", { target: "900" }, (m) => m.reparte("v", 50, "k"), 205],
]) test("B cambia " + que + " y A aporta en la " + v + ": llega lo mismo que entre dos viejos, y B lo ve todo", async () => {
  const corre = async (b) => {
    const sv = nube(semilla(150, 600), []), A = await movil(sv, VIEJOS[v]), B = await movil(sv, b);
    B.red.corta = true; B.edita("v", cambia); A.suma("v", 5); await A.sube(); B.red.corta = false; await B.lee(); await B.sube(); aporta(A); await A.sube(); await asienta(sv, [B, A], 8);
    return { sv, A, B };
  };
  const dos = await corre(VIEJOS[v]), r = await corre(NUEVO);
  assert.equal(ensena(dos.A).saved, suyo, "entre dos viejos"); assert.equal(ensena(r.A).saved, suyo, "el viejo no pierde lo suyo");
  assert.equal(ensena(r.B).saved, suyo); assert.equal(ensena(r.B).target, 900, "y el nuevo conserva su objetivo"); assert.deepEqual(r.B.avisos, []);
  // Al actualizarse ven los dos lo mismo, y la siguiente escritura lo deja en los campos de siempre.
  r.A = await r.A.reinicia(NUEVO); await asienta(r.sv, [r.A, r.B], 8); assert.deepEqual([ensena(r.A).saved, ensena(r.A).target], [suyo, 900]);
  r.A.suma("v", 1); await asienta(r.sv, [r.A, r.B], 8); assert.deepEqual([deV(r.sv.fila.data).saved, deV(r.sv.fila.data).target, deV(r.sv.fila.data).apartado], [suyo + 1, 900, undefined]);
});
test("con lo apartado en la nube, un móvil viejo que aporta suma sobre lo suyo y el nuevo ve las dos cosas", async () => {
  const sv = nube(semilla(150, 600), []), A = await movil(sv, VIEJOS[330]), B = await movil(sv, NUEVO);
  B.red.corta = true; B.suma("v", 7); A.edita("v", { target: "700" }); await A.sube(); B.red.corta = false; await B.lee(); await B.sube(); await asienta(sv, [B, A], 8);
  assert.deepEqual([ensena(A).saved, ensena(B).saved, ensena(B).target], [150, 157, 700]); assert.equal(deV(sv.fila.data).apartado.saved, 157);
  A.suma("v", 20); await asienta(sv, [A, B], 8); assert.deepEqual([ensena(A).saved, ensena(B).saved], [170, 177]); assert.equal(deV(leida(sv)).saved, 177);
});
/* B reserva, la respuesta se pierde y quita la meta: la nube le llega más alta de lo que recordaba. Entre dos viejos volvería, y con uno
   viejo se la devuelve; si el otro ya ha firmado algo es que está al día, y la meta se queda quitada como él pidió. */
for (const [que, quien, vuelve] of [["al día", ["A"], false], ["sin actualizar", ["V"], true], ["al día, y después escribe uno sin actualizar", ["A", "V"], true], ["al día en otra meta, y después uno sin actualizar en esta", ["O", "V"], true]]) test("una reserva que llegó sin respuesta y la meta quitada después, con el otro " + que, async () => {
  const sv = nube(semilla(150, 600), []), B = await movil(sv, NUEVO), otros = [];
  for (const q of quien) { const m = await movil(sv, q === "V" ? VIEJOS[330] : NUEVO); m.suma(q === "O" ? "o" : "v", 5); await asienta(sv, [m, B], 4); otros.push(m); }
  B.reparte("v", 20, "k"); B.red.pierde = true; await B.sube(); B.red.pierde = false; B.borraEnPlan("v");
  await asienta(sv, [B, ...otros], 8);
  for (const m of [B, ...otros]) assert.equal(!!ensena(m), vuelve); assert.equal(B.avisos.length, vuelve ? 1 : 0, "si vuelve, se le dice");
  if (vuelve) assert.equal(ensena(B).saved, 170 + 5 * quien.filter((q) => q !== "O").length);
});

/* Historias al azar, que son las que encontraron los demás casos: cada aporte vale 4^i céntimos y el saldo dice cuáles están y cuántas
   veces. Las de esta lista perdían alguno antes del arreglo, o lo perdieron con sus primeras versiones. */
const azar = (s) => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// s: semilla; que: lo que puede pasar en ella; v: qué móvil viejo.
const PASAN = { sinfijar: "mas mas mas asi asi asi obj nom quita gasto otra", dinero: "mas asi gasto otra", nombre: "mas asi mas asi gasto nom", borrar: "mas asi mas asi gasto quita", todo: "mas mas asi asi obj nom quita gasto otra fija" };
const SEMILLAS = {
  sinfijar: [12, 180, 1144, 1317], dinero: [3087], nombre: [3305], borrar: [3612, 3718, 3780, 23724], todo: [5019], "sinfijar 352": [2053],
};
function guion(s, que) {
  const r = azar(s), de = (l) => l[Math.floor(r() * l.length)], ops = PASAN[que].split(" "), pasos = []; let n = 0, serie = 0;
  const desfase = [de([0, 0, 0, -3e5, 3e5]), de([0, 0, 0, -3e5, 3e5])], rondas = 1 + Math.floor(r() * 3), red = ["ok", "ok", "ok", "pierde", "corta"];
  for (let k = 0; k < rondas; k++) {
    const actos = [0, 1].map(() => { const l = []; for (let j = Math.floor(r() * 3); j-- > 0 && n < 9;) { const o = de(ops); l.push(["mas", "asi", "fija"].includes(o) ? [o, n++] : [o, ++serie]); } return l; });
    pasos.push({ actos, primero: de([0, 1]), red: [de(red), de(red)], sube: [r() < .75, r() < .75], ciegas: r() < .4, reinicia: [r() < .15, r() < .15] });
  }
  return { desfase, pasos, ultimo: de([0, 1]) };
}
const BASE = 50000, vale = (i) => 4 ** i / 100;
const GASTOS = [1, 2, 3].map((i) => ({ id: uuid(i), user_id: DUENO, fecha: "2026-10-2" + i + "T10:00:00.000Z", importe: 40 + i, comercio: "Comercio inventado " + i, cat: "otros", source: "ob:sabadell#refref-" + i, no_card: false, nota: null, nota_edit: false }));
const ASIENTO = { id: "e0", ruleId: "r-x", goalId: "v", name: "Reserva", amount: 50, aportado: 50, date: "2026-11-01T10:00:00.000Z", incomeKey: "e0" };
// Cuántas veces está cada aporte en esa cifra.
function cuenta(saved) { const l = []; for (let c = saved === null ? 0 : Math.round((saved - BASE) * 100), i = 0; c > 0; i++, c = Math.floor(c / 4)) l[i] = c % 4; return l; }
async function historia(fuentes, g) {
  const sv = nube(semilla(BASE, 9e6, [ASIENTO]), GASTOS), ms = []; for (const i of [0, 1]) ms.push(await movil(sv, fuentes[i], new Map(), g.desfase[i]));
  const cambia = (m, campos) => m.set((s) => Object.assign({}, s, { goals: s.goals.map((x) => x.id === "v" ? Object.assign({}, x, campos) : x) }));
  const hace = (m, [o, k]) => {
    if (o === "otra") return m.reparte("o", 50, "o" + k); if (!ensena(m)) return;
    if (o === "mas") m.suma("v", vale(k)); else if (o === "asi") m.reparte("v", vale(k), "k" + k); else if (o === "fija") m.edita("v", { saved: String(ensena(m).saved + vale(k)) });
    else if (o === "obj") cambia(m, { target: 8e6 + k }); else if (o === "nom") cambia(m, { name: "Nombre " + k }); else if (o === "quita") m.borraEnPlan("v");
    // Un gasto que en este móvil ya no se puede marcar no es de esta prueba.
    else { const e = m.estado().expenses.find((x) => x.id === uuid(1 + k % 3) && !x.goalId); if (e) try { m.aporta(e.id, "v"); } catch { /* seguía sin poderse */ } }
  };
  for (const p of g.pasos) {
    const turno = [p.primero, 1 - p.primero];
    for (const i of turno) p.actos[i].forEach((a) => hace(ms[i], a));
    for (const i of [0, 1]) if (p.reinicia[i]) ms[i] = await ms[i].reinicia();
    for (const i of turno) if (p.sube[i]) {
      const m = ms[i]; m.red.corta = p.red[i] === "corta"; m.red.pierde = p.red[i] === "pierde";
      if (!p.ciegas) await m.lee(); await m.subeMarcas(); await m.sube(); m.red.corta = m.red.pierde = false;
    }
  }
  await asienta(sv, g.ultimo ? [ms[1], ms[0]] : ms, 10);
  return { sv, ms, cifras: ms.map((m) => ensena(m) ? ensena(m).saved : null), sueltos: ms.some((m) => !ensena(m) && m.estado().expenses.some((e) => e.goalId === "v")) };
}
for (const [caso, ss] of Object.entries(SEMILLAS)) for (const s of ss) test("semilla " + s + " (" + caso + "): ningún aporte que llega entre dos viejos falta con uno al día, ni entra dos veces", async () => {
  const [que, v] = caso.split(" "), g = guion(s, que), V = VIEJOS[v || 330], dos = await historia([V, V], g), van = cuenta(dos.cifras[0]);
  for (const par of [[V, NUEVO], [NUEVO, V]]) {
    const r = await historia(par, g), quien = par[0] === V ? "viejo y nuevo" : "nuevo y viejo";
    for (const [i, cifra] of r.cifras.entries()) {
      const hay = cuenta(cifra), donde = quien + ", en el " + (par[i] === V ? "viejo" : "nuevo");
      assert.ok(cifra !== null || dos.cifras[0] === null, "la meta sigue, " + donde);
      van.forEach((n, k) => assert.ok(!n || hay[k], "falta el aporte de " + vale(k) + " €, " + donde + ": " + cifra + " y entre dos viejos " + dos.cifras[0]));
      hay.forEach((n, k) => assert.ok(n <= Math.max(1, van[k] || 0), "el aporte de " + vale(k) + " € entra " + n + " veces, " + donde));
    }
    assert.ok(!r.sueltos || dos.sueltos, "ningún gasto aportado se queda sin su meta, " + quien);
  }
});

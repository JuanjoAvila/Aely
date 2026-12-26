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
  ["const suelto=!c.alDia&&lw&&", "const suelto=false&&"],
  ["left.q?!(ru||(sube||c.tira)&&!c.otroNuevo&&!c.alDia)", "left.q?!ru"],
  ["right.q?!(lu||viejo)", "right.q?!lu"],
  ["if(left&&!left.q&&!c.choque&&!c.alDia) Object.keys(left.g)", "if(false) Object.keys(left.g)"],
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
  ["(sube||c.tira)&&!c.otroNuevo", "(sube||c.tira)"],
  ["let hay=!!kept.otroNuevo;", "let hay=true;"],
  ["(kept.reserves||{}).log,g.id))) hay=false; return;", "(kept.reserves||{}).log,g.id))); return;"],
  // La firma: que entre dos al día no se siga el camino de la 377, no presentarse, creerse una que no cuadra y olvidar al viejo.
  ["alDia=goalFirmaAlDia(firma);", "alDia=false;"],
  ["goalFirmaAlDia(meta.firma)?data:goalNubeAparta(data,meta)", "goalNubeAparta(data,meta)"],
  ["{metasFirma:!!f&&Array.isArray(f.ids)&&f.ids.indexOf(goalMovilId())>=0}", "{metasFirma:0}"],
  ['f.h===goalFirmaHuella(cruda)?"":', 'true?"":'],
  ["!!f&&!f.v&&f.ids", "!!f&&f.ids"],
  ["return Object.assign({ids:ids},v&&Date.now()-Date.parse(v)<GOAL_VIEJO_MS?", "return Object.assign({ids:ids},v?"],
  ['escribio==="viejo"||', ""],
  ['||escribio==="?"&&!es377&&', '||escribio==="?"&&false&&'],
  ['if((escribio==="377"||cazada)&&!es377) ids.push("377");', 'if(cazada&&!es377) ids.push("377");'],
  ["if(!g||!x){ viejo=true; return; }", "if(!g||!x) return;"],
  ["&&!quitada(prev,o.id)) al377=true;", "&&!quitada(prev,o.id)) al377=al377;"],
  ["if(goalSyncSuyo(g,a)!==goalSyncSuyo(o,goalSyncAsentado(log,o.id))) viejo=true;", "viejo=viejo;"],
  ["h:goalFirmaHuella(data)},f.v?{v:f.v}:null", "h:goalFirmaHuella(data)},null"],
  ["f.ids.filter(id=>id!==yo).slice(-19).concat(yo)", "[yo]"],
  ["delete baseObj.metasFirma;", ""],
  // La sonda: no mirarla, no ponerla, ponerla siempre y dejar que llegue a las metas. Y olvidar al releer lo que ya se sabía.
  ["const cazada=!!escribio&&", "const cazada=false&&"],
  ["sonda=!goalFirmaAlDia(f)&&f.ids.indexOf(\"377\")<0;", "sonda=false;"],
  ["sonda=!goalFirmaAlDia(f)&&f.ids.indexOf(\"377\")<0;", "sonda=true;"],
  ["const sonda=data&&Array.isArray(data.metasQuitadas)&&", "const sonda=false&&"],
  ["const visto=[f.v,sabida&&sabida.v]", "const visto=[f.v]"],
  // Reservas nuevas en los dos lados, y la copia de lo repartido que se va en ese choque.
  ["(sube||c.tira)&&!c.otroNuevo", "sube&&!c.otroNuevo"],
  ["concat(goalSyncCopiaReservas(prev,merged,baseReserves,reserves).filter(x=>x.copia))", "concat(merged.conflicts.filter(x=>x.copia))"],
  ["&&String(x.id).indexOf(\"mensual|\")!==0&&!hay(x)", "&&!hay(x)"],
  ["||log.some(x=>x&&x.id===id&&x.goalId===c.goalId)", ""],
  ["(prev.goals||[]).concat(prev.metasQuitadas||[]).forEach(g=>{", "(prev.goals||[]).forEach(g=>{"],
  ["merged.goals.concat(merged.apartadas).find(x=>x.id===g.id); if(!queda)", "merged.goals.find(x=>x.id===g.id); if(!queda)"],
];
const nMut = (process.argv.find((a) => a.startsWith("--mutante=")) || "").slice(10);
let mutado = nMut === "";
const NUEVO = leeFuentes(process.env.AELY_FUENTES || undefined, (f, s) => {
  if (nMut === "" || !s.includes(MUT[+nMut][0])) return s;
  mutado = true; return s.replace(MUT[+nMut][0], () => MUT[+nMut][1]);
});
assert.ok(mutado, "el mutante no encuentra su línea");
const DE377 = leeFuentes("commit:a6e9222d1af11f9c18bba535aa32bd74631e618a");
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
   viejo se la devuelve; si el otro ya ha dejado su marca (la 377, que no firma la fila) es que está al día, y la meta se queda quitada como él pidió. */
for (const [que, quien, vuelve] of [["al día", ["N"], false], ["en la 377", ["A"], false], ["sin actualizar", ["V"], true], ["en la 377, y después escribe uno sin actualizar", ["A", "V"], true], ["en la 377 en otra meta, y después uno sin actualizar en esta", ["O", "V"], true]]) test("una reserva que llegó sin respuesta y la meta quitada después, con el otro " + que, async () => {
  const sv = nube(semilla(150, 600), []), B = await movil(sv, NUEVO), otros = [];
  for (const q of quien) { const m = await movil(sv, q === "V" ? VIEJOS[330] : q === "N" ? NUEVO : DE377); m.suma(q === "O" ? "o" : "v", 5); await asienta(sv, [m, B], 4); otros.push(m); }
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
  sinfijar: [12, 180, 627, 1144, 1317], dinero: [3087], nombre: [3305, 3358, 3491, 3503], borrar: [3612, 3690, 3718, 3780, 23724], todo: [5019, 5021, 5142, 5323, 5371], "sinfijar 352": [2053, 2087, 2140], "todo 352": [2520, 2605],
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

/* ENTRE DOS AL DÍA, NI UNA PEOR QUE ANTES. Lo de los móviles viejos se colaba también aquí: volvía una meta quitada o se quedaba un aporte y se
   iba otro mayor, a veces sin copia. Con la firma sale lo mismo que en la 377, avisos incluidos, y sus copias están todas: aquí puede haber
   además la de lo repartido que se fue en un choque de reservas, que la 377 no ofrecía. */
const resumen = (h) => ({ cifras: h.cifras, avisos: h.ms.map((m) => m.avisos) });
const copiado = (h) => h.ms.map((m) => m.copias("v").map((c) => [c.total, c.queda, (c.n || []).map((x) => x[1]), !!c.duda]));
for (const [que, ss] of Object.entries({ sinfijar: [300, 2020, 2067, 20213, 20324], todo: [2575, 5144, 5198, 5217, 25271, 35384], nombre: [3508, 3554], borrar: [3715, 3837] })) for (const s of ss) test("semilla " + s + " (" + que + ") con dos al día: igual que con dos en la 377", async () => {
  const g = guion(s, que), antes = await historia([DE377, DE377], g), r = await historia([NUEVO, NUEVO], g), f = r.sv.fila.data.metasFirma;
  assert.deepEqual(resumen(r), resumen(antes)); const mias = copiado(r);
  copiado(antes).forEach((l, i) => l.forEach(([total, queda, n, duda]) => assert.ok(mias[i].some((c) => c[0] === total && c[1] === queda && c[3] === duda && n.every((x) => c[2].includes(x))), "falta la copia de " + total + " €")));
  assert.equal(f.ids.length, 2, "constan los dos"); assert.equal(f.v, undefined, "y nadie los toma por viejos");
  assert.ok(!r.sv.fila.data.goals.concat(r.sv.fila.data.metasQuitadas || []).some((x) => x.apartado), "sin nada aparte");
});
/* Con uno sin actualizar en casa, que haya dos al día no quita que se le guarde lo suyo: su última escritura se recuerda treinta días. */
test("dos al día y uno sin actualizar que escribió: se le guarda lo suyo, y al mes se olvida", async () => {
  const sv = nube(semilla(150, 600), []), A = await movil(sv, VIEJOS[330]), B = await movil(sv, NUEVO), C = await movil(sv, NUEVO), f = () => sv.fila.data.metasFirma;
  await asienta(sv, [A, B, C], 8); assert.equal(f().ids.length, 2); assert.equal(f().v, undefined, "callado no se sabe que está");
  A.suma("v", 5); await A.sube(); await asienta(sv, [B, C, A], 8); C.suma("v", 0.5); await asienta(sv, [C, B, A], 8); assert.ok(f().v, "ha escrito");
  B.red.corta = true; B.edita("v", { target: "900" }); A.suma("v", 5); await A.sube(); B.red.corta = false; await B.lee(); await B.sube(); A.suma("v", 20); await A.sube();
  await asienta(sv, [B, C, A], 8); assert.equal(ensena(B).target, 900); assert.equal(ensena(B).saved, 180.5); assert.equal(ensena(C).saved, 180.5);
  C.suma("v", 1); await asienta(sv, [C, B], 8); sv.pasa(29 * 864e5); C.suma("v", 1); await asienta(sv, [C, B], 8); assert.ok(f().v, "a los 29 días aún cuenta");
  sv.pasa(2 * 864e5); for (const m of [C, B]) { m.suma("v", 1); await asienta(sv, [C, B], 8); } assert.equal(f().v, undefined); assert.equal(ensena(B).saved, 184.5);
});
/* Quién ha escrito sin firmar. La 377 conserva la firma sin entenderla, y tomarla por vieja le escondía dinero en `apartado`; tomar por la 377
   a uno viejo se lo quita. Quitar y cambiar el objetivo, con cada uno enfrente. */
for (const [que, acto, ids, v] of [
  ["la 377 aporta", (m) => m.suma("v", 5), 2, false], ["la 377 quita la meta", (m) => m.borraEnPlan("v"), 2, false], ["la 377 cambia el objetivo", (m) => m.edita("v", { target: "900" }), 2, false],
  ["uno viejo aporta", (m) => m.suma("v", 5), 1, true], ["uno viejo quita la meta", (m) => m.borraEnPlan("v"), 1, true], ["uno viejo cambia el objetivo", (m) => m.edita("v", { target: "900" }), 1, false],
]) test("quién escribe: " + que, async () => {
  const sv = nube(semilla(150, 600), []), B = await movil(sv, NUEVO), A = await movil(sv, que.startsWith("la 377") ? DE377 : VIEJOS[330]); await asienta(sv, [B, A], 8);
  acto(A); await A.sube(); await B.lee(); B.edita("o", { name: "Otra" }); await B.sube();
  const f = sv.fila.data.metasFirma; assert.equal(f.ids.length, ids); assert.equal(f.ids.includes("377"), ids === 2); assert.equal(!!f.v, v);
});
test("dos al día y uno sin actualizar que solo cambia el objetivo: no se sabe quién es, y se le toma por viejo", async () => {
  const sv = nube(semilla(150, 600), []), B = await movil(sv, NUEVO), C = await movil(sv, NUEVO), A = await movil(sv, VIEJOS[330]); await asienta(sv, [B, C, A], 8);
  A.edita("v", { target: "900" }); await A.sube(); await B.lee(); B.suma("v", 1); await B.sube(); assert.ok(sv.fila.data.metasFirma.v);
});
/* Con la 377 enfrente y ya conocida, lo mismo que entre dos en la 377. Las que siguen saliendo distintas son las de antes de que escriba. */
for (const [que, par, ss] of [["sinfijar", ["A", "N"], [172]], ["sinfijar", ["N", "A"], [21293, 31202]], ["todo", ["A", "N"], [25101, 5142]]]) for (const s of ss) test("semilla " + s + " (" + que + ") mezclada con la 377: igual que con dos en la 377", async () => {
  const g = guion(s, que), antes = await historia([DE377, DE377], g), r = await historia(par.map((x) => x === "N" ? NUEVO : DE377), g); assert.deepEqual(r.cifras, antes.cifras);
});
test("presentarse es una subida, una sola vez, y la firma no se queda en el estado", async () => {
  const sv = nube(semilla(150, 600), []), B = await movil(sv, NUEVO), C = await movil(sv, NUEVO); assert.equal(sv.subidas, 2);
  for (const m of [B, C, B, C]) { await m.lee(); m.subir = true; await m.sube(); } assert.equal(sv.subidas, 2, "leer no hace subir otra vez");
  const D = await C.reinicia(NUEVO); await D.lee(); await D.sube(); assert.equal(sv.subidas, 2, "ni volver a abrir");
  assert.equal(B.estado().metasFirma, undefined); assert.equal(C.estado().metasFirma, undefined);
});
/* LA SONDA: a la 377 se la conoce por abrir, sin que toque nada, y a uno de antes no se le toma por ella. */
const SONDA = (sv) => (sv.fila.data.metasQuitadas || []).filter((g) => g.sonda).length;
for (const [que, otro, trasAbrir, dice] of [["la 377", DE377, 0, true], ["la 330", VIEJOS[330], 1, false], ["la 352", VIEJOS[352], 1, false]]) test("la sonda con " + que + " enfrente", async () => {
  const sv = nube(semilla(150, 600), []), B = await movil(sv, NUEVO); assert.equal(SONDA(sv), 1, "sin saber quién hay, va");
  const A = await movil(sv, otro); await asienta(sv, [B, A], 8); assert.equal(SONDA(sv), trasAbrir, "sin tocar nada"); A.edita("o", { name: "Otra" }); await A.sube(); assert.equal(SONDA(sv), trasAbrir);
  await B.lee(); for (const m of [A, B]) assert.ok(!(m.estado().goals || []).some((g) => g.sonda)); assert.ok(!(B.estado().metasQuitadas || []).some((g) => g.sonda), "aquí no se guarda");
  B.edita("o", { name: "Una más" }); await B.sube(); assert.equal(sv.fila.data.metasFirma.ids.includes("377"), dice); assert.equal(SONDA(sv), dice ? 0 : 1); assert.equal(!!sv.fila.data.metasFirma.v, false);
  await asienta(sv, [A, B], 8); for (const m of [A, B]) assert.equal(m.estado().goals.map((g) => g.id + g.name + g.saved).join(), "vMeta v150,oUna más120");
});
test("la sonda se va en cuanto hay dos al día, y no vuelve", async () => {
  const sv = nube(semilla(150, 600), []), B = await movil(sv, NUEVO), C = await movil(sv, NUEVO); await asienta(sv, [B, C], 8); assert.equal(SONDA(sv), 0);
  for (const m of [B, C]) { m.suma("v", 1); await asienta(sv, [B, C], 8); assert.equal(SONDA(sv), 0); } assert.equal(ensena(B).saved, 152);
});
/* Lo repartido a mano que se va entero cuando los dos han tocado las reservas: la cifra baja, así que tiene que haber copia con todo. */
test("reparto que se pierde en un choque de reservas: queda copia con cada uno, y lo del mes no se ofrece", async () => {
  const sv = nube(semilla(150, 600), []), A = await movil(sv, NUEVO), B = await movil(sv, NUEVO); await asienta(sv, [A, B], 8);
  B.red.corta = true; B.reparte("v", 20, "k1"); B.reparte("v", 30, "k2"); 
  B.set((x) => Object.assign({}, x, { goals: x.goals.map((g) => g.id === "v" ? Object.assign({}, g, { saved: g.saved + 7 }) : g), reservaLog: x.reservaLog.concat({ id: "mensual|r-x|2026-11", ruleId: "r-x", goalId: "v", name: "Reserva", amount: 7, aportado: 7, date: "2026-11-02T10:00:00.000Z", incomeKey: "m" }) }));
  A.reparte("v", 50, "k3"); await A.sube(); B.red.corta = false;
  await asienta(sv, [B, A], 8); assert.equal(ensena(B).saved, 200); assert.equal(ensena(A).saved, 200); assert.ok(B.avisos.length, "se avisa");
  assert.equal(B.copias("v").flatMap((c) => (c.n || []).map((x) => x[1])).sort().join(), "20,30");
});
for (const [s, que, par] of [[21074, "sinfijar", "NN"], [35332, "todo", "NN"], [21074, "sinfijar", "AN"], [35332, "todo", "AN"], [35332, "todo", "NA"]]) test("semilla " + s + " (" + que + ") " + par + ": lo que falta en la cifra está en alguna copia", async () => {
  const g = guion(s, que), antes = await historia([DE377, DE377], g), r = await historia([...par].map((x) => x === "N" ? NUEVO : DE377), g), hay = new Set(r.ms.flatMap((m) => m.copias("v").flatMap((c) => (c.n || []).map((x) => x[1]))));
  cuenta(antes.cifras[0]).forEach((n, k) => r.cifras.forEach((c) => assert.ok(!n || cuenta(c)[k] || hay.has(vale(k)), "falta " + vale(k) + " €")));
});
/* Lo que se guarda aparte, regla a regla: cada una de estas se podía quitar sin que ninguna historia de las de arriba lo notara. */
const cruda = (sv) => deV(sv.fila.data);
test("lo que quedó aparte vuelve a los campos de siempre en cuanto se sabe que enfrente está la 377, que no lo entiende", async () => {
  const sv = nube(semilla(150, 600), []), V = await movil(sv, VIEJOS[330]), B = await movil(sv, NUEVO);
  B.red.corta = true; B.suma("v", 7); V.edita("v", { target: "700" }); await V.sube(); B.red.corta = false; await asienta(sv, [B], 4); assert.equal(cruda(sv).apartado.saved, 157);
  sv.pasa(31 * 864e5); const A = await movil(sv, DE377); A.edita("o", { name: "Otra" }); await A.sube(); await B.lee(); B.edita("o", { name: "Una más" }); await asienta(sv, [B, A], 8);
  assert.deepEqual([cruda(sv).saved, cruda(sv).apartado, ensena(A).saved, ensena(B).saved], [157, undefined, 157, 157]);
});
test("leer lo que un móvil viejo sumó sobre lo apartado no hace subir otra vez", async () => {
  const sv = nube(semilla(150, 600), []), A = await movil(sv, VIEJOS[330]), B = await movil(sv, NUEVO);
  B.red.corta = true; B.suma("v", 7); A.edita("v", { target: "700" }); await A.sube(); B.red.corta = false; await asienta(sv, [B, A], 8);
  A.suma("v", 20); await A.sube(); const antes = sv.subidas; await B.lee(); B.subir = true; await B.sube(); assert.equal(ensena(B).saved, 177); assert.equal(sv.subidas, antes);
});
test("si un móvil viejo cambió después la regla que iba aparte, manda la suya", async () => {
  const B = await movil(nube(semilla(150, 600), []), NUEVO), regla = (value) => ({ id: "r-x", goalId: "v", kind: "fixed", value, name: "Reserva" });
  const lee = (value) => { const d = semilla(150, 600); d.settings.reservaRules = [regla(value)]; const g = d.goals[0]; g.apartado = { saved: 150, target: 600, done: false, doneAt: null, de: { saved: 150, target: 600, done: false, doneAt: null }, res: [{ k: "rules", id: "r-x", v: regla(80), de: regla(50) }] }; return B.c.goalNubeLee(d).data.settings.reservaRules[0].value; };
  assert.equal(lee(50), 80); assert.equal(lee(60), 60);
});
test("un móvil viejo quita la meta que llevaba una reserva aparte: vuelve entera, y lo que se suma en otra no se pierde", async () => {
  const sv = nube(semilla(150, 600), []), A = await movil(sv, VIEJOS[330]), B = await movil(sv, NUEVO); await asienta(sv, [B, A], 8);
  B.red.corta = true; B.reparte("v", 4, "k1"); A.edita("v", { target: "700" }); await A.sube(); B.red.corta = false; await asienta(sv, [B, A], 8); assert.equal(cruda(sv).apartado.res.length, 1);
  A.borraEnPlan("v"); await A.sube(); await B.lee(); assert.equal(B.estado().reservaLog.length, 1, "su asiento sigue"); B.red.corta = true; B.suma("o", 3); A.reparte("o", 5, "k3"); await A.sube(); B.red.corta = false;
  await asienta(sv, [B, A], 8); assert.deepEqual([ensena(B).saved, B.estado().goals.find((g) => g.id === "o").saved], [154, 128]);
});
/* Quién se da por conocido, sin la sonda de por medio. */
test("con un móvil al día y la 377 ya conocidos, uno al día que llega se presenta sin que nadie escriba", async () => {
  const sv = nube(semilla(150, 600), []), B = await movil(sv, NUEVO), A = await movil(sv, DE377); await asienta(sv, [A, B], 8); B.suma("v", 1); await asienta(sv, [B, A], 8); assert.equal(sv.fila.data.metasFirma.ids.length, 2);
  await movil(sv, NUEVO); assert.equal(sv.fila.data.metasFirma.ids.length, 3);
});
for (const [que, acto] of [["aporta", (m) => m.suma("v", 5)], ["quita la meta", (m) => m.borraEnPlan("v")]]) test("con dos al día, la 377 " + que + " y consta", async () => {
  const sv = nube(semilla(150, 600), []), B = await movil(sv, NUEVO), C = await movil(sv, NUEVO); await asienta(sv, [B, C], 8); assert.equal(SONDA(sv), 0);
  const A = await movil(sv, DE377); acto(A); await A.sube(); await B.lee(); B.edita("o", { name: "Otra" }); await B.sube(); assert.ok(sv.fila.data.metasFirma.ids.includes("377")); assert.equal(sv.fila.data.metasFirma.v, undefined);
});
test("un viejo escribió hace unos días, pero lo último es de uno al día: la meta que se quita aquí se queda quitada", async () => {
  const sv = nube(semilla(150, 600), []), V = await movil(sv, VIEJOS[330]), B = await movil(sv, NUEVO), C = await movil(sv, NUEVO); await asienta(sv, [B, C], 8);
  V.suma("v", 5); await V.sube(); await asienta(sv, [B, C], 8); C.suma("v", 1); await asienta(sv, [C, B], 8); assert.ok(sv.fila.data.metasFirma.v);
  B.reparte("v", 20, "k"); B.red.pierde = true; await B.sube(); B.red.pierde = false; B.borraEnPlan("v"); await asienta(sv, [B, C], 8); assert.equal(ensena(B), undefined); assert.equal(ensena(C), undefined);
});
test("si lo repartido que se perdió vuelve a estar en el registro, la copia deja de ofrecerlo: recuperarlo lo sumaría dos veces", async () => {
  const sv = nube(semilla(150, 600), []), A = await movil(sv, NUEVO), B = await movil(sv, NUEVO); await asienta(sv, [A, B], 8);
  B.red.corta = true; B.reparte("v", 20, "k1"); const suyo = B.estado().reservaLog[0]; B.reparte("v", 30, "k2"); A.reparte("v", 50, "k3"); await A.sube(); B.red.corta = false; await asienta(sv, [B, A], 8);
  const n = () => B.copias("v").flatMap((c) => (c.n || []).map((x) => x[1])).sort().join(); assert.equal(n(), "20,30"); B.set((x) => Object.assign({}, x, { reservaLog: x.reservaLog.concat(suyo) })); assert.equal(n(), "30");
});
for (const [quien, cifra, queda] of [["quien reparte sube después: sigue quitada", undefined, [1]], ["quien reparte sube antes: vuelve", 151, [4]]]) test("A reparte 1 y B reparte 4 y quita la meta, sin verse; " + quien + ", y lo que falta está en una copia", async () => {
  const sv = nube(semilla(150, 600), []), A = await movil(sv, NUEVO), B = await movil(sv, NUEVO), orden = cifra ? [A, B] : [B, A]; await asienta(sv, [A, B], 8);
  A.red.corta = B.red.corta = true; A.reparte("v", 1, "k1"); B.reparte("v", 4, "k2"); B.borraEnPlan("v"); A.red.corta = B.red.corta = false; await orden[0].sube(); await asienta(sv, [orden[1], orden[0]], 8);
  for (const m of [A, B]) assert.equal((ensena(m) || {}).saved, cifra); assert.ok(orden[1].avisos.length, "se avisa");
  assert.deepEqual(orden[1].copias("v").flatMap((c) => (c.n || []).map((x) => x[1])), queda);
});

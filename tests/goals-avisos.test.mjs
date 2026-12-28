/* QUÉ SE LE DICE A QUIEN PUSO UN TOTAL O UN APORTE EN UNA META y qué copia le queda (24/12/2026): avisos 70, 73 y 74, la copia del aporte
   perdido, el saldo por debajo de 0 y la hora de cada móvil. Aquí corre la app real: varios móviles contra una nube inventada.
   `node tests/goals-avisos.test.mjs --mutante=<n>` rompe una regla a propósito y tiene que ponerse rojo. */
import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { DUENO, asienta, copia, leeFuentes, leida, movil, nube, uuid } from "./helpers/metas-moviles-fixture.mjs";

const MUT = [
  // El 73: quien ya había leído el total no cuenta, y cada asiento se dice una vez.
  ["if(x&&x.vio&&(x.vio===ap.id||(ap.suyas||[]).indexOf(x.vio)>=0)) suyos[x.id]=true;", ""],
  // Aportar encima del total no cierra su apunte, y quien había leído el total de antes sigue sin contar.
  ["nueva?m.m===\"+\"&&[ap.id,ap.de]", "nueva?false&&[ap.id,ap.de]"],
  ["||(ap.suyas||[]).indexOf(x.vio)>=0", ""],
  [":(ap.suyas||[]).indexOf(id)>=0)){", ":false)){"],
  ["desde=goalSyncNum(x.desde+mueve)", "desde=x.desde"],
  ["Object.assign({},ap,{sabe:hay,dicho:queda}", "Object.assign({},ap,{dicho:queda}"],
  // El mismo asiento con otra cifra.
  ["out[x.id]=[x.amount,typeof x.aportado===\"number\"?x.aportado:x.amount]", "out[x.id]=[0,0]"],
  // 70 y 74: sin poder demostrarlo no se dice que hubo choque.
  ["tipo:vino===\"no\"?\"70\":\"74\"", "tipo:\"70\""],
  // Quitada aquí y aún quitada, nada (fila 72).
  ["if((meta.mias||[]).indexOf(g.id)<0||(s.goals||[]).indexOf(g)>=0) encola(", "encola("],
  // La copia no se ofrece si el aporte ya está, y sumarla dos veces es sumarla una.
  ["!esta(x[0])&&!esta(\"r\"+x[0])", "true"],
  ["goalSyncLleva(x,\"r\"+y[0])||goalSyncLleva(x,y[0])?x:", ""],
  // Con duda, la copia lo dice y lleva el aporte; lo que la nube ya trae dentro no es una pérdida.
  ["if(vino===\"?\") choca.duda=true;", ""],
  ["vino!==\"si\"?(lm.n||[])", "vino===\"no\"?(lm.n||[])"],
  ["||(r&&r.n||[]).some(y=>y[0]===idL)", ""],
  ["&&x[0]!==(g.marca||{}).de", ""],
  // El choque y la vuelta van por la cola: uno por choque sin ver, y ninguno de una meta que ya no está.
  ["encola({tipo:\"70\",goalId:c.goalId||\"\",id:k});", ""],
  ["(a.tipo===\"70\"||x.goalId===a.goalId&&x.id===a.id)", "x.goalId===a.goalId&&x.id===a.id"],
  ["if(prev) goalSyncVueltas(prev,s)", "if(false) goalSyncVueltas(prev,s)"],
  ["&&(a.tipo!==\"71\"||(s.goals||[]).some(g=>g.id===a.goalId))", ""],
  ["cola.find(a=>a.tipo===\"70\"||a.tipo===\"71\")||", ""],
  // De los choques pasados no se olvida ninguno que siga guardado.
  ["i>=l.length-60||vivos[k]", "i>=l.length-60"],
  // El aviso se guarda antes de enseñarlo.
  ["guarda(); goalAvisosGuarda(owner,w); return true;", "return true;"],
  // El total puesto a mano debajo de unos aportes lleva su copia, menos si llegó o es el que queda, y no avisa por segunda vez.
  ["if(f) m.f=f;", ""],
  ["idB].some(x=>tras.includes(x))", "idB].some(x=>false)"],
  ["f&&f[1]!==queda&&", "f&&"],
  ["(viva.f||viva.m===", "(viva.m==="],
  ["&&puso!==c.copia.queda", "&&false"],
  ["&&puso!==c.copia.queda", ""],
  ["suyo?{total:puso}", "suyo?{}"],
  ["goalSyncPuso(s,g,viva.id,g.saved)", "goalSyncNum(g.saved)"],
  // La subida propia que llegó sin respuesta: no verla nunca, y tomar por ella lo que pudo poner o cambiar otro.
  ["(c.alDia?eco:a.includes(idR))", "(c.alDia?false:a.includes(idR))"],
  ["(c.alDia?eco:a.includes(idR))", "a.includes(idR)"],
  ["const eco=lw&&", "const eco="],
  ["a.indexOf(idR)>a.indexOf(idB)", "a.includes(idR)"],
  ["&&right.g.marca.m!==\"?\"&&!right.g.marca.por", "&&!right.g.marca.por"],
  ["&&!right.g.marca.por", ""],
  ["&&!(c.crudas||{})[id];", ";"],
  ["alDia:alDia,crudas:leida.crudas,", "alDia:alDia,"],
  // Las dos escrituras que salen de la misma cifra valen las dos: no juntarlas, contar dos veces lo que ya va dentro, y sumar dos totales.
  ["if(c.alDia&&lw&&rw&&idB&&aR.includes(idB)", "if(false&&aR.includes(idB)"],
  ["&&idB&&aR.includes(idB)&&", "&&idB&&"],
  ["&&!lleva&&", "&&"],
  ["&&!(fija(lm)&&fija(rm))", ""],
  ["return m.m===\"=\"||!!m.f&&(i<0||i>l.indexOf(idB));", "return m.m===\"=\";"],
  ["{s:suyo,de:idR}); delete g.marca.a;", "{s:suyo}); delete g.marca.a;"],
  ["{s:suyo,de:idR}); delete g.marca.a;", "{s:suyo,de:idR});"],
  ["ru=(eco?", "ru=(false?"],
  // Lo de dos móviles se dice al juntarlo, con su texto, una vez por meta y sin perder ninguna.
  ["conflicts.push({code:\"goals_junta\",goalId:id,local:goalSyncCopy(left.g),notified:true});", ""],
  ["tf(\"gl_junta\",", "tf(\"gl_hay\","],
  ["r.code===\"goals_junta\"", "false"],
  ["if(m.m===\"=\"&&!m.por) w.cola=w.cola.filter(x=>x.tipo!==\"junta\"||x.goalId!==g.id||x.id===id);", ""],
  ["a.tipo!==\"73\"&&a.tipo!==\"junta\"||", "a.tipo!==\"73\"||"],
  ["w.cola=w.cola.filter(x=>x.tipo!==\"junta\"||x.goalId!==c.goalId);", ""],
  // Sin sesión se escribe sobre lo confirmado al salir.
  ["fuera=s&&!s._goalSync&&s._baseSalida", "fuera=null"],
];
const nMut = (process.argv.find((a) => a.startsWith("--mutante=")) || "").slice(10);
let mutado = nMut === "";
const F = leeFuentes(process.env.AELY_FUENTES || undefined, (f, s) => {
  if (nMut === "" || !s.includes(MUT[+nMut][0])) return s;
  mutado = true; return s.replace(MUT[+nMut][0], () => MUT[+nMut][1]);
});
assert.ok(mutado, "el mutante no encuentra su línea");

const DIA = 864e5, meta = (id, saved, mas) => Object.assign({ id, name: "Meta " + id, emoji: "🎯", target: 600, saved, deadline: null, monthly: null, color: "#5FD08A", createdAt: "2026-10-01T10:00:00.000Z", done: false, doneAt: null }, mas);
const GASTOS = [{ id: uuid(1), user_id: DUENO, fecha: "2026-10-20T10:00:00.000Z", importe: 40, comercio: "Comercio inventado", cat: "otros", source: "ob:sabadell#refref-1", no_card: false, nota: null, nota_edit: false }];
const E0 = { id: "e0", ruleId: "r-x", goalId: "v", name: "Reserva", amount: 50, aportado: 50, date: "2026-11-01T10:00:00.000Z", incomeKey: "e0" };
// Los asientos de una regla que ya no existe se liberan solos: aquí la regla existe.
const RX = { id: "r-x", goalId: "v", kind: "fixed", value: 50, name: "Reserva" };
// De los 150 de «v», 100 son suyos y 50 de un asiento.
const semilla = (mas) => Object.assign({ _historyOwner: DUENO, _savedAt: 1000, accounts: [], debts: [], investments: [], fixed: [], assets: [], oneoffs: [], flows: [], budget: 1000, goals: [meta("v", 150), meta("o", 120)], settings: { reservaRules: [copia(RX)] }, reservaLog: [E0], deleted: [], deletedAt: {} }, mas);
const REGLA = { id: "r-0", goalId: "v", kind: "fixed", value: 50, mensual: true, name: "Mensual" };
const varios = async (sv, desfases = [0, 0, 0]) => { const l = []; for (const d of desfases) l.push(await movil(sv, F, new Map(), d)); return l; };
const pon = (m, n) => m.edita("v", { saved: String(n) });
let serie = 0; const reserva = (m, n = 50, id = "v") => m.reparte(id, n, ++serie);
const v = (sv) => leida(sv).goals.find((g) => g.id === "v");
const asientos = (sv) => leida(sv).reservaLog.filter((x) => x.goalId === "v" && x.amount > 0).reduce((n, x) => n + (x.aportado ?? x.amount), 0);
const nubeDe = (sv) => { const g = v(sv); return g ? g.saved + "/" + asientos(sv) : "no"; };
async function va(m) { await m.lee(); await m.subeMarcas(); await m.sube(); }
// Nadie sube, nadie cambia y nadie vuelve a decir nada.
async function quieto(sv, ms) {
  await asienta(sv, ms); const foto = JSON.stringify([sv.fila, sv.gastos]), subidas = sv.subidas;
  for (const m of ms) { m.mira(); const n = m.avisos.length; await va(m); assert.deepEqual(m.mira(), []); assert.equal(m.avisos.length, n); }
  assert.equal(JSON.stringify([sv.fila, sv.gastos]), foto); assert.equal(sv.subidas, subidas);
}
const HAY_250 = "Pusiste 200 € y entraron 50 € de reservas: hay 250 €";
const CHOQUE = (m) => m.texto("gl_choque"), OTRO = (m) => m.texto("gl_otro_total");
const de = (m) => m.avisos.filter((x) => x === CHOQUE(m)).length;

test("73: un asiento que no conocía, dicho una vez, y luego otro de 25 tras reiniciar", async () => {
  for (const antes of [true, false]) {
    const sv = nube(semilla(), GASTOS); let [A, B] = await varios(sv, [0, 0]);
    pon(B, 200); reserva(A); if (antes) { await va(A); await va(B); } else { await va(B); await va(A); await va(B); }
    await asienta(sv, [A, B]); assert.equal(nubeDe(sv), "250/100");
    assert.deepEqual(A.mira(), [], "quien puso el asiento no puso ningún total"); assert.deepEqual(B.mira(), [HAY_250]);
    B = await B.reinicia(); await va(B); assert.deepEqual(B.mira(), []);
    reserva(A, 25); await asienta(sv, [A, B]); assert.equal(nubeDe(sv), "275/125");
    // Quien lo creó ya había leído los 200: ese asiento no sorprende a nadie.
    assert.deepEqual(B.mira(), []); await quieto(sv, [A, B]);
  }
});
test("73: dos seguidos de quien no había leído el total, sin ver el primero y viéndolo", async () => {
  for (const mira of [true, false]) {
    const sv = nube(semilla(), GASTOS); let [A, B, C] = await varios(sv);
    pon(B, 200); reserva(A); await A.sube(); await C.lee(); reserva(C, 25); await B.lee();
    if (mira) assert.deepEqual(B.mira(), [HAY_250]);
    B = await B.reinicia(); await C.sube(); await va(B); assert.equal(nubeDe(sv), "275/125");
    assert.deepEqual(B.mira(), [mira ? "Entraron 25 € más de reservas: hay 275 €" : "Pusiste 200 € y entraron 75 € de reservas: hay 275 €"]);
    await quieto(sv, [A, B, C]);
  }
});
test("73: con uno de quien sí lo había leído por medio, las cifras siguen cuadrando", async () => {
  const sv = nube(semilla(), GASTOS), [A, B, C] = await varios(sv);
  pon(B, 200); reserva(C, 25); await C.sube(); await va(B); await va(A); reserva(A); await va(A); await va(B); assert.equal(nubeDe(sv), "275/125");
  assert.deepEqual(B.mira(), [B.c.goalAvisoTexto({ tipo: "73", goalId: "v", solo: true }, B.estado()).replace(/\u00a0/g, " ")]);
  await quieto(sv, [A, B, C]);
});
test("73: el mismo asiento de 50 a 75 no es otro asiento; repetido igual, nada; dos de 50 son dos", async () => {
  const sv = nube(semilla(), GASTOS), [A, B] = await varios(sv, [0, 0]); pon(B, 200); await va(B); await va(A);
  // Lo que haría la nube al recuperar un registro con otra cifra.
  const cambia = (n) => { sv.pasa(); const d = copia(sv.fila.data); d.reservaLog = d.reservaLog.map((x) => x.id === "e0" ? Object.assign({}, x, { amount: n, aportado: n }) : x); const g = d.goals.find((x) => x.id === "v"); g.saved = g.marca.s + n; d._savedAt = sv.ahora; sv.fila = Object.assign({}, sv.fila, { data: d, updated_at: new Date(sv.ahora).toISOString() }); };
  cambia(75); await va(B); assert.equal(nubeDe(sv), "225/75"); const dicho = B.mira(); assert.equal(dicho.length, 1); assert.match(dicho[0], /225 €/); assert.doesNotMatch(dicho[0], /200|25 €? ?más/, "no dice que haya entrado otro");
  cambia(75); await va(B); assert.deepEqual(B.mira(), []);
  const sw = nube(semilla(), GASTOS), [D, E, G] = await varios(sw); pon(E, 200); reserva(D); await D.sube(); await G.lee(); reserva(G); await G.sube(); await va(E);
  assert.equal(nubeDe(sw), "300/150"); assert.deepEqual(E.mira(), ["Pusiste 200 € y entraron 100 € de reservas: hay 300 €"]);
});
test("73: si la app se cae entre guardarlo y verlo, vuelve a salir; visto, no", async () => {
  const sv = nube(semilla(), GASTOS); let [A, B] = await varios(sv, [0, 0]); pon(B, 200); reserva(A); await va(A); await va(B);
  assert.deepEqual(B.mira(true), [HAY_250]);
  // Muere sin cerrar bien: el siguiente arranque solo tiene lo que ya estaba en el disco.
  B = await movil(sv, F, B.disco); assert.equal(B.estado().goals.find((g) => g.id === "v").saved, 250, "el estado se guardó antes que el aviso");
  assert.deepEqual(B.mira(), [HAY_250]); B = await movil(sv, F, B.disco); await va(B); assert.deepEqual(B.mira(), []);
});
test("73: dos totales seguidos con la respuesta perdida: cuenta desde el último", async () => {
  const sv = nube(semilla(), GASTOS); let [A, B] = await varios(sv, [0, 0]);
  pon(B, 180); B.red.pierde = true; await B.sube(); pon(B, 200); reserva(A); B = await B.reinicia(); await va(A); await asienta(sv, [A, B]);
  // Un envío sin respuesta y otro cambio del mismo campo antes de leer: vale lo de la nube, y se dice (R5d).
  const s = v(sv).saved; if (s === 250) assert.deepEqual(B.mira(), [HAY_250]); else { assert.equal(s, 230); assert.equal(de(B), 1); assert.equal(B.copias("v")[0].total, 200); }
  await quieto(sv, [A, B]);
});
const MAS_50 = "Entraron 50 € más de reservas: hay 260 €";
test("73: fijar 200 y aportar 10 antes de leer: se dice una vez y las cifras cuadran, también tras reiniciar", async () => {
  for (const reinicia of [false, true]) for (const primero of ["A", "B"]) for (const sube of [false, true]) {
    const sv = nube(semilla(), GASTOS); let [A, B] = await varios(sv, [0, 0]);
    pon(A, 200); if (sube) await A.sube(); reserva(B); A.suma("v", 10); if (reinicia) A = await A.reinicia();
    if (primero === "A") { await va(A); await va(B); } else { await va(B); await va(A); }
    await asienta(sv, [A, B]); assert.equal(nubeDe(sv), "260/100"); assert.deepEqual(A.mira(true), [MAS_50]); A = await A.reinicia(); await va(A); assert.deepEqual(A.mira(), [MAS_50]);
    A = await A.reinicia(); await va(A); assert.deepEqual(A.mira(), [], "visto, no se repite"); assert.deepEqual(A.copias("v"), []); assert.equal(de(A), 0); await quieto(sv, [A, B]);
  }
});
test("73: aportar con el aviso aún sin ver no lo borra, y sale con la cifra de ahora", async () => {
  for (const otro of [false, true]) {
    const sv = nube(semilla(), GASTOS), [A, B] = await varios(sv, [0, 0]); pon(A, 200); reserva(B); await va(B); await va(A); assert.deepEqual(A.mira(true), [HAY_250]);
    A.suma("v", 10); assert.deepEqual(A.mira(true), [MAS_50]);
    // Fijar otro total sí lo cierra: se ha puesto viendo la cifra de ahora.
    if (otro) pon(A, 400);
    assert.deepEqual(A.mira(), otro ? [] : [MAS_50]); await asienta(sv, [A, B]); assert.equal(nubeDe(sv), otro ? "400/100" : "260/100"); await quieto(sv, [A, B]);
  }
});
test("73: el asiento de quien ya había leído el total no se cuenta como nuevo por aportar después", async () => {
  const sv = nube(semilla(), GASTOS), [A, B] = await varios(sv, [0, 0]); pon(A, 200); await va(A); await va(B); reserva(B); A.suma("v", 10); await va(B); await asienta(sv, [A, B]);
  assert.equal(nubeDe(sv), "260/100"); assert.deepEqual(A.mira(), []); await quieto(sv, [A, B]);
});
test("73: el total llegó sin respuesta y el aporte de después va encima: están los dos, sin choque, y las reservas se cuentan una vez", async () => {
  const sv = nube(semilla(), GASTOS); let [A, B] = await varios(sv, [0, 0]); pon(A, 200); A.red.pierde = true; await A.sube(); A.suma("v", 10); A = await A.reinicia();
  reserva(B); await asienta(sv, [B, A]); assert.equal(nubeDe(sv), "260/100"); assert.equal(de(A), 0); assert.deepEqual(A.copias("v"), []); assert.deepEqual(A.mira(), ["Entraron 50 € más de reservas: hay 260 €"]); await quieto(sv, [A, B]);
});
test("73: apartada espera a que vuelva; otro titular ni lo ve ni lo borra", async () => {
  const sv = nube(semilla(), GASTOS), [A, B, C] = await varios(sv);
  pon(B, 200); await va(B); reserva(A); A.borraEnPlan("v"); await va(C); C.borraEnPlan("v"); await va(C); await va(A);
  assert.equal(nubeDe(sv), "no"); await va(B); assert.deepEqual(B.mira(), []); assert.ok(B.c.goalAvisosLee(DUENO).apuntes.v, "el apunte sigue");
  // Un aporte hecho antes de saber que se había quitado: la devuelve.
  B.set((s) => Object.assign({}, s, { expenses: s.expenses.map((e) => e.id === uuid(1) ? Object.assign({}, e, { goalId: "v", metaPend: true }) : e) }));
  await asienta(sv, [B, A, C]); assert.ok(v(sv)); assert.deepEqual(B.mira(true), [HAY_250]);
  assert.deepEqual(copia(B.c.goalAvisosLee("otra-persona").cola), []); B.c.goalAvisosVisto("otra-persona", B.c.goalAvisosSiguiente(B.estado()));
  assert.deepEqual(B.mira(), [HAY_250], "al volver a entrar sigue pendiente"); await quieto(sv, [A, B, C]);
});

test("70 y 74: la cadena x, y, z frente a dos a la vez: solo se dice lo que se puede demostrar", async () => {
  for (const reinicia of [false, true]) {
    // Cadena: B leyó los 200 antes de poner 220. A lo sabe si ve `y`; si solo ve `z`, no puede saberlo.
    let sv = nube(semilla(), GASTOS), [A, B, C] = await varios(sv); pon(A, 200); await va(A); await va(B); pon(B, 220); await va(B);
    if (reinicia) A = await A.reinicia();
    await va(A); assert.deepEqual(A.mira(), [], "quien lo cambió venía de los 200"); assert.deepEqual(A.copias("v"), []);
    sv = nube(semilla(), GASTOS); [A, B, C] = await varios(sv); pon(A, 200); await va(A); await va(B); pon(B, 220); await va(B); await va(C); pon(C, 240); await va(C);
    if (reinicia) A = await A.reinicia();
    await va(A); assert.deepEqual(A.mira(), [OTRO(A)]); assert.equal(de(A), 0);
    let k = A.copias("v"); assert.equal(k.length, 1); assert.equal(k[0].total, 200); assert.equal(k[0].n, undefined, "no se ofrece sumarla"); assert.equal(v(sv).saved, 240); await quieto(sv, [A, B, C]);
    // A la vez: A pone 200 sin haber leído los 220 de B, que ya están en la nube.
    sv = nube(semilla(), GASTOS); [A, B, C] = await varios(sv); pon(A, 200); pon(B, 220); await va(B);
    if (reinicia) A = await A.reinicia();
    await va(A); assert.equal(de(A), 1); assert.deepEqual(A.mira(), [], "el choque ya se ha dicho: no se dice otra vez de otra manera"); assert.equal(A.copias("v")[0].total, 200); assert.equal(v(sv).saved, 220); await quieto(sv, [A, B, C]);
    // Y luego un tercero pone 240 sobre lo de B, con el de A aún sin subir: A solo ve los 240.
    sv = nube(semilla(), GASTOS); [A, B, C] = await varios(sv); pon(A, 200); pon(B, 220); await va(B); await va(C); pon(C, 240); await va(C);
    if (reinicia) A = await A.reinicia();
    await va(A); assert.equal(de(A) + A.mira().length, 1, "una vez y solo una"); k = A.copias("v"); assert.equal(k.length, 1); assert.equal(k[0].total, 200); assert.equal(v(sv).saved, 240); await quieto(sv, [A, B, C]);
  }
});

test("29c: los dos suman 50 a la vez: aviso, y la copia del aporte se recupera una sola vez, también tras reiniciar", async () => {
  for (const caso of ["normal", "reinicio", "dos veces"]) {
    const sv = nube(semilla(), GASTOS); let [A, B] = await varios(sv, [0, 0]); A.suma("v", 50); B.suma("v", 50); await va(A); await va(B);
    assert.equal(nubeDe(sv), "200/50"); assert.equal(de(B), 1); assert.equal(de(A), 0); assert.deepEqual(A.copias("v"), []);
    if (caso === "reinicio") B = await B.reinicia();
    const [k] = B.copias("v"); assert.equal(k.n.length, 1); assert.equal(k.n[0][1], 50); assert.equal(typeof k.n[0][0], "string");
    B.recupera("v", k); if (caso === "dos veces") B.recupera("v", k); await va(B);
    assert.deepEqual(B.copias("v"), [], "ya no se ofrece"); B = await B.reinicia(); B.recupera("v", k); await asienta(sv, [A, B]); assert.equal(nubeDe(sv), "250/50"); await quieto(sv, [A, B]);
    assert.deepEqual(leida(sv).reservaLog.map((x) => x.id), ["e0"], "el registro no cambia");
  }
});
test("29c: recuperado con la respuesta perdida y a la vez que otro aporte, no se cuenta dos veces", async () => {
  const sv = nube(semilla(), GASTOS); let [A, B] = await varios(sv, [0, 0]); A.suma("v", 50); B.suma("v", 50); await va(A); await va(B);
  const [k] = B.copias("v"); B.recupera("v", k); B.red.pierde = true; await B.sube(); assert.equal(v(sv).saved, 250); B = await B.reinicia(); await va(B); assert.deepEqual(B.copias("v"), []);
  B.recupera("v", k); await asienta(sv, [A, B]); assert.equal(nubeDe(sv), "250/50"); await quieto(sv, [A, B]);
});
test("29c: si el aporte sí había llegado y solo se perdió la respuesta, ni aviso ni copia", async () => {
  for (const otro of [false, true]) {
    const sv = nube(semilla(), GASTOS); let [A, B] = await varios(sv, [0, 0]); B.suma("v", 50); B.red.pierde = true; await B.sube(); assert.equal(v(sv).saved, 200);
    if (otro) { await va(A); A.suma("v", 25); await va(A); }
    B = await B.reinicia(); await va(B); assert.equal(v(sv).saved, otro ? 225 : 200); assert.equal(de(B), 0); assert.deepEqual(B.copias("v").filter((x) => x.n), []); await quieto(sv, [A, B]);
  }
});

/* Si el otro escribió dos veces, este móvil no puede saber si su aporte llegó: la copia guarda identificador y cifra, se ve en la ficha y no
   se ofrece sumarla. `antes`: la primera del otro ya estaba en la nube cuando se aportó aquí, sin haberla leído. */
test("29c: el otro escribe dos veces: aviso neutral, y la copia lleva el aporte sin ofrecer sumarlo, también tras reiniciar", async () => {
  for (const antes of [false, true]) for (const reinicia of [false, true]) for (const igual of [false, true]) {
    const sv = nube(semilla(), GASTOS); let [A, B] = await varios(sv, [0, 0]);
    if (antes) { B.suma("v", 20); await B.sube(); }
    A.suma("v", 50); const id = A.estado().goals.find((g) => g.id === "v").marca.id;
    if (!antes) { B.suma("v", 20); await B.sube(); }
    B.suma("v", igual ? 30 : 10); await B.sube(); if (reinicia) A = await A.reinicia();
    await va(A); assert.equal(nubeDe(sv), (igual ? 200 : 180) + "/50", "la cifra es la de la nube"); assert.equal(de(A), 0); assert.deepEqual(A.mira(), [OTRO(A)]);
    for (let i = 0; i < 2; i++) {
      const k = A.copias("v"); assert.equal(k.length, 1); assert.deepEqual(k[0].n, [[id, 50]], "identificador y cifra de lo aportado"); assert.equal(k[0].duda, true, "y no se ofrece sumarlo");
      A = await A.reinicia(); await va(A); assert.deepEqual(A.mira(), []);
    }
    await quieto(sv, [A, B]);
  }
});
test("29c: no se ofrece porque no se puede saber: la misma foto con el aporte dentro y con el aporte fuera", async () => {
  const fotos = [];
  for (const llega of [true, false]) {
    const sv = nube(semilla(), GASTOS), [A, B] = await varios(sv, [0, 0]); A.suma("v", 50);
    if (llega) { A.red.pierde = true; await A.sube(); await va(B); } else sv.pasa(2000);
    pon(B, 170); await B.sube(); B.suma("v", 10); await B.sube();
    // Lo que tiene A para decidir: lo suyo, lo confirmado y lo que trae la nube. Los identificadores que no conoce, sin nombre.
    const s = A.estado(), g = s.goals.find((x) => x.id === "v"), m = v(sv).marca, sabe = [g.marca.id, (s._goalSync.base.find((x) => x.id === "v").marca || {}).id];
    fotos.push({ aqui: [g.saved, g.marca.m, g.marca.s, g.marca.de, g.marca.n.map((x) => x[1])], nube: [v(sv).saved, m.m, m.s, m.n.map((x) => x[1])], conoce: [m.id, m.de, ...m.n.map((x) => x[0])].some((x) => x && sabe.includes(x)) });
    await va(A); assert.deepEqual(A.copias("v").map((k) => [k.duda, k.n.map((x) => x[1])]), [[true, [50]]]);
  }
  assert.deepEqual(copia(fotos[0]), copia(fotos[1])); assert.equal(fotos[0].conoce, false);
});
test("29c: de varios aportes solo se guardan los que no han llegado; si la nube ya lleva el de aquí, ni aviso ni copia", async () => {
  // El primero llegó sin respuesta y el otro móvil escribió encima; el segundo se hizo después.
  let sv = nube(semilla(), GASTOS), [A, B] = await varios(sv, [0, 0]); A.suma("v", 50); A.red.pierde = true; await A.sube(); A.suma("v", 7); const id = A.estado().goals.find((g) => g.id === "v").marca.id;
  await va(B); B.suma("v", 10); await B.sube(); await va(A); assert.equal(nubeDe(sv), "210/50"); assert.deepEqual(A.copias("v").map((k) => k.n), [[[id, 7]]]); await quieto(sv, [A, B]);
  // Se cae con el segundo ya en la nube y solo el primero en el disco.
  sv = nube(semilla(), GASTOS); [A, B] = await varios(sv, [0, 0]); A.suma("v", 50); await A.reinicia(); const disco = new Map(A.disco); A.suma("v", 10); await A.sube(); assert.equal(nubeDe(sv), "210/50");
  A = await movil(sv, F, disco); await va(A); assert.equal(nubeDe(sv), "210/50"); assert.equal(de(A), 0); assert.deepEqual(A.mira(), []); assert.deepEqual(A.copias("v"), []); await quieto(sv, [A, B]);
});
/* Aportar encima de un total puesto a mano (26/12/2026): la copia solo hablaba de los aportes y, tras «Sumar», del total no quedaba nada. */
const copias = (m) => m.copias("v").map((k) => [k.total, k.queda, k.n ? k.n.map((x) => x[1]) : null, !!k.duda]);
test("total a mano con aportes encima: si otro móvil lo pisa sin leerlo, queda su copia, también tras sumar los aportes y reiniciar", async () => {
  for (const reinicia of [false, true]) {
    const sv = nube(semilla(), GASTOS); let [A, B] = await varios(sv, [0, 0]); pon(B, 170); await B.sube();
    // El primer total lo cambia la misma persona aquí: de ese no hace falta copia.
    pon(A, 190); pon(A, 200); A.suma("v", 20); A.suma("v", 5); if (reinicia) A = await A.reinicia();
    await va(A); assert.equal(nubeDe(sv), "170/50", "el saldo es el de siempre"); assert.equal(de(A), 1, "un choque, un aviso"); assert.deepEqual(A.mira(), []);
    assert.deepEqual(copias(A), [[225, 170, [20, 5], false], [200, 170, null, false]]); assert.deepEqual(B.copias("v"), []);
    A.recupera("v", A.copias("v")[0]); await va(A); assert.equal(nubeDe(sv), "195/50"); assert.deepEqual(copias(A), [[200, 170, null, false]], "sumados los aportes, el total sigue a la vista");
    A = await A.reinicia(); await quieto(sv, [A, B]); assert.deepEqual(copias(A), [[200, 170, null, false]]);
  }
});
test("total a mano con aportes encima: sin saber si llegó, queda con duda y con un solo aviso", async () => {
  const sv = nube(semilla(), GASTOS), [A, B] = await varios(sv, [0, 0]); pon(A, 200); A.suma("v", 20); pon(B, 170); await B.sube(); B.suma("v", 10); await B.sube();
  await va(A); assert.equal(nubeDe(sv), "180/50"); assert.equal(de(A), 0); assert.deepEqual(A.mira(), [OTRO(A)]); assert.deepEqual(copias(A), [[220, 180, [20], true], [200, 180, null, true]]); await quieto(sv, [A, B]);
});
test("total a mano con aportes encima: si llegó o es el que queda, no hay copia del total", async () => {
  // Llegó sin respuesta, él o con un aporte ya dentro, y el otro lo leyó antes de escribir: solo falta el aporte de después.
  for (const dentro of [false, true]) {
    const sv = nube(semilla(), GASTOS), [A, B] = await varios(sv, [0, 0]); pon(A, 200); if (dentro) A.suma("v", 3); A.red.pierde = true; await A.sube(); A.suma("v", 7);
    await va(B); B.suma("v", 10); await B.sube(); await va(A); const hay = dentro ? 213 : 210;
    assert.equal(nubeDe(sv), hay + "/50"); assert.deepEqual(copias(A), [[dentro ? 210 : 207, hay, [7], true]]); await quieto(sv, [A, B]);
  }
  // El otro puso la misma cifra.
  const sv = nube(semilla(), GASTOS), [A, B] = await varios(sv, [0, 0]); pon(B, 200); await B.sube(); pon(A, 200); A.suma("v", 20);
  await va(A); assert.equal(nubeDe(sv), "200/50"); assert.deepEqual(copias(A), [[220, 200, [20], false]]); await quieto(sv, [A, B]);
});
test("total a mano y un reparto en cada móvil a la vez: el reparto perdido va en su copia y no tapa la del total", async () => {
  // [reparto de 20 antes o después del total, lo que puso el otro, copias]. El total sale con la cifra que se puso; si es la que queda, no sale.
  for (const [antes, otro, salen] of [[false, 170, [[220, 200, [20], false]]], [true, 170, [[200, 200, [20], false]]],
    [false, 180, [[200, 210, null, false], [220, 210, [20], false]]], [true, 180, [[200, 210, null, false], [200, 210, [20], false]]]]) {
    const sv = nube(semilla(), GASTOS), [A, B] = await varios(sv, [0, 0]); pon(B, otro); reserva(B, 30); await B.sube();
    if (antes) reserva(A, 20); pon(A, 200); if (!antes) reserva(A, 20);
    await va(A); assert.equal(nubeDe(sv), otro + 30 + "/80", "el saldo es el de siempre"); assert.deepEqual(copias(A), salen); assert.equal(de(A), 1); assert.deepEqual(A.mira(), []);
    await quieto(sv, [A, B]); assert.deepEqual(copias(A), salen);
  }
});
test("total a mano, reparto y aporte encima: la copia del total lleva la cifra que se puso, sin el reparto", async () => {
  const sv = nube(semilla(), GASTOS), [A, B] = await varios(sv, [0, 0]); pon(B, 170); await B.sube(); pon(A, 200); reserva(A, 20); A.suma("v", 5);
  await va(A); assert.equal(nubeDe(sv), "190/70"); assert.deepEqual(copias(A), [[225, 190, [5], false], [200, 190, null, false]]); assert.equal(de(A), 1); await quieto(sv, [A, B]);
});
test("29c: con duda y otro campo en choque sale el aviso del choque, y la copia sigue sin ofrecerse", async () => {
  const sv = nube(semilla(), GASTOS), [A, B] = await varios(sv, [0, 0]), nombra = (m, n) => m.set((s) => Object.assign({}, s, { goals: s.goals.map((g) => g.id === "v" ? Object.assign({}, g, { name: n }) : g) }));
  A.suma("v", 50); nombra(A, "Uno"); B.suma("v", 20); nombra(B, "Dos"); await B.sube(); B.suma("v", 10); await B.sube(); await va(A);
  assert.equal(de(A), 1); assert.deepEqual(A.mira(), []); assert.deepEqual(A.copias("v").map((k) => [k.duda, k.n[0][1]]), [[true, 50]]); await quieto(sv, [A, B]);
});

test("26b: dos asientos de dos móviles y un total puesto sin leerlos, en los seis órdenes", async () => {
  for (const o of ["ABC", "ACB", "BAC", "BCA", "CAB", "CBA"]) for (const [x, y] of [[50, 50], [25, 100]]) for (const caso of ["", "pierde", "reinicio", "nombre"]) {
    const sv = nube(semilla(), GASTOS), T = {}; [T.A, T.B, T.C] = await varios(sv);
    pon(T.B, 200); reserva(T.A, x); await T.A.sube(); await T.C.lee(); reserva(T.C, y);
    if (caso === "nombre") { await T.A.lee(); T.A.set((s) => Object.assign({}, s, { goals: s.goals.map((g) => g.id === "v" ? Object.assign({}, g, { name: "Otro nombre" }) : g) })); }
    if (caso === "pierde") T.B.red.pierde = true; if (caso === "reinicio") T.B = await T.B.reinicia();
    const ms = [...o].map((k) => T[k]); await asienta(sv, ms); assert.equal(nubeDe(sv), 200 + x + y + "/" + (50 + x + y), o + x + caso);
    assert.equal(v(sv).name, caso === "nombre" ? "Otro nombre" : "Meta v");
    const dicho = T.B.mira(); assert.ok(dicho.length >= 1 && dicho.length <= 2, "avisa"); assert.ok(dicho.at(-1).endsWith("hay " + (200 + x + y) + " €")); await quieto(sv, ms);
    assert.equal(sv.gastos.length, 1);
  }
});
test("fijar 199, 200 y 201 con un asiento de 50 por leer da 249, 250 y 251, vaya como vaya el reloj de cada uno", async () => {
  for (const n of [199, 200, 201]) for (const d of [[0, 0], [-3 * DIA, 3 * DIA], [3 * DIA, -3 * DIA]]) for (const o of [[0, 1], [1, 0]]) {
    const sv = nube(semilla(), GASTOS), M = await varios(sv, d); reserva(M[0]); pon(M[1], n);
    const ms = o.map((i) => M[i]); await asienta(sv, ms); assert.equal(nubeDe(sv), n + 50 + "/100", n + " " + d + " " + o); await quieto(sv, ms);
  }
});
test("29: un móvil sin actualizar deja los mismos 200: se quedan, con aviso y copia de los dos valores", async () => {
  for (const reinicia of [false, true]) {
    const sv = nube(semilla(), GASTOS); let [A, C] = await varios(sv, [0, 0]); pon(A, 150); await va(A); await va(C); reserva(A);
    sv.pasa(); const d = copia(sv.fila.data); d.goals.find((g) => g.id === "v").saved = 200; d._savedAt = sv.ahora; sv.fila = Object.assign({}, sv.fila, { data: d, updated_at: new Date(sv.ahora).toISOString() });
    if (reinicia) A = await A.reinicia(); await asienta(sv, [A, C]); assert.equal(nubeDe(sv), "200/100"); assert.equal(de(A), 1, "aviso 70");
    const k = A.copias("v"); assert.equal(k.length, 1); assert.equal(k[0].queda, 200, "la que se queda"); assert.equal(k[0].total, 250, "y la que sería si faltara el asiento"); await quieto(sv, [A, C]);
  }
});

// POR DEBAJO DE 0: hoy ningún asiento se quita, así que se quita aquí a mano, como si un día la app supiera hacerlo.
const sinE0 = (m) => m.set((s) => { const log = s.reservaLog.filter((x) => x.id !== "e0"), g = s.goals.find((x) => x.id === "v"), suyo = m.c.goalSyncSuyo(g, m.c.goalSyncAsentado(s.reservaLog, "v")); return Object.assign({}, s, { reservaLog: log, goals: s.goals.map((x) => x === g ? Object.assign({}, x, { saved: Math.max(0, suyo + m.c.goalSyncAsentado(log, "v")) }) : x) }); });
test("26c: lo suyo guarda su signo: 10 en todos los órdenes, con asientos de 25, 50 y 100", async () => {
  for (const o of ["ABC", "ACB", "BAC", "BCA", "CAB", "CBA"]) for (const n of [25, 50, 100]) for (const pierde of [false, true]) {
    const sv = nube(semilla(), GASTOS), T = {}; [T.A, T.B, T.C] = await varios(sv);
    pon(T.B, 10); sinE0(T.A); await T.A.sube(); await T.C.lee(); reserva(T.C, n); if (pierde) T.B.red.pierde = true;
    const ms = [...o].map((k) => T[k]); await asienta(sv, ms); assert.equal(nubeDe(sv), Math.max(0, n - 40) + "/" + n, o + n + pierde); assert.equal(v(sv).marca.s, -40); await quieto(sv, ms);
  }
});
test("quien ve 0 y pone 50 o aporta 50 ve 50; quien solo lee no toca la marca", async () => {
  for (const como of ["pon", "suma", "asiento"]) {
    const sv = nube(semilla(), GASTOS), [A, B] = await varios(sv, [0, 0]); pon(B, 10); await va(B); await va(A); sinE0(A); await asienta(sv, [A, B]);
    assert.equal(v(sv).saved, 0); assert.equal(v(sv).marca.s, -40); const marca = JSON.stringify(v(sv).marca); await quieto(sv, [A, B]); assert.equal(JSON.stringify(v(sv).marca), marca, "leer no normaliza");
    if (como === "pon") pon(A, 50); else if (como === "suma") A.suma("v", 50); else reserva(A, 50);
    assert.equal(A.estado().goals.find((g) => g.id === "v").saved, 50); await asienta(sv, [A, B]); assert.equal(v(sv).saved, 50, como); await quieto(sv, [A, B]);
  }
});
test("el mismo asiento del mes, creado por los dos con la cuenta por debajo de 0, no se duplica, ni con una edición a la vez", async () => {
  for (const [a, b] of [[50, 50], [50, 75]]) for (const edita of [false, true]) for (const o of [[0, 1], [1, 0]]) {
    const sv = nube(semilla({ settings: { reservaRules: [copia(REGLA)] }, reservaLog: [Object.assign({}, E0, { id: "mensual|r-0|2026-11", ruleId: "r-0", mensual: "2026-11" })] }), GASTOS), M = await varios(sv, [0, 0]);
    // Parte de 0 con lo suyo en negativo.
    const fuera = (m) => m.set((s) => Object.assign({}, s, { goals: s.goals.map((g) => g.id === "v" ? Object.assign({}, g, { saved: 0, marca: { m: "=", s: -80, id: "neg", de: "" } }) : g) })); fuera(M[0]); await asienta(sv, M); assert.equal(v(sv).marca.s, -80);
    sv.ahora = Date.parse("2026-12-03T12:00:00Z");
    [a, b].forEach((n, i) => M[i].set((s) => M[i].c.applyReservaMensual(Object.assign({}, s, { settings: Object.assign({}, s.settings, { reservaRules: [Object.assign({}, REGLA, { value: n })] }) }), sv.ahora)));
    assert.equal(M[0].estado().goals.find((g) => g.id === "v").saved, 50, "parte de lo que se ve");
    if (edita) pon(M[1], 120);
    const ms = o.map((i) => M[i]); await asienta(sv, ms); const log = leida(sv).reservaLog.filter((x) => x.mensual === "2026-12"); assert.equal(log.length, 1, "un solo asiento del mes");
    const s = v(sv).saved, posibles = edita ? [50, 75, 120, 95] : [50, 75]; assert.ok(posibles.includes(s), a + "/" + b + " " + edita + " " + o + ": " + s);
    assert.equal(s, Math.max(0, v(sv).marca.s + asientos(sv))); await quieto(sv, ms);
  }
});
test("al pasar de 0 a positivo, la cumplida va con la cifra", async () => {
  const sv = nube(semilla({ goals: [meta("v", 150, { target: 40 }), meta("o", 120)] }), GASTOS), [A, B] = await varios(sv, [0, 0]); pon(B, 10); await va(B); await va(A); sinE0(A); await asienta(sv, [A, B]); assert.equal(v(sv).done, false);
  A.suma("v", 40); await asienta(sv, [A, B]); assert.equal(v(sv).saved, 40); assert.equal(v(sv).done, true); assert.ok(v(sv).doneAt);
});
test("liberar una reserva de verdad no mueve lo guardado ni lo suyo", async () => {
  const sv = nube(semilla(), GASTOS), [A, B] = await varios(sv, [0, 0]); reserva(A, 25); await va(A); await va(B); const antes = v(sv).saved;
  // Lo que hace la app al borrar una regla: un asiento inverso por cada uno, que la meta no cuenta.
  const libres = A.c.reservaLiberaciones(A.estado().reservaLog, "r-x", (x) => "release|" + x.id); assert.equal(libres.length, 2); A.set((s) => Object.assign({}, s, { reservaLog: s.reservaLog.concat(libres) }));
  await asienta(sv, [A, B]); assert.equal(v(sv).saved, antes); await quieto(sv, [A, B]);
});
const vueltas = (m) => m.avisos.filter((x) => x === "vuelve:v").length;
const REG = (id, value) => ({ id, goalId: "o", kind: "fixed", value, name: "Regla " + id });
// Los tres choques a mano: un total en cada móvil, una regla en cada móvil (no lleva meta) y las dos cosas.
const CHOCA = { total: (A, B) => { pon(A, 200); pon(B, 180); }, regla: (A, B) => [A, B].forEach((m, i) => m.set((s) => Object.assign({}, s, { settings: Object.assign({}, s.settings, { reservaRules: s.settings.reservaRules.concat(REG("r-" + i, 10 + i)) }) }))) };
CHOCA.ambos = (A, B) => { CHOCA.total(A, B); CHOCA.regla(A, B); };
for (const que of Object.keys(CHOCA)) test("70: con la app escondida no se da por visto; sale después, una vez, también tras reiniciar (" + que + ")", async () => {
  for (const reinicia of [false, true]) {
    const sv = nube(semilla(), GASTOS); let [A, B] = await varios(sv, [0, 0]);
    CHOCA[que](A, B); await va(B); A.oculta = true; await va(A); assert.equal(de(A), 0); if (reinicia) A = await A.reinicia();
    A.oculta = false; A.ensena(); await va(A); assert.equal(de(A), 1); assert.equal(de(B), 0);
    A = await A.reinicia(); await va(A); assert.equal(de(A), 0, "visto, no se repite"); await quieto(sv, [A, B]);
  }
});
test("70: dos choques sin haber mirado son un aviso; otro después de verlo, otro", async () => {
  const sv = nube(semilla(), GASTOS), [A, B] = await varios(sv, [0, 0]); A.oculta = true;
  for (const n of [0, 1]) { pon(A, 200 + n); pon(B, 180 + n); await va(B); await va(A); }
  A.oculta = false; A.ensena(); assert.equal(de(A), 1); pon(A, 300); pon(B, 280); await va(B); await va(A); assert.equal(de(A), 2); await quieto(sv, [A, B]);
});
test("71: la meta que vuelve se dice al mirar, una vez, también tras reiniciar; si ya no está, se calla", async () => {
  for (const como of ["mira", "reinicia", "otra vez fuera"]) {
    const sv = nube(semilla(), GASTOS); let [A, B] = await varios(sv, [0, 0]);
    B.aporta(uuid(1), "v"); A.borraEnPlan("v"); await A.sube(); await B.subeMarcas(); await B.lee(); await B.sube(); A.oculta = true; await asienta(sv, [A, B]);
    assert.ok(A.estado().goals.some((g) => g.id === "v"), "ha vuelto"); assert.equal(vueltas(A), 0);
    if (como === "reinicia") A = await A.reinicia(); if (como === "otra vez fuera") { A.aporta(uuid(1), null); A.borraEnPlan("v"); }
    A.oculta = false; A.ensena(); assert.equal(vueltas(A), como === "otra vez fuera" ? 0 : 1); assert.equal(vueltas(B), 0);
    A = await A.reinicia(); await va(A); assert.equal(vueltas(A), 0, "visto, no se repite"); await quieto(sv, [A, B]);
  }
});
test("72: los dos ponen un total y la quitan: nada mientras siga quitada; si vuelve, se dice eso y queda la copia", async () => {
  const sv = nube(semilla(), GASTOS); let [A, B, C] = await varios(sv, [0, 0, 0]);
  pon(A, 10); A.borraEnPlan("v"); pon(B, 80); B.borraEnPlan("v"); await va(B); await va(A); await quieto(sv, [A, B]);
  assert.deepEqual(copia(A.c.goalAvisosLee(DUENO).cola), []); assert.equal(de(A) + vueltas(A) + de(B) + vueltas(B), 0);
  A = await A.reinicia(); await va(A); assert.equal(de(A) + vueltas(A), 0);
  // El tercero aún la veía y le aporta un gasto.
  C.aporta(uuid(1), "v"); await C.subeMarcas(); await C.lee(); await C.sube(); await asienta(sv, [A, B, C]);
  assert.equal(A.estado().goals.find((g) => g.id === "v").saved, 80); assert.equal(vueltas(A), 1); assert.equal(de(A), 0);
  assert.deepEqual(copia(A.c.goalAvisosLee(DUENO).copias).map((x) => [x.total, x.queda]), [[10, 80]]);
});
test("70 y 71: van delante de los de cifras, y un choque guardado sin llegar a apuntarse sale al arrancar", async () => {
  const [A] = await varios(nube(semilla(), GASTOS), [0]), { c } = A, s = A.estado(), nada = c.goalAvisosLee("nadie");
  const con = (mas) => Object.assign({}, s, { _goalSync: Object.assign({}, s._goalSync, { conflicts: [Object.assign({ code: "goals_reserve_conflict", local: {}, mano: true }, mas)] }) });
  const w = c.goalAvisosPaso(nada, null, con()); assert.deepEqual(copia(w.cola).map((a) => a.tipo), ["70"]);
  const visto = Object.assign({}, w, { cola: [] }); assert.equal(c.goalAvisosPaso(visto, null, con({ notified: true })), visto, "uno ya pasado no vuelve"); assert.deepEqual(copia(c.goalAvisosPaso(nada, null, con({ mano: false })).cola), [], "lo automático no se dice");
  for (const tipo of ["70", "71"]) {
    c.goalAvisosGuarda(DUENO, Object.assign({}, nada, { cola: [{ tipo: "74", goalId: "v", id: "x" }, { tipo, goalId: "v", id: "y" }] })); const a = c.goalAvisosSiguiente(s);
    assert.equal(a.tipo, tipo); assert.equal(c.goalAvisoTexto(a, s), tipo === "70" ? CHOQUE(A) : A.texto("gl_vuelve").replace("{name}", "Meta v"));
  }
});
test("copias: la que se quitó no reaparece aunque queden más de 60 choques guardados", async () => {
  const [A] = await varios(nube(semilla(), GASTOS), [0]), { c } = A, s = A.estado(), g = s.goals.find((x) => x.id === "v");
  const caso = (n) => Object.assign({}, s, { _goalSync: Object.assign({}, s._goalSync, { conflicts: Array.from({ length: n }, (_, i) => ({ code: "goals_field_conflict", goalId: "v", local: g, copia: { id: "a" + i, total: 200, queda: 150, n: [["a" + i, 5]] } })) }) });
  const v0 = c.goalAvisosPaso(c.goalAvisosLee("nadie"), null, caso(70)); assert.equal(v0.copias.length, 70);
  const sin = Object.assign({}, v0, { copias: v0.copias.slice(1) }); assert.equal(c.goalAvisosPaso(sin, null, caso(70)), sin);
  // Sin choques guardados, de los pasados bastan los últimos.
  assert.equal(c.goalAvisosPaso(sin, null, caso(0)).hechas.length, 60);
});
// Lo que hace App al cerrar sesión con lo de metas, y lo que hace al volver a entrar la misma cuenta.
const sale = (m) => { assert.ok(F.app.includes("_baseSalida:mcBaseSalida(p),_goalSync:null"), "App ya no sale así"); m.set((p) => Object.assign({}, p, { bankTx: [], _baseSalida: m.c.mcBaseSalida(p), _goalSync: null, _planSync: null, _stateSync: null })); };
const entra = async (m) => { m.set((p) => m.c.mcBaseVuelve(p, DUENO)); m.subir = true; await va(m); };
for (const sinB of [true, false]) test("sin sesión, el aporte que ya estaba en la nube no se vuelve a ofrecer: solo el que se perdió" + (sinB ? "" : ", con el otro móvil dentro"), async () => {
  const sv = nube(semilla(), GASTOS), [A, B] = await varios(sv, [0, 0]);
  A.suma("v", 50); await va(A); await va(B); assert.equal(v(sv).saved, 200);
  sale(A); if (sinB) sale(B);
  A.suma("v", 20); pon(B, 300); await (sinB ? entra(B) : va(B)); await entra(A); await asienta(sv, [A, B]);
  assert.equal(v(sv).saved, 300);
  const k = A.copias("v"); assert.equal(k.length, 1); assert.deepEqual(k[0].n.map((x) => x[1]), [20], "los 50 ya estaban"); assert.equal(k[0].duda, undefined);
  A.recupera("v", k[0]); await A.sube(); await asienta(sv, [A, B]);
  assert.equal(v(sv).saved, 320); await quieto(sv, [A, B]);
});

/* LA SUBIDA DE ESTE MÓVIL QUE LLEGÓ SIN RESPUESTA (26/12/2026). Al leerla entre dos al día pasaba por cosa de otro y tiraba lo escrito aquí
   después: una meta se quedaba en 50.000,01 en vez de 50.000,21. Pero lo de otro no se puede tomar por propio ni una vez. */
const pierdeSuma = async (m, n) => { m.suma("v", n); m.red.pierde = true; await m.sube(); m.red.pierde = false; };
const dosAlDia = async () => { const sv = nube(semilla(), []), [A, B] = await varios(sv, [0, 0]); await asienta(sv, [A, B]); return { sv, A, B }; };
test("sube 5 sin respuesta, fija 200 y suma 20: quedan los 220, sin aviso ni copia", async () => {
  const { sv, A, B } = await dosAlDia(); await pierdeSuma(B, 5); assert.equal(v(sv).saved, 155, "llegó");
  pon(B, 200); B.suma("v", 20); await asienta(sv, [B, A]);
  for (const m of [A, B]) assert.deepEqual([m.estado().goals.find((g) => g.id === "v").saved, m.mira(), m.copias("v")], [220, [], []]);
});
test("sube 5 sin respuesta y el otro suma 7 encima antes de que este lea: los 7 no se pierden y lo de aquí queda en copia", async () => {
  const { sv, A, B } = await dosAlDia(); await pierdeSuma(B, 5); await va(A); A.suma("v", 7); await va(A);
  B.suma("v", 20); await asienta(sv, [B, A]); assert.equal(v(sv).saved, 162); assert.deepEqual(B.mira(), [OTRO(B)]); assert.deepEqual(B.copias("v").map((c) => c.n.map((x) => x[1])), [[20]]);
});
test("el otro reparte encima de la subida sin respuesta: están su reparto y lo de aquí", async () => {
  const { sv, A, B } = await dosAlDia(); await pierdeSuma(B, 5); await va(A); reserva(A, 30); await va(A);
  B.suma("v", 20); await asienta(sv, [B, A]); assert.equal(nubeDe(sv), "205/80"); assert.deepEqual(B.mira(), []);
});
test("el otro vuelve a una cifra de aquí ya superada: manda la suya", async () => {
  const { sv, A, B } = await dosAlDia(); await pierdeSuma(B, 5); await va(A); const antes = copia(A.estado().goals.find((g) => g.id === "v"));
  B.suma("v", 10); await B.lee(); B.red.pierde = true; await B.sube(); B.red.pierde = false; assert.equal(v(sv).saved, 165);
  B.suma("v", 20); await B.lee(); await A.lee(); A.set((s) => Object.assign({}, s, { goals: s.goals.map((g) => g.id === "v" ? antes : g) })); await A.sube(); assert.equal(v(sv).saved, 155);
  await asienta(sv, [B, A]); assert.equal(v(sv).saved, 155); assert.equal(B.copias("v").length, 1);
});
test("con la marca en la cadena de aquí, pero pudiendo ser de otro, manda la nube", async () => {
  const { c } = await movil(nube(semilla(), []), F), g = (saved, marca) => meta("v", saved, { marca });
  const une = (nubeM, mas, local = g(180, { m: "+", s: 180, id: "l", a: [nubeM.id], n: [["l", 20]] })) => c.mergeGoalsThreeWay([g(150, { m: "=", s: 150, id: "b" })], [local], [g(160, nubeM)], Object.assign({ alDia: true }, mas)).goals[0].saved;
  assert.equal(une({ m: "+", s: 160, id: "x" }), 180, "la propia");
  assert.equal(une({ m: "=", s: 160, id: "smensual|x", por: "mensual|x" }), 160, "la automática del mes se llama igual en todos");
  assert.equal(une({ m: "?", s: 160, id: "?b" }), 160, "la dudosa también");
  assert.equal(une({ m: "+", s: 160, id: "x" }, { crudas: { v: {} } }), 160, "lleva sumado algo que otro dejó aparte");
  assert.equal(une({ m: "+", s: 160, id: "x" }, null, g(150, { m: "=", s: 150, id: "b", a: ["x"] })), 160, "aquí no hay nada pendiente");
});

/* LOS DOS ESCRIBEN SOBRE LA MISMA CIFRA y uno de ellos encima de una subida sin respuesta (26/12/2026). Al dejar de tirarse lo de ese, se
   tiraba lo del otro, que podía ser más. Se sabe cuánto puso cada uno: valen los dos. */
const aLaVez = async (enA, enB) => {
  const { sv, A, B } = await dosAlDia(); await pierdeSuma(B, 5); await va(A); assert.equal(v(sv).saved, 155);
  enB(B); enA(A); await va(B); await asienta(sv, [A, B]); return { sv, A, B };
};
// Escrito aquí y no sacado de la app: comparar el texto consigo mismo dio por bueno un aviso falso (27/12/2026).
const JUNTA = (n, name = "Meta v") => "«" + name + "» se cambió en dos móviles a la vez y se juntaron los dos cambios. Ahora hay " + n + " €: revísala.";
const JUNTAN = [
  ["uno fija 200 y el otro suma 20", (m) => pon(m, 200), (m) => m.suma("v", 20), 220],
  ["uno fija 100 y el otro suma 20", (m) => pon(m, 100), (m) => m.suma("v", 20), 120],
  ["uno suma 7 y el otro fija 200", (m) => m.suma("v", 7), (m) => pon(m, 200), 207],
  ["los dos suman 50", (m) => m.suma("v", 50), (m) => m.suma("v", 50), 255],
  ["uno suma 7 y el otro 20", (m) => m.suma("v", 7), (m) => m.suma("v", 20), 182],
];
for (const [caso, enA, enB, hay] of JUNTAN) test("a la vez, " + caso + ": quien junta lo dice una vez, con lo que hay y sin copia", async () => {
  const { sv, B, A: antes } = await aLaVez(enA, enB); let A = antes; assert.equal(v(sv).saved, hay);
  assert.deepEqual(A.mira(true), [JUNTA(hay)]);
  // Se cerró mientras salía: sigue pendiente. Dado por visto, ya no vuelve.
  A = await A.reinicia(); await va(A); assert.deepEqual(A.mira(), [JUNTA(hay)]);
  A = await A.reinicia(); await va(A); assert.deepEqual(A.mira(), []);
  assert.deepEqual(B.mira(), []); for (const m of [A, B]) { assert.deepEqual(m.copias("v"), []); assert.equal(de(m), 0); }
  await quieto(sv, [A, B]);
});
test("a la vez y en los tres idiomas", async () => {
  const { A } = await aLaVez((m) => m.suma("v", 50), (m) => m.suma("v", 50)), dice = (l) => vm.runInContext("LANG", A.c)[l].gl_junta;
  assert.equal(dice("es"), "«{name}» se cambió en dos móviles a la vez y se juntaron los dos cambios. Ahora hay {z}: revísala.");
  assert.equal(dice("en"), "“{name}” was changed on two phones at once and both changes were combined. There's now {z}: check it.");
  assert.equal(dice("ca"), "«{name}» s'ha canviat en dos mòbils alhora i s'han ajuntat els dos canvis. Ara hi ha {z}: revisa-la.");
});
test("lo mismo a la vez sin que falle la red: manda la nube, choque y copia, y nada de sumado", async () => {
  for (const [caso, enA, enB] of JUNTAN) {
    const { sv, A, B } = await dosAlDia(); enB(B); enA(A); const suya = B.estado().goals.find((g) => g.id === "v").saved;
    await va(B); await asienta(sv, [A, B]); assert.equal(v(sv).saved, suya, caso);
    assert.deepEqual(A.avisos, ["Cambiaste metas o reservas en dos móviles a la vez. Se queda lo del otro: revísalas."], caso);
    assert.deepEqual([A.mira(), B.mira(), B.copias("v")], [[], [], []], caso); assert.equal(A.copias("v").length, 1, caso); await quieto(sv, [A, B]);
  }
});
test("cinco metas juntadas en la misma lectura: se dicen las cinco", async () => {
  const ids = ["m1", "m2", "m3", "m4", "m5"], sv = nube(semilla({ goals: ids.map((id) => meta(id, 100)), reservaLog: [], settings: { reservaRules: [] } }), []), [A, B] = await varios(sv, [0, 0]);
  await asienta(sv, [A, B]); const todas = (m, n) => ids.forEach((id) => m.suma(id, n));
  todas(B, 5); B.red.pierde = true; await B.sube(); B.red.pierde = false; await va(A); todas(B, 20); todas(A, 7); await va(B); await asienta(sv, [A, B]);
  assert.deepEqual(A.mira().sort(), ids.map((id) => JUNTA(132, "Meta " + id))); assert.deepEqual(B.mira(), []); await quieto(sv, [A, B]);
});
test("juntado y sin haberlo visto: con otro total puesto aquí ya no se dice, y quitada la meta, tampoco", async () => {
  for (const [toca, hay] of [[(m) => pon(m, 300), 300], [(m) => m.borraEnPlan("v"), null]]) {
    const { sv, A, B } = await aLaVez((m) => m.suma("v", 7), (m) => m.suma("v", 20)); toca(A); assert.deepEqual(A.mira(), []);
    await asienta(sv, [A, B]); assert.equal(v(sv) ? v(sv).saved : null, hay); await quieto(sv, [A, B]);
  }
});
test("juntado y sin haberlo visto, y el otro sigue: con otro total suyo se dice lo que hay ahora; si lo juntado se descarta, solo el choque", async () => {
  const uno = await aLaVez((m) => m.suma("v", 7), (m) => m.suma("v", 20)); pon(uno.B, 300); await va(uno.B); await va(uno.A);
  assert.deepEqual(uno.A.mira(), [JUNTA(300)]); assert.deepEqual(uno.A.copias("v"), []); await quieto(uno.sv, [uno.A, uno.B]);
  const { sv, A, B } = await dosAlDia(); await pierdeSuma(B, 5); await va(A); B.suma("v", 20); A.suma("v", 7); await va(B);
  await A.lee(); assert.equal(A.estado().goals.find((g) => g.id === "v").saved, 182); pon(B, 500); await va(B); await va(A);
  assert.equal(v(sv).saved, 500); assert.equal(de(A), 1); assert.deepEqual(A.mira(), []); assert.equal(A.copias("v").length, 1); await quieto(sv, [A, B]);
});
test("juntado y luego reservas de verdad: cada aviso con lo suyo", async () => {
  const { sv, A, B } = await aLaVez((m) => pon(m, 200), (m) => m.suma("v", 20)); assert.deepEqual(A.mira(), [JUNTA(220)]);
  // B lo repartió sin haber leído los 200: para quien los puso es nuevo.
  const otro = await aLaVez((m) => pon(m, 200), (m) => { m.suma("v", 20); reserva(m, 25); });
  assert.equal(v(otro.sv).saved, 245); assert.deepEqual(otro.A.mira().sort(), ["Han cambiado las reservas de «Meta v»: hay 245 €", JUNTA(245)].sort());
  await quieto(otro.sv, [otro.A, otro.B]); await quieto(sv, [A, B]);
});
test("los dos fijan un total a la vez, con o sin aporte encima: manda la nube y el de aquí queda en copia, nunca la suma de los dos", async () => {
  for (const mas of [false, true]) {
    const { sv, A, B } = await aLaVez((m) => { pon(m, 300); if (mas) m.suma("v", 1); }, (m) => { pon(m, 200); if (mas) m.suma("v", 2); });
    assert.equal(v(sv).saved, mas ? 202 : 200); assert.deepEqual(A.mira(), [OTRO(A)]); assert.ok(A.copias("v").some((k) => k.total === 300), "la copia de los 300"); await quieto(sv, [A, B]);
  }
});
test("juntar lo de los dos: solo si sale de lo confirmado aquí y sin llevar ya nada de aquí", async () => {
  const { c } = await movil(nube(semilla(), []), F), g = (saved, marca) => meta("v", saved, { marca: Object.assign({ s: saved }, marca) });
  const une = (nubeM, local = { m: "+", id: "l", de: "b", n: [["l", 20]] }) => c.mergeGoalsThreeWay([g(150, { m: "=", id: "b" })], [g(170, local)], [g(157, nubeM)], { alDia: true }).goals[0];
  const suya = { m: "+", id: "r", a: ["b"], n: [["r", 7]] }, junta = une(suya);
  assert.equal(junta.saved, 177); assert.deepEqual(JSON.parse(JSON.stringify(junta.marca)), { s: 177, m: "+", id: "l", de: "r", n: [["l", 20]] }, "parte de la suya y suelta la cadena de antes");
  assert.equal(une(suya, { m: "+", id: "l", a: ["b", "x"], n: [["x", 5], ["l", 15]] }).marca.a, undefined);
  assert.equal(une(Object.assign({}, suya, { a: [] })).saved, 157, "sin constar que salga de la misma cifra");
  assert.equal(une(Object.assign({}, suya, { n: [["l", 20], ["r", 7]] })).saved, 157, "ya lleva el aporte de aquí");
  assert.equal(une(Object.assign({}, suya, { de: "l" })).saved, 157, "la hizo tras leer la de aquí");
  assert.equal(une(suya, { m: "+", id: "r", a: ["b"], n: [["r", 20]] }).saved === 177, false, "la misma escritura no se suma dos veces");
});
test("quitada en los dos, con una suma sin respuesta de por medio: no vuelve sola", async () => {
  const { sv, A, B } = await dosAlDia(); await pierdeSuma(A, 5); A.suma("v", 10); await B.lee(); for (const m of [A, B]) m.borraEnPlan("v");
  await A.lee(); await A.sube(); await asienta(sv, [B, A]); assert.equal(v(sv), undefined);
  for (const m of [A, B]) { assert.ok(!m.estado().goals.some((g) => g.id === "v")); assert.deepEqual(m.mira(), []); }
});
test("lo apartado de la nube llega a la mezcla: con algo de otro sumado, la marca de aquí no basta para tomarla por propia", async () => {
  const { c } = await movil(nube(semilla(), []), F), m = (s, id, mas) => Object.assign({ m: "+", s, id }, mas), base = meta("v", 150, { marca: { m: "=", s: 150, id: "b" } });
  const x = m(160, "x", { n: [["x", 10]] }), cuatro = (saved) => ({ saved, target: 600, done: false, doneAt: null });
  const lee = (g) => {
    const data = { goals: [g], reservaLog: [], settings: { reservaRules: [] } }; data.metasFirma = { ids: ["otro"], h: c.goalFirmaHuella(data) };
    const local = { goals: [meta("v", 180, { marca: m(180, "l", { a: ["x"], n: [["x", 10], ["l", 20]] }) })], reservaLog: [], settings: { reservaRules: [] }, _goalSync: { owner: DUENO, revision: "1", base: [base], reserves: { log: [], rules: [] }, conflicts: [], firma: { ids: ["otro"] } } };
    const r = c.goalSyncPull(local, data, DUENO, "2"); assert.equal(c.goalFirmaAlDia(r._goalSync.firma), true); return r.goals[0].saved;
  };
  assert.equal(lee(meta("v", 160, { marca: x })), 180, "la propia, sin nada aparte");
  assert.equal(lee(Object.assign(meta("v", 150, { marca: x }), { apartado: Object.assign(cuatro(160), { id: "x", de: Object.assign(cuatro(150), { a: 0 }) }) })), 160, "con algo aparte manda la nube");
});
test("quien la usó sin respuesta la quita después y nadie más la ha tocado: se queda quitada, igual que con la respuesta", async () => {
  for (const pierde of [false, true]) for (const antes of [false, true]) {
    const { sv, A, B } = await dosAlDia(); if (antes) A.borraEnPlan("v");
    pon(B, 200); B.red.pierde = pierde; await B.sube(); B.red.pierde = false; if (!pierde) await va(B);
    B.suma("v", 7); B.borraEnPlan("v"); await va(A); await asienta(sv, [B, A]); const caso = [pierde, antes].join();
    assert.equal(v(sv), undefined, caso); assert.equal(leida(sv).metasQuitadas.find((g) => g.id === "v").saved, 207, caso);
    for (const m of [A, B]) assert.ok(!m.estado().goals.some((g) => g.id === "v"), caso); assert.deepEqual(B.mira(), [], caso);
  }
});

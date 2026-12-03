/**
 * LA APORTACIÓN FIJA DEL HOGAR (convivencia, 01/12/2026). Ella le pasa 600 € al mes para la casa.
 *  (a) Esa entrada es «Aportación pareja» (ingreso visible desde el 01/12, ver hogar-aportacion-ingreso):
 *      no cuenta como nómina (Mi ciclo), ni en el balance del mes ni en el ahorro; solo cuando la convivencia está activa.
 *  (b) Cortar los repartos desde el 01/12: el recibo vuelve a ser entero y del hogar desde
 *      diciembre, y noviembre (y antes) siguen como fueron. Deshacer lo deja como estaba.
 *  (c) «Hogar este mes» = gastos del hogar − aportación de ese mes (por `hogarMes`, no por fecha).
 */
import assert from "node:assert/strict";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const cli = loadPureLogicFromFile();
let fallos = 0;
function t(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); }
  catch (e) { fallos++; console.error(`  ✗ ${name}\n    ${e && e.message}`); }
}
console.log("hogar-aportacion");

const iso = (y, m, d) => new Date(y, m - 1, d, 12).toISOString();
const ms = (y, m, d) => new Date(y, m - 1, d, 12).getTime();
let n = 0;
const fila = (y, m, d, amount, merchant, category, extra = {}) =>
  Object.assign({ id: "h" + (++n), date: iso(y, m, d), amount, merchant, category, ent: "trade_republic", source: "ob" }, extra);

const CONV = { activa: true, persona: "Laura", importe: 600, desde: "2026-12-01", hasta: null,
  matcher: { texto: "LAURA GARCIA", tol: 0.15 }, cats: ["super", "hogar"], historial: [] };

function base(extra = {}) {
  return Object.assign({
    budget: 1000,
    accounts: [{ id: "a1", ent: "trade_republic", role: "ambos", value: 2000 }],
    settings: { expenseBanks: ["trade_republic"] },
    fixed: [], oneoffs: [], flows: [], debts: [], shared: [], expenses: [],
  }, extra);
}

/* ---------- (a) no es ingreso / nómina / ahorro ---------- */
t("(a) la transferencia de ella, con convivencia activa, entra como Aportación hogar del mes", () => {
  const s = base({ convivencia: CONV });
  const tx = { amount: -600, merchant: "TRANSFERENCIA DE LAURA GARCIA LOPEZ", date: iso(2026, 12, 2) };
  assert.equal(cli.aporteHogarMes(s, tx), "2026-12");
  assert.deepEqual(JSON.parse(JSON.stringify(cli.aporteHogarMarca(s, tx, "ingreso"))), { category: "hogar_aporte", hogarMes: "2026-12" });
  // Fuera de tolerancia, sin convivencia o antes del inicio: ingreso normal.
  assert.equal(cli.aporteHogarMes(s, Object.assign({}, tx, { amount: -900 })), null);
  assert.equal(cli.aporteHogarMes(base(), tx), null);
  assert.equal(cli.aporteHogarMes(s, Object.assign({}, tx, { date: iso(2026, 11, 20) })), null);
});

t("(a) no abre Mi ciclo, no es nómina, no suma al presupuesto del mes; el saldo la sigue contando", () => {
  const ap = fila(2026, 12, 2, -600, "TRANSFERENCIA DE LAURA GARCIA", "hogar_aporte", { hogarMes: "2026-12" });
  const compra = fila(2026, 12, 3, 40, "Mercadona", "super");
  const s = base({ convivencia: CONV, expenses: [ap, compra] });
  const ahora = ms(2026, 12, 10);
  assert.equal(cli.lastPaydayOf(s.expenses, ahora, null), null, "la aportación no ancla Mi ciclo");
  assert.equal(cli.esNomina(ap, []), false);
  assert.equal(cli.expenseCountsBudget(ap, s), false, "no entra en el presupuesto ni en la racha");
  // Desde la decisión del 01/12 se ve como ingreso («Aportación pareja»), sin sumar al presupuesto.
  assert.equal(cli.expenseBucket(ap, s), "ingreso");
  assert.equal(cli.grisDeGasto(ap, "ingreso"), null, "no se pliega con los traspasos");
  assert.equal(cli.expenseCountsCash(ap, s), true, "es dinero real que entra en la cuenta");
  const st = cli.monthBudgetStats(s, ahora, null, "split", { startMs: ms(2026, 12, 1) - 12 * 3600e3, todayEndMs: ms(2026, 12, 11), cycle: null });
  assert.equal(st.income || 0, 0, "no es ingreso del mes");
  assert.ok(st.traspasos.indexOf(cli.keyOfExpense(ap)) >= 0, "el widget la recibe como traspaso");
  // La misma fila como «ingreso» sí abría el ciclo: el test mide la categoría, no otra cosa.
  const comoIngreso = Object.assign({}, ap, { category: "ingreso" });
  assert.ok(cli.lastPaydayOf([comoIngreso], ahora, null), "control: un ingreso de 600 sí ancla");
});

t("(a) paga tarde: lo del día 3 de enero, sin aporte en diciembre, es de diciembre", () => {
  const s = base({ convivencia: CONV });
  const tx = { amount: -600, merchant: "LAURA GARCIA", date: iso(2027, 1, 3) };
  assert.equal(cli.aporteHogarMes(s, tx), "2026-12");
  const conDic = base({ convivencia: CONV, expenses: [fila(2026, 12, 2, -600, "LAURA GARCIA", "hogar_aporte", { hogarMes: "2026-12" })] });
  assert.equal(cli.aporteHogarMes(conDic, tx), "2027-01");
});

/* ---------- (b) corte de repartos ---------- */
const movil = { id: "f1", name: "Movil", amount: 15, bankAmount: 30, freq: "mes", day: 5, account: "trade_republic" };
const ytm = { id: "f2", name: "YouTube Music", amount: 8.5, bankAmount: 17, freq: "mes", day: 9, account: "trade_republic" };
const luz = { id: "f3", name: "Luz", amount: 60, freq: "mes", day: 12, account: "trade_republic" };

t("(b) el corte solo corre si la convivencia está activa y sobre lo elegido", () => {
  const s = base({ fixed: [movil, ytm, luz] });
  assert.equal(cli.convivenciaCortarRepartos(s, [{ kind: "fixed", id: "f1" }]), s, "sin convivencia no toca nada");
  const act = cli.convivenciaActivar(s, { persona: "Laura", importe: 600, desde: "2026-12-01" });
  assert.deepEqual(act.fixed, s.fixed, "activar no toca los recibos");
  const cand = cli.convivenciaCandidatos(act).filter((x) => x.kind === "fixed").map((x) => x.id);
  assert.deepEqual(JSON.parse(JSON.stringify(cand)), ["f1", "f2"]);
});

t("(b) desde diciembre el recibo es entero y del hogar; noviembre y antes, igual que eran", () => {
  const s = cli.convivenciaActivar(base({ fixed: [movil, ytm, luz] }), { persona: "Laura", importe: 600, desde: "2026-12-01" });
  const antesNov = s.fixed.map((f) => [cli.occAmountIn(f, 11, 2026), cli.fixedBancoIn(f, 11, 2026)]);
  const antesOct = s.fixed.map((f) => [cli.occAmountIn(f, 10, 2026), cli.fixedBancoIn(f, 10, 2026)]);
  const out = cli.convivenciaCortarRepartos(s, [{ kind: "fixed", id: "f1" }]);
  const f1 = out.fixed.find((f) => f.id === "f1");
  assert.equal(f1.hogar, true);
  assert.equal(f1.repartoHasta, "2026-11-30");
  assert.equal(cli.occAmountIn(f1, 12, 2026), 30, "diciembre: entero");
  assert.equal(cli.fixedBancoIn(f1, 12, 2026), 30);
  assert.equal(cli.occAmountIn(f1, 1, 2027), 30);
  assert.deepEqual(out.fixed.map((f) => [cli.occAmountIn(f, 11, 2026), cli.fixedBancoIn(f, 11, 2026)]), antesNov, "noviembre no cambia");
  assert.deepEqual(out.fixed.map((f) => [cli.occAmountIn(f, 10, 2026), cli.fixedBancoIn(f, 10, 2026)]), antesOct, "octubre no cambia");
  assert.equal(out.fixed.find((f) => f.id === "f2").bankAmount, 17, "lo no elegido sigue a medias");
  // Deshacer: vuelve exactamente a como estaba.
  const des = cli.convivenciaDeshacerCorte(out);
  assert.deepEqual(JSON.parse(JSON.stringify(des.fixed)), JSON.parse(JSON.stringify(s.fixed)));
});

t("(b) un grupo a medias no se borra: se cierra desde el corte", () => {
  const s = cli.convivenciaActivar(base({ shared: [{ id: "g1", name: "Casa", people: ["Yo", "Laura"], expenses: [{ desc: "x", amount: 10 }] }] }), { desde: "2026-12-01" });
  const out = cli.convivenciaCortarRepartos(s, [{ kind: "shared", id: "g1" }]);
  assert.equal(out.shared[0].cerradoDesde, "2026-12-01");
  assert.equal(out.shared[0].expenses.length, 1);
});

/* ---------- (c) Hogar este mes ---------- */
t("(c) Hogar este mes = recibos del hogar + sueltos del hogar − aportación del mes", () => {
  const s0 = cli.convivenciaActivar(base({ fixed: [movil, ytm, luz] }), { persona: "Laura", importe: 600, desde: "2026-12-01", cats: ["super", "hogar"], matcher: { texto: "LAURA GARCIA" } });
  let s = cli.convivenciaCortarRepartos(s0, [{ kind: "fixed", id: "f1" }, { kind: "fixed", id: "f2" }]);
  s = Object.assign({}, s, { fixed: s.fixed.map((f) => f.id === "f3" ? Object.assign({}, f, { hogar: true }) : f) });
  // Sin aportación aún: no se inventa, dice lo que falta.
  const exps = [
    fila(2026, 12, 4, 120, "Mercadona", "super"),
    fila(2026, 12, 6, 30, "IKEA", "hogar"),
    fila(2026, 12, 7, 50, "Cine", "ocio"),                         // no es del hogar
    fila(2026, 12, 8, 25, "Farmacia", "salud", { hogar: true }),    // marcado a mano
    fila(2026, 12, 9, 80, "Mercadona", "super", { hogar: false }),  // desmarcado a mano
    fila(2026, 11, 28, 90, "Mercadona", "super"),                  // antes del corte
  ];
  let h = cli.hogarDelMes(Object.assign({}, s, { expenses: exps }), 2026, 12);
  assert.equal(h.recibos, 30 + 17 + 60);
  assert.equal(h.sueltos, 120 + 30 + 25);
  assert.equal(h.gastos, 282);
  assert.equal(h.aporte, 0);
  assert.equal(h.falta, 600);
  assert.equal(h.coste, 282);
  // Llega el 2 de enero pero es la de diciembre (hogarMes), y otra parcial de diciembre.
  const conAporte = exps.concat([
    fila(2027, 1, 2, -500, "LAURA GARCIA", "hogar_aporte", { hogarMes: "2026-12" }),
    fila(2026, 12, 15, -100, "LAURA GARCIA", "hogar_aporte"),
  ]);
  h = cli.hogarDelMes(Object.assign({}, s, { expenses: conAporte }), 2026, 12);
  assert.equal(h.aporte, 600);
  assert.equal(h.aportes, 2);
  assert.equal(h.falta, 0);
  assert.equal(h.coste, 282 - 600, "te sobra: coste negativo");
  assert.equal(h.cubre, 100);
  // Un recibo del hogar ya cobrado de verdad cuenta por lo real, no dos veces.
  const conReal = conAporte.concat([fila(2026, 12, 5, 31.2, "MOVIL", "recibos", { reciboId: "f1" })]);
  assert.equal(cli.hogarDelMes(Object.assign({}, s, { expenses: conReal }), 2026, 12).recibos, +(31.2 + 17 + 60).toFixed(2));
  // Noviembre: sin convivencia, no hay tarjeta.
  assert.equal(cli.hogarDelMes(Object.assign({}, s, { expenses: conAporte }), 2026, 11), null);
});

t("(c) si sube el importe, el historial manda desde su mes", () => {
  const s = cli.convivenciaActivar(base(), { desde: "2026-12-01", importe: 600, historial: [{ desde: "2027-03-01", importe: 650 }] });
  assert.equal(cli.hogarDelMes(s, 2027, 2).esperado, 600);
  assert.equal(cli.hogarDelMes(s, 2027, 3).esperado, 650);
});


/* ---------- (d) «¿Es la aportación del hogar?» ---------- */
t("(d) pregunta por un ingreso que se le parece y no por la nómina ni por lo que ya entró solo", () => {
  const s = base({ convivencia: CONV });
  const porImporte = fila(2026, 12, 3, -600, "BIZUM DE PEPE", "ingreso");
  const porTexto = fila(2026, 12, 4, -450, "TRANSFERENCIA LAURA GARCIA", "ingreso");
  const nomina = fila(2026, 12, 5, -600, "NOMINA EMPRESA", "ingreso");
  const exacta = fila(2026, 12, 6, -600, "TRANSFERENCIA LAURA GARCIA", "ingreso");
  const ya = fila(2026, 12, 7, -600, "LAURA GARCIA", "hogar_aporte");
  assert.equal(cli.aporteHogarMes(s, porImporte), null, "el importe solo no la marca");
  assert.deepEqual(JSON.parse(JSON.stringify(cli.aporteHogarDuda(s, porImporte))), { mes: "2026-12", motivo: "texto" });
  assert.deepEqual(JSON.parse(JSON.stringify(cli.aporteHogarDuda(s, porTexto))), { mes: "2026-12", motivo: "importe" });
  assert.equal(cli.aporteHogarDuda(s, nomina), null);
  assert.equal(cli.aporteHogarMes(s, exacta), "2026-12");
  // La que casa entra sola por `aporteHogarMarca`; si sigue en «ingreso» es que entró por otra vía o él la
  // editó: se pregunta, nunca se cambia sola (fallo 01/12/2026).
  assert.deepEqual(JSON.parse(JSON.stringify(cli.aporteHogarDuda(s, exacta))), { mes: "2026-12", motivo: "ambos" });
  assert.equal(cli.aporteHogarDuda(s, ya), null);
  assert.equal(cli.aporteHogarDuda(base(), porImporte), null, "sin convivencia no pregunta");
  const conTodo = Object.assign({}, s, { expenses: [porImporte, porTexto, nomina, ya] });
  assert.deepEqual(cli.aporteHogarDudas(conTodo, 2026, 12).map((e) => e.id), [porTexto.id, porImporte.id]);
});

t("(d) «sí» la apunta con su mes y aprende el texto; «no» deja de preguntar", () => {
  const otro = fila(2026, 12, 3, -600, "BIZUM DE PEPE", "ingreso");
  const s = base({ convivencia: CONV, expenses: [otro] });
  const si = cli.aporteHogarConfirmar(s, otro.id);
  const e = si.expenses[0];
  assert.equal(e.category, "hogar_aporte");
  assert.equal(e.hogarMes, "2026-12");
  assert.equal(cli.hogarDelMes(si, 2026, 12).aporte, 600);
  assert.deepEqual(Array.from(si.convivencia.matcher.aprendidos), ["bizum de pepe"]);
  assert.equal(si.convivencia.matcher.texto, "LAURA GARCIA", "el texto configurado no se pisa");
  // El mes siguiente, la misma transferencia entra sola.
  assert.equal(cli.aporteHogarMes(si, fila(2027, 1, 15, -600, "BIZUM DE PEPE", "ingreso")), "2027-01");
  // Un texto genérico no se aprende (casaría cualquier transferencia).
  const gen = fila(2026, 12, 3, -600, "TRANSFERENCIA RECIBIDA", "ingreso");
  const s2 = cli.aporteHogarConfirmar(base({ convivencia: CONV, expenses: [gen] }), gen.id);
  assert.equal(s2.expenses[0].category, "hogar_aporte");
  assert.equal((s2.convivencia.matcher.aprendidos || []).length, 0);
  // «No»: ese movimiento ya no pregunta, y la fila no cambia.
  const no = cli.aporteHogarDescartar(s, otro.id);
  assert.equal(no.expenses[0], otro);
  assert.equal(cli.aporteHogarDuda(no, otro), null);
  assert.equal(cli.aporteHogarDudas(no, 2026, 12).length, 0);
});

/* ---------- (g) el caso real del 01/12: entró como traspaso y él la editó ---------- */
// 600 € en el banco del día a día, sin nombre («Movimiento»), en «traspaso» porque el servidor no conoce el
// hogar. Él la pasó a «ingreso» y la renombró «Recibo de Ana». Nombres inventados.
const CONV_ANA = { activa: true, persona: "Ana", importe: 600, desde: "2026-12-01", hasta: null, matcher: { tol: 0.15 }, cats: ["super"], historial: [] };
const llegada = (extra = {}) => fila(2026, 12, 1, -600, "Movimiento", "traspaso",
  Object.assign({ id: "tr600", obName: "Movimiento", source: "ob" }, extra));
const editada = () => llegada({ category: "ingreso", merchant: "Recibo de Ana", note: "lo de casa" });
function baseDos(expenses) {
  return base({ convivencia: CONV_ANA, expenses,
    accounts: [{ id: "a1", ent: "trade_republic", role: "diario", value: 2000 }, { id: "a2", ent: "sabadell", role: "fijos", value: 4000 }],
    settings: { expenseBanks: ["trade_republic"], profile: { fullName: "Juan Ejemplo" } } });
}
t("(g) una entrada en «traspaso» que no es un traspaso propio también pregunta", () => {
  const s = baseDos([llegada()]);
  assert.deepEqual(JSON.parse(JSON.stringify(cli.aporteHogarDuda(s, s.expenses[0]))), { mes: "2026-12", motivo: "texto" });
  assert.deepEqual(cli.aporteHogarDudas(s, 2026, 12).map((e) => e.id), ["tr600"]);
});
t("(g) la fila que él editó («Recibo de Ana», ingreso) pregunta aunque casen nombre e importe", () => {
  const s = baseDos([editada()]);
  assert.deepEqual(JSON.parse(JSON.stringify(cli.aporteHogarDuda(s, s.expenses[0]))), { mes: "2026-12", motivo: "ambos" });
});
t("(g) «sí» cambia la categoría de ESA fila: sin duplicar, con su nombre y su nota", () => {
  const s = baseDos([editada(), fila(2026, 12, 1, 0.85, "Super Ejemplo", "super")]);
  const si = cli.aporteHogarConfirmar(s, "tr600");
  assert.equal(si.expenses.length, 2, "no inserta otra fila");
  const e = si.expenses.find((x) => x.id === "tr600");
  assert.equal(e.category, "hogar_aporte");
  assert.equal(e.hogarMes, "2026-12");
  assert.equal(e.merchant, "Recibo de Ana", "respeta su nombre");
  assert.equal(e.note, "lo de casa", "y su nota");
  assert.equal(e.obName, "Movimiento");
  assert.equal(e.source, "ob", "misma fila de banco");
  assert.equal((si.convivencia.matcher.aprendidos || []).length, 0, "«Movimiento» es genérico: no se aprende");
  assert.equal(cli.aporteHogarDuda(si, e), null, "ya no pregunta");
  assert.equal(cli.hogarDelMes(si, 2026, 12).aporte, 600);
  // Desde la llegada sin editar (en traspaso), igual: misma fila, nada que aprender.
  const s2 = cli.aporteHogarConfirmar(baseDos([llegada()]), "tr600");
  assert.equal(s2.expenses.length, 1);
  assert.equal(s2.expenses[0].category, "hogar_aporte");
  assert.equal(s2.expenses[0].merchant, "Movimiento");
});
t("(g) un traspaso propio de 600 € entre sus bancos no pregunta", () => {
  const sale = fila(2026, 12, 1, 600, "TRANSFERENCIA A JUAN EJEMPLO", "traspaso", { id: "sal600", ent: "sabadell", status: "BOOK" });
  const entra = llegada({ status: "BOOK" });
  const s = baseDos([sale, entra]);
  assert.equal(cli.traspasoPropioDerivado(entra, s), true, "la pareja es suya");
  assert.equal(cli.aporteHogarDuda(s, entra), null);
});
t("(g) la persona casa por palabra completa: «Ana» no casa dentro de «Mariana»", () => {
  const s = baseDos([]);
  const otra = fila(2026, 12, 3, -450, "BIZUM DE MARIANA", "ingreso");
  assert.equal(cli.aporteHogarDuda(s, otra), null, "ni texto ni importe");
  assert.equal(cli.aporteHogarMes(s, fila(2026, 12, 3, -600, "TRANSFERENCIA DE MARIANA", "ingreso")), null, "no entra sola");
  assert.equal(cli.aporteHogarMes(s, fila(2026, 12, 3, -600, "TRANSFERENCIA DE ANA", "ingreso")), "2026-12");
});

/* ---------- (e) previsión en Plan ---------- */
t("(e) la previsión entra en Plan una vez, sigue al importe y no es nómina", () => {
  const s0 = base({ convivencia: CONV, flows: [{ id: "nom", kind: "income", name: "Nómina", amount: 2000, to: "trade_republic", when: "last" }] });
  let s = cli.convivenciaPrever(s0, "trade_republic");
  s = cli.convivenciaPrever(s, "trade_republic");
  const hog = s.flows.filter((f) => f.hogar);
  assert.equal(hog.length, 1, "una sola previsión");
  assert.equal(hog[0].kind, "income");
  assert.equal(hog[0].amount, 600);
  assert.equal(hog[0].to, "trade_republic");
  assert.deepEqual(cli.nominaFlowsOf(s).map((f) => f.id), ["nom"], "no es candidata a nómina");
  // Solo la acredita una fila de Aportación hogar, y a la nómina no.
  const aporte = fila(2026, 12, 2, -600, "LAURA GARCIA", "hogar_aporte");
  const ingreso = fila(2026, 12, 2, -600, "OTRA COSA", "ingreso");
  assert.equal(cli.flowFilaEncaja(hog[0], aporte), true);
  assert.equal(cli.flowFilaEncaja(hog[0], ingreso), false);
  assert.equal(cli.flowFilaEncaja(s.flows[0], aporte), false);
  // Cambiar el importe en Ajustes la actualiza; terminar la convivencia la quita.
  const sube = cli.convivenciaActivar(s, { importe: 650 });
  assert.equal(sube.flows.filter((f) => f.hogar)[0].amount, 650);
  const fin = cli.convivenciaTerminar(sube, "2027-06-30");
  assert.equal(fin.flows.filter((f) => f.hogar).length, 0);
  assert.equal(fin.flows.length, 1);
  assert.equal(cli.convivenciaQuitarPrevision(s).flows.length, 1);
});

/* ---------- (f) copia antes del corte ---------- */
const copias = [];
const nube = (falla) => ({ enabled: () => true, backupState: (uid, st) => { if (falla) return Promise.reject(new Error("x")); copias.push({ uid, st }); return Promise.resolve(); } });
{
  const s = base({ convivencia: CONV, _historyOwner: "u1", fixed: [{ id: "f1", name: "Luz", amount: 30, bankAmount: 60 }] });
  try {
    assert.equal(await cli.convivenciaCopiaAntes("u1", s, nube(false)), "ok");
    assert.equal(copias.length, 1);
    assert.equal(copias[0].st.fixed[0].bankAmount, 60, "la copia es del antes");
    assert.equal(await cli.convivenciaCopiaAntes("u2", s, nube(false)), "sin-nube", "estado de otra cuenta: no se copia");
    assert.equal(await cli.convivenciaCopiaAntes(null, s, nube(false)), "sin-nube");
    assert.equal(await cli.convivenciaCopiaAntes("u1", s, { enabled: () => false }), "sin-nube");
    await assert.rejects(cli.convivenciaCopiaAntes("u1", s, nube(true)));
    assert.equal(copias.length, 1);
    console.log("  ✓ (f) antes del corte se guarda copia del estado en la nube; sin nube no, y si falla se avisa");
  } catch (e) { fallos++; console.error(`  ✗ (f) copia antes del corte\n    ${e && e.message}`); }
}

if (fallos) { console.error(`hogar-aportacion: ${fallos} fallo(s)`); process.exit(1); }

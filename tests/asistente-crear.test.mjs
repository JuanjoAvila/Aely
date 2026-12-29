import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {loadPureLogic} from '../scripts/load-pure-logic.mjs';
import {FRASES} from './asistente-crear-frases.mjs';

/* Crear deudas y metas desde «Pregúntame» (es, en, ca).
   Datos 100% inventados: prueba la misma función pura que la pantalla (deudaNueva/deudaCrear y
   metaNueva/metaCrear), el flujo paso a paso, importes con importeLeido, tarjeta + Sí/No +
   Deshacer + botón de abrir, doble toque, cambio de estado y equivalencia al céntimo en saldo,
   Plan, presupuesto y patrimonio. */
const root = new URL('../', import.meta.url);
const source = f => fs.readFileSync(new URL(f, root), 'utf8').replaceAll('\r\n', '\n');
const js = JSON.parse(source('src/build-order.json')).map(f => source('src/modules/' + f)).join('\n');
const c = loadPureLogic(source('src/shell.html').replace('<!--MC_APP_SCRIPT-->', () => js));
const AHORA = Date.parse('2026-12-08T12:00:00+01:00');
c.Date = class extends Date { constructor(...a) { super(...(a.length ? a : [AHORA])); } static now() { return AHORA; } };
const desen = source('src/modules/14-v4-screens.js').match(/\nfunction reciboDesenlazar\([\s\S]*?\n\}\n/);
assert(desen, 'reciboDesenlazar sigue en 14-v4-screens.js');
vm.runInContext(desen[0], c);
vm.runInContext(source('src/lazy/asistente.js'), c, { filename: 'src/lazy/asistente.js' });
const api = c.MC_ASIST.api;
const copia = v => JSON.parse(JSON.stringify(v));
const cent = n => Math.round((Number(n) || 0) * 100);

let checks = 0;
const check = (n, fn) => { fn(); checks++; console.log('PASS ' + n); };
const checka = async (n, fn) => { await fn(); checks++; console.log('PASS ' + n); };

// Casa inventada para pruebas de dinero y flujos
const casaInventada = (extra = {}) => copia(Object.assign({
  _historyOwner: 'casa-norte-sintetica',
  accounts: [
    { id: 'c1', ent: 'sabadell', name: 'Cuenta corriente', value: 4200, role: 'ambos', spendFrom: true, bankUid: 'uid-c1' },
    { id: 'c2', ent: 'trade_republic', name: 'Ahorro', value: 1800, role: 'ahorro', bankUid: 'uid-c2' }
  ],
  settings: { expenseBanks: ['sabadell'], gTotalMode: 'net', reservaRules: [] },
  oneoffs: [], flows: [], deleted: [], bankTx: [], investments: [], assets: [], aportaciones: [], obAccounts: [],
  goals: [],
  debts: [],
  budget: 1400,
  fixed: [{ id: 'f1', name: 'Luz sintetica', amount: 85, freq: 'mes', day: 15, account: 'sabadell' }],
  expenses: [{
    id: '00000000-0000-4000-8000-000000000001', extId: 'e1', date: '2026-12-03', amount: 120,
    merchant: 'SUPERMERCADO EJEMPLO', obName: 'SUPERMERCADO EJEMPLO', ent: 'sabadell',
    category: 'supermercado', source: 'ob', status: 'BOOK'
  }]
}, extra));

// Resumen financiero al céntimo con funciones reales de la app
function fotoDinero(s) {
  const debtsBal = (s.debts || []).reduce((a, d) => a + cent(c.debtBalance(d)), 0);
  const accsBal = (s.accounts || []).reduce((a, x) => a + cent(x.value), 0);
  const planRes = c.planChargesMonth(s, 12, 2026, 8);
  const planCharges = Array.isArray(planRes) ? planRes : (planRes.items || planRes.charges || []);
  const planTotal = planCharges.reduce((a, x) => a + cent(x.amount), 0);
  const pending = c.pendingBillsSummary(s, 12, 2026, 8);
  const bud = c.dashboardBudgetStats(s);
  const nw = c.netWorthSeries(s);
  const lastNw = nw && nw.length ? nw[nw.length - 1] : null;
  return {
    saldoCuentas: accsBal,
    saldoDeudas: debtsBal,
    patrimonioNeto: accsBal - debtsBal,
    patrimonioSerie: lastNw ? cent(lastNw.net) : null,
    planCargosCount: planCharges.length,
    planTotal,
    pendienteCount: pending.count,
    pendienteTotal: cent(pending.total),
    presupuesto: cent(bud.budget),
    gastadoPresupuesto: cent(bud.against),
    quedaPresupuesto: cent(bud.remaining),
    metasCount: (s.goals || []).length,
    metasObjetivoTotal: (s.goals || []).reduce((a, g) => a + cent(g.target), 0),
    metasAhorradoTotal: (s.goals || []).reduce((a, g) => a + cent(g.saved), 0)
  };
}

// Mini-app con React real para probar asistente-ejecutor.js de punta a punta
async function app(estadoInicial) {
  const nada = () => {};
  const ctx = loadPureLogic(source('src/shell.html').replace('<!--MC_APP_SCRIPT-->', () => js));
  ctx.Date = class extends Date { constructor(...a) { super(...(a.length ? a : [AHORA])); } static now() { return AHORA; } };
  vm.runInContext(desen[0], ctx);
  ctx.React = { createElement: (type, props, ...hijos) => ({ type, props, hijos }) };
  let s = copia(estadoInicial || casaInventada());
  const red = [];
  ctx.fetch = (...a) => { red.push(['fetch', a]); throw new Error('sin red'); };
  ctx.cloud = { enabled: () => true, setExpenseRecibo: () => { red.push(['recibo']); return Promise.resolve(); }, setExpenseDeuda: () => { red.push(['deuda']); return Promise.resolve(); } };
  let confirmaciones = [];
  let respuestaConfirm = true;
  ctx.askConfirm = (opts) => {
    confirmaciones.push(opts);
    return Promise.resolve(typeof respuestaConfirm === 'function' ? respuestaConfirm(opts, s) : respuestaConfirm);
  };
  ctx.MC_ASIST = {
    st: { get current() { return s; } },
    set: (fn) => { s = typeof fn === 'function' ? fn(s) : fn; },
    setCat: nada,
    traspaso: nada
  };
  vm.runInContext(source('src/lazy/asistente.js'), ctx, { filename: 'src/lazy/asistente.js' });
  vm.runInContext(source('src/lazy/asistente-ejecutor.js'), ctx, { filename: 'src/lazy/asistente-ejecutor.js' });
  let ultimo = null;
  const ui = { vivo: () => true, pinta: (a) => { ultimo = a; } };
  const espera = () => new Promise(r => setTimeout(r, 40));
  return {
    ctx,
    get state() { return s; },
    setState(ns) { s = ns; },
    get red() { return red; },
    get confirmaciones() { return confirmaciones; },
    setConfirm(v) { respuestaConfirm = v; },
    ultimo: () => ultimo,
    pide: async (txt) => {
      const ok = ctx.MC_ASIST.api.responde(txt, ui);
      await espera();
      return ok;
    },
    espera
  };
}

check('UNA SOLA REGLA: deudaNueva y deudaCrear existen como funciones puras', () => {
  assert.equal(typeof c.deudaNueva, 'function', 'deudaNueva debe ser función pura');
  assert.equal(typeof c.deudaCrear, 'function', 'deudaCrear debe ser función pura');
  assert.equal(typeof c.deudaCuentaHabitual, 'function', 'deudaCuentaHabitual debe ser función pura');
  const s = casaInventada();
  const r = c.deudaNueva({ name: 'Mi hermano', value: 3000, monthly: 100, account: c.deudaCuentaHabitual(s) });
  assert(!r.error, 'deudaNueva sin error');
  assert.equal(r.debt.name, 'Mi hermano');
  assert.equal(r.debt.value, 3000);
  assert.equal(r.debt.monthly, 100);
  assert.equal(r.debt.apr, undefined, 'no inventa interés');
  assert.equal(r.debt.months, undefined, 'no inventa plazo');
  const s2 = c.deudaCrear(s, r.debt);
  assert.equal(s2.debts.length, 1);
  assert.equal(c.deudaCrear(s2, r.debt).debts.length, 1, 'idempotente por id');
});

check('frase completa crear deuda (es/en/ca) sin inventar nada', () => {
  const s = casaInventada();
  const rEs = api.interpreta('crea una deuda de 3.000 € con mi hermano, 100 al mes', s, AHORA);
  assert(rEs && rEs.propuesta && rEs.propuesta.herramienta === 'crearDeuda', 'propone crearDeuda en es');
  assert.equal(rEs.propuesta.args.form.value, 3000);
  assert.equal(rEs.propuesta.args.form.monthly, 100);
  assert.equal(rEs.propuesta.args.form.name, 'Mi hermano');
  assert.equal(rEs.propuesta.args.form.apr, '');
  assert.equal(rEs.propuesta.args.form.months, '');

  const rEn = api.interpreta('create a debt of 3,000 € with my brother, 100 a month', s, AHORA);
  assert(rEn && rEn.propuesta && rEn.propuesta.herramienta === 'crearDeuda', 'propone crearDeuda en en');
  assert.equal(rEn.propuesta.args.form.value, 3000);
  assert.equal(rEn.propuesta.args.form.monthly, 100);

  const rCa = api.interpreta('crea un deute de 3.000 € amb el meu germà, 100 al mes', s, AHORA);
  assert(rCa && rCa.propuesta && rCa.propuesta.herramienta === 'crearDeuda', 'propone crearDeuda en ca');
  assert.equal(rCa.propuesta.args.form.value, 3000);
  assert.equal(rCa.propuesta.args.form.monthly, 100);
});

check('frase completa crear meta (es/en/ca) con fecha futura junio', () => {
  const s = casaInventada();
  const rEs = api.interpreta('quiero ahorrar 1.200 € para un viaje en junio', s, AHORA);
  assert(rEs && rEs.propuesta && rEs.propuesta.herramienta === 'crearMeta', 'propone crearMeta en es');
  assert.equal(rEs.propuesta.args.form.target, 1200);
  assert.equal(rEs.propuesta.args.form.name, 'Viaje');
  assert.equal(rEs.propuesta.args.form.deadline, '2027-06');
  assert.equal(rEs.propuesta.args.form.monthly, 0);

  const rEn = api.interpreta('i want to save 1,200 € for a trip in june', s, AHORA);
  assert(rEn && rEn.propuesta && rEn.propuesta.herramienta === 'crearMeta', 'propone crearMeta en en');
  assert.equal(rEn.propuesta.args.form.target, 1200);
  assert.equal(rEn.propuesta.args.form.deadline, '2027-06');

  const rCa = api.interpreta('vull estalviar 1.200 € per a un viatge al juny', s, AHORA);
  assert(rCa && rCa.propuesta && rCa.propuesta.herramienta === 'crearMeta', 'propone crearMeta en ca');
  assert.equal(rCa.propuesta.args.form.target, 1200);
  assert.equal(rCa.propuesta.args.form.deadline, '2027-06');
});

check('peticiones corteses, preguntas reales y negaciones', () => {
  const s = casaInventada();
  // «¿Podría añadir una deuda?» es la misma petición
  for (const f of ['añádeme una deuda', '¿Podría añadir una deuda?', '¿Puedo crear una meta?', 'Could I add a debt?', 'Podria afegir un deute?']) {
    const r = api.interpreta(f, s, AHORA);
    assert(r && r.borrador, 'inicia flujo para: ' + f);
  }
  // Preguntas reales NO crean nada
  for (const f of ['¿cuánto debo?', '¿cómo va mi meta?', '¿cómo creo una meta?', 'how much do I owe?', 'how is my goal going?', 'quant dec?', 'com va la meva meta?']) {
    assert.equal(api.interpreta(f, s, AHORA), null, 'pregunta real devuelve null: ' + f);
  }
  // Negaciones NO crean nada
  for (const f of ['no añadas una deuda', 'no quiero crear una meta', "don't add a debt", 'no afegeixis un deute']) {
    const r = api.interpreta(f, s, AHORA);
    assert(!r || (!r.propuesta && !r.borrador), 'negación no crea ni abre flujo: ' + f);
  }
});

check('importes: 12.500 son doce mil quinientos y lo ilegible no se guarda', () => {
  const s = casaInventada();
  const r1 = api.interpreta('crea una deuda de 12.500 € para reforma, 250 al mes', s, AHORA);
  assert(r1 && r1.propuesta, 'acepta 12.500');
  assert.equal(r1.propuesta.args.form.value, 12500);
  assert.equal(r1.propuesta.args.form.monthly, 250);

  // Flujo paso a paso con importe mal escrito
  const p0 = api.interpreta('añádeme una deuda', s, AHORA);
  const p1 = api.interpreta('Reforma cocina', s, AHORA, p0.borrador);
  assert.equal(p1.borrador.paso, 'importe');
  const pMal = api.interpreta('12.3456', s, AHORA, p1.borrador);
  assert(pMal && pMal.borrador && pMal.borrador.paso === 'importe', 'no guarda importe mal escrito');
  assert.equal(pMal.borrador.datos.value, undefined);
  const pBien = api.interpreta('12.500 €', s, AHORA, pMal.borrador);
  assert.equal(pBien.borrador.datos.value, 12500);
  assert.equal(pBien.borrador.paso, 'cuota');
  const pCuotaMal = api.interpreta('mucho dinero', s, AHORA, pBien.borrador);
  assert.equal(pCuotaMal.borrador.paso, 'cuota', 'no guarda cuota ilegible');
  const pFin = api.interpreta('250 al mes', s, AHORA, pCuotaMal.borrador);
  assert(pFin && pFin.propuesta && pFin.propuesta.herramienta === 'crearDeuda');
  assert.equal(pFin.propuesta.args.form.value, 12500);
  assert.equal(pFin.propuesta.args.form.monthly, 250);
});

// Lo que ha entendido, con el mismo formato que `FRASES`.
const resumen = r => {
  if (!r) return 'NULL';
  const d = r.propuesta ? r.propuesta.args.form : (r.borrador && r.borrador.datos) || {};
  const n = (k, l) => d[k] != null && d[k] !== '' && (d[k] !== 0 || k === 'apr') ? ';' + l + d[k] : '';
  const cifras = n('value', 'v') + n('target', 't') + n('monthly', 'm') + n('months', 'p') + n('day', 'd') + n('apr', 'i') + n('deadline', 'f') + n('saved', 'a');
  return r.propuesta ? d.name + cifras : '?' + cifras.slice(1);
};
const conCambio = casaInventada({ fxRates: { USD: 0.9, GBP: 1.2 } });
const cadena = (frases, s = conCambio) => frases.reduce((r, f) => api.interpreta(f, s, AHORA, r && r.borrador), null);
const fila = (r, k) => r.propuesta.puntos.some(x => JSON.stringify(x).includes('"' + k + '"'));

for (const l of ['es', 'en', 'ca']) check('ES DINERO: ' + FRASES[l].length + ' frases en ' + l + ': la cifra dicha, o se pregunta', () => {
  assert(FRASES[l].length >= 100, 'al menos cien frases en ' + l);
  const mal = FRASES[l].map(([f, e]) => [f, e, resumen(api.interpreta(f, conCambio, AHORA))]).filter(x => x[1] !== x[2]);
  assert.deepEqual(mal, []);
});

check('ES DINERO: respuestas paso a paso, dictadas o con duda', () => {
  for (const [frases, e] of [
    [['añádeme una deuda', 'Coche', 'ocho mil', 'cien'], 'Coche;v8000;m100'],
    [['añádeme una deuda', 'Coche', '8 mil', '24 meses'], 'Coche;v8000;p24'],
    [['añádeme una deuda', 'Coche', '8 mil', '24'], '?v8000'],
    [['añádeme una deuda', 'Coche', '8 mil', 'en 24'], '?v8000'],
    [['añádeme una deuda', 'Coche 8000', '8000', '100'], 'Coche;v8000;m100'],
    [['añádeme una deuda', 'Coche 2019', '3k', '50'], 'Coche 2019;v3000;m50'],
    [['añádeme una deuda', 'Coche', '12 cuotas de 100 €'], 'Coche;v1200;m100;p12'],
    [['añádeme una deuda', 'Coche', '1000 dólares', '100'], 'Coche;v900;m100'],
    [['añádeme una deuda', 'Coche', '1000 pesos'], '?'],
    [['añádeme una deuda', 'Coche', '-500'], '?'],
    [['añádeme una deuda', 'Coche', '500', '0'], '?v500'],
    [['crea una meta', 'iPhone 16', '900'], 'iPhone 16;t900'],
    [['crea una meta iPhone 16 900 €', '900'], 'iPhone 16;t900'],
    [['create a debt', 'Car', 'five thousand', 'a hundred'], 'Car;v5000;m100'],
    [['crea un deute', 'Cotxe', 'cinc mil', 'cent'], 'Cotxe;v5000;m100']
  ]) assert.equal(resumen(cadena(frases)), e, frases.join(' / '));
});

check('ES DINERO: la tarjeta enseña el cambio de moneda, y sin tipo no guarda la cifra', () => {
  const f = 'crea una deuda de 1.000 dólares con Ana, 100 € al mes';
  const r = api.interpreta(f, conCambio, AHORA);
  assert.equal(r.propuesta.args.form.value, 900);
  assert(fila(r, 'as_p_cambio'), 'fila «Cambio» en la tarjeta');
  const sin = api.interpreta(f, casaInventada(), AHORA);
  assert(sin && !sin.propuesta && sin.frase.k === 'as_sin_cambio', 'sin tipo de cambio pregunta en euros');
  assert.equal(sin.borrador.datos.value, undefined);
});

check('ES DINERO: con el día ya pasado avisa, antes del «Sí», de que la cuota de este mes cuenta como pagada', () => {
  for (const f of ['deuda de 2.400 € del sofá a 24 meses el día 5', 'debt of €2,400 for the sofa over 24 months on day 5', 'deute de 2.400 € del sofà a 24 mesos el dia 5']) {
    const verbo = f.startsWith('debt') ? 'create a ' : f.startsWith('deute') ? 'crea un ' : 'crea una ';
    const r = api.interpreta(verbo + f, conCambio, AHORA);
    assert(fila(r, 'db_this_month'), 'avisa: ' + f);
    assert(!fila(api.interpreta(verbo + f.replace(/5$/, '20'), conCambio, AHORA), 'db_this_month'), 'con el día por llegar no avisa');
  }
});

check('cancelar en cualquier paso', () => {
  const s = casaInventada();
  const p0 = api.interpreta('añádeme una deuda', s, AHORA);
  const c0 = api.interpreta('cancelar', s, AHORA, p0.borrador);
  assert(c0 && c0.cancelar && !c0.borrador && !c0.propuesta, 'cancela en paso 1');
  const p1 = api.interpreta('Coche', s, AHORA, p0.borrador);
  const c1 = api.interpreta('cancel', s, AHORA, p1.borrador);
  assert(c1 && c1.cancelar && !c1.borrador, 'cancela en paso 2');
  const p2 = api.interpreta('5.000', s, AHORA, p1.borrador);
  const c2 = api.interpreta('cancel·lar', s, AHORA, p2.borrador);
  assert(c2 && c2.cancelar && !c2.borrador, 'cancela en paso 3');
});

await checka('ES DINERO: deuda por chat === deuda por pantalla al céntimo (campo a campo + saldo, Plan, presupuesto, patrimonio)', async () => {
  const base = casaInventada();
  // Camino 1: pantalla (deudaNueva + deudaCrear)
  const rPant = c.deudaNueva({ name: 'Mi hermano', value: 3000, monthly: 100, account: c.deudaCuentaHabitual(base) });
  const estadoPantalla = c.deudaCrear(copia(base), rPant.debt);

  // Camino 2: chat («Pregúntame»)
  const a = await app(base);
  a.setConfirm(true);
  await a.pide('crea una deuda de 3.000 € con mi hermano, 100 al mes');
  assert.equal(a.red.length, 0, 'cero llamadas de red');
  assert.equal(a.confirmaciones.length, 1, 'pidió confirmación');
  assert.equal(a.state.debts.length, 1, 'creó una deuda');
  assert.equal(a.ultimo().action, 'debts', 'ofrece botón para abrir Deudas');

  // Campo a campo (salvo id generado)
  const { id: _id1, ...dPant } = estadoPantalla.debts[0];
  const { id: _id2, ...dChat } = a.state.debts[0];
  assert.deepEqual(dChat, dPant, 'misma deuda campo a campo');

  // Dinero al céntimo
  assert.deepEqual(fotoDinero(a.state), fotoDinero(estadoPantalla), 'saldo, Plan, presupuesto y patrimonio iguales al céntimo');
});

await checka('ES DINERO: meta por chat === meta por pantalla al céntimo (campo a campo + saldo, Plan, presupuesto, patrimonio)', async () => {
  const base = casaInventada();
  // Camino 1: pantalla (metaNueva + metaCrear)
  const gPant = c.metaNueva({ name: 'Viaje', emoji: '🎯', target: 1200, saved: 0, deadline: '2027-06', monthly: 0 });
  const estadoPantalla = c.metaCrear(copia(base), gPant, null);

  // Camino 2: chat («Pregúntame»)
  const a = await app(base);
  a.setConfirm(true);
  await a.pide('quiero ahorrar 1.200 € para un viaje en junio');
  assert.equal(a.red.length, 0, 'cero llamadas de red');
  assert.equal(a.state.goals.length, 1, 'creó una meta');
  assert.equal(a.ultimo().action, 'goals', 'ofrece botón para abrir Metas');

  // Campo a campo (salvo id y _sync opId/createdAt)
  const limpiaMeta = g => { const o = copia(g); delete o.id; delete o._sync; if (o.marca) delete o.marca.id; return o; };
  assert.deepEqual(limpiaMeta(a.state.goals[0]), limpiaMeta(estadoPantalla.goals[0]), 'misma meta campo a campo');

  // Dinero al céntimo
  assert.deepEqual(fotoDinero(a.state), fotoDinero(estadoPantalla), 'saldo, Plan, presupuesto y patrimonio iguales al céntimo');
});

await checka('ejecutor: No no escribe; Sí escribe y Deshacer borra; doble toque crea una; cambio de estado frena', async () => {
  // 1. «No» no toca nada
  const a1 = await app();
  a1.setConfirm(false);
  await a1.pide('crea una deuda de 3.000 € con mi hermano, 100 al mes');
  assert.equal(a1.state.debts.length, 0);

  // 2. «Sí» crea y «Deshacer» borra
  const a2 = await app();
  a2.setConfirm(true);
  await a2.pide('quiero ahorrar 1.200 € para un viaje en junio');
  assert.equal(a2.state.goals.length, 1);
  assert(a2.ultimo().extra && a2.ultimo().extra.props['data-testid'] === 'asist-deshacer');
  a2.ultimo().extra.props.onClick();
  await a2.espera();
  assert.equal(a2.state.goals.length, 0, 'Deshacer borró la meta');

  // 2b. Dos toques en «Sí» crean una sola deuda
  const a2b = await app();
  let resConfirm = null;
  a2b.ctx.askConfirm = () => new Promise(resolve => { resConfirm = resolve; });
  a2b.ctx.MC_ASIST.api.responde('crea una deuda de 3.000 € con mi hermano, 100 al mes', { vivo: () => true, pinta: () => {} });
  resConfirm(true);
  resConfirm(true);
  await a2b.espera();
  assert.equal(a2b.state.debts.length, 1, 'dos toques en Sí crean una sola deuda');

  // 3. Cambio de estado entre tarjeta y «Sí»: no escribe
  const a3 = await app();
  a3.setConfirm((_opts, cur) => {
    // Otro dispositivo crea exactamente la misma deuda mientras la tarjeta está abierta
    const r = a3.ctx.deudaNueva({ name: 'Mi hermano', value: 3000, monthly: 100, account: 'sabadell' });
    a3.setState(a3.ctx.deudaCrear(cur, r.debt));
    return true;
  });
  await a3.pide('crea una deuda de 3.000 € con mi hermano, 100 al mes');
  assert.equal(a3.state.debts.length, 1, 'no duplicó la deuda al cambiar el estado');
  assert(a3.ultimo().phrase.includes('cambiado'), 'avisó de que cambió');
});

console.log(checks + ' checks OK');

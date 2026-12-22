import { assertEquals } from "jsr:@std/assert";
import { readWidgetRows, type WidgetDiag, snapshotConMotivo, widgetSnapshot, widgetStart, sinBloquear } from "./widget.ts";
import { bancoDeSource, claveComoLaApp, cuentaParaPresupuesto, esCargoDeRecibo, filasComoLaApp, inicioDeMesMs, ordinalDeSource, statsDelMes } from "../_shared/presupuesto.ts";

const now = Date.parse("2026-10-10T12:00:00Z"), start = inicioDeMesMs(now);
Deno.test("FIN15 revision1: referencia vacia o ajena a OB no fusiona dias", () => {
  for (const source of ["ob:caixabank#ref","ob:#refstable","manual:caixabank#refstable","wallet#refstable"]) {
    const a = {id:"a",fecha:"2026-10-08T21:59:00Z",importe:3.2,comercio:"Compra sintetica",source};
    const b = {...a,id:"b",fecha:"2026-10-09T10:00:00Z"};
    for (const rows of [[a,b],[b,a]]) assertEquals(filasComoLaApp(rows,[]),rows);
  }
});
Deno.test("FIN15 revision1: PDNG30 BOOK33 month y widget conservan primera fila", () => {
  const p = {id:"pending",fecha:"2026-10-08T21:59:00Z",importe:30,comercio:"Compra sintetica",cat:"otros",source:"ob:caixabank#refstable#pdng"};
  const b = {...p,id:"booked",fecha:"2026-10-09T10:00:00Z",importe:33,source:"ob:caixabank#refstable"};
  const trigger = {...b,id:"trigger",importe:0.01,source:"ob:trade_republic#refother"};
  const data = {budget:1000,accounts:[{ent:"caixabank",role:"diario",spendFrom:true}],settings:{expenseBanks:["caixabank"]},widgetPeriod:{v:2,nominas:[],noNominas:[],kind:"mes",start,anchor:"",scope:JSON.stringify([2,start,"mes","gasto",[[],[]],1000,["caixabank"],"caixabank"])}};
  for (const rows of [[p,b],[b,p]]) {
    assertEquals(statsDelMes(filasComoLaApp(rows,[]),data,start).spent,rows[0].importe);
    assertEquals(widgetSnapshot(data,[...rows,trigger],now,{id:"trigger",event:"revision1",key:"synthetic"})?.spent,rows[0].importe);
  }
});
Deno.test("FIN15: referencia estable entre dias cuenta una; distintas y lapidas conservan identidad", () => {
  const pending = {id:"pending",fecha:"2026-10-08T21:59:00Z",importe:3.2,comercio:"Compra sintetica",source:"ob:caixabank#refstable#pdng"};
  const booked = {...pending,id:"booked",fecha:"2026-10-09T10:00:00Z",source:"ob:caixabank#refstable"};
  for (const rows of [[pending,booked],[booked,pending]]) assertEquals(filasComoLaApp(rows,[]).length,1);
  const other = {...booked,source:"ob:caixabank#refother"};
  for (const rows of [[pending,other],[other,pending]]) assertEquals(filasComoLaApp(rows,[]).length,2);
  const slot = {...pending,source:pending.source+"#n2"};
  for (const rows of [[slot,booked],[booked,slot]]) assertEquals(filasComoLaApp(rows,["ob-absorbed|caixabank|stable|2"]),[booked]);
});
Deno.test("BOOK absorbido: lápida específica conserva superviviente, otras referencias y UUID remoto", () => {
  const kept = {id:"pending-uuid",fecha:"2026-10-10T12:00:00Z",importe:3.2,comercio:"Cafe sintetico",source:"ob:caixabank#refb1#prevrefp1"};
  const gone = {...kept,id:"cloud-book-uuid",fecha:"2026-10-10T12:00:00.001Z",source:"ob:caixabank#refb1#n2"};
  const key = "ob-absorbed|caixabank|b1|2";
  assertEquals(filasComoLaApp([kept,gone],[key]),[kept]);
  assertEquals(filasComoLaApp([{...gone,id:"another-uuid"}],[key]),[]);
  assertEquals(filasComoLaApp([{...gone,source:"ob:caixabank#refother#n2"}],[key]).length,1);
  assertEquals(filasComoLaApp([{...gone,source:"ob:sabadell#refb1#n2"}],[key]).length,1);
  assertEquals(filasComoLaApp([{...gone,source:"ob:caixabank#n2"}],[key]).length,1);
});
const rows = [
  { id: "before", fecha: "2026-10-02T10:00:00Z", importe: 30, cat: "super", source: "macrodroid", comercio: "Compra" },
  { id: "anchor", fecha: "2026-10-05T10:00:00Z", importe: -1000, cat: "ingreso", source: "ob:sabadell", comercio: "Nomina" },
  { id: "payment", fecha: "2026-10-10T10:00:00Z", importe: 5.45, cat: "super", source: "macrodroid", comercio: "Compra actual" },
  { id: "return", fecha: "2026-10-09T10:00:00Z", importe: -20, cat: "ingreso", source: "ob:sabadell", comercio: "Devolucion" },
];
function state(cycle = false) {
  const from = cycle ? Date.parse("2026-10-05T00:00:00+02:00") : start;
  const anchor = cycle ? claveComoLaApp(rows[1]) : "", kind = cycle ? "ciclo" : "mes";
  return { accounts: [{ ent: "trade_republic", role: "diario", spendFrom: true }, { ent: "sabadell", role: "fijos" }],
    settings: { budgetCycle: cycle }, budget: 100, deleted: [], reservaLog: [],
    widgetPeriod: { v: 2, kind, start: from, anchor, ...(cycle ? {} : { nominas: [], noNominas: [] }),
      // En el mes natural el alcance lleva qué ingresos grandes son nómina y cuáles no, en el hueco
      // del ancla: el nativo exige 8 elementos y descartaba un noveno (26/10/2026).
      scope: JSON.stringify([2, from, kind, cycle ? "neto" : "gasto", cycle ? anchor : [[], []], 100, ["trade_republic"], "trade_republic"]) } };
}
const payment = { id: "payment", event: "tr:synthetic", key: "synthetic-key" };
// El ciclo empieza a las 00:00 de Madrid del día del cobro, como `lastPaydayOf`.
const inicioDeDia = (fecha: string) => Date.parse(fecha.slice(0, 10) + "T00:00:00+02:00");

Deno.test("widget v2 mes natural y delta exacto; el contrato no copia Balance legacy", () => {
  const w = widgetSnapshot(state(), rows, now, payment)!;
  assertEquals(w.contract, 2); assertEquals(w.periodKind, "mes");
  assertEquals(w.spent, 35.45); assertEquals(w.shownDelta, 5.45); assertEquals(w.budgetLeft, 64.55);
});
Deno.test("widget v2 ciclo: excluye ancla, incluye ingreso de otro banco y conserva signo", () => {
  const s = state(true), w = widgetSnapshot(s, rows, now, payment)!;
  assertEquals(w.periodStart, s.widgetPeriod.start); assertEquals(w.periodKind, "ciclo");
  assertEquals(w.spent, 0); assertEquals(w.shownDelta, 0); assertEquals(w.scope, s.widgetPeriod.scope);
});
// Compra 100, devolución 20 y Bizum recibido 30: gastado 80 y han entrado 30 (regla del 21/12/2026).
const unaCifra = (devuelta: Record<string, unknown>) => [rows[1],
  { id: "payment", fecha: "2026-10-10T10:00:00Z", importe: 100, cat: "super", source: "macrodroid", comercio: "Compra sintetica" },
  { id: "devuelta", fecha: "2026-10-09T10:00:00Z", importe: -20, source: "macrodroid", ...devuelta },
  { id: "bizum", fecha: "2026-10-08T10:00:00Z", importe: -30, cat: "bizum", source: "macrodroid", comercio: "Bizum sintetico" }];
Deno.test("widget: lo gastado y lo que entra van aparte de lo comparado con el límite, en mes y en ciclo", () => {
  for (const cycle of [false, true]) {
    const w = widgetSnapshot(state(cycle), unaCifra({ cat: "super", comercio: "Compra sintetica" }), now, payment)!;
    assertEquals([w.gastado, w.entrado, w.spent, w.against, w.budgetLeft], [80, 30, 50, 50, 50], cycle ? "ciclo" : "mes");
    // Sin la compra, la devolución sola no deja lo gastado en negativo.
    assertEquals([w.gastadoDelta, w.entradoDelta, w.shownDelta], [80, 0, 50]);
  }
});
Deno.test("widget: qué es una devolución de compra lo dicen la categoría, el comercio o la lista de la app", () => {
  const cifras = (fila: Record<string, unknown>, lista?: string[], cycle = false, grandes?: string[]) => {
    const s = state(cycle), filas = unaCifra(fila), w = s.widgetPeriod as Record<string, unknown>;
    if (lista) w.devoluciones = lista;
    if (grandes) { w.grandes = grandes; const a = JSON.parse(s.widgetPeriod.scope); a[4] = [w.anchor, [], grandes]; w.scope = JSON.stringify(a); }
    const r = widgetSnapshot(s, filas, now, payment)!; return [r.gastado, r.entrado];
  };
  const muda = { cat: "otros", comercio: "Tienda sintetica" }, clave = claveComoLaApp(unaCifra(muda)[2]);
  assertEquals(cifras(muda), [100, 50]);
  assertEquals(cifras(muda, [clave]), [80, 30]);
  assertEquals(cifras(muda, ["otra-clave"]), [100, 50]);
  assertEquals(cifras({ cat: "otros", comercio: "Devolución Tienda sintetica" }), [80, 30]);
  for (const cat of ["ingreso", "bizum", "", undefined]) assertEquals(cifras({ cat, comercio: "Tienda sintetica" }), [100, 50]);
  // Vuelve dinero sin deshacer una compra: no baja lo gastado, lo diga la categoría o el comercio…
  for (const comercio of ["AEAT DEVOLUCION IRPF", "Devolución recibo sintético", "DEVOLUCION DE LA TRANSFERENCIA", "Recibo devuelto", "REEMBOLSO FONDO SINTETICO", "Devolución fianza"]) {
    for (const cat of ["tasas", "ingreso"]) assertEquals(cifras({ cat, comercio }), [100, 50], cat + " · " + comercio);
  }
  assertEquals(cifras({ cat: "otros", comercio: "TRANSFERENCIA DE TIENDA DEVOLUCION PEDIDO" }), [80, 30]);
  // …salvo que la app diga que el cargo que deshace contó. Y con «!» dice la que aquí parecería una compra y no lo es.
  const recibo = { cat: "ingreso", comercio: "DEVOLUCION RECIBO SINTETICO" }, tienda = { cat: "super", comercio: "Tienda sintetica" };
  assertEquals(cifras(recibo, [claveComoLaApp(unaCifra(recibo)[2])]), [80, 30]);
  assertEquals(cifras(tienda, ["!" + claveComoLaApp(unaCifra(tienda)[2])]), [100, 50]);
  // Un ingreso grande que la app apartó no baja lo gastado aunque la tienda lo parezca.
  assertEquals(cifras({ cat: "super", comercio: "Tienda sintetica" }, undefined, true, [claveComoLaApp(unaCifra({ cat: "super", comercio: "Tienda sintetica" })[2])]), [100, 30]);
});
// Un recibo que contó y vuelve al banco: con la app cerrada, el widget seguía diciendo 40 € gastados de algo ya devuelto.
Deno.test("widget: un recibo devuelto baja lo gastado solo si deshace un cargo que contó, sin esperar a la app", () => {
  const cargo = { id: "cargo", fecha: "2026-10-07T10:00:00Z", importe: 40, cat: "luz", source: "ob:trade_republic", comercio: "RECIBO COMPAÑIA SINTETICA" };
  const vuelve = { id: "payment", fecha: "2026-10-09T10:00:00Z", importe: -40, cat: "ingreso", source: "ob:trade_republic", comercio: "DEVOLUCION RECIBO COMPAÑIA SINTETICA" };
  const gastado = (c: Record<string, unknown>, v: Record<string, unknown> = {}, cycle = false, lista?: string[]) => {
    const s = state(cycle), w = s.widgetPeriod as Record<string, unknown>; if (lista) w.devoluciones = lista;
    const r = widgetSnapshot(s, [rows[1], { ...cargo, ...c }, { ...vuelve, ...v }], now, payment)!; return [r.gastado, r.gastadoDelta, r.entrado];
  };
  for (const cycle of [false, true]) {
    const nada = [40, 0, 40];
    assertEquals(gastado({}, {}, cycle), [0, -40, 0], "mismo banco e importe");
    assertEquals(gastado({ importe: 40.01 }, {}, cycle), [40.01, 0, 40], "otro importe");
    assertEquals(gastado({ fecha: "2026-10-10T10:00:00Z" }, {}, cycle), nada, "el cargo es posterior");
    assertEquals(gastado({ source: "macrodroid" }, {}, cycle), [0, -40, 0], "el mismo banco escrito de otra forma");
    assertEquals(gastado({ source: "manual" }, {}, cycle), nada, "un gasto igual apuntado a mano, sin banco");
    assertEquals(gastado({ source: "manual:sabadell" }, {}, cycle), [0, 0, 40], "de otro banco, que no cuenta");
    // En Mi ciclo entra dinero de cualquier banco: el recibo del que no es de diario no contó, y al volver no resta.
    assertEquals(gastado({ source: "ob:sabadell" }, { source: "ob:sabadell" }, cycle).slice(0, 2), [0, 0], "cargo y vuelta en el otro banco");
    assertEquals(widgetSnapshot(state(cycle), [rows[1], { ...cargo, id: "otra", importe: 100 }, { ...cargo, source: "ob:sabadell" },
      { ...vuelve, source: "ob:sabadell" }], now, payment)!.gastado, 100, "y no baja lo gastado en el de diario");
    assertEquals(gastado({ source: "ob:trade_republic~recibo.r1" }, {}, cycle), [0, 0, 40], "un recibo del Plan nunca contó");
    // La app, que ve la nota y el Plan, manda en los dos sentidos.
    const clave = claveComoLaApp(vuelve);
    assertEquals(gastado({}, {}, cycle, ["!" + clave]), nada, "la app dice que no");
    assertEquals(gastado({ importe: 41 }, {}, cycle, [clave]), [1, -40, 0], "la app dice que sí");
  }
});
// Si la nómina se retrasa el ciclo sigue abierto: el límite no puede subir lo que cuesta la cuota al pasar un mes.
Deno.test("widget: con la nómina retrasada, la cuota restada del presupuesto sigue bajando el límite a la web que sigue esa regla", () => {
  const tarde = Date.parse("2026-11-08T12:00:00Z"), hoy = { ...rows[2], fecha: "2026-11-08T10:00:00Z" };
  const con = (reglas: unknown, limite: number, restarPres = true, nomina = rows[1]) => {
    const s = state(true) as Record<string, unknown>, ancla = claveComoLaApp(nomina), abre = inicioDeDia(nomina.fecha);
    s.debts = [{ id: "d1", value: 200, monthly: 20, months: 10, day: 20, asOf: 2026 * 12 + 9, restarPres }];
    s.widgetPeriod = { v: 2, reglas, kind: "ciclo", start: abre, anchor: ancla, scope: JSON.stringify([2, abre, "ciclo", "neto", ancla, limite, ["trade_republic"], "trade_republic"]) };
    const diag: WidgetDiag = {}, foto = widgetSnapshot(s, [nomina, hoy], tarde, payment, undefined, diag);
    return [foto && foto.budget, foto && foto.budgetLeft, diag.motivo, JSON.parse(String(diag.edgeScope))[5]];
  };
  assertEquals(con(313, 80), [80, 74.55, "ok", 80]);
  assertEquals(con(314, 80), [80, 74.55, "ok", 80], "una web posterior también la sigue");
  assertEquals(con(313, 100), [null, null, "alcance-distinto", 80]);
  assertEquals(con(313, 80, false), [null, null, "alcance-distinto", 100], "sin el interruptor no hay cuota que restar");
  // La web anterior dejaba de restarla: ni se le corrige el límite ni se da por bueno el que tenía antes de pasar el mes.
  for (const reglas of [undefined, null, 312, "ayer"]) {
    assertEquals(con(reglas, 100), [100, 94.55, "ok", 100], "sin la regla: " + reglas);
    assertEquals(con(reglas, 80), [null, null, "alcance-distinto", 100], "sin la regla: " + reglas);
  }
  // Y si la nómina entró el día 1, el ciclo empieza donde el mes: al pasar al siguiente se tomaba por un mes cerrado.
  assertEquals(con(313, 80, true, { ...rows[1], fecha: "2026-10-01T10:00:00Z" }), [80, 74.55, "ok", 80], "ciclo que abre el día 1");
});
// Un ciclo toca dos meses: al llegar el día 1 del mes de la primera cuota se restaba también la del anterior, que no existe.
Deno.test("widget: el límite no baja por la cuota de un mes anterior a la primera, si la web sigue esa regla", () => {
  const oct = 2026 * 12 + 9, base = { id: "d1", value: 200, monthly: 20, months: 10, day: 20, asOf: oct + 1, restarPres: true };
  const con = (previas: unknown, limite: number, deuda: Record<string, unknown> = {}, hoy = "2026-11-02T10:00:00Z", cycle = true) => {
    const s = state(cycle) as Record<string, unknown>, w = s.widgetPeriod as Record<string, unknown>, diag: WidgetDiag = {};
    if (!cycle) w.start = Date.parse("2026-11-01T00:00:00+01:00");
    const alcance = JSON.parse(String(w.scope)); alcance[1] = w.start; alcance[5] = limite;
    s.debts = [{ ...base, ...deuda }]; s.widgetPeriod = { ...w, scope: JSON.stringify(alcance), ...(previas === undefined ? {} : { previas }) };
    // Las deudas miran el reloj de verdad: sin fijarlo, este ciclo ya estaría cerrado.
    const ahora = Date.parse(hoy) + 5e3, reloj = Date.now; Date.now = () => ahora;
    let foto; try { foto = widgetSnapshot(s, [rows[1], { ...rows[2], fecha: hoy }], ahora, payment, undefined, diag); } finally { Date.now = reloj; }
    return [foto && foto.budget, foto && foto.budgetLeft, diag.motivo, JSON.parse(String(diag.edgeScope))[5]];
  };
  const entero = [100, 94.55, "ok", 100], menosUna = [80, 74.55, "ok", 80];
  assertEquals(con([], 100), entero, "la de octubre no se debe");
  assertEquals(con([], 100, {}, "2026-10-31T22:59:00Z"), entero, "y un minuto antes de noviembre decía lo mismo");
  assertEquals(con([], 80), [null, null, "alcance-distinto", 100]);
  assertEquals(con([], 80, { day: 3 }), menosUna, "la primera, si cae en este ciclo, una vez");
  // Reanclada después de cobrada: la app vio el cargo y lo dice. Vale para esa deuda y ese mes.
  assertEquals(con(["d1|" + oct], 80), menosUna, "un cargo la pagó");
  for (const otra of ["d2|" + oct, "d1|" + (oct - 1), "d1", null]) assertEquals(con([otra], 100), entero, "no es esa: " + otra);
  // Lo que ya había empezado, o no se sabe cuándo empezó, cuenta como siempre.
  for (const d of [{ asOf: oct }, { asOf: oct - 4 }, { asOf: undefined }, { months: null }]) assertEquals(con([], 80, d), menosUna, JSON.stringify(d));
  assertEquals(con([], 100, { asOf: oct - 12 }), entero, "y la que ya acabó, no");
  // La web anterior la restaba, y se le responde con su regla. En el mes natural no cambia nada.
  for (const previas of [undefined, null, "d1|" + oct]) assertEquals(con(previas, 80), menosUna, "sin la lista: " + previas);
  for (const previas of [undefined, []]) assertEquals(con(previas, 80, {}, undefined, false), menosUna, "mes natural");
});
// Con dos sueldos en casa el segundo entra con la app cerrada: es del mismo ciclo, y cada compra se quedaba sin foto.
Deno.test("widget: otro sueldo a diez días o menos ni abre ciclo ni da margen; más tarde puede ser otro ciclo", () => {
  const hoy = Date.parse("2026-10-17T12:00:00Z"), pago = { ...rows[2], fecha: "2026-10-17T10:00:00Z" };
  const con = (extra: Record<string, unknown> = {}, reglas: unknown = 313, vista = false, esElPago = false) => {
    const s = state(true), w = s.widgetPeriod as Record<string, unknown>, diag: WidgetDiag = {};
    const fila = { id: esElPago ? "payment" : "otro", fecha: "2026-10-09T10:00:00Z", importe: -900, cat: "ingreso", source: "ob:sabadell", comercio: "NOMINA OTRA SINTETICA", ...extra };
    w.reglas = reglas; if (vista) w.noAnclas = [claveComoLaApp(fila)];
    const foto = widgetSnapshot(s, [rows[1], fila, ...(esElPago ? [{ ...pago, id: "antes" }] : [pago])], hoy, payment, undefined, diag);
    return [diag.motivo, foto && foto.gastado, foto && foto.entrado, foto && foto.budgetLeft];
  };
  const mismo = ["ok", 5.45, 0, 94.55], otro = ["ancla-posterior", null, null, null], duda = ["ingreso-sin-decidir", null, null, null];
  assertEquals(con(), mismo, "cuatro días después");
  assertEquals(con({ fecha: "2026-10-15T10:00:00Z" }), mismo, "diez justos");
  assertEquals(con({ fecha: "2026-10-15T10:00:01Z" }), otro, "pasados los diez");
  assertEquals(con({ fecha: "2026-10-05T10:00:00Z" }), mismo, "a la vez que la que abre");
  assertEquals(con({ fecha: "2026-10-05T07:00:00Z" }), mismo, "antes que ella, el mismo día");
  assertEquals(con({}, 313, false, true), mismo, "el aviso es el de la propia nómina");
  // Sin decir que es una nómina no se adivina si da margen, pero no se confunde con otro ciclo.
  assertEquals(con({ comercio: "Empresa sintetica" }), duda);
  assertEquals(con({ comercio: "Empresa sintetica", fecha: "2026-10-05T07:00:00Z" }), duda);
  assertEquals(con({ comercio: "Empresa sintetica", fecha: "2026-10-16T10:00:00Z" }), otro);
  // Lo que nunca es un cobro no estorba: menos de 200 €, un Bizum, un traspaso o un posible repetido.
  assertEquals(con({ importe: -199.99 }), ["ok", 5.45, 199.99, 100]);
  assertEquals(con({ cat: "bizum" }), ["ok", 5.45, 900, 100]);
  assertEquals(con({ comercio: "Empresa sintetica", cat: "traspaso" }), mismo);
  assertEquals(con({ comercio: "Empresa sintetica", source: "ob:sabadell#dup" }), mismo);
  assertEquals(con({ comercio: "Empresa sintetica" }, 313, true), ["ok", 5.45, 900, 100], "lo que la app ya miró no se vuelve a decidir");
  // La web anterior: cualquier ingreso grande posterior podía ser la nómina nueva.
  for (const reglas of [null, 312]) {
    assertEquals(con({}, reglas), otro, "sin la regla: " + reglas);
    assertEquals(con({ comercio: "Empresa sintetica" }, reglas), otro, "sin la regla: " + reglas);
    assertEquals(con({ fecha: "2026-10-05T10:00:00Z" }, reglas), ["ok", 5.45, 900, 100], "a la vez que la que abre, como hasta ahora");
  }
});
Deno.test("widget: la nómina que trae un reembolso de gastos es la nómina", () => {
  const s = state(), w = widgetSnapshot(s, unaCifra({ cat: "ingreso", comercio: "NOMINA SINTETICA REEMBOLSO GASTOS", importe: -900 }), now, payment)!;
  assertEquals([w.gastado, w.entrado], [100, 30]);
});
Deno.test("widget v2 no afirma scope cambiado, ancla ausente, futuro ni ciclo caducado", () => {
  const s = state(true);
  assertEquals(widgetSnapshot({ ...s, budget: 90 }, rows, now, payment), null);
  assertEquals(widgetSnapshot(s, rows.filter(r => r.id !== "anchor"), now, payment), null);
  assertEquals(widgetSnapshot(s, rows.map(r => r.id === "anchor" ? { ...r, cat: "bizum" } : r), now, payment), null);
  assertEquals(widgetSnapshot(state(), [], now, payment), null);
  assertEquals(widgetSnapshot(state(), rows.filter(r => r.id !== "payment"), now, payment), null);
  assertEquals(widgetStart(s, now + 46 * 86400000), null);
  assertEquals(widgetStart({ ...s, settings: { budgetCycle: false } }, now), null);
  assertEquals(widgetSnapshot(s, rows.concat([{ ...rows[1], id: "new-anchor", fecha: "2026-10-09T10:00:00Z" }]), now, payment), null);
  assertEquals(widgetSnapshot(s, rows.concat([{ ...rows[1], id: "same-day-anchor", importe: -900, fecha: "2026-10-05T11:00:00Z" }]), now, payment), null);
  assertEquals(widgetSnapshot(s, rows.concat([{ ...rows[3], id: "large-bizum", importe: -300, cat: "bizum" }]), now, payment)?.spent, 0);
  const w = widgetSnapshot(s, rows.concat([{ ...rows[2], id: "future", fecha: "2026-10-11T10:00:00Z", importe: 500 }]), now, payment)!;
  assertEquals(w.spent, 0);
});

Deno.test("widget v2 exige conteo exacto y todas las páginas con identidades únicas", async () => {
  const data = Array.from({ length: 1005 }, (_, i) => ({ ...rows[2], id: "synthetic-" + i }));
  function db(bad = "") {
    let from = 0, to = 0, pages = 0;
    const api = { select: () => api, eq: () => api, gte: () => api, order: () => api,
      range: (a: number, b: number) => {
        // Sin la guarda de página parcial el lector repetiría páginas vacías sin acabar.
        // El doble aborta esa regresión como fallo del test, sin dejar colgado el runner.
        if (++pages > 3) throw new Error("widget leyó páginas sin progreso ni rechazo");
        from = a; to = b; return api;
      },
      then: (resolve: (x: unknown) => unknown) => Promise.resolve(resolve({
        data: bad === "truncated" ? data.slice(from, from + 1) : bad === "duplicate" && from > 0 ? data.slice(0,5) : data.slice(from, to + 1),
        count: bad === "count" ? null : bad === "changed" && from > 0 ? 1006 : data.length,
        error: bad === "error" ? { message: "synthetic" } : null,
      })) };
    return { from: () => api };
  }
  assertEquals((await readWidgetRows(db(), "synthetic", start))?.length, 1005);
  for (const bad of ["truncated", "duplicate", "count", "changed", "error"])
    assertEquals(await readWidgetRows(db(bad), "synthetic", start), null);
});
Deno.test("widget v2 respeta lápidas, posibles duplicados y reservas; estado legacy no inventa v2", () => {
  const s = state();
  assertEquals(widgetSnapshot({ ...s, widgetPeriod: undefined }, rows, now, payment), null);
  const w = widgetSnapshot({ ...s, deleted: [claveComoLaApp(rows[0])] }, rows.concat([
    { ...rows[2], id: "dup", importe: 90, source: "ob:trade_republic#dup" },
  ]), now, payment)!;
  assertEquals(w.spent, 5.45);
  assertEquals(widgetSnapshot({ ...s, reservaLog: [{ date: "2026-10-07", amount: 10 }] }, rows, now, payment), null);
});

Deno.test("widget v2 distingue presupuesto ausente de todo reservado, como el scope de Inicio", () => {
  const s = state(), scope = JSON.parse(s.widgetPeriod.scope);
  scope[5] = null;
  const noBudget = { ...s, budget: 0, widgetPeriod: { ...s.widgetPeriod, scope: JSON.stringify(scope) } };
  assertEquals(widgetSnapshot(noBudget, rows, now, payment)?.spent, 35.45);
  assertEquals(widgetSnapshot(noBudget, rows, now, payment)?.budgetLeft, -1);
  const c = state(true), reservedScope = JSON.parse(c.widgetPeriod.scope); reservedScope[5] = 0;
  const reserved = { ...c, reservaLog: [{ date: "2026-10-07", amount: 100 }],
    widgetPeriod: { ...c.widgetPeriod, scope: JSON.stringify(reservedScope) } };
  assertEquals(widgetSnapshot(reserved, rows, now, payment)?.budgetLeft, 0);
});

Deno.test("apuntes iguales con ordinal: filas separadas, mismo banco limpio también en el histórico", () => {
  // Cinco bizums iguales del día viajan como «#n2…#n5»: el servidor los separa como la app.
  const iguales = [1, 2, 3, 4, 5].map((n) => ({ id: "b" + n, fecha: "2026-10-03T10:00:00.00" + (n - 1) + "Z", importe: -12, cat: "ingreso",
    source: "ob:trade_republic" + (n > 1 ? "#n" + n : ""), comercio: "Movimiento" }));
  assertEquals(filasComoLaApp(iguales, []).length, 5);
  assertEquals(filasComoLaApp(iguales, [claveComoLaApp(iguales[2])]).length, 4);
  // El histórico lleva las mismas marcas: hasta el 12/10/2026 devolvía «trade_republic#n2».
  assertEquals(bancoDeSource("ob-hist:trade_republic#n2"), "trade_republic");
  assertEquals(bancoDeSource("ob-hist:trade_republic#dup#n3"), "trade_republic");
  assertEquals(bancoDeSource("ob:sabadell~recibo.r1#n2"), "sabadell");
  assertEquals(bancoDeSource("ob:sabadell~deuda.d1#dup"), "sabadell");
  assertEquals(ordinalDeSource("ob-hist:sabadell~recibo.r1#dup#n4"), 4);
  assertEquals(ordinalDeSource("manual"), 1);
});

Deno.test("el cargo de un recibo del Plan no cuenta, con el banco ya leído limpio, y sin la marca sí", () => {
  const ents = ["sabadell"], fila = (source: string) => ({ id: "r", fecha: "2026-10-05T10:00:00Z", importe: 50, cat: "recibos", source, comercio: "Comunidad" });
  for (const s of ["ob:sabadell~recibo.com", "ob-hist:sabadell~recibo.com", "ob:sabadell~recibo.com#n2", "ob-hist:sabadell~recibo.com#dup#n3"]) {
    assertEquals(esCargoDeRecibo(s), true, s);
    assertEquals(cuentaParaPresupuesto(fila(s), ents), false, s);
  }
  for (const s of ["ob:sabadell", "ob-hist:sabadell#n2", "manual:sabadell"]) {
    assertEquals(esCargoDeRecibo(s), false, s);
    assertEquals(cuentaParaPresupuesto(fila(s), ents), true, s);
  }
  assertEquals(esCargoDeRecibo("macrodroid"), false);
});

/* Mes natural: gasto menos ingresos SIN la nómina (decisión del dueño, 26/10/2026). Su mes con
   importes sintéticos: 1.922,19 de gasto, 485,72 recibidos, límite 1.500 → 63,53 por debajo. */
Deno.test("mes natural: los ingresos devuelven margen salvo la nómina; ingreso dudoso sin foto", () => {
  const oct = [
    { id: "g1", fecha: "2026-10-03T10:00:00Z", importe: 1200, cat: "super", source: "macrodroid", comercio: "Compra" },
    { id: "g2", fecha: "2026-10-08T10:00:00Z", importe: 722.19, cat: "ocio", source: "macrodroid", comercio: "Ocio" },
    { id: "i1", fecha: "2026-10-06T10:00:00Z", importe: -400, cat: "bizum", source: "macrodroid", comercio: "Bizum cena" },
    { id: "i2", fecha: "2026-10-07T10:00:00Z", importe: -85.72, cat: "ingreso", source: "macrodroid", comercio: "Devolucion" },
    { id: "payment", fecha: "2026-10-10T10:00:00Z", importe: 2, cat: "super", source: "macrodroid", comercio: "Cafe" },
  ];
  const lists = (nominas: string[], noNominas: string[]) => {
    const scope = JSON.stringify([2, start, "mes", "gasto", [nominas.slice().sort(), noNominas.slice().sort()], 1500, ["trade_republic"], "trade_republic"]);
    return { ...state(), budget: 1500, widgetPeriod: { v: 2, kind: "mes", start, anchor: "", scope, nominas, noNominas } };
  };
  const w = widgetSnapshot(lists([], []), oct, now, payment)!;
  assertEquals(w.spent, 1438.47); assertEquals(w.against, 1438.47); assertEquals(w.budgetLeft, 61.53); assertEquals(w.shownDelta, 2);
  // La nómina que la app ya apartó (por concepto o por Plan) no mueve nada aunque el comercio no lo diga.
  const nomina = { id: "nom", fecha: "2026-10-09T08:00:00Z", importe: -3333, cat: "ingreso", source: "macrodroid", comercio: "Empresa SL" };
  assertEquals(widgetSnapshot(lists([claveComoLaApp(nomina)], []), [...oct, nomina], now, payment)?.budgetLeft, 61.53);
  // Si la app dijo que NO es nómina, devuelve margen; y el margen no pasa del límite.
  assertEquals(widgetSnapshot(lists([], [claveComoLaApp(nomina)]), [...oct, nomina], now, payment)?.budgetLeft, 1500);
  assertEquals(widgetSnapshot(lists([], [claveComoLaApp(nomina)]), [...oct, nomina], now, payment)?.against, 0);
  // Llega con la app cerrada: con «nómina» en el comercio se aparta; sin él, no se adivina.
  const llega = { ...nomina, comercio: "NÓMINA EMPRESA SL" };
  assertEquals(widgetSnapshot(lists([], []), [...oct, llega], now, payment)?.budgetLeft, 61.53);
  assertEquals(widgetSnapshot(lists([], []), [...oct, nomina], now, payment), null);
  // Un ingreso grande de un banco que no es de gasto diario no cuenta ni bloquea.
  assertEquals(widgetSnapshot(lists([], []), [...oct, { ...nomina, source: "ob:sabadell" }], now, payment)?.budgetLeft, 61.53);
  // Devolución de una compra con la misma referencia: dos filas por el signo, resta una vez.
  const compra = { id: "c", fecha: "2026-10-04T10:00:00Z", importe: 250, cat: "ropa", source: "ob:trade_republic#refR1", comercio: "Tienda" };
  const devol = { ...compra, id: "d", fecha: "2026-10-05T10:00:00Z", importe: -250 };
  assertEquals(widgetSnapshot(lists([], [claveComoLaApp(devol)]), [...oct, compra, devol], now, payment)?.against, 1438.47);
  // Listas escritas pero alcance sin ellas, o con ellas al final (la web 4.26.184/185, que el
  // nativo descartaba): no casa con ninguna web, sin foto.
  const mezcla = lists([], []), partes = JSON.parse(mezcla.widgetPeriod.scope);
  mezcla.widgetPeriod.scope = JSON.stringify([...partes.slice(0, 4), "", ...partes.slice(5)]);
  assertEquals(widgetSnapshot(mezcla, oct, now, payment), null);
  const nueve = lists([], []);
  nueve.widgetPeriod.scope = JSON.stringify([...partes.slice(0, 4), "", ...partes.slice(5), [[], []]]);
  assertEquals(widgetSnapshot(nueve, oct, now, payment), null);
  // El alcance que acepta tiene los 8 elementos que exige el nativo.
  assertEquals(JSON.parse(String(w.scope)).length, 8);
});

/* Los DOS alcances (R1 de la revisión, 26/10/2026): mientras convivan la web anterior y la nueva,
   cada una recibe la cifra que pinta su Inicio, y desplegar ingest antes o después no deja a nadie
   sin foto. La web anterior escribe 8 elementos y sin listas, y compara el gasto bruto. */
Deno.test("mes natural: la web anterior (alcance de 8, sin listas) recibe su bruto; la nueva, el neto sin nómina", () => {
  const oct = [
    { id: "g1", fecha: "2026-10-03T10:00:00Z", importe: 1200, cat: "super", source: "macrodroid", comercio: "Compra" },
    { id: "g2", fecha: "2026-10-08T10:00:00Z", importe: 722.19, cat: "ocio", source: "macrodroid", comercio: "Ocio" },
    { id: "i2", fecha: "2026-10-07T10:00:00Z", importe: -485.72, cat: "ingreso", source: "macrodroid", comercio: "Devolucion" },
    { id: "nom", fecha: "2026-10-09T08:00:00Z", importe: -3333, cat: "ingreso", source: "macrodroid", comercio: "Empresa SL" },
    { id: "payment", fecha: "2026-10-10T10:00:00Z", importe: 2, cat: "super", source: "macrodroid", comercio: "Cafe" },
  ];
  const base = [2, start, "mes", "gasto", "", 1500, ["trade_republic"], "trade_republic"];
  const vieja = { ...state(), budget: 1500, widgetPeriod: { v: 2, kind: "mes", start, anchor: "", scope: JSON.stringify(base) } };
  const w = widgetSnapshot(vieja, oct, now, payment)!;
  // Bruto, como el Inicio de esa web: ni la devolución ni la nómina restan, y la nómina sin
  // palabra no bloquea (esa web no decide nóminas).
  assertEquals(w.spent, 1924.19); assertEquals(w.against, 1924.19); assertEquals(w.budgetLeft, 0); assertEquals(w.shownDelta, 2);
  const nueva = { ...state(), budget: 1500, widgetPeriod: { v: 2, kind: "mes", start, anchor: "", nominas: [claveComoLaApp(oct[3])], noNominas: [claveComoLaApp(oct[2])],
    scope: JSON.stringify([...base.slice(0, 4), [[claveComoLaApp(oct[3])], [claveComoLaApp(oct[2])]], ...base.slice(5)]) } };
  const n = widgetSnapshot(nueva, oct, now, payment)!;
  assertEquals(n.spent, 1438.47); assertEquals(n.budgetLeft, 61.53);
});

/* Recibos del Plan y aportaciones a meta (R6): fuera del presupuesto también en ingest, como
   `cuentaParaPresupuesto`. En el mes, gasto e ingreso; en Mi ciclo solo el gasto, porque ahí el
   cliente cuenta los ingresos de cualquier fila que no sea neutra. */
Deno.test("recibo del Plan y aportación a meta no mueven el widget, ni como gasto ni como ingreso en el mes", () => {
  const extra = [
    { id: "meta", fecha: "2026-10-06T10:00:00Z", importe: 250, cat: "super", source: "ob:trade_republic~meta.g1", comercio: "A la meta" },
    { id: "meta-in", fecha: "2026-10-06T11:00:00Z", importe: -30, cat: "ingreso", source: "ob:trade_republic~meta.g1", comercio: "Vuelta de meta" },
    { id: "recibo", fecha: "2026-10-06T12:00:00Z", importe: 60, cat: "recibos", source: "ob:trade_republic~recibo.r1", comercio: "Luz" },
  ];
  const w = widgetSnapshot(state(), [...rows, ...extra], now, payment)!;
  assertEquals(w.spent, 35.45); assertEquals(w.budgetLeft, 64.55);
  // Un pago que es aportación a meta no cuenta.
  const aMeta = { ...rows[2], source: "ob:trade_republic~meta.g1" };
  assertEquals(widgetSnapshot(state(), [rows[0], rows[1], aMeta, rows[3]], now, payment)?.counts, 0);
  // En el ciclo el gasto marcado sigue fuera; el ingreso marcado cuenta, como en el cliente, sin bajar de 0.
  const c = widgetSnapshot(state(true), [...rows, ...extra], now, payment)!;
  assertEquals(c.spent, 0);
});

Deno.test("widget v2 explica por qué no hay foto: alcance distinto con las dos versiones del alcance", () => {
  const s = state(), scope = JSON.parse(s.widgetPeriod.scope); scope[7] = "otro_banco";
  const diag: WidgetDiag = {};
  const cambiado = { ...s, widgetPeriod: { ...s.widgetPeriod, scope: JSON.stringify(scope) } };
  assertEquals(widgetSnapshot(cambiado, rows, now, payment, undefined, diag), null);
  assertEquals(diag.motivo, "alcance-distinto"); assertEquals(diag.appScope, JSON.stringify(scope));
  assertEquals(diag.edgeScope, s.widgetPeriod.scope); assertEquals(diag.start, s.widgetPeriod.start);
  const sinPeriodo: WidgetDiag = {};
  assertEquals(widgetSnapshot({ ...s, widgetPeriod: undefined }, rows, now, payment, undefined, sinPeriodo), null);
  assertEquals(sinPeriodo.motivo, "sin-periodo");
  const bien: WidgetDiag = {};
  assertEquals(widgetSnapshot(s, rows, now, payment, undefined, bien)?.scope, s.widgetPeriod.scope);
  assertEquals(bien.motivo, "ok");
});

Deno.test("un null sin motivo sale como sin-motivo, no como lectura-incompleta; si hay motivo, se respeta", () => {
  const d: WidgetDiag = { motivo: "lectura-incompleta" };
  assertEquals(snapshotConMotivo(d, () => null), null);
  assertEquals(d.motivo, "sin-motivo");
  const e: WidgetDiag = { motivo: "lectura-incompleta" };
  assertEquals(snapshotConMotivo(e, () => { e.motivo = "sin-periodo"; return null; }), null);
  assertEquals(e.motivo, "sin-periodo");
});

Deno.test("el log del widget no retrasa la respuesta: waitUntil, plazo y fallo tragado", async () => {
  const colgada = new Promise<void>(() => {});
  let enSegundoPlano = 0;
  await sinBloquear(colgada, 50, { waitUntil: () => { enSegundoPlano++; } });
  assertEquals(enSegundoPlano, 1);
  const t0 = Date.now();
  await sinBloquear(colgada, 60, undefined);
  const dt = Date.now() - t0;
  assertEquals(dt >= 50 && dt < 1000, true);
  await sinBloquear(Promise.reject(new Error("postgrest")), 60, undefined);
  await sinBloquear(Promise.reject(new Error("x")), 60, { waitUntil: () => { throw new Error("nope"); } });
});

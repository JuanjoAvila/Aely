#!/usr/bin/env node
/** Ejecuta el handler REAL de ingest contra una BD en memoria: identidad, ACK y deduplicación. */
import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { transformSync } from "esbuild";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";
const loadPureLogicFromFile=()=>loadPureLogic("<script>"+JSON.parse(read("src/build-order.json")).map(p=>read("src/modules/"+p)).join("\n")+"</script>");

import {root,read,mod,logic,wallet,identity,budget,widgetBudget,entrada,handlerJs,fakeDb,makeHandler,post} from "./helpers/ingest-handler-fixture.mjs";

let failures = 0;
async function t(name, fn) {
  try { await fn(); console.log("  ✓ " + name); }
  catch (e) { failures++; console.error("  ✗ " + name + "\n      " + e.stack); throw e; }
}
console.log("ingest-handler");

const denoCases=[];
const widgetTest=read('supabase/functions/ingest/widget.test.ts').replace(/^import\s[\s\S]*?from\s+"[^"]+";\r?\n/gm,'');
// Todo lo que `widget.test.ts` importa de `presupuesto.ts` tiene que llegar aquí: con la lista a
// mano, los casos del ordinal y del cargo de recibo fallaban por un nombre sin definir (13/10).
const dePresupuesto=['bancoDeSource','claveComoLaApp','cuentaParaPresupuesto','esCargoDeRecibo','filasComoLaApp','inicioDeMesMs','ordinalDeSource','statsDelMes'];
new Function('Deno','assertEquals','widgetSnapshot','widgetStart','readWidgetRows','snapshotConMotivo','sinBloquear',...dePresupuesto,transformSync(widgetTest,{loader:'ts'}).code)(
  {test:(name,fn)=>denoCases.push([name,fn])},assert.deepEqual,widgetBudget.widgetSnapshot,widgetBudget.widgetStart,widgetBudget.readWidgetRows,widgetBudget.snapshotConMotivo,widgetBudget.sinBloquear,...dePresupuesto.map(n=>budget[n]));
for(const [name,fn] of denoCases) await t('Node ejecuta cuerpo Deno: '+name,fn);

// Oráculo cambiado el 26/10/2026 (decisión del dueño): el widget v2 del mes natural ya no manda el
// bruto (5,45) sino gasto menos ingresos sin la nómina, con tope en 0: el abono de 20 € cubre la
// compra, lo usado sigue en 0 y quedan los 100 € enteros. El `month` legado (APK51) no cambia.
await t("respuesta dual: month legado intacto y widget v2 neto sin nómina para la misma compra", async () => {
  const now=Date.now(), start=budget.inicioDeMesMs(now);
  const state={budget:100,accounts:[{ent:'trade_republic',role:'diario',spendFrom:true}],settings:{gTotalMode:'net'},
    widgetPeriod:{v:2,nominas:[],noNominas:[],kind:'mes',start,anchor:'',scope:JSON.stringify([2,start,'mes','gasto',[[],[]],100,['trade_republic'],'trade_republic'])}};
  const env=fakeDb({state,rows:[{id:'income',user_id:'user',fecha:new Date(now-1000).toISOString(),importe:-20,cat:'ingreso',source:'macrodroid',comercio:'Abono'}]});
  const r=await post(env,{fuente:'tr',titulo:'Trade Republic',texto:'Has gastado 5,45 € en Compra sintetica',fecha:String(now),evento:'dual'});
  assert.equal(r.data.month.spent,14.55); assert.equal(r.data.month.contract,undefined);
  assert.equal(r.data.widget.spent,0); assert.equal(r.data.widget.shownDelta,0); assert.equal(r.data.widget.budgetLeft,100);
  assert.equal(r.data.widget.scope,state.widgetPeriod.scope); assert.equal(r.data.widget.contract,2);
});

await t("servidor v2 no repite un scope si cambiaron las reservas", async () => {
  const now=Date.now(),start=budget.inicioDeMesMs(now);
  const state={budget:100,accounts:[{ent:'trade_republic',role:'diario',spendFrom:true}],settings:{},
    reservaLog:[{date:new Date(now).toISOString(),amount:10}],
    widgetPeriod:{v:2,nominas:[],noNominas:[],kind:'mes',start,anchor:'',scope:JSON.stringify([2,start,'mes','gasto',[[],[]],100,['trade_republic'],'trade_republic'])}};
  const r=await post(fakeDb({state}),{fuente:'tr',titulo:'Trade Republic',texto:'Has gastado 5,45 € en Compra sintetica',fecha:String(now),evento:'changed'});
  assert.equal(r.data.widget,null); assert.ok(r.data.month);
});

/* Sin foto el móvil no sabía por qué: si la nube ya tiene la nómina que abre otro ciclo, sumar el pago a la cifra del ciclo
   anterior da un número falso (#1106, 22/12/2026). Con foto la respuesta es la de antes. */
await t("sin foto del widget la respuesta dice el motivo, y con foto no lo lleva", async () => {
  const now=Date.now(),start=now-10*864e5,dia=n=>new Date(now-n*864e5).toISOString();
  const nomina={id:'nomina',user_id:'user',fecha:dia(10),importe:-1000,cat:'ingreso',source:'ob:sabadell',comercio:'NOMINA EMPRESA'};
  const ancla=budget.claveComoLaApp(nomina),state={budget:100,accounts:[{ent:'trade_republic',role:'diario',spendFrom:true}],settings:{budgetCycle:true},
    widgetPeriod:{v:2,kind:'ciclo',start,anchor:ancla,scope:JSON.stringify([2,start,'ciclo','neto',ancla,100,['trade_republic'],'trade_republic'])}};
  const pago=filas=>post(fakeDb({state,rows:filas}),{fuente:'tr',titulo:'Trade Republic',texto:'Has gastado 5,45 € en Compra sintetica',fecha:String(now),evento:'motivo-'+filas.length});
  const bien=await pago([nomina]); assert.equal(bien.data.widget.gastado,5.45); assert.ok(!("widgetMotivo" in bien.data));
  const otro=await pago([nomina,{...nomina,id:'nueva',fecha:dia(1),importe:-1010}]);
  assert.equal(otro.data.widget,null); assert.equal(otro.data.widgetMotivo,"ancla-posterior");
  // Desde la 4.26.313, otro sueldo a diez días o menos es del mismo ciclo: la compra lleva su foto.
  state.widgetPeriod.reglas=313;
  const sueldo=await pago([nomina,{...nomina,id:'nueva',fecha:dia(1),importe:-1010}]);
  assert.deepEqual([sueldo.data.widget.gastado,sueldo.data.widget.entrado,sueldo.data.widget.budgetLeft],[5.45,0,94.55]); assert.ok(!("widgetMotivo" in sueldo.data));
  const sinAncla=await pago([]); assert.equal(sinAncla.data.widget,null); assert.equal(sinAncla.data.widgetMotivo,"ancla-no-visible");
});

await t("un error del widget opcional conserva el aviso y month para APK anteriores", async () => {
  const now=Date.now(),start=budget.inicioDeMesMs(now),state={budget:100,
    accounts:[{ent:'trade_republic',role:'diario',spendFrom:true}],settings:{},
    widgetPeriod:{v:2,nominas:[],noNominas:[],kind:'mes',start,anchor:'',scope:JSON.stringify([2,start,'mes','gasto',[[],[]],100,['trade_republic'],'trade_republic'])}};
  const r=await post(fakeDb({state,widgetThrows:true,rows:[{id:'before',user_id:'user',fecha:new Date(now-1000).toISOString(),
    importe:90,cat:'super',source:'macrodroid',comercio:'Compra anterior'}]}),
    {fuente:'tr',titulo:'Trade Republic',texto:'Has gastado 20,00 € en Compra sintética',fecha:String(now),evento:'widget-error'});
  assert.equal(r.status,200);assert.equal(r.data.widget,null);
assert.equal(r.data.month.spent,110);assert.equal(r.data.alert.kind,'over');
  assert.equal(r.data.alert.monthSpent,110);assert.equal(r.data.alert.budget,100);
});

// #860 (07/12): sin foto del widget el aviso salía del gasto BRUTO; Inicio resta lo recibido (Bizum, devoluciones).
await t("#860 sin foto, el aviso usa la regla del mes de Inicio y no el bruto", async () => {
  const now=Date.now(),start=budget.inicioDeMesMs(now),state={budget:100,
    accounts:[{ent:'trade_republic',role:'diario',spendFrom:true}],settings:{},
    widgetPeriod:{v:2,nominas:[],noNominas:[],kind:'mes',start,anchor:'',scope:JSON.stringify([2,start,'mes','gasto',[[],[]],100,['trade_republic'],'trade_republic'])}};
  const r=await post(fakeDb({state,widgetThrows:true,rows:[{id:'before',user_id:'user',fecha:new Date(now-2000).toISOString(),
    importe:90,cat:'super',source:'macrodroid',comercio:'Compra anterior'},{id:'bizum',user_id:'user',fecha:new Date(now-1000).toISOString(),
    importe:-60,cat:'bizum',source:'macrodroid',comercio:'Bizum recibido'}]}),
    {fuente:'tr',titulo:'Trade Republic',texto:'Has gastado 20,00 € en Compra sintética',fecha:String(now),evento:'widget-860'});
  assert.equal(r.status,200);assert.equal(r.data.widget,null);
  assert.equal(r.data.alert&&r.data.alert.kind,'p50','110 gastados − 60 recibidos = 50 de 100, no «superado»');
});

await t("v2 pagina más de mil filas; una lectura parcial o sin conteo no confirma cero", async () => {
  const now=Date.now(),start=budget.inicioDeMesMs(now),state={budget:3000,
    accounts:[{ent:'trade_republic',role:'diario',spendFrom:true}],settings:{},
    widgetPeriod:{v:2,nominas:[],noNominas:[],kind:'mes',start,anchor:'',scope:JSON.stringify([2,start,'mes','gasto',[[],[]],3000,['trade_republic'],'trade_republic'])}};
  const rows=Array.from({length:1005},(_,i)=>({id:'synthetic-'+i,user_id:'user',fecha:new Date(now-1000).toISOString(),
    importe:1,cat:'super',source:'macrodroid',comercio:'Compra '+i}));
  const body={fuente:'tr',titulo:'Trade Republic',texto:'Has gastado 5,45 € en Compra actual',fecha:String(now),evento:'pagination'};
  const all=await post(fakeDb({state,rows,rowLimit:1000}),body);
  assert.equal(all.data.widget.spent,1010.45); assert.equal(all.data.widget.shownDelta,5.45);
  for(const opts of [{widgetTruncated:true},{widgetCountMissing:true},{widgetReadError:true}]) {
    const partial=await post(fakeDb({state,rows,...opts}),body);
    assert.equal(partial.data.widget,null); assert.ok(partial.data.month,'month legacy sigue su camino propio');
  }
});

await t("ciclo que cruza el mes relee el ancla anterior sin cambiar month legado", async () => {
  const now=Date.now(), start=budget.inicioDeMesMs(now)-3*86400000;
  const payday={id:'salary',user_id:'user',fecha:new Date(start+10*3600000).toISOString(),importe:-1000,cat:'ingreso',source:'ob:sabadell',comercio:'NOMINA'};
  const anchor=budget.claveComoLaApp(payday);
  const state={budget:100,accounts:[{ent:'trade_republic',role:'diario',spendFrom:true},{ent:'sabadell',role:'fijos'}],settings:{budgetCycle:true},
    widgetPeriod:{v:2,kind:'ciclo',start,anchor,scope:JSON.stringify([2,start,'ciclo','neto',anchor,100,['trade_republic'],'trade_republic'])}};
  const env=fakeDb({state,rows:[payday,{id:'return',user_id:'user',fecha:new Date(now-1000).toISOString(),importe:-20,cat:'ingreso',source:'ob:sabadell',comercio:'Abono'}]});
  const r=await post(env,{fuente:'tr',titulo:'Trade Republic',texto:'Has gastado 5,45 € en Compra sintetica',fecha:String(now),evento:'cycle-dual'});
  assert.equal(r.data.month.spent,5.45); assert.equal(r.data.widget.spent,0);
  assert.equal(r.data.widget.periodStart,start); assert.equal(r.data.widget.shownDelta,0);
});

await t("mismas filas: servidor v2 y Inicio comparten Mes bruto / Mi ciclo neto", () => {
  const cli=loadPureLogicFromFile(),now=Date.parse('2026-10-10T12:00:00Z');
  const RealDate=cli.Date; cli.Date=class extends RealDate {static now(){return now;}};
  try {
    const rows=[{id:'before',fecha:'2026-10-02T10:00:00Z',importe:30,cat:'super',source:'macrodroid',comercio:'Compra'},
      {id:'salary',fecha:'2026-10-05T10:00:00Z',importe:-1000,cat:'ingreso',source:'ob:sabadell',comercio:'NOMINA'},
      {id:'pay',fecha:'2026-10-10T10:00:00Z',importe:5.45,cat:'super',source:'macrodroid',comercio:'Compra actual'},
      {id:'return',fecha:'2026-10-09T10:00:00Z',importe:-20,cat:'ingreso',source:'ob:sabadell',comercio:'Abono'}];
    for(const cycle of [false,true]) {
      const state={budget:100,accounts:[{ent:'trade_republic',role:'diario',spendFrom:true},{ent:'sabadell',role:'fijos'}],settings:{budgetCycle:cycle},expenses:rows.map(cli.expenseFromRow)};
      const stats=cli.dashboardBudgetStats(state),anchor=cycle?cli.keyOfExpense(cli.budgetPaydayOf(state,now).inc):'';
      state.widgetPeriod=cli.widgetPeriodOf(stats,anchor,cli.widgetScopeOf(state,stats,anchor,'trade_republic'));
      const server=widgetBudget.widgetSnapshot(state,rows,now,{id:'pay',event:'synthetic',key:'key'});
      assert.ok(server); assert.equal(server.spent,+(cycle?stats.against:stats.shown).toFixed(2));
      assert.equal(server.budget,stats.budget); assert.equal(server.budgetLeft,+Math.max(0,stats.remaining).toFixed(2));
    }
  } finally {cli.Date=RealDate;}
});

await t("retry del mismo evento 35 min después: una fila y segundo ACK silencioso", async () => {
  const env = fakeDb();
  const body = { fuente: "tr", titulo: "Trade Republic", texto: "Has gastado 9,95 € en Pans & Company",
    fecha: String(Date.parse("2026-09-17T14:24:00+02:00")), evento: "v1_same" };
  const a = await post(env, body), b = await post(env, body);
  assert.equal(a.data.skipped, undefined); assert.ok(a.data.ack);
  assert.ok(a.data.month?.periodStart > 0 && a.data.month?.readAt > 0,
    "la respuesta lleva período y fecha de lectura para arbitrar el widget");
  assert.equal(a.data.month?.cashCounts, 1, "un gasto confirmado mueve el efectivo de TR");
  assert.equal(a.data.month?.eventKey, "tr:trade_republic:v1_same");
  assert.equal(a.data.month?.shownDelta, 9.95);
  assert.equal(a.data.month?.againstDelta, 9.95);
  assert.equal(a.data.month?.expenseKey, "2026-09-17%7C9.95%7CPans%20%26%20Company");
  assert.equal(b.data.skipped, true); assert.equal(b.data.ack, a.data.ack);
  assert.equal(env.rows.length, 1);
});

await t("si falla la lectura mensual, conserva el gasto y no fabrica un total cero", async () => {
  const env = fakeDb({ monthReadError: true });
  const r = await post(env, { fuente: "tr", titulo: "Trade Republic", texto: "Has gastado 9,95 € en Pans & Company",
    fecha: String(Date.parse("2026-09-17T14:24:00+02:00")), evento: "v1_read_fail" });
  assert.equal(r.status, 200); assert.equal(env.rows.length, 1); assert.equal(r.data.month, null);
});

await t("carrera SELECT/UNIQUE 23505 recupera el ACK y no confirma otra fila", async () => {
  const key = "tr:trade_republic:v1_race";
  const env = fakeDb({ race23505: true, raceKey: key, raceDate: "2026-09-17T12:24:00.000Z" });
  const r = await post(env, { fuente: "tr", titulo: "Trade Republic",
    texto: "Has gastado 9,95 € en Pans & Company", fecha: String(Date.parse("2026-09-17T14:24:00+02:00")), evento: "v1_race" });
  assert.equal(r.data.skipped, true); assert.equal(r.data.ack, "race-ack"); assert.equal(env.rows.length, 1);
});

await t("sin migración conserva la segunda compra legacy fuera de cifras, nunca la borra", async () => {
  const env = fakeDb({ columnMissing: true });
  const base = { fuente: "tr", titulo: "Trade Republic", texto: "Has gastado 9,95 € en Pans & Company" };
  const a = await post(env, { ...base, fecha: String(Date.parse("2026-09-17T14:24:00+02:00")), evento: "v1_a" });
  const b = await post(env, { ...base, fecha: String(Date.parse("2026-09-17T14:29:00+02:00")), evento: "v1_b" });
  assert.equal(a.status, 200); assert.equal(b.data.skipped, true); assert.equal(env.rows.length, 2);
  assert.equal(b.data.possibleDup, true);
  assert.equal(env.rows.filter((r) => r.source === "macrodroid").length, 1);
  assert.equal(env.rows.filter((r) => String(r.source).endsWith("#dup")).length, 1);
});

await t("caso real Consum Wallet + CONSUM CHARTER TR: una sola compra cuenta y un solo aviso confirma", async () => {
  const env = fakeDb();
  const wallet = await post(env, { fuente: "wallet", titulo: "Consum",
    texto: "15,02 € con Trade Republic Visa Card ••9116",
    fecha: String(Date.parse("2026-09-23T15:21:06.996+02:00")), evento: "v1_consum_wallet" });
  const tr = await post(env, { fuente: "tr", titulo: "Trade Republic",
    texto: "Has gastado 15,02 € en CONSUM CHARTER",
    fecha: String(Date.parse("2026-09-23T15:21:16.886+02:00")), evento: "v1_consum_tr" });
  assert.equal(wallet.data.skipped, undefined);
  assert.equal(tr.data.skipped, true, "el APK anterior no debe enseñar otro Gasto apuntado");
  assert.equal(tr.data.possibleDup, undefined, "un pago notificado no pide revisión manual");
  assert.equal(env.rows.length, 1, "TR y Wallet describen el mismo pago, no dos gastos");
  assert.equal(env.rows[0].source, "macrodroid");
});

await t("la comprobación posterior al INSERT cierra la carrera aunque el SELECT previo no viera Consum", async () => {
  const env = fakeDb({
    hideEventPrecheckOnce: true,
    insertCreatedAt: "2026-09-23T13:21:18.119320Z",
    rows: [{ id: "consum-wallet", user_id: "user", fecha: "2026-09-23T13:21:06.996Z",
      importe: 15.02, comercio: "Consum", source: "macrodroid", cat: "super", no_card: false,
      created_at: "2026-09-23T13:21:18.085911Z",
      ingest_event_id: "wallet:trade_republic:v1_consum_wallet" }],
  });
  const tr = await post(env, { fuente: "tr", titulo: "Trade Republic",
    texto: "Has gastado 15,02 € en CONSUM CHARTER",
    fecha: String(Date.parse("2026-09-23T15:21:16.886+02:00")), evento: "v1_consum_tr" });
  assert.equal(tr.data.skipped, true);
  assert.equal(tr.data.possibleDup, undefined);
  assert.equal(env.rows.find((r) => r.comercio === "Consum").source, "macrodroid");
  assert.equal(env.rows.some((r) => r.comercio === "CONSUM CHARTER"), false,
    "la fila posterior se retira al cerrar la carrera");
});

await t("un movimiento Open Banking parecido no bloquea una compra de notificación", async () => {
  const env = fakeDb({ rows: [{ id: "ob", user_id: "user", fecha: "2026-09-23T13:21:06.996Z",
    importe: 15.02, comercio: "Movimiento", source: "ob:trade_republic", cat: "super", no_card: false,
    created_at: "2026-09-23T13:21:10.000Z" }] });
  const r = await post(env, { fuente: "tr", titulo: "Trade Republic",
    texto: "Has gastado 15,02 € en CONSUM CHARTER",
    fecha: String(Date.parse("2026-09-23T15:21:16.886+02:00")) });
  assert.equal(r.data.skipped, undefined);
  assert.equal(r.data.possibleDup, undefined);
  assert.equal(env.rows.find((x) => x.comercio === "CONSUM CHARTER").source, "macrodroid");
});

await t("si falla liberar una compra, no se cuenta a ciegas ni se pide resolver un duplicado", async () => {
  const env = fakeDb({ updateError: true });
  const r = await post(env, { fuente: "wallet", titulo: "Consum",
    texto: "15,02 € con Trade Republic Visa Card ••9116",
    fecha: String(Date.parse("2026-09-23T15:21:06.996+02:00")) });
  assert.equal(r.data.skipped, true);
  assert.equal(r.data.possibleDup, undefined);
  assert.equal(r.data.deferred, true);
  assert.equal(env.rows[0].source, "ob:trade_republic#dup");
  assert.ok(env.events.some((e) => String(e.message).includes("queda pendiente")));
});

await t("Pans TR + alias Wallet 35m: un gasto; el 3,00 real entra aparte", async () => {
  const env = fakeDb();
  await post(env, { fuente: "tr", titulo: "Trade Republic", texto: "Has gastado 9,95 € en Pans & Company",
    fecha: String(Date.parse("2026-09-17T14:24:00+02:00")), evento: "v1_pans" });
  const alias = await post(env, { fuente: "wallet", titulo: "271 - PC RSC SANT CUGAT",
    texto: "9,95 € con Trade Republic Visa Card ••9116",
    fecha: String(Date.parse("2026-09-17T14:59:00+02:00")), evento: "v1_alias" });
  const real = await post(env, { fuente: "tr", titulo: "Trade Republic", texto: "Has gastado 3,00 € en Otro comercio",
    fecha: String(Date.parse("2026-09-17T14:59:00+02:00")), evento: "v1_three" });
  assert.equal(alias.data.skipped, true); assert.equal(alias.data.possibleDup, undefined);
  assert.equal(real.data.skipped, undefined); assert.equal(real.data.possibleDup, undefined);
  assert.equal(env.rows.length, 2);
  assert.equal(env.rows.some((r) => r.comercio.includes("271 - PC")), false);
  assert.equal(env.rows.find((r) => Number(r.importe) === 3).source, "macrodroid");
});

await t("si falla retirar el gemelo actual, queda fuera de cifras y sin pedir una decisión", async () => {
  const env = fakeDb({ deleteError: true, hideEventPrecheckOnce: true,
    insertCreatedAt: "2026-09-23T13:21:18.119320Z",
    rows: [{ id: "consum-wallet", user_id: "user", fecha: "2026-09-23T13:21:06.996Z",
      importe: 15.02, comercio: "Consum", source: "macrodroid", cat: "super", no_card: false,
      created_at: "2026-09-23T13:21:18.085911Z",
      ingest_event_id: "wallet:trade_republic:v1_consum_wallet" }] });
  const tr = await post(env, { fuente: "tr", titulo: "Trade Republic",
    texto: "Has gastado 15,02 € en CONSUM CHARTER",
    fecha: String(Date.parse("2026-09-23T15:21:16.886+02:00")), evento: "v1_consum_tr" });
  assert.equal(tr.status, 503); assert.equal(tr.data.deferred, true);
  assert.equal(tr.data.possibleDup, undefined);
  assert.equal(env.rows.filter((r) => r.source === "macrodroid").length, 1);
  assert.equal(env.rows.filter((r) => String(r.source).endsWith("#dup")).length, 1);
});

await t("dos compras legítimas idénticas por TR se conservan como dos filas limpias", async () => {
  const env = fakeDb({nativeTwins:true});
  const base = { fuente: "tr", titulo: "Trade Republic", texto: "Has gastado 9,95 € en Pans & Company" };
  await post(env, { ...base, fecha: String(Date.parse("2026-09-17T14:24:00+02:00")), evento: "v1_buy_a" });
  const b = await post(env, { ...base, fecha: String(Date.parse("2026-09-17T14:29:00+02:00")), evento: "v1_buy_b" });
  assert.equal(b.data.skipped, undefined); assert.equal(b.data.possibleDup, undefined);
  assert.equal(env.rows.length, 2); assert.equal(env.rows.every(r=>String(r.source).startsWith("native:trade_republic#e")),true);
});

await t("ON CONFLICT nativo sin fila ni identidad comprobada devuelve reintento, nunca éxito", async () => {
  const env = fakeDb({ emptyInsert: true });
  const r = await post(env, { fuente: "tr", titulo: "Trade Republic", texto: "Has gastado 4,00 € en Cafe",
    fecha: String(Date.parse("2026-09-17T15:10:00+02:00")), evento: "v1_empty" });
  assert.equal(r.status, 503); assert.equal(r.data.ok, false); assert.equal(r.data.ack, undefined); assert.equal(env.rows.length, 0);
});


// El clasificador del candidato base representa el contrato anterior; no afirma qué hash vive en Supabase.
const priorClassifierSrc=execFileSync("git",["show","683ff037697aaf0cfe28c4e9d46b07f75dd3ffe0:supabase/functions/_shared/ingest_logic.ts"],{encoding:"utf8"});
const priorClassifier=await import("data:text/javascript;base64,"+Buffer.from(transformSync(priorClassifierSrc,{loader:"ts",format:"esm"}).code).toString("base64"));
await t("ingest con clasificador anterior respeta gasolina/taxi manual en retry y conflicto",async()=>{
 for(const cat of ["gasolina","taxi"]){
  const fecha="2026-09-17T12:24:00.000Z",comercio=cat==="gasolina"?"Repsol":"Taxi Barcelona",body={fuente:"tr",titulo:"Trade Republic",texto:"Has gastado 10,00 € en "+comercio,fecha:String(Date.parse(fecha)),evento:"v1_manual_"+cat};
  assert.equal(priorClassifier.categorizar(comercio),"transporte");
  const env=fakeDb({rows:[{id:"manual-"+cat,user_id:"user",fecha,importe:10,comercio,cat,source:"macrodroid",ingest_event_id:identity.claveEvento(body.evento,"tr",body.texto)}]});
  const retry=await post(env,body,priorClassifier);assert.equal(retry.data.ack,"manual-"+cat);assert.equal(env.rows.length,1);assert.equal(env.rows[0].cat,cat);
  const manual=fakeDb({rows:[{id:"alta-"+cat,user_id:"user",fecha,importe:10,comercio,cat,source:"manual:trade_republic"}]});
  const conflict=await post(manual,body,priorClassifier);assert.equal(conflict.status,503);assert.equal(conflict.data.ok,false);assert.equal(manual.rows.length,1);assert.equal(manual.rows[0].cat,cat);
 }
});
await t("ingest del baseline conserva multas/zona azul/peajes elegidos en retry y conflicto",async()=>{
 for(const [cat,comercio,oldCat] of [["multas","Multa DGT","tasas"],["zona_azul","Zona azul","parking"],["peajes","Peaje AP7","transporte"]]){
  const fecha="2026-09-17T12:24:00.000Z",body={fuente:"tr",titulo:"Trade Republic",texto:"Has gastado 10,00 € en "+comercio,fecha:String(Date.parse(fecha)),evento:"v1_manual_"+cat};
  assert.equal(priorClassifier.categorizar(comercio),oldCat);
  const env=fakeDb({rows:[{id:"manual-"+cat,user_id:"user",fecha,importe:10,comercio,cat,source:"macrodroid",ingest_event_id:identity.claveEvento(body.evento,"tr",body.texto)}]});
  const retry=await post(env,body,priorClassifier);assert.equal(retry.data.ack,"manual-"+cat);assert.equal(env.rows.length,1);assert.equal(env.rows[0].cat,cat);
  const manual=fakeDb({rows:[{id:"alta-"+cat,user_id:"user",fecha,importe:10,comercio,cat,source:"manual:trade_republic"}]});
  const conflict=await post(manual,body,priorClassifier);assert.equal(conflict.status,503);assert.equal(conflict.data.ok,false);assert.equal(manual.rows.length,1);assert.equal(manual.rows[0].cat,cat);
 }
});
await t("handler completo: Bizum recibido con el nombre delante acaba en comercio «Bizum de X»",async()=>{
 const now=Date.now();
 const env=fakeDb({});
 const r=await post(env,{fuente:"tr",titulo:"Transferencia recibida",texto:"Elías Romero Vidal te ha enviado un Bizum de 12,20 €.",fecha:String(now),evento:"bizum-nombre"});
 assert.equal(r.data.ok,true);assert.equal(r.data.tipo,"ingreso");
 assert.equal(r.data.comercio,"Bizum de Elías Romero Vidal");assert.equal(r.data.importe,-12.2);
 const sin=await post(fakeDb({}),{fuente:"tr",titulo:"Transferencia recibida",texto:"Has recibido un Bizum de 12,20 €.",fecha:String(now),evento:"bizum-sin-nombre"});
 assert.equal(sin.data.comercio,"Bizum recibido");
});
// Round up y Saveback de TR (16/11/2026): entran en Inversión con nombre fijo en comercio y ob_name.
// El Saveback no sale del efectivo (lo pone TR): el widget no lo resta (`cashCounts:0`).
await t("handler completo: Round up y Saveback entran en Inversión con su nombre fijo",async()=>{
  const now=Date.now();
  const env=fakeDb({});
  const ru=await post(env,{fuente:"tr",titulo:"Round up Invertido",texto:"¡Has ahorrado e invertido 12,96 € en Round up!",fecha:String(now),evento:"ru-1"});
  assert.equal(ru.data.ok,true);assert.equal(ru.data.tipo,"inversion");
  assert.equal(ru.data.comercio,"Round up");assert.equal(ru.data.cat,"inversion");assert.equal(ru.data.importe,12.96);
  assert.equal(ru.data.alert,null);
  const fila=env.rows.find(r=>r.comercio==="Round up");
  assert.equal(fila.ob_name,"Round up");assert.equal(fila.no_card,true);assert.equal(fila.cat,"inversion");
  if(ru.data.month){assert.equal(ru.data.month.counts,0);assert.equal(ru.data.month.cashCounts,1);}
  const sb=await post(env,{fuente:"tr",titulo:"Saveback invertido",texto:"¡Has recibido 1.234,56 € de Saveback y se han invertido!",fecha:String(now+60000),evento:"sb-1"});
  assert.equal(sb.data.tipo,"inversion");assert.equal(sb.data.comercio,"Saveback");assert.equal(sb.data.importe,1234.56);
  if(sb.data.month){assert.equal(sb.data.month.counts,0);assert.equal(sb.data.month.cashCounts,0);}
  // Un aviso de lo que aún no se ha invertido no deja fila.
  const futuro=await post(env,{fuente:"tr",titulo:"Saveback",texto:"Tu Saveback de 3,20 € se invertirá el día 2",fecha:String(now+120000),evento:"sb-futuro"});
  assert.equal(futuro.data.skipped,true);
  assert.equal(env.rows.filter(r=>r.cat==="inversion").length,2);
});
// Plan de inversión ejecutado (#684, 04/12/2026): entra en Inversión con nombre fijo y sale del efectivo.
await t("handler completo: el plan de inversión ejecutado entra en Inversión",async()=>{
  const env=fakeDb({});
  const pl=await post(env,{fuente:"tr",titulo:"Plan de inversión ejecutado",texto:"Tu plan de inversión en Core MSCI World se ha ejecutado por 50,00 €.",fecha:String(Date.now()),evento:"plan-1"});
  assert.equal(pl.data.ok,true);assert.equal(pl.data.tipo,"inversion");
  assert.equal(pl.data.comercio,"Plan de inversión");assert.equal(pl.data.cat,"inversion");assert.equal(pl.data.importe,50);
  const fila=env.rows.find(r=>r.comercio==="Plan de inversión");
  assert.equal(fila.ob_name,"Plan de inversión");assert.equal(fila.no_card,true);
  if(pl.data.month){assert.equal(pl.data.month.counts,0);assert.equal(pl.data.month.cashCounts,1);}
});
// #684c (06/12): el plan en euros enteros y con «Próxima ejecución» también entra, con su importe.
await t("handler completo: el plan en euros enteros (forma real de TR) entra con 50 €",async()=>{
  const env=fakeDb({});
  const pl=await post(env,{fuente:"tr",titulo:"Savings plan executed",texto:"You invested €50 in Vanguard FTSE All-World. Next execution: 02/01.",fecha:String(Date.now()),evento:"plan-684c"});
  assert.equal(pl.data.ok,true);assert.equal(pl.data.tipo,"inversion");
  assert.equal(pl.data.comercio,"Plan de inversión");assert.equal(pl.data.importe,50);
});
// Compra del fondo de MyInvestor (#754, aviso real del 04/12/2026): Inversión con el fondo de comercio,
// marca propia «myinvestor» (no TR) y el mismo aviso repetido no crea otra fila.
await t("handler completo: la compra del fondo de MyInvestor entra en Inversión con su marca",async()=>{
  const env=fakeDb({});
  const body={fuente:"myinvestor",titulo:"Cargo de FIDELITY MSCI WORLD INDEX P AC en tu cuenta",texto:"Se ha realizado un cargo de -499,99 € en tu cuenta",fecha:String(Date.now()),evento:"mi-754-1"};
  const r=await post(env,body);
  assert.equal(r.data.ok,true);assert.equal(r.data.tipo,"inversion");assert.equal(r.data.importe,499.99);
  const fila=env.rows.find(f=>f.comercio==="FIDELITY MSCI WORLD INDEX P AC");
  assert.ok(fila,"falta la fila del fondo");
  assert.equal(fila.ob_name,"Compra de fondo");assert.equal(fila.cat,"inversion");assert.equal(fila.source,"myinvestor");
  const otra=await post(env,body);
  assert.equal(otra.data.skipped,true,"el mismo aviso otra vez no es otra compra");
  assert.equal(env.rows.filter(f=>f.cat==="inversion").length,1);
  const recibo=await post(env,{fuente:"myinvestor",titulo:"Cargo de RECIBO ENDESA ENERGIA en tu cuenta",texto:"Se ha realizado un cargo de -54,20 € en tu cuenta",fecha:String(Date.now()),evento:"mi-754-2"});
  assert.equal(recibo.data.skipped,true);
});
if (failures) process.exitCode = 1;
else console.log("  ok");

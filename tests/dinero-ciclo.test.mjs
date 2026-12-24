// Auditoría de dinero del 22/12/2026, H3: el reparto de «Mi ciclo» con la nómina retrasada.
// Ejecuta el código real con reloj fijable. Datos inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

process.env.TZ="Europe/Madrid";
const lee=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8").replace(/\r\n/g,"\n");
const reloj={t:0}, pon=iso=>{ reloj.t=Date.parse(iso); };
const c=loadPureLogic(lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(lee("src/build-order.json")).map(f=>lee("src/modules/"+f)).join("\n")));
c.Date=class extends Date { constructor(...a){ super(...(a.length?a:[reloj.t])); } static now(){ return reloj.t; } };
const json=x=>JSON.parse(JSON.stringify(x));

/* ---- H3 · «Mi ciclo» y los cargos de calendario ---- */
const fila=(id,date,amount,merchant,category)=>({id,uuid:id,date,amount,merchant,category,ent:"caixabank",source:"ob",extId:"x-"+id});
const ciclo=(mas,filas)=>{ const v=json(c.buildEmpty()), hasta=reloj.t;
  return Object.assign(v,{onboarded:true,budget:650,settings:Object.assign({},v.settings,{expenseBanks:["caixabank"],budgetCycle:true}),
    accounts:[{id:"a1",ent:"caixabank",name:"Diaria",role:"ambos",spendFrom:true,value:3000}]},json(mas),{expenses:filas.filter(f=>Date.parse(f.date)<=hasta)}); };

// Nómina del 23/10; la siguiente se retrasa. Alquiler de 500 el 26 y, si se pide, una cuota de 95 el 27, cobrados los dos meses.
const ALQ=dd=>({id:"r1",name:"Alquiler Ejemplo",amount:500,day:dd,freq:"mes",account:"caixabank",category:"vivienda"});
const COCHE={id:"d1",name:"Prestamo coche",value:900,monthly:95,months:12,day:27,asOf:2026*12+9,account:"caixabank"};
const hueco=(iso,{nomina,dd=26,cuota,deuda,sinCobro}={})=>{ pon(iso); const k=(id,date,n,m,cat)=>fila(id,date+"T07:00:00.000Z",n,m,cat), D=String(dd).padStart(2,"0");
  const s=ciclo({budget:1200,fixed:[ALQ(dd)],debts:cuota?[Object.assign({},COCHE,deuda)]:[]},[k("n1","2026-10-23",-1500,"Nómina Empresa SL","ingreso"),k("g1","2026-11-26",60,"Mercadona","super")]
    .concat(["2026-10-"+D,"2026-11-"+D,"2026-12-"+D].filter(f=>f>="2026-10-23"&&!sinCobro).map((f,i)=>k("a"+i,f,500,"ALQUILER EJEMPLO","vivienda")),
      cuota?["2026-10-27","2026-11-27"].map((f,i)=>Object.assign(k("q"+i,f,95,"PRESTAMO COCHE","deudas"),{debtId:"d1"})):[], nomina?[k("n2",nomina,-1500,"Nómina Empresa SL","ingreso")]:[]));
  s.budget=1200; return c.planReparto(s,{}); };
const rep=P=>[P.rec,P.deu,P.gastado,P.libre].map(x=>x/100);

test("H3: con la nómina retrasada, el recibo y la cuota que ya han caído cuentan en el reparto (antes Libre 940)",()=>{
  assert.deepEqual(rep(hueco("2026-11-20T11:00:00Z")),[500,0,0,1000],"en fecha");
  assert.deepEqual(rep(hueco("2026-11-24T11:00:00Z")),[500,0,0,1000],"el del 26 aún no ha llegado");
  assert.equal(hueco("2026-11-26T11:00:00Z").rec,100000,"el mismo día ya cuenta");
  assert.deepEqual(rep(hueco("2026-11-28T11:00:00Z")),[1000,0,60,440]);
  const P=hueco("2026-11-28T11:00:00Z",{cuota:true});
  assert.deepEqual(rep(P),[1000,190,60,250]); assert.equal(P.nDeu,1,"dos cuotas de la misma deuda son 1 deuda");
  assert.equal(P.trozos.reduce((a,x)=>a+x.c,0),P.entra,"cada euro en un trozo");
});

test("H3: al llegar la nómina, el ciclo nuevo no los vuelve a contar",()=>{
  assert.deepEqual(rep(hueco("2026-12-01T11:00:00Z",{nomina:"2026-11-30",cuota:true})),[500,95,0,905]);
  assert.deepEqual(rep(hueco("2026-11-28T11:00:00Z",{nomina:"2026-11-23",cuota:true})),[500,95,60,845],"a tiempo, como siempre");
  // El recibo del mismo día en que llega la nómina es del ciclo nuevo, una vez.
  assert.equal(hueco("2026-11-28T11:00:00Z",{nomina:"2026-11-26"}).rec,50000);
});

test("H3: si el retraso entra en un tercer mes, sus recibos también cuentan",()=>{
  assert.equal(hueco("2026-12-03T11:00:00Z",{dd:2}).rec,100000,"2/11 y 2/12");
  assert.equal(hueco("2026-12-03T11:00:00Z",{dd:5}).rec,50000,"el del 5/12 aún no ha llegado");
});

test("H3: sin cobrar cuenta como pendiente, y el límite baja una sola cuota",()=>{
  const P=hueco("2026-11-28T11:00:00Z",{sinCobro:true}); assert.equal(P.rec,100000);
  const R=hueco("2026-11-28T11:00:00Z",{cuota:true,deuda:{restarPres:true}});
  assert.equal(R.reservaDeudas,9500,"el presupuesto es de un mes: incluye una cuota"); assert.equal(R.deu,19000);
});

test("H3: dos cuotas de la misma deuda en el ciclo son una sola línea en Deudas, con las dos sumadas",()=>{
  const P=hueco("2026-11-28T11:00:00Z",{cuota:true}), d=json(P.deudas); assert.equal(d.length,1);
  assert.deepEqual([d[0].id,d[0].c,d[0].una,d[0].pagadoC,d[0].faltaC,d[0].pagada],["d1",19000,9500,19000,0,true]);
  assert.equal(P.nDeu,1,"«N deudas» cuenta deudas, no pagos: dos cuotas cobradas de la misma son 1");
  const uno=json(hueco("2026-11-20T11:00:00Z",{cuota:true}).deudas); assert.deepEqual([uno.length,uno[0].c,uno[0].una],[1,9500,undefined]);
});

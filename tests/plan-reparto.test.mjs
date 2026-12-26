// EL REPARTO DEL PERIODO (Plan › «A dónde va tu sueldo») y el interruptor «Restar del presupuesto».
// Motor real con el reloj clavado en el 21/11/2026; cifras inventadas (el repo es público).
// Se corre con TZ=Europe/Madrid y TZ=UTC. Al final, MUTANTES: cada uno rompe una regla del motor y la
// suite tiene que caer; si un mutante sobrevive, la suite no vigilaba esa regla.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {cargarMotor,base,NOV,mov,dia,escenariosApagado} from "./helpers/plan-reparto-fixture.mjs";

// Lo que dieron monthBudgetStats/dashboardBudgetStats/reservedSince en la rama de antes (73e202963), sin interruptor.
// Escenarios 5-7: la cuota sin enlazar ya no cuenta como gastado (bug 3, 21/12/2026: el Plan nunca la contaba).
const ORACULO_APAGADO=[{"mes":{"spent":180.5,"income":3000,"balance":2819.5,"budget":900,"reserved":0,"remaining":719.5,"against":180.5,"shown":180.5,"cycle":false,"nomina":3000},"dash":{"spent":180.5,"income":3000,"balance":2819.5,"budget":900,"reserved":0,"remaining":719.5,"against":180.5,"shown":180.5,"cycle":false,"nomina":3000},"res":0,"modo":{"spent":180.5,"income":3000,"balance":2819.5,"budget":900,"reserved":0,"remaining":3719.5,"against":-2819.5,"shown":2819.5,"cycle":false,"nomina":3000}},{"mes":{"spent":180.5,"income":3000,"balance":2819.5,"budget":900,"reserved":0,"remaining":719.5,"against":180.5,"shown":180.5,"cycle":false,"nomina":3000},"dash":{"spent":180.5,"income":3000,"balance":2819.5,"budget":900,"reserved":0,"remaining":719.5,"against":180.5,"shown":180.5,"cycle":false,"nomina":3000},"res":0,"modo":{"spent":180.5,"income":3000,"balance":2819.5,"budget":900,"reserved":0,"remaining":3719.5,"against":-2819.5,"shown":2819.5,"cycle":false,"nomina":3000}},{"mes":{"spent":180.5,"income":3000,"balance":2819.5,"budget":900,"reserved":0,"remaining":719.5,"against":180.5,"shown":180.5,"cycle":false,"nomina":3000},"dash":{"spent":180.5,"income":3000,"balance":2819.5,"budget":900,"reserved":0,"remaining":719.5,"against":180.5,"shown":180.5,"cycle":false,"nomina":3000},"res":0,"modo":{"spent":180.5,"income":3000,"balance":2819.5,"budget":900,"reserved":0,"remaining":3719.5,"against":-2819.5,"shown":2819.5,"cycle":false,"nomina":3000}},{"mes":{"spent":180.5,"income":3000,"balance":2819.5,"budget":900,"reserved":0,"remaining":719.5,"against":180.5,"shown":180.5,"cycle":false,"nomina":3000},"dash":{"spent":180.5,"income":3000,"balance":2819.5,"budget":900,"reserved":0,"remaining":719.5,"against":180.5,"shown":180.5,"cycle":false,"nomina":3000},"res":0,"modo":{"spent":180.5,"income":3000,"balance":2819.5,"budget":900,"reserved":0,"remaining":3719.5,"against":-2819.5,"shown":2819.5,"cycle":false,"nomina":3000}},{"mes":{"spent":180.5,"income":3000,"balance":2819.5,"budget":900,"reserved":0,"remaining":719.5,"against":180.5,"shown":180.5,"cycle":false,"nomina":3000},"dash":{"spent":180.5,"income":3000,"balance":2819.5,"budget":900,"reserved":0,"remaining":719.5,"against":180.5,"shown":180.5,"cycle":false,"nomina":3000},"res":0,"modo":{"spent":180.5,"income":3000,"balance":2819.5,"budget":900,"reserved":0,"remaining":3719.5,"against":-2819.5,"shown":2819.5,"cycle":false,"nomina":3000}},{"mes":{"spent":180.5,"income":3000,"balance":2819.5,"budget":750,"reserved":150,"remaining":569.5,"against":180.5,"shown":180.5,"cycle":false,"nomina":3000},"dash":{"spent":180.5,"income":3000,"balance":2819.5,"budget":750,"reserved":150,"remaining":569.5,"against":180.5,"shown":180.5,"cycle":false,"nomina":3000},"res":150,"modo":{"spent":180.5,"income":3000,"balance":2819.5,"budget":750,"reserved":150,"remaining":3569.5,"against":-2819.5,"shown":2819.5,"cycle":false,"nomina":3000}},{"mes":{"spent":180.5,"income":0,"balance":-180.5,"budget":900,"reserved":0,"remaining":719.5,"against":180.5,"shown":180.5,"cycle":true,"nomina":0},"dash":{"spent":180.5,"income":0,"balance":-180.5,"budget":900,"reserved":0,"remaining":719.5,"against":180.5,"shown":180.5,"cycle":true,"nomina":0},"res":0,"modo":{"spent":180.5,"income":0,"balance":-180.5,"budget":900,"reserved":0,"remaining":719.5,"against":180.5,"shown":180.5,"cycle":true,"nomina":0}}];

const deuda=extra=>Object.assign({id:"d1",name:"Préstamo sintético",value:12000,monthly:260,months:40,day:5,asOf:NOV-6,account:"sabadell"},extra||{});
const reciboAna={id:"r2",name:"Fibra sintética",amount:50,bankAmount:90,day:12,freq:"mes",account:"sabadell",
  reparto:[{id:"p1",n:"Ana",via:"debt",debtId:"d1",amt:40}]};
const meta=extra=>Object.assign({id:"g1",name:"Viaje",target:3000,saved:100,monthly:300},extra||{});
const rr=s=>Object.assign({},s,{settings:Object.assign({},s.settings,{reservaRules:(s.goals||[]).filter(g=>g.monthly>0).map(g=>({id:"rr"+g.id,name:"",kind:"fixed",value:g.monthly,goalId:g.id,mensual:true}))})});
const suma=r=>r.trozos.reduce((a,x)=>a+x.c,0);
const cargoCuota=mov("c1",5,260,{category:"otros",source:"ob:sabadell",merchant:"Cargo cuota"});
/* Un recibo cobrado en otro mes con «Mi ciclo» (22/12/2026). Nómina el 28/11: el ciclo va del 28/11 al 27/12, y el agua de
   diciembre (día 5, 96,40 €) la cobran por 88,15 €. `planVisto` mira el Plan otro día sin volver a cargar el motor. */
const delBanco=(id,fecha,amount,nombre,extra)=>Object.assign({id,extId:"x-"+id,date:fecha,merchant:nombre,obName:nombre,amount,
  ent:"sabadell",category:amount<0?"ingreso":"agua",source:"ob",status:"BOOK"},extra||{});
const nomina=fecha=>delBanco("n"+fecha,fecha,-1500,"NOMINA SINTETICA");
const agua=(fecha,extra)=>delBanco("ag1",fecha,88.15,"AGUAS SINTETICAS SA",extra);
const extracto=e=>({id:"t-"+e.id,extId:e.extId,ent:e.ent,date:e.date,amount:e.amount,merchant:e.merchant,status:"BOOK"});
const AGUA={id:"ag",name:"AGUAS SINTETICAS",amount:96.40,freq:"bimestral",months:[2,4,6,8,10,12],day:5,account:"sabadell",category:"agua"};
// Las dos cuentas llevan recibos: con una solo «diario» el motor no mira su extracto y el caso no probaba nada.
const enCiclo=(expenses,over)=>base(Object.assign({budget:800,settings:{expenseBanks:["sabadell"],budgetCycle:true},fixed:[AGUA],expenses,
  accounts:[{ent:"sabadell",role:"ambos",spendFrom:true,value:3000},{ent:"bbva",role:"fijos",value:900}],
  flows:[{id:"n",kind:"income",name:"NOMINA SINTETICA",amount:1500,day:28,to:"sabadell",freq:"mes"}]},over||{}));
const planVisto=(c,s,fecha)=>{
  const D=c.Date,T=Date.parse(fecha+"T12:00:00+01:00");
  c.Date=class extends D{constructor(...a){super(...(a.length?a:[T]));}static now(){return T;}};
  try{ return c.planReparto(s,{}); }finally{ c.Date=D; }
};
const cifras=(c,s,fecha)=>{ const r=planVisto(c,s,fecha); return [r.rec,r.gastado,r.libre,r.nRec]; };

const SUITE=[
["Entra y Libre: nómina + ingreso real, sin traspasos, duplicados ni devoluciones",c=>{
  const e=base().expenses.concat([
    mov("i2",6,-50,{merchant:"Venta sintética"}),
    mov("t1",7,-400,{category:"traspaso"}),
    mov("d1",8,-70,{possibleDup:true}),
    mov("v1",9,-30,{merchant:"Devolución pedido"}),
    mov("b1",10,-25,{category:"bizum"})]);
  const r=c.planReparto(base({expenses:e}),{});
  /* Regla única de lo gastado (directiva del dueño, 21/12/2026): solo la devolución de una compra lo baja; la venta y el
     Bizum recibido (75) son dinero que entra, enteros en «Entran», y no tocan lo gastado. */
  assert.equal(r.entra,300000+7500,"nómina 3000 + venta 50 + Bizum 25; la devolución no es dinero nuevo");
  assert.equal(r.devolucion,3000,"la devolución del pedido baja lo gastado");
  assert.equal(r.otros,7500);
  assert.equal(r.gastado,18050-3000,"lo gastado es el de Gastos: menos la devolución, no menos los ingresos");
  assert.equal(r.libre,r.entra-r.total);
}],
["Una devolución en un banco que NO es del día a día no es ingreso (misma regla que Gastos)",c=>{
  const b=base({expenses:base().expenses.concat([mov("dv9",12,-80,{merchant:"Devolución pedido",ent:"bbva"})]),accounts:base().accounts.concat([{ent:"bbva",role:"ahorro",value:10}])});
  const r=c.planReparto(b,{});
  assert.equal(r.entra,300000,"no suma a lo que entra");assert.equal(r.otros,0);
  // Hasta el 22/12/2026 aquí bajaba lo gastado del Plan y no el de Gastos: la compra de ese banco no cuenta en ninguno.
  assert.equal(r.gastado,Math.round(c.monthBudgetStats(b).gastado*100),"ni baja lo gastado");assert.equal(r.gastado,18050);
}],
["El aviso de pasarte del interruptor cuenta el margen de lo que ha entrado aparte, como Gastos",c=>{
  // Presupuesto 900, cuota 260: quedan 640. Gastado 700 y un Bizum de 100: contra el límite van 600, no se pasa.
  // Con lo gastado entero avisaba de 60 € de más (21/12/2026).
  const s=extra=>base({debts:[deuda()],expenses:[mov("n",1,-3000,{merchant:"Nómina"}),mov("g",5,700,{category:"super"})].concat(extra)});
  assert.equal(c.rptRestarNums(s([mov("b",6,-100,{category:"bizum"})]),deuda()).w,"");
  assert.notEqual(c.rptRestarNums(s([]),deuda()).w,"","sin el Bizum sí se pasa 60 €");
}],
["Sin nómina todavía: sin porcentajes ni Libre",c=>{
  const e=[mov("g1",5,120.5,{category:"super"}),mov("i2",6,-500,{merchant:"Venta sintética"})];
  const s=base({expenses:e,flows:[{id:"f1",kind:"income",name:"Nómina",amount:3000,day:3,to:"sabadell"}]});
  const r=c.planReparto(s,{});
  assert.equal(r.entra,null);assert.equal(r.libre,null);assert.equal(r.st,"wait");
  assert.ok(!r.trozos.some(x=>x.k==="lib"),"sin Libre");assert.ok(r.trozos.every(x=>x.p==null),"sin %");
  // Una nómina de otro mes anterior (sin flujo dado de alta) también la hace esperada.
  const previa=base({expenses:[mov("g1",5,120.5,{category:"super"}),{id:"np",date:dia(25,10),amount:-2800,category:"ingreso",merchant:"Nómina Empresa SL",ent:"sabadell"}]});
  assert.equal(c.planReparto(previa,{}).st,"wait");
  // Quien no cobra nómina nunca no se queda en «—»: entra lo que entra.
  const libre=base({expenses:[mov("g1",5,120.5,{category:"super"}),mov("i2",6,-500,{merchant:"Factura cliente"})]});
  assert.equal(c.planReparto(libre,{}).entra,50000,"entra lo que entra: la factura cobrada no baja lo gastado, así que cuenta entera");
}],
["Recibos: tu parte, sin deudas",c=>{
  const s=base({fixed:[{id:"r1",name:"Comunidad",amount:95,day:1,freq:"mes",account:"sabadell"},
    {id:"r3",name:"Internet",amount:30,bankAmount:60,day:28,freq:"mes",account:"sabadell",reparto:[{id:"p9",n:"Ana",via:"bizum",amt:30}]}],
    debts:[deuda()]});
  const r=c.planReparto(s,{});
  assert.equal(r.rec,12500,"95 + tu parte (30) de un recibo de 60");
  assert.equal(r.nRec,2);
  assert.equal(r.deu,26000);
}],
["Deudas: cuota del banco + lo que descuentas de un recibo, y cada euro en un solo trozo",c=>{
  const s=base({debts:[deuda()],fixed:[reciboAna]});
  const r=c.planReparto(s,{});
  assert.equal(r.rec,5000,"del recibo de 90 solo tus 50");
  assert.equal(r.deu,30000,"260 del banco + 40 descontados: la fila de Recibos dice 300");
  // Contraejemplo de la fórmula «cuota − descuento»: del banco salen 90 + 260 = 350 = 50 + 300.
  assert.equal(r.rec+r.deu,9000+26000);
  const hoy=21,pack=c.planChargesMonth(s,11,2026,hoy),fila=pack.pendingBills.concat(pack.paidBills).find(x=>x.kind==="debt");
  assert.equal(Math.round(fila.amount*100),r.deu,"lo mismo que cuenta Recibos para esa deuda");
}],
["Deuda con descuento (decisión de dinero): recibo de 100 con 53 a la deuda de 197 → Recibos 47, Deudas 250, suma 297",c=>{
  const rec={id:"r5",name:"Suministro sintético",amount:47,bankAmount:100,day:12,freq:"mes",account:"sabadell",
    reparto:[{id:"p5",n:"Ana",via:"debt",debtId:"d1",amt:53}]};
  const s=base({debts:[deuda({monthly:197,value:7880,months:40})],fixed:[rec]});
  const r=c.planReparto(s,{});
  assert.equal(r.rec,4700,"del recibo de 100 solo tus 47: los 53 no cuentan también en Recibos");
  assert.equal(r.deu,25000,"197 del banco + 53 descontados");
  assert.equal(r.rec+r.deu,29700,"lo que realmente sale del banco: 100 del recibo + 197 de la cuota");
}],
["Deuda con pago final: el pago final sale del banco y cuenta en Deudas ese mes",c=>{
  const d=deuda({months:7,asOf:NOV-6,value:2000,balloon:500,monthly:214.29,amort:214.29,day:25});
  const r=c.planReparto(base({debts:[d]}),{});
  assert.equal(r.deu,Math.round(c.debtCuotaIn(d,2026,11)*100)+50000);
}],
["Metas: el mayor entre el ritmo y lo ya movido; lo manual sin fecha no entra",c=>{
  const g=meta();
  let r=c.planReparto(rr(base({goals:[g]})),{});
  assert.equal(r.met,30000);assert.equal(r.qMet,30000);
  // Mover 120 con una reserva de este mes: sigue siendo 300 en el trozo, quedan 180.
  const conReserva=rr(base({goals:[g],reservaLog:[{id:"x",goalId:"g1",amount:120,date:dia(4)}]}));
  r=c.planReparto(conReserva,{});assert.equal(r.met,30000);assert.equal(r.qMet,18000);
  assert.equal(r.presupuesto,90000-12000,"lo reservado sale del presupuesto de gastos (como en Inicio)");assert.equal(r.gas,18050,"Gastos es lo gastado");assert.equal(r.previsto,78000-18050);assert.equal(r.reservasC,12000);
  // Más de lo previsto: manda lo movido (reserva 120 + gasto con meta 250).
  const mas=rr(base({goals:[g],reservaLog:[{id:"x",goalId:"g1",amount:120,date:dia(4)}],expenses:base().expenses.concat([mov("m1",9,250,{goalId:"g1"})])}));
  r=c.planReparto(mas,{});assert.equal(r.met,37000);assert.equal(r.qMet,0);
  assert.equal(r.gastado,18050,"el gasto con meta no es gasto");
  // Una reserva de OTRO mes no cuenta; una aportación manual (saved sube) tampoco inventa un mes.
  const otro=rr(base({goals:[meta({saved:2500})],reservaLog:[{id:"y",goalId:"g1",amount:700,date:dia(20,10)}]}));
  assert.equal(c.planReparto(otro,{}).met,30000);
}],
["Ahorro: aportaciones o inversión, sin lo que va a una meta",c=>{
  const apo=[{id:"a1",amount:200,ent:"myinvestor"}];
  let r=c.planReparto(base({aportaciones:apo}),{});
  assert.equal(r.aho,20000);assert.equal(r.qAho,20000);
  const inv=mov("v1",10,350,{category:"inversion",ent:"myinvestor"});
  r=c.planReparto(base({aportaciones:apo,expenses:base().expenses.concat([inv])}),{});
  assert.equal(r.aho,35000);assert.equal(r.qAho,0);assert.equal(r.gastado,18050,"invertir no es gastar");
  const conMeta=mov("v2",11,300,{category:"inversion",ent:"myinvestor",goalId:"g1"});
  r=c.planReparto(base({goals:[meta({monthly:null})],aportaciones:apo,expenses:base().expenses.concat([conMeta])}),{});
  assert.equal(r.aho,20000,"lo que ya va a la meta no es Ahorro");assert.equal(r.met,30000);
}],
["Gastos: lo gastado de verdad; lo que queda de presupuesto es previsión aparte; sin presupuesto, «Libre hasta hoy»",c=>{
  let r=c.planReparto(base({budget:100}),{});
  assert.equal(r.gas,18050,"gastado pasa del presupuesto");assert.equal(r.siGastasTodo,false);assert.equal(r.previsto,0);
  r=c.planReparto(base(),{});assert.equal(r.gas,18050,"no el presupuesto entero (26/11)");assert.equal(r.siGastasTodo,true);
  assert.equal(r.previsto,90000-18050);assert.equal(r.libreSiGastas,r.libre-r.previsto);
  r=c.planReparto(base({budget:0}),{});
  assert.equal(r.gas,18050);assert.equal(r.sinPresupuesto,true);assert.equal(r.st,"nobud");assert.equal(r.qGas,0);
  const otroBanco=mov("o1",9,40,{ent:"revolut",category:"ocio"});
  r=c.planReparto(base({expenses:base().expenses.concat([otroBanco]),accounts:base().accounts.concat([{ent:"revolut",role:"ahorro",value:10}])}),{});
  assert.equal(r.gastado,18050,"otro banco NO es gasto del Plan: ya va en Recibos/Deudas y Gastos no lo cuenta");
}],
["Te faltan: sin signo, «si gastas todo» y saldo frente a lo que QUEDA",c=>{
  const e=[mov("n1",3,-1000,{merchant:"Nómina Empresa SL"}),mov("g1",5,120.5,{category:"super"})];
  const s=base({expenses:e});
  let r=c.planReparto(s,{saldo:719.5});
  assert.equal(r.libre,100000-12050,"sobra lo que no se ha gastado");assert.equal(r.libreSiGastas,100000-90000,"y gastando el presupuesto entero, 100");
  // Más presupuesto que sueldo: hoy sobra; gastándolo todo faltaría. Eso es la previsión, no «Te faltan».
  r=c.planReparto(base({expenses:e,budget:1200}),{});assert.equal(r.falta,0);assert.equal(r.libreSiGastas,-20000);
  const alquiler={id:"r9",name:"Alquiler",amount:950,day:28,freq:"mes",account:"sabadell"};
  const s2=base({expenses:e,budget:1200,fixed:[alquiler]});
  r=c.planReparto(s2,{saldo:2029.5});
  assert.equal(r.falta,95000+12050-100000);assert.ok(r.falta>0&&r.libre<0);assert.equal(r.siGastasTodo,true);
  assert.equal(r.queda,95000+120000-12050,"lo que queda: el recibo y presupuesto − gastado");
  assert.equal(r.st,"cubre","saldo = lo que queda: lo cubre");
  r=c.planReparto(s2,{saldo:2029.49});assert.equal(r.st,"nollega");assert.equal(r.hueco,1);
  r=c.planReparto(s2,{});assert.equal(r.st,"faltan","sin saldo no se dice nada del saldo");
  // Gastado ya por encima del presupuesto: no es «si gastas todo».
  const s3=base({expenses:[mov("n1",3,-1000,{merchant:"Nómina Empresa SL"}),mov("g9",5,1500,{category:"super"})],budget:1200});
  r=c.planReparto(s3,{saldo:10});assert.equal(r.siGastasTodo,false);assert.equal(r.falta,50000);assert.equal(r.previsto,0);
}],
["Todo asignado: Libre exactamente 0",c=>{
  const e=[mov("n1",3,-1000,{merchant:"Nómina Empresa SL"}),mov("g1",5,120.5,{category:"super"})];
  const r=c.planReparto(base({expenses:e,budget:1000,aportaciones:[{id:"a1",amount:879.5,ent:"myinvestor"}]}),{});
  assert.equal(r.libre,0);assert.equal(r.st,"todo");assert.ok(!r.trozos.some(x=>x.k==="lib"));
  assert.equal(r.trozos.reduce((a,x)=>a+x.p,0),100);
}],
["Invariante: trozos + Libre = entra, al céntimo, en 400 estados",c=>{
  let semilla=12345;const rnd=()=>(semilla=(semilla*1103515245+12345)&0x7fffffff)/0x7fffffff;
  const cts=n=>Math.round(rnd()*n)/100;
  let comprobados=0;
  for(let i=0;i<400;i++){
    const e=[];
    if(rnd()<.85) e.push(mov("n"+i,3,-(200+Math.floor(rnd()*400000)/100),{merchant:"Nómina Empresa SL"}));
    if(rnd()<.5) e.push(mov("i"+i,6,-cts(50000),{merchant:"Venta sintética"}));
    if(rnd()<.4) e.push(mov("b"+i,7,-cts(20000),{category:"bizum"}));
    for(let k=0;k<Math.floor(rnd()*6);k++) e.push(mov("g"+i+"_"+k,2+k,cts(80000)+.01,{category:"super"}));
    if(rnd()<.3) e.push(mov("v"+i,9,cts(60000),{category:"inversion",ent:"myinvestor"}));
    if(rnd()<.3) e.push(mov("m"+i,10,cts(40000),{goalId:"g1"}));
    if(rnd()<.2) e.push(mov("k"+i,5,260,{source:"ob:sabadell"}));
    const s=base({expenses:e,budget:rnd()<.2?0:Math.round(rnd()*200000)/100,
      fixed:rnd()<.6?[{id:"r1",name:"Comunidad",amount:cts(30000),day:1+Math.floor(rnd()*28),freq:"mes",account:"sabadell"}].concat(rnd()<.4?[reciboAna]:[]):[],
      debts:rnd()<.6?[deuda({restarPres:rnd()<.5,monthly:Math.round(100+rnd()*30000)/100,day:rnd()<.2?null:1+Math.floor(rnd()*28)})]:[],
      goals:rnd()<.6?[meta({monthly:rnd()<.5?cts(80000):null})]:[],
      aportaciones:rnd()<.5?[{id:"a",amount:cts(40000),ent:"myinvestor"}]:[],
      reservaLog:rnd()<.3?[{id:"x",goalId:"g1",amount:cts(30000),date:dia(4)}]:[],
      settings:{expenseBanks:["sabadell"],budgetCycle:rnd()<.3}});
    const r=c.planReparto(s,{saldo:rnd()<.5?cts(500000):null});
    assert.ok(r.trozos.every(x=>Number.isInteger(x.c)&&x.c>=0),"céntimos enteros y sin trozos negativos");
    if(r.entra==null){ assert.equal(r.libre,null);assert.ok(r.trozos.every(x=>x.k!=="lib")); continue; }
    assert.equal(suma(r)+(r.libre<0?r.libre:0)-(r.libre>0?0:0),r.libre>0?r.entra:suma(r)+r.libre,"suma de trozos");
    assert.equal(r.libre,r.entra-r.total,"Libre = entra − trozos");
    assert.equal(r.trozos.reduce((a,x)=>a+x.c,0)+(r.libre>0?0:r.libre),r.entra,"trozos + Libre = entra ("+JSON.stringify(r.trozos)+")");
    const p=r.trozos.reduce((a,x)=>a+x.p,0);
    assert.equal(p,100,"porcentajes: siempre 100, también con Te faltan");
    if(r.falta>0){ assert.equal(r.faltaP,Math.min(100,Math.max(1,Math.round(r.falta*100/r.total))),"Te faltan sobre el total"); assert.ok(r.faltaP>=1&&r.faltaP<=100); }
    else assert.equal(r.faltaP,0);
    comprobados++;
  }
  assert.ok(comprobados>250,"el banco de estados ejerce el caso con nómina ("+comprobados+")");
}],
["Mi ciclo: del cobro al mismo día del mes siguiente; cada recibo una sola vez",c=>{
  const A={id:"ra",name:"Uno",amount:95,day:1,freq:"mes",account:"sabadell"};   // 1 dic dentro, 1 nov fuera
  const B={id:"rb",name:"Veinte",amount:40,day:20,freq:"mes",account:"sabadell"};// 20 nov dentro, 20 dic fuera
  const C={id:"rc",name:"Catorce",amount:12,day:14,freq:"mes",account:"sabadell"};// 14 nov (inicio) dentro, 14 dic (fin) fuera
  const N={id:"rn",name:"Sin día",amount:7,freq:"mes",account:"sabadell"};        // sin día: el periodo que contiene el día 1
  const e=[mov("n1",14,-3000,{merchant:"Nómina Empresa SL"}),mov("gv",10,999,{category:"super"}),mov("gh",16,30,{category:"super"})];
  const s=base({expenses:e,fixed:[A,B,C,N],settings:{expenseBanks:["sabadell"],budgetCycle:true}});
  const r=c.planReparto(s,{});
  assert.equal(r.periodo.cycle,true);
  assert.equal(r.rec,Math.round((95+40+12+7)*100),"1 dic + 20 nov + 14 nov + sin día (1 dic)");
  assert.equal(r.gastado,3000,"lo anterior al cobro no es de este ciclo");
  assert.equal(r.entra,300000);
  // Mes natural con los mismos datos: lo de noviembre entero.
  const n=c.planReparto(Object.assign({},s,{settings:{expenseBanks:["sabadell"]}}),{});
  assert.equal(n.periodo.cycle,false);assert.equal(n.rec,Math.round((95+40+12+7)*100));assert.equal(n.gastado,102900);
}],
["Traspaso propio: se enseña aparte y no suma a lo que entra",c=>{
  const r=c.planReparto(base({expenses:base().expenses.concat([mov("t1",7,-500,{category:"traspaso"})])}),{});
  assert.equal(r.traspaso,50000);assert.equal(r.entra,300000);
}],
["Escalera: tu cuota hoy y cuánto baja al acabar cada deuda, en orden de fin",c=>{
  const largo=deuda({id:"dl",monthly:300,months:40,asOf:NOV-6,day:5});
  const corto=deuda({id:"dc",monthly:50,months:10,asOf:NOV-6,day:25,value:500,name:"Corta"});
  const medio=deuda({id:"dm",monthly:100,months:12,asOf:NOV-6,day:10,value:1200,name:"Media"});
  const e=c.deudasEscalera(base({debts:[largo,corto,medio]}));
  assert.equal(e.hoy,45000);
  assert.deepEqual(Array.from(e.pasos.map(x=>x.id)),["dc","dm","dl"],"orden de fin");
  assert.deepEqual(Array.from(e.pasos.map(x=>x.v)),[40000,30000,0]);
  // dc: 10 cuotas con 6 pagadas y la del día 25 aún sin pagar: quedan 4 (nov, dic, ene, feb) y baja desde marzo.
  assert.equal(e.pasos[0].ultimo,2026*12+10+3);
  assert.equal(e.pasos[0].desde,e.pasos[0].ultimo+1);
  // Una deuda con descuento escala con tu parte entera (banco + descontado).
  assert.equal(c.deudasEscalera(base({debts:[deuda()],fixed:[reciboAna]})).hoy,30000);
  // Sin deudas vivas no hay escalera.
  assert.deepEqual(JSON.parse(JSON.stringify(c.deudasEscalera(base({debts:[deuda({months:6,asOf:NOV-12})]})))),{hoy:0,pasos:[]});
}],
["Metas arriba: ritmo, hueco para llegar a tiempo y fechas pasadas con la previsión de siempre",c=>{
  const gs=[meta({id:"a",target:1200,saved:0,monthly:50,deadline:"2027-11"}),
    meta({id:"b",target:600,saved:0,monthly:200,deadline:"2027-05"}),
    meta({id:"c",target:500,saved:100,monthly:null,deadline:"2026-09"}),
    meta({id:"d",target:100,saved:100,monthly:null,done:true})];
  const r=c.metasResumen(rr(base({goals:gs})));
  assert.equal(r.ritmo,25000);assert.equal(r.vencidas,1);
  assert.equal(r.hueco,Math.ceil(120000/12)-5000,"solo la que va tarde, lo que le falta al mes");
  assert.equal(r.ahorrado,20000);assert.equal(r.objetivo,240000);
  assert.equal(r.conFecha,3,"las abiertas con fecha (la hecha no cuenta)");
  assert.deepEqual([r.colchon,r.metas],[false,4],"dice qué entra en la suma: cuatro metas, sin básicas");
  // La Libertad creada ni suma (su objetivo aplastaría al resto) ni cuenta como meta; el colchón sí (dueño, 01/12).
  const rl=c.metasResumen(rr(base({goals:gs.concat([meta({id:"l",kind:"libertad",name:"Libertad",target:0,saved:0,monthly:null}),meta({id:"e",kind:"emergencia",name:"Colchón",target:0,saved:0,monthly:null})])})));
  assert.deepEqual([rl.ahorrado,rl.objetivo,rl.colchon,rl.metas],[20000,240000,true,4]);
  // Sin ninguna fecha no hay «A tiempo · Todas» que decir.
  assert.equal(c.metasResumen(rr(base({goals:[meta({id:"s",target:500,saved:0,monthly:50}),meta({id:"t",target:900,saved:0,monthly:null})]}))).conFecha,0);
}],
["Te faltan: los porcentajes suman 100 sobre lo que hay que pagar y lo que falta es una parte de eso",c=>{
  // Entran 1.500 y el plan pide mucho más: 1.500 de base daría 236 %, que no dice nada.
  const e=base().expenses.map(x=>x.amount<0?Object.assign({},x,{amount:-1500}):x);
  const r=c.planReparto(rr(base({expenses:e,budget:900,goals:[meta({id:"a",monthly:1500})]})),{});
  assert.ok(r.falta>0&&r.entra===150000,"el caso es de Te faltan");
  assert.equal(r.trozos.reduce((a,x)=>a+x.p,0),100,"suman 100");
  assert.ok(r.trozos.every(x=>x.p>=0&&x.p<=100),"ninguno pasa de 100");
  assert.equal(r.faltaP,Math.round(r.falta*100/r.total),"lo que falta, sobre el mismo total");
  assert.ok(r.faltaP<=100);
  const rec=r.trozos.find(x=>x.k==="rec");
  assert.equal(rec.p,Math.round(rec.c*100/r.total),"cada trozo, su parte del total (entre redondeos)");
}],
["Espejo 26/11 (cifras inventadas, la forma de su hoja): «Te sobran» sale de lo gastado y la cuota que resta del presupuesto va una sola vez",c=>{
  // Mi ciclo, tres cuotas (dos cobradas y enlazadas, una pendiente en otro banco con «Restar del presupuesto»), ahorro y un
  // gasto real muy por debajo del presupuesto. Antes la fila Gastos restaba el presupuesto entero (1.079,60) y no lo gastado.
  const tr={ent:"tr",role:"ahorro",value:900};
  const coche=deuda({id:"dc",name:"Coche sintético",monthly:320,day:5}), movil=deuda({id:"dm",name:"Móvil sintético",monthly:45.5,day:10,value:500,months:12});
  const gym=on=>deuda({id:"dg",name:"Gym sintético",monthly:120.4,day:29,value:1400,months:12,account:"tr",restarPres:on});
  const st=on=>base({budget:1200,settings:{expenseBanks:["sabadell"],budgetCycle:true},accounts:base().accounts.concat([tr]),
    expenses:[mov("n1",3,-3000,{merchant:"Nómina Empresa SL"}),mov("g1",6,300,{category:"super"}),mov("g2",14,150.25,{category:"ocio"}),
      mov("b1",15,-40,{category:"bizum"}),
      mov("c1",5,320,{category:"deudas",debtId:"dc",source:"ob:sabadell"}),mov("c2",10,45.5,{category:"deudas",debtId:"dm",source:"ob:sabadell"})],
    fixed:[{id:"r1",name:"Luz",amount:60,day:8,freq:"mes",account:"sabadell"},{id:"r2",name:"Fibra",amount:35,day:15,freq:"mes",account:"sabadell"}],
    debts:[coche,movil,gym(on)],aportaciones:[{id:"a1",amount:400,ent:"myinvestor"}]});
  const r=c.planReparto(st(true),{}), off=c.planReparto(st(false),{});
  assert.equal(r.deu,32000+4550+12040,"las tres cuotas, cada una una vez");
  // Vía 1, el motor. Vía 2, independiente: lo que dice Gastos/Inicio (monthBudgetStats) y las sumas a mano.
  const mb=c.monthBudgetStats(st(true));
  // Desde el 21/12/2026 el Bizum recibido no baja lo gastado: entra en «Entran» (el libre no cambia, solo de fila).
  const gastadoGastos=Math.round(mb.gastado*100);
  assert.equal(gastadoGastos,45025,"Gastos: lo gastado, sin restar el Bizum recibido");
  assert.equal(r.gas,gastadoGastos,"la fila Gastos es lo gastado de verdad, el mismo número que Gastos");
  const aMano=300000+4000-(6000+3500)-(32000+4550+12040)-40000-gastadoGastos;
  assert.equal(r.libre,aMano,"Te sobran = entra − recibos − cuotas − ahorro − lo gastado");
  assert.equal(r.libre,160885);
  // La cuota con el interruptor no se cuenta otra vez dentro de Gastos: lo que sobra HOY es igual con o sin él.
  assert.equal(off.libre,r.libre,"el interruptor no mueve «Te sobran»");
  // La previsión: lo que queda del presupuesto que Inicio enseña («libres de»), que ya no incluye la cuota.
  assert.equal(Math.round(mb.budget*100),120000-12040);
  // El Bizum recibido (40) da margen: lo que queda es lo que dice Gastos («X € por debajo»).
  assert.equal(r.previsto,Math.round(mb.budget*100)-gastadoGastos+4000);
  assert.equal(r.previsto,Math.round(mb.remaining*100));
  assert.equal(r.libreSiGastas,aMano-r.previsto);
}],
["Icono de deuda: «casa» en el nombre no fuerza la casa",c=>{
  const k=n=>c.debtIcoKind(n);
  assert.equal(k("Financiación del gimnasio en casa con cinta"),"card");
  assert.equal(k("Hipoteca del piso"),"home");assert.equal(k("Préstamo del coche"),"car");
  assert.equal(k("Reforma de la casa"),"card","«casa» a secas no es la hipoteca");
  assert.equal(k("Móvil nuevo"),"phone");assert.equal(k("Préstamo a mamá"),"person");
  assert.equal(k("Máster de la universidad"),"study");assert.equal(k("Unidad de cocina"),"card","«uni» dentro de otra palabra no es estudios");
}],
["Interruptor: la reserva se calcula, baja el presupuesto (no lo que sobra hoy) y no escribe nada",c=>{
  const off=base({debts:[deuda()],fixed:[reciboAna]}),on=base({debts:[deuda({restarPres:true})],fixed:[reciboAna]});
  const antes=JSON.stringify(on),a=c.planReparto(off,{}),b=c.planReparto(on,{});
  assert.equal(JSON.stringify(on),antes,"el estado no se toca");assert.deepEqual(on.reservaLog,[],"y no hay reserva escrita");
  assert.equal(b.reservaDeudas,30000,"tu parte de la cuota: 260 + 40");
  assert.equal(b.presupuesto,90000-30000);assert.equal(b.gas,18050,"Gastos es lo gastado, con o sin interruptor");
  assert.equal(b.libre,a.libre,"lo que sobra HOY no cambia: la cuota va una vez, en Deudas");
  assert.equal(a.previsto-b.previsto,30000,"lo que queda por gastar baja lo que cuesta la cuota");
  assert.equal(b.libreSiGastas-a.libreSiGastas,30000,"gastándolo todo sobra eso más: el presupuesto ya incluía la cuota");
  assert.equal(b.entra,a.entra,"no entra dinero");assert.equal(b.deu,a.deu,"la cuota sigue en Deudas");
  // Se pasa del presupuesto que queda: «Te pasas».
  const pasa=base({debts:[deuda({restarPres:true})],expenses:base().expenses.concat([mov("g8",9,500,{category:"super"})])});
  const p=c.planReparto(pasa,{});
  assert.equal(p.pasa,true);assert.equal(p.pasaC,Math.round((680.5-(900-260))*100));assert.equal(p.gas,68050);assert.equal(p.previsto,0);
  // Deuda acabada o sin cuota este mes: no resta.
  assert.equal(c.planReparto(base({debts:[deuda({restarPres:true,months:6,asOf:NOV-12})]}),{}).reservaDeudas,0);
}],
["Interruptor: un cargo de cuota sin enlazar no resta dos veces",c=>{
  const s=base({debts:[deuda({restarPres:true})],expenses:base().expenses.concat([cargoCuota])});
  const r=c.planReparto(s,{});
  assert.equal(r.gastado,18050,"el cargo de la cuota no es además gasto");
  assert.equal(r.presupuesto,90000-26000);
  const mb=c.monthBudgetStats(s);
  assert.equal(mb.spent,180.5,"Inicio tampoco lo cuenta dos veces");assert.equal(mb.budget,640);assert.equal(mb.reserved,260);
  // Con el interruptor apagado tampoco cuenta (bug 3, 21/12/2026): la cuota sin enlazar va en Deudas, no en
  // lo gastado; antes Inicio la contaba (440,50) y el Plan no, y no casaban. El límite no baja.
  const off=c.monthBudgetStats(base({debts:[deuda()],expenses:base().expenses.concat([cargoCuota])}));
  assert.equal(off.spent,180.5);assert.equal(off.budget,900);
  // Enlazado (debtId) o no: una sola resta.
  const enlazado=base({debts:[deuda({restarPres:true})],expenses:base().expenses.concat([Object.assign({},cargoCuota,{debtId:"d1",category:"deudas"})])});
  assert.equal(c.monthBudgetStats(enlazado).spent,180.5);assert.equal(c.monthBudgetStats(enlazado).budget,640);
  // Otro importe el mismo mes (una amortización extra) sí es gasto normal.
  const extra=base({debts:[deuda({restarPres:true})],expenses:base().expenses.concat([Object.assign({},cargoCuota,{id:"c2",amount:1000})])});
  assert.equal(c.monthBudgetStats(extra).spent,1180.5);
}],
["Interruptor puesto: Inicio y Gastos bajan el límite lo que cuesta la cuota (también en Mi ciclo)",c=>{
  const on=base({debts:[deuda({restarPres:true})],fixed:[reciboAna]});
  const mb=c.monthBudgetStats(on);assert.equal(mb.reserved,300);assert.equal(mb.budget,600);assert.equal(mb.remaining,419.5);
  const ciclo=Object.assign({},on,{settings:{expenseBanks:["sabadell"],budgetCycle:true},expenses:[mov("n1",14,-3000,{merchant:"Nómina Empresa SL"}),mov("gh",16,30,{category:"super"})]});
  const mc=c.monthBudgetStats(ciclo);
  assert.equal(mc.cycle,true);assert.equal(mc.reserved,260+40,"la cuota del 5 de diciembre cae en el ciclo del 14/11 al 14/12; su descuento, de su recibo del 12");
  assert.equal(c.monthBudgetStats(Object.assign({},ciclo,{debts:[deuda()]})).reserved,0,"apagado, nada");
}],
["Con todo apagado, ninguna cifra actual cambia (oráculo de la rama anterior)",c=>{
  const pick=b=>({spent:b.spent,income:b.income,balance:b.balance,budget:b.budget,reserved:b.reserved,remaining:b.remaining,against:b.against,shown:b.shown,cycle:b.cycle,nomina:b.nomina});
  const real=escenariosApagado().map(s=>({mes:pick(c.monthBudgetStats(s)),dash:pick(c.dashboardBudgetStats(s)),res:c.reservedSince(s,0),modo:pick(c.monthBudgetStats(s,null,null,"net"))}));
  assert.deepEqual(JSON.parse(JSON.stringify(real)),ORACULO_APAGADO);
}],
["Gastos del Plan == gastado de Gastos (mismo state y periodo), con otro banco, cuota, recibo, devolución y traspaso",c=>{
  for(const ciclo of [false,true]){
    const s=base({settings:{expenseBanks:["sabadell"],budgetCycle:ciclo},
      accounts:base().accounts.concat([{ent:"bbva",role:"ahorro",value:10}]),
      debts:[deuda()],fixed:[{id:"r1",name:"Comunidad",amount:95,day:1,freq:"mes",account:"sabadell"}],
      expenses:base().expenses.concat([
        mov("o1",9,300,{ent:"bbva",category:"ocio"}),mov("o2",10,412.7,{ent:"bbva",category:"hogar"}),
        mov("c1",5,260,{category:"deudas",source:"ob:sabadell",debtId:"d1"}),
        mov("rc",6,95,{category:"otros",reciboId:"r1"}),
        mov("dv",8,-30,{merchant:"Devolución pedido"}),
        mov("tr",7,500,{category:"traspaso"}),mov("tr2",7,-500,{category:"traspaso"})])});
    const bs=c.monthBudgetStats(s), r=c.planReparto(s,{});
    assert.equal(r.gastado,Math.round(bs.gastado*100),"ciclo="+ciclo+": Plan = lo gastado de Gastos (`gastadoDeSumas`)");
    assert.equal(r.gastado,18050-3000,"solo super+ocio, sin otro banco, cuota, recibo ni traspaso");
  }
}],
/* «Entran» de 1.620 con una nómina de 1.500 (22/12/2026): la llegada de un traspaso entre tus bancos que el banco manda como
   «ingreso» sumaba en el Plan, y Gastos ya la apartaba. La pareja se busca en todo el histórico, no solo en el periodo. */
["El traspaso entre tus cuentas reconocido por su pareja no entra: Plan, Gastos e Inicio, por mes y por ciclo",c=>{
  const banco=(id,ent,f,amount,merchant,category)=>({id,ent,date:f,amount,merchant,obName:merchant,category,source:"ob",status:"BOOK"});
  const nom=banco("n","caixabank",dia(3),-1500,"NOMINA ACME SL","ingreso"), cafe=banco("g","caixabank",dia(20),3.2,"Panaderia Ejemplo","super");
  const llega=(f,k)=>banco("e","trade_republic",f,-120,"Marta Vidal Ejemplo",k||"ingreso"), sale=(f,k)=>banco("s","caixabank",f,120,"Traspaso a Trade Republic",k||"otros");
  const casos=[
    ["sin traspaso",[],150000,320,0],
    ["la pareja en el periodo",[sale(dia(15)),llega(dia(15))],150000,320,12000],
    ["ya marcada como traspaso",[sale(dia(15),"traspaso"),llega(dia(15),"traspaso")],150000,320,12000],
    ["salió antes de empezar el periodo",[sale(dia(1)),llega(dia(4))],150000,320,12000],
    ["salió el mes pasado",[sale(dia(31,10)),llega(dia(3))],150000,320,12000],
    ["llegó el mes pasado",[sale(dia(3)),llega(dia(31,10))],150000,320,0],
    // Con una sola mitad no hay pareja: es lo que diga su categoría, igual que en Gastos.
    ["solo la llegada",[llega(dia(15))],162000,320,0],
    ["solo la salida",[sale(dia(15))],150000,12320,0]];
  for(const ciclo of [false,true]) for(const [n,filas,entra,gastado,traspaso] of casos){
    const s=base({budget:0,settings:{expenseBanks:["caixabank","trade_republic"],budgetCycle:ciclo,profile:{fullName:"Marta Vidal Ejemplo"}},
      accounts:[{id:"cx",ent:"caixabank",role:"ambos",value:1000},{id:"tr",ent:"trade_republic",role:"diario",spendFrom:true,value:900}],
      expenses:[nom,cafe].concat(filas)});
    const donde=n+", ciclo="+ciclo, r=c.planReparto(s,{}), g=c.monthBudgetStats(s), i=c.dashboardBudgetStats(s);
    assert.equal(r.entra,entra,donde+": Entran"); assert.equal(r.gastado,gastado,donde+": gastado");
    assert.equal(r.libre,entra-gastado,donde+": Libre"); assert.equal(r.traspaso,traspaso,donde+": traspasos del pie");
    [["Gastos",g],["Inicio",i]].forEach(([d,x])=>{
      assert.equal(Math.round(x.gastado*100),r.gastado,donde+": gastado de "+d);
      // Mi ciclo aparta la nómina que lo abre de sus ingresos; el Plan la suma.
      assert.equal(Math.round(x.income*100)+(ciclo?150000:0),r.entra,donde+": ingresos de "+d); });
  }
}],
["Metas: un «importe mensual» suelto en la meta (sin regla) NO es «Apartas» ni resta de Libre; una regla sí",c=>{
  const g=[{id:"g1",name:"Disney",target:1743,saved:395,monthly:290},{id:"g2",name:"Mueble",target:500,saved:0}];
  const sin=c.planReparto(base({goals:g}),{});
  assert.equal(sin.met,0,"sin regla ni movimientos, nada asignado");
  assert.equal(sin.nMet,0);
  assert.equal(c.metasResumen(base({goals:g})).ritmo,0,"la cabecera de Metas tampoco dice «apartas 290»");
  assert.equal(sin.libre,sin.entra-sin.total);
  const con=base({goals:g,settings:{expenseBanks:["sabadell"],reservaRules:[{id:"r1",name:"",kind:"fixed",value:150,goalId:"g1",mensual:true}]}});
  assert.equal(c.planReparto(con,{}).met,15000,"con regla, su importe");
  assert.equal(c.planReparto(con,{}).libre,sin.libre-15000);
  const mov1=base({goals:g,reservaLog:[{id:"x",goalId:"g1",amount:40,date:dia(4)}]});
  assert.equal(c.planReparto(mov1,{}).met,4000,"un movimiento real del periodo sí cuenta");
  assert.equal(c.goalEta(g[0],c.metaRitmoMensual(base({goals:g}),g[0])).text!=="",true,"la previsión sigue usando el importe de la meta");
}],
["Cuadre con «Ya pagados»: Σ cargos de lo pagado = recibos pagados + cuotas pagadas (bug 1, 21/12/2026)",c=>{
  // Cuota de 118,60 enlazada a mano a un cargo de 82,35 y un recibo de 50 cobrado a 50,30: el Plan pinta lo cobrado.
  const d={id:"d1",name:"Préstamo sintético",value:5000,monthly:118.6,months:40,day:5,asOf:NOV-6,account:"sabadell"};
  const f={id:"r1",name:"Gimnasio sintético",amount:50,day:4,freq:"mes",account:"sabadell"};
  const e=base().expenses.concat([mov("q1",5,82.35,{category:"deudas",source:"ob",merchant:"Préstamo sintético",debtId:"d1",debtManual:true}),
    mov("p1",4,50.3,{category:"recibos",source:"ob",merchant:"Gimnasio sintético"})]);
  const s=base({fixed:[f],debts:[d],expenses:e});
  const pack=c.planChargesMonth(s,11,2026,21);
  const cargo=pack.paidBills.reduce((a,x)=>a+Math.round((x.amount+(c.planChargeChanged(x)?x.paidAmount-x.plannedBankAmount:0))*100),0);
  const r=c.planReparto(s,{});
  const deuPag=r.deudas.reduce((a,x)=>a+x.pagadoC,0);
  assert.equal(r.recPagado+deuPag,cargo,"lo pagado del reparto es lo que salió del banco");
  assert.equal(r.deu,deuPag,"la cuota pagada a otra cifra cuenta lo cobrado (regla 4.26.200)");
  assert.equal(r.nDeu,1,"la fila Deudas de la hoja cuenta la deuda que suma su importe");
}],
["«5 recibos · 2 deudas»: singular y plural de los dos lados, solo recibos, solo deudas y ninguno (es/en/ca; dueño, 24/12/2026)",c=>{
  const casos=[[5,2],[1,1],[2,0],[1,0],[0,2],[0,1],[0,0]];
  const esperado={es:["5 recibos · 2 deudas","1 recibo · 1 deuda","2 recibos","1 recibo","2 deudas","1 deuda","0 recibos"],
    en:["5 bills · 2 debts","1 bill · 1 debt","2 bills","1 bill","2 debts","1 debt","0 bills"],
    ca:["5 rebuts · 2 deutes","1 rebut · 1 deute","2 rebuts","1 rebut","2 deutes","1 deute","0 rebuts"]};
  Object.keys(esperado).forEach(l=>{ vm.runInContext("CURLANG="+JSON.stringify(l),c); assert.deepEqual(casos.map(([r,d])=>c.rptRecibosTxt(r,d)),esperado[l],l); });
  vm.runInContext('CURLANG="es"',c);
}],
["Ahorro sin aportación configurada: lo dice y enseña lo invertido que cuenta (bug 2)",c=>{
  const inv=(id,d,a,x)=>mov(id,d,a,Object.assign({category:"inversion",merchant:"Bróker sintético"},x||{}));
  const s=base({expenses:base().expenses.concat([inv("v1",2,50),inv("v2",16,3.36),inv("v3",16,50,{possibleDup:true})])});
  const r=c.planReparto(s,{});
  assert.equal(r.ahoPlan,0);assert.equal(r.sinAportacion,true,"sin aportaciones, la hoja no dice «0,00 €» a secas");
  assert.equal(r.inversion,5336);
  assert.deepEqual(Array.from(r.inversionIds).sort(),["v1","v2"],"los movimientos que suma «Invertido», sin el repetido");
  const con=c.planReparto(base({aportaciones:[{id:"a1",name:"Plan",amount:100}],expenses:s.expenses}),{});
  assert.equal(con.sinAportacion,false);
}],
["«Añadir 100 €»: lo invertido pasa a plan y el Plan no cambia de total (21/12/2026)",c=>{
  const inv=(id,d,a,x)=>mov(id,d,a,Object.assign({category:"inversion",merchant:"Bróker sintético",ent:"trade_republic"},x||{}));
  const con=(mas,over)=>base(Object.assign({expenses:base().expenses.concat(mas)},over||{}));
  const propone=s=>{ const p=c.aportacionDetectada(s,c.planReparto(s,{})); return p&&Object.assign({},p); };
  const cifras=s=>{ const r=c.planReparto(s,{}); return {ahorro:r.aho,metas:r.met,total:r.total,libre:r.libre,pendiente:r.qAho,sin:r.sinAportacion}; };
  // Con y sin banco, y con una meta de inversión que ya aparta lo suyo: la aportación no se cuenta también en Metas.
  const libertad={goals:[{id:"lib",kind:"libertad",name:"Libertad",target:50000,saved:0}],
    settings:{expenseBanks:["sabadell"],reservaRules:[{id:"rr1",name:"",kind:"fixed",value:30,goalId:"lib",mensual:true}]}};
  [[{},"trade_republic",0],[{},"sabadell",0],[libertad,"trade_republic",3000]].forEach(([over,ent,metas])=>{
    const s=con([inv("v1",2,60,{ent}),inv("v2",16,40,{ent})],over), antes=cifras(s);
    assert.deepEqual([antes.ahorro,antes.metas,antes.pendiente,antes.sin],[10000,metas,0,true]);
    const despues=cifras(Object.assign({},s,{aportaciones:[Object.assign({id:"a1",name:"Inversión"},propone(s))]}));
    assert.deepEqual(despues,Object.assign({},antes,{sin:false}),"100 → 100, y nada pendiente de ahorro");
  });
  // El banco, solo si todo salió del mismo bróker. Lo que no suma en «Invertido» no opina.
  const TR="trade_republic", p=(amount,ent)=>({bolsa:"inversion",amount,ent});
  assert.deepEqual(propone(con([inv("v1",2,50),inv("v2",16,3.36),inv("v3",16,50,{ent:"myinvestor",possibleDup:true})])),p(53.36,TR));
  assert.deepEqual(propone(con([inv("v1",2,60),inv("v2",16,40,{ent:"myinvestor"})])),p(100,""),"dos brókers: sin banco");
  assert.deepEqual(propone(con([inv("v1",2,100,{ent:"sabadell"})])),p(100,""),"sale del banco del día a día: sin banco");
  assert.deepEqual(propone(con([inv("v1",2,100,{ent:undefined})])),p(100,""),"apuntado a mano sin banco");
  // Nada que proponer: sin inversión, o con una aportación ya puesta (la de 0 € no cuenta).
  assert.equal(propone(base()),null);
  assert.equal(propone(con([inv("v1",2,100)],{aportaciones:[{id:"a1",name:"Plan",amount:20}]})),null);
  assert.deepEqual(propone(con([inv("v1",2,100)],{aportaciones:[{id:"a1",name:"Plan",amount:0}]})),p(100,TR));
}],
["Mi ciclo: el recibo cobrado en el mes de antes cuenta el día que salió (22/12/2026)",c=>{
  const n=nomina("2026-11-28");
  assert.deepEqual(cifras(c,enCiclo([n,agua("2026-11-30")]),"2026-12-08"),[8815,0,141185,1],"cobrado el 30/11: es de este ciclo");
  assert.deepEqual(cifras(c,enCiclo([n,agua("2026-12-05")]),"2026-12-08"),[8815,0,141185,1],"cobrado en su día, igual");
  assert.deepEqual(cifras(c,enCiclo([n]),"2026-12-04"),[9640,0,140360,1],"sin cobrar, lo previsto y en su día");
  assert.deepEqual(cifras(c,enCiclo([n,agua("2026-11-30"),nomina("2026-12-28")]),"2026-12-29"),[0,0,150000,0],"en el ciclo siguiente ya no está");
}],
["Mes natural: el recibo cobrado en el mes de antes sigue en el mes de su recibo",c=>{
  const s=enCiclo([nomina("2026-11-28"),agua("2026-11-30")],{settings:{expenseBanks:["sabadell"]}});
  assert.deepEqual(cifras(c,s,"2026-12-08"),[8815,0,null,1]);
}],
["Mi ciclo con la nómina retrasada: el recibo de enero cobrado el 30/12 sale de la nómina de noviembre, una vez",c=>{
  // El ciclo acababa el 27/12 y el 2/01 sigue abierto: lo cobrado hasta hoy es de esta nómina (23/12/2026), también lo adelantado.
  const s=enCiclo([nomina("2026-11-28"),agua("2026-12-30")],{fixed:[Object.assign({},AGUA,{months:[1,3,5,7,9,11]})]});
  assert.deepEqual(cifras(c,s,"2026-12-31"),[0,8815,141185,0],"antes de enero, en Gastos");
  assert.deepEqual(cifras(c,s,"2027-01-02"),[8815,0,141185,1],"ya en enero, en Recibos");
}],
["Mi ciclo: hasta que empieza el mes del recibo el cargo va en Gastos, y solo ahí",c=>{
  assert.deepEqual(cifras(c,enCiclo([nomina("2026-11-28"),agua("2026-11-30")]),"2026-11-30"),[0,8815,141185,0]);
}],
["Mi ciclo: el recibo de enero cobrado el 30/12 es del año de antes",c=>{
  const s=enCiclo([nomina("2026-12-28"),agua("2026-12-30")],{fixed:[Object.assign({},AGUA,{months:[1,3,5,7,9,11]})]});
  assert.deepEqual(cifras(c,s,"2027-01-08"),[8815,0,141185,1]);
}],
["Mi ciclo: cobrado antes de que acabe el ciclo anterior a su mes, en un banco que no es de gasto diario",c=>{
  // Ciclo del 28/10 al 27/11 y el agua del 5/12 cobrada el 22/11: Gastos no la cuenta, así que sin Recibos no contaba en ningún sitio.
  const s=enCiclo([nomina("2026-10-28"),agua("2026-11-22",{ent:"bbva"})],{fixed:[Object.assign({},AGUA,{account:"bbva"})]});
  assert.deepEqual(cifras(c,s,"2026-11-26"),[8815,0,141185,1]);
}],
["Mi ciclo: un cargo que da por pagados dos meses cuenta una vez",c=>{
  // La luz del día 1 cobrada el 30/11 paga noviembre (por el extracto o por su nombre) y diciembre (adelantado).
  const luz=delBanco("lz1","2026-11-30",50,"LUZ SINTETICA",{category:"luz"});
  const s=bankTx=>enCiclo([nomina("2026-11-28"),luz],{bankTx,fixed:[{id:"lz",name:"LUZ SINTETICA",amount:50,freq:"mes",day:1,account:"sabadell",category:"luz"}]});
  assert.deepEqual(cifras(c,s([]),"2026-12-08"),[5000,0,145000,1],"por su nombre");
  assert.deepEqual(cifras(c,s([extracto(luz)]),"2026-12-08"),[5000,0,145000,1],"por el extracto");
}],
["Mi ciclo: cada recibo pagado cuenta en un solo ciclo, el del día que salió, en 200 estados",c=>{
  // Con enteros de 32 bits: el generador del caso de los 400 estados pierde precisión y acaba repitiendo los mismos.
  let semilla=2212;const rnd=()=>{ semilla=semilla+0x6D2B79F5|0; let x=Math.imul(semilla^semilla>>>15,1|semilla); x=x+Math.imul(x^x>>>7,61|x)^x; return ((x^x>>>14)>>>0)/4294967296; };
  const hasta=n=>Math.floor(rnd()*n), utc=(t,d)=>Date.UTC(Math.floor(t/12),t%12,d), ymd=ms=>new Date(ms).toISOString().slice(0,10);
  const TIPOS=[["AGUAS SINTETICAS","agua"],["LUZ SINTETICA","luz"],["GIMNASIO SINTETICO","deporte"]], DIA=864e5;
  let otroMes=0, conRecibos=0;
  for(let i=0;i<200;i++){
    const cobro=1+hasta(28), fixed=[], cargos=[], noms=[];
    TIPOS.forEach(([name,category],k)=>{
      if(rnd()<.35) return;
      // Agua y luz, hasta 13 días antes; el gimnasio, lo suyo. Cada recibo cobra con un adelanto parecido y siempre lo previsto o
      // siempre otra cifra: mezclado, un mensual se queda con el cargo del mes vecino (eso es del emparejado, no del ciclo).
      const adelanto=k<2?hasta(17)-13:hasta(3), par=hasta(3), day=1+hasta(rnd()<.5?8:28), account=rnd()<.5?"sabadell":"bbva", amount=40+30*k, clavado=k>1||rnd()<.5;
      fixed.push({id:"r"+k,name,amount,day,account,category,freq:par===2?"mes":"bimestral",months:par===2?undefined:[1,2,3,4,5,6,7,8,9,10,11,12].filter(m=>m%2===par)});
      for(let t=NOV-2;t<NOV+5;t++){
        if(par!==2&&(t%12+1)%2!==par) continue;
        const ms=utc(t,day)+Math.min(adelanto+hasta(3),new Date(utc(t+1,0)).getUTCDate()-day)*DIA; // tarde, pero en su mes
        if(new Date(ms).getUTCMonth()!==t%12) otroMes++;
        cargos.push(delBanco("c"+k+"_"+t,ymd(ms),clavado?amount:amount+(t%12+1)/100,name+" SA",{ent:account,category}));
      }
    });
    for(let t=NOV-3;t<NOV+4;t++) noms.push(nomina(ymd(utc(t,cobro))));
    const conExtracto=rnd()<.5;
    for(let t=NOV-1;t<NOV+3;t++){
      // Cada ciclo, visto su último día o uno cualquiera: solo existe lo cobrado hasta entonces.
      const ini=utc(t,cobro), dias=Math.round((utc(t+1,cobro)-ini)/DIA), hoy=ymd(ini+(rnd()<.5?dias-1:hasta(dias))*DIA);
      const van=cargos.filter(e=>e.date<=hoy);
      const r=planVisto(c,enCiclo(noms.filter(e=>e.date<=hoy).concat(van),{fixed,bankTx:conExtracto?van.map(extracto):[]}),hoy);
      const salio=van.filter(e=>e.date>=ymd(ini)).reduce((a,e)=>a+Math.round(e.amount*100),0);
      assert.equal(r.recPagado+r.gastado,salio,"estado "+i+", ciclo del "+ymd(ini)+" visto el "+hoy+": lo que salió del banco, una vez");
      if(r.recPagado>0) conRecibos++;
    }
  }
  assert.ok(otroMes>150&&conRecibos>400,"el banco de estados ejerce el caso ("+otroMes+" cobrados en otro mes, "+conRecibos+" vistas con recibos)");
}],
];

let fallos=0;
function correr(c,etiqueta,esperaCaer){
  const caen=[];
  for(const [nombre,fn] of SUITE){
    try{ fn(c); if(!esperaCaer) console.log("✓ "+nombre); }
    catch(e){ caen.push(nombre); if(!esperaCaer){ fallos++; console.log("✗ "+nombre+"\n    "+String(e.message).split("\n")[0]); } }
  }
  return caen;
}
const c=cargarMotor();
correr(c,"real",false);
if(fallos){ console.log("FALLOS: "+fallos); process.exit(1); }

/* MUTANTES. Cada uno estropea UNA regla; la suite tiene que caer en al menos un caso. */
const MUTANTES=[
  ["«Añadir X €» se propone con una aportación ya puesta","if(!r||!r.sinAportacion||!(r.inversion>0)) return null;","if(!r||!(r.inversion>0)) return null;"],
  ["«Añadir X €» guarda céntimos como si fueran euros","amount:r.inversion/100,","amount:r.inversion,"],
  ["«Añadir X €» pone el banco del primer movimiento aunque haya dos","bancos.every(function(b){ return b===bancos[0]; })?bancos[0]:\"\"","bancos[0]"],
  ["«Añadir X €» da por bróker el banco del día a día","ent:bolsaEnBroker({ent:ent})?ent:\"\"","ent:ent||\"\""],
  ["Gastos resta el presupuesto entero en vez de lo gastado (26/11)","const gasC=gastado;","const gasC=lim==null?gastado:Math.max(lim,gastado);"],
  ["Gastos ignora lo gastado por encima del presupuesto","const gasC=gastado;","const gasC=lim==null?gastado:lim;"],
  ["La previsión no descuenta la cuota del presupuesto","const gasQ=lim==null?0:Math.max(0,lim-contra);","const gasQ=bud==null?0:Math.max(0,bud-reservasC-contra);"],
  ["Los otros ingresos no dan margen al límite","const contra=Math.max(0,gastado-otrosDia);","const contra=gastado;"],
  ["Un Bizum o una venta bajan lo gastado","if(esDevolucionDeCompra(e,state)){ devolucion+=c; return; }","if(true){ devolucion+=c; return; }"],
  ["Recibos cuenta también las deudas","return x.kind!==\"debt\"&&x.kind!==\"balloon\"&&","return x.kind!==\"balloon\"&&"],
  ["Deudas resta el descuento en vez de sumarlo","propia:a+desc}","propia:Math.max(0,a-desc)}"],
  ["Una devolución cuenta como ingreso","if(nom||!repEsDevolucion(e)) entra+=c;","entra+=c;"],
  ["Sin nómina no se esconde el Libre","const esperaNomina=!nominaLlego&&nominaAntes;","const esperaNomina=false;"],
  ["Metas ignora lo ya movido","metC+=Math.max(ritmo,h);","metC+=ritmo;"],
  ["Ahorro cuenta lo que va a una meta","metaGastos[id]=(metaGastos[id]||0)+c; }","metaGastos[id]=(metaGastos[id]||0)+c; if(e.category===\"inversion\") inversion+=c; }"],
  ["El cargo de cuota sin enlazar cuenta como gasto","if(!sinEnlazar.has(e)) gastado+=c;","gastado+=c;"],
  ["El interruptor no baja el límite","limRaw=bud==null?null:bud-reservasC-resD.total","limRaw=bud==null?null:bud-reservasC"],
  ["Libre mal calculado","libre=entraC==null?null:entraC-total,","libre=entraC==null?null:entraC-total+1,"],
  ["Los traspasos entran como ingreso","if(CAT_NEUTRAS[e.category]||propio){","if(false){"],
  ["La llegada de un traspaso reconocido entra como ingreso","if(CAT_NEUTRAS[e.category]||propio){","if(CAT_NEUTRAS[e.category]){"],
  ["La llegada reconocida no sale en «entre tus cuentas»","if(e.category===\"traspaso\"||propio) traspaso","if(e.category===\"traspaso\") traspaso"],
  ["Una reserva no cuenta como Meta","reservasC+=c;","reservasC+=0;"],
  ["El saldo justo no cubre","saldoC>=quedaC","saldoC>quedaC"],
  ["El ciclo no acota recibos","return v>=k(P.ini.y,P.ini.m,P.ini.d) && (v<k(P.fin.y,P.fin.m,P.fin.d) || !!hastaHoy&&v<=k(P.hoy.y,P.hoy.m,P.hoy.d));","return true;"],
  ["El gasto con meta cuenta como gasto","if(b===\"cuenta\"&&expenseCountsBudget(e,state)){","if((b===\"cuenta\"&&expenseCountsBudget(e,state))||b===\"meta\"){"],
  ["El presupuesto ignora lo reservado","limRaw=bud==null?null:bud-reservasC-resD.total","limRaw=bud==null?null:bud-resD.total"],
  ["Otro banco cuenta como gasto del Plan","if(b===\"cuenta\"&&expenseCountsBudget(e,state)){","if((b===\"cuenta\"&&expenseCountsBudget(e,state))||b===\"otrobanco\"){"],
  ["El importe suelto de la meta cuenta como apartado","const ritmo=repCts(metaRitmoReglas(state,g))","const ritmo=repCts(metaRitmoMensual(state,g))"],
  ["Los porcentajes no reparten los restos",".slice(0,Math.max(0,resto))",".slice(0,0)"],
  ["El recibo pagado en otro mes se queda en el día de su mes","P.cycle&&x.dayMes||mm.m","mm.m"],
  ["Enero cobrado en diciembre se busca en el diciembre siguiente","m-mm.m>6?-1:","m-mm.m>6?0:"],
  ["El mes natural también va por el día del cargo","P.cycle&&x.dayMes||","x.dayMes||"],
  ["No se mira el mes que sigue al ciclo","P.cycle&&!unMes?[{y:ultimo","false?[{y:ultimo"],
  ["El cargo que ya va en Gastos se repite en Recibos","contados.add(e.id);",""],
  ["Un cargo que paga dos meses cuenta dos veces","contados.has(suDia)||",""],
];
let sobreviven=0;
for(const [nombre,de,a] of MUTANTES){
  const fuente=fs.readFileSync(new URL("../src/modules/17-plan-reparto.js",import.meta.url),"utf8");
  assert.ok(fuente.includes(de),"el mutante «"+nombre+"» ya no encaja con el motor: actualízalo");
  const cm=cargarMotor(t=>t.replace(de,a));
  const caen=correr(cm,nombre,true);
  if(!caen.length){ sobreviven++; console.log("✗ SOBREVIVE el mutante: "+nombre); }
  else console.log("☠ mutante muerto: "+nombre+" ← "+caen[0]);
}
if(fallos||sobreviven){ console.log("\nFALLOS: "+fallos+" · mutantes vivos: "+sobreviven); process.exit(1); }
console.log("\nplan-reparto: "+SUITE.length+" casos y "+MUTANTES.length+" mutantes muertos");

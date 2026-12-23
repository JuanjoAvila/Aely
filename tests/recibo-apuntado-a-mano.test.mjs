// Un recibo que además está apuntado a mano en Gastos es un solo pago (22/12/2026): el Plan decía «faltan 750» cuando
// sobraban 250. Cada duda (dos iguales, otro importe, otro mes…) deja el gasto contando. Datos inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { transformSync } from "esbuild";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

process.env.TZ="Europe/Madrid";
const lee=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8").replace(/\r\n/g,"\n");
const reloj={t:0};
const c=loadPureLogic(lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(lee("src/build-order.json")).map(f=>lee("src/modules/"+f)).join("\n")));
c.Date=class extends Date { constructor(...a){ super(...(a.length?a:[reloj.t])); } static now(){ return reloj.t; } };
const modulo=(f,imp={})=>{ const m={exports:{}}; new Function("module","exports",...Object.keys(imp),transformSync(lee(f).replace(/^import\s[\s\S]*?from\s+"[^"]+";\n/gm,""),{loader:"ts",format:"cjs"}).code)(m,m.exports,...Object.values(imp)); return m.exports; };
const widget=modulo("supabase/functions/ingest/widget.ts",modulo("supabase/functions/_shared/presupuesto.ts"));
const cts=n=>Math.round(n*100), json=x=>JSON.parse(JSON.stringify(x));

const fila=(id,d,amount,merchant,category,mas)=>Object.assign({id,date:d+"T10:00:00.000Z",amount,merchant,category,ent:"sabadell",source:"manual"},mas);
const ob=id=>({source:"ob",extId:"x-"+id});
const ALQ={id:"r1",name:"Alquiler Ejemplo",amount:500,day:26,freq:"mes",account:"sabadell",category:"vivienda"};
const alq=(id,d,mas)=>fila(id,d,500,"Alquiler Ejemplo","vivienda",mas);
const tx=(id,date,amount,merchant)=>({ent:"sabadell",id,date,amount,merchant,status:"BOOK"});
// Nómina del 23/10 y la siguiente sin llegar, 60 € de súper y, encima, lo que pida cada caso.
const estado=(iso,filas,mas)=>{ reloj.t=Date.parse(iso); const v=json(c.buildEmpty());
  return Object.assign(v,{onboarded:true,budget:1200,settings:Object.assign({},v.settings,{expenseBanks:["sabadell"],budgetCycle:true}),
    accounts:[{id:"sb",ent:"sabadell",name:"Cuenta",value:2000,role:"ambos",spendFrom:true}],fixed:[json(ALQ)]},mas,
    {expenses:[fila("n1","2026-10-23",-1500,"Nómina Empresa SL","ingreso",ob("n1")),fila("g1","2026-11-20",60,"Super Ejemplo","super",ob("g1"))].concat(filas).filter(e=>Date.parse(e.date)<=reloj.t)}); };
const HOY="2026-11-28T11:00:00Z";
const rep=s=>{ const P=c.planReparto(s,{}); assert.equal(P.trozos.reduce((a,x)=>a+x.c,0),P.entra+(P.falta||0),"cada euro en un trozo"); return [P.rec,P.gastado,P.libre,P.falta||0].map(x=>x/100); };
const cajon=(s,id)=>c.expenseBucket(s.expenses.find(e=>e.id===id),s);
/* Las cuatro cifras: Plan, Gastos, Inicio y el widget del servidor, que recibe el estado y las filas de la nube. */
const cuatro=s0=>{
  const s=Object.assign({},s0,{widgetPeriod:null}), G=c.monthBudgetStats(s,null,null,null,c.budgetPeriodOf(s)), I=c.dashboardBudgetStats(s), per=c.budgetPeriodOf(s);
  const ancla=I.cycle?c.keyOfExpense(per.cycle.inc):"", nube=s.expenses.map(e=>({id:e.id,fecha:e.date,importe:e.amount,cat:e.category,comercio:e.merchant,source:c.expenseSourceForCloud(e)}));
  s.widgetPeriod=c.widgetPeriodOf(I,ancla,c.widgetScopeOf(s,I,ancla,"sabadell"));
  const w=widget.widgetSnapshot(s,nube,reloj.t,{id:s.expenses.filter(e=>e.amount>0).pop().id,event:"e",key:"k"});
  assert.ok(w,"el widget da foto");
  return [c.planReparto(s,{}).gastado,cts(G.gastado),cts(I.gastado),cts(w.gastado)].map(x=>x/100);
};

test("apuntado a mano y en Recibos cuenta una vez, con la nómina retrasada y con ella en fecha",()=>{
  const s=estado(HOY,[alq("a1","2026-10-26"),alq("a2","2026-11-26")]);
  assert.deepEqual(rep(s),[1000,60,440,0],"antes 1.060 en Gastos y «te faltan»");
  assert.deepEqual([cajon(s,"a1"),cajon(s,"a2"),cajon(s,"g1")],["recibo","recibo","cuenta"]);
  assert.deepEqual(rep(estado("2026-10-28T11:00:00Z",[alq("a1","2026-10-26")])),[500,0,1000,0],"sin retraso");
  // El del mes pasado, cobrado por el banco y enlazado por él, no dice nada del de este mes.
  const enl=estado(HOY,[fila("b0","2026-10-26",480,"INMOBILIARIA","vivienda",Object.assign(ob("b0"),{reciboId:"r1"})),alq("a2","2026-11-26")]);
  assert.deepEqual([cajon(enl,"b0"),cajon(enl,"a2")],["recibo","recibo"]);
  const nueva=estado(HOY,[alq("a1","2026-10-26"),alq("a2","2026-11-26"),fila("n2","2026-11-24",-1500,"Nómina Empresa SL","ingreso",ob("n2"))]);
  assert.deepEqual(rep(nueva),[500,0,1000,0],"con la nómina nueva, el de este ciclo y nada más");
});

test("Plan, Gastos, Inicio y widget dan lo mismo, y el saldo no se mueve",()=>{
  const con=[alq("a1","2026-10-26"),alq("a2","2026-11-26")];
  assert.deepEqual(cuatro(estado(HOY,con)),[60,60,60,60]);
  assert.deepEqual(cuatro(estado("2026-10-28T11:00:00Z",con.concat(fila("g0","2026-10-25",20,"Super Ejemplo","super",ob("g0"))))),[20,20,20,20]);
  assert.deepEqual(cuatro(estado(HOY,con,{settings:{expenseBanks:["sabadell"],budgetCycle:false}})),[60,60,60,60],"mes natural");
  assert.deepEqual(cuatro(estado(HOY,con.concat(alq("a3","2026-11-27")))),[1060,1060,1060,1060],"y con la duda también coinciden");
  const s=estado(HOY,con); assert.ok(s.expenses.filter(e=>e.id[0]==="a").every(e=>c.expenseCountsCash(e,s)),"del banco sí ha salido");
});

test("ante la duda, el gasto sigue contando",()=>{
  const cuenta=(txt,filas,mas,id="a2")=>{ const s=estado(HOY,filas,mas); assert.equal(cajon(s,id),"cuenta",txt); return s; };
  const dos=cuenta("dos iguales: no se elige",[alq("a2","2026-11-26"),alq("a3","2026-11-27")]); assert.equal(cajon(dos,"a3"),"cuenta");
  cuenta("dos iguales del mismo día",[alq("a2","2026-11-26"),alq("a3","2026-11-26")]);
  cuenta("otro importe",[alq("a2","2026-11-26",{amount:500.01})]);
  cuenta("otro nombre",[alq("a2","2026-11-26",{merchant:"Alquiler coche"})]);
  cuenta("otro mes: en octubre el recibo aún no existía",[alq("a2","2026-10-26")],{fixed:[Object.assign({},ALQ,{freq:"año",months:[11]})]});
  cuenta("cinco días antes de su día",[alq("a2","2026-11-21")]);
  assert.equal(cajon(estado(HOY,[alq("a2","2026-11-22")]),"a2"),"recibo","cuatro días antes, sí");
  cuenta("pagado desde otro banco",[alq("a2","2026-11-26",{ent:"bbva"})],{settings:{expenseBanks:["sabadell","bbva"],budgetCycle:true}});
  cuenta("en efectivo",[alq("a2","2026-11-26",{ent:"efectivo"})],{settings:{expenseBanks:["sabadell","efectivo"],budgetCycle:true}});
  cuenta("dos recibos iguales: no se sabe de cuál es",[alq("a2","2026-11-26")],{fixed:[ALQ,Object.assign({},ALQ,{id:"r2"})]});
  cuenta("el banco ya lo cobró y su cargo sigue en la lista",[alq("a2","2026-11-26"),fila("b","2026-11-27",500,"ALQUILER EJEMPLO","vivienda",ob("b"))]);
  cuenta("lo mismo con otro nombre, casado por el extracto",[alq("a2","2026-11-26"),fila("b","2026-11-26",500,"INMOBILIARIA ALQUILER SL","vivienda",ob("b"))],{bankTx:[tx("t","2026-11-26",500,"INMOBILIARIA ALQUILER SL")]});
  cuenta("el cargo que lo paga está puesto en una deuda",[alq("a2","2026-11-26"),fila("b","2026-11-26",500,"INMOBILIARIA ALQUILER SL","vivienda",Object.assign(ob("b"),{debtId:"d9"}))],{bankTx:[tx("t","2026-11-26",500,"INMOBILIARIA ALQUILER SL")]});
  cuenta("uno variable que el banco cobró el mes anterior",[alq("a2","2026-11-03"),fila("b","2026-10-30",480,"ALQUILER EJEMPLO","vivienda",ob("b"))],{fixed:[Object.assign({},ALQ,{day:3,variable:true,freq:"año",months:[11]})]});
  cuenta("o lo enlazó él a otro cargo",[alq("a2","2026-11-26"),fila("b","2026-11-25",480,"INMOBILIARIA","vivienda",Object.assign(ob("b"),{reciboId:"r1"}))]);
});

test("un recibo en pausa no está en el Plan: lo apuntado cuenta en Gastos y no desaparece",()=>{
  const f=Object.assign({},ALQ,{pausedFrom:2026*12+11,pausedUntil:2026*12+13}), s=estado(HOY,[alq("a2","2026-11-26")],{fixed:[f]});
  assert.ok(c.fixedSinCobroIn(f,2026,11),"el caso monta un recibo en pausa");
  assert.equal(cajon(s,"a2"),"cuenta");
});

test("marcado pagado a mano, enlazado por él, o con la fila del banco descartada por repetida: también una vez",()=>{
  const ym=2026*12+11;
  assert.equal(cajon(estado(HOY,[alq("a2","2026-11-26")],{fixed:[Object.assign({},ALQ,{paidYm:ym,paidDay:26})]}),"a2"),"recibo");
  const distinto=estado(HOY,[fila("a2","2026-11-26",480,"Casa","vivienda")]), l=c.linkFixedPayment(distinto,"a2","r1",2026,11,28);
  assert.deepEqual([cajon(distinto,"a2"),l!==distinto,cajon(l,"a2")],["cuenta",true,"recibo"]);
  // La referencia de la fila es la de su apunte del extracto. Con otra son dos cargos, y lo apuntado cuenta (23/12/2026)
  // si consta el vínculo que deja la importación. Sin él, como siempre: cada móvil no puede contar una cosa.
  const rep2=(id,mas)=>estado(HOY,[alq("a2","2026-11-26"),fila("b","2026-11-26",500,"INMOBILIARIA ALQUILER SL","vivienda",Object.assign(ob("b"),{possibleDup:true,possibleDupOf:"a2"}))],{bankTx:[tx(id,"2026-11-26",500,"INMOBILIARIA ALQUILER SL")],...mas});
  assert.deepEqual([cajon(rep2("x-b"),"a2"),cts(c.planReparto(rep2("x-b"),{}).gastado)],["recibo",6000*100]);
  const s=rep2("x-otra"), gemelos=c.gemelosDeImportacion(s.expenses.filter(e=>e.id==="b"),s.expenses); assert.equal(gemelos.length,1);
  assert.deepEqual([cajon(rep2("x-otra",{gemelos}),"a2"),cajon(s,"a2")],["cuenta","recibo"]);
});

test("«No es este recibo» lo devuelve a Gastos sin tocar el recibo, y se puede deshacer",()=>{
  const s=estado(HOY,[alq("a2","2026-11-26")],{fixed:[Object.assign({},ALQ,{paidYm:2026*12+11,paidDay:26})]}), x=s.expenses.find(e=>e.id==="a2"), r=c.reciboSinMarca(x,s);
  assert.deepEqual([r.f.id,r.y,r.m],["r1",2026,11]);
  // Lo mismo que hace el botón: sin enlace a mano que quitar, va al veto.
  assert.equal(c.linkFixedPayment(s,x.id,null,r.y,r.m,r.today),s);
  const u=c.quitarPagoDelExtracto(s,s.fixed[0],x,r.y,r.m,r.today); assert.ok(u);
  assert.deepEqual([cajon(u.state,"a2"),json(u.state.fixed)],["cuenta",json(s.fixed)]);
  const v=c.reponerCargoDeRecibo(u.state,"a2","r1",2026,11,28); assert.ok(v); assert.equal(cajon(v.state,"a2"),"recibo");
});

test("apuntado antes de que llegue el día del recibo, con la nómina retrasada, no se cae del reparto",()=>{
  const s=estado("2026-11-27T11:00:00Z",[alq("a1","2026-10-28"),alq("a2","2026-11-26")],{fixed:[Object.assign({},ALQ,{day:28})]});
  assert.deepEqual(rep(s),[1000,60,440,0]);
});

test("una compra que se llama como el recibo no desaparece: su categoría o su nota lo contradicen (23/12/2026)",()=>{
  const ve=(mas,fijo,ajustes)=>cajon(estado(HOY,[alq("a2","2026-11-26",mas)],Object.assign({fixed:[Object.assign({},ALQ,fijo)]},ajustes)),"a2");
  const at=Date.parse(HOY), nota="Compra de entradas, no alquiler";
  assert.equal(ve({category:"ocio",catAckAt:at,note:nota}),"cuenta");
  assert.equal(ve({category:"ocio",catAckAt:at}),"cuenta","solo la categoría");
  assert.equal(ve({note:nota}),"cuenta","solo la nota");
  assert.equal(ve({note:"No es el Alquiler Ejemplo"}),"cuenta","la nota nombra el recibo para negarlo");
  assert.equal(ve({note:"octubre"}),"cuenta","es de otro mes");
  assert.equal(ve({merchant:"ALQUILER EJEMPLO COMPRA MOBILIARIO"}),"cuenta","el nombre dice algo más");
  assert.equal(ve({category:"ocio"},null,{settings:{expenseBanks:["sabadell"],budgetCycle:false}}),"cuenta","mes natural");
  assert.equal(ve({category:"ocio"},{category:undefined}),"cuenta","recibo sin categoría, como los que crea la app");
  // Lo que no contradice nada sigue siendo el recibo.
  [{note:"Recibo de noviembre 2026"},{note:"novembre"},{note:"  "},{category:"otros"},{category:"recibos"},{category:undefined},{merchant:"alquiler ejémplo"}].forEach(mas=>assert.equal(ve(mas),"recibo",JSON.stringify(mas)));
  assert.equal(ve({},{category:undefined}),"recibo"); assert.equal(ve({},{category:"recibos"}),"recibo");
  assert.equal(ve({category:"ocio"},{category:"recibos"}),"cuenta");
  assert.deepEqual(cuatro(estado(HOY,[alq("a1","2026-10-26"),alq("a2","2026-11-26",{category:"ocio",note:nota})])),[560,560,560,560]);
  // Y si de verdad era el recibo, lo dice él desde la ficha, y se puede deshacer.
  const s=estado(HOY,[alq("a2","2026-11-26",{category:"ocio"})]), l=c.linkFixedPayment(s,"a2","r1",2026,11,28);
  assert.deepEqual([cajon(l,"a2"),cajon(c.linkFixedPayment(l,"a2",null,2026,11,28),"a2")],["recibo","cuenta"]);
});

test("la copia del banco marcada como repetida, sin extracto, no devuelve el apunte a Gastos, y lo que él diga se conserva",()=>{
  const copia=mas=>alq("b","2026-11-26",Object.assign(ob("b"),{possibleDup:true,possibleDupOf:"a2"},mas));
  const s=estado(HOY,[alq("a1","2026-10-26"),alq("a2","2026-11-26"),copia()]);
  assert.equal(cajon(s,"a2"),"recibo"); assert.deepEqual(cuatro(s),[60,60,60,60]);
  assert.equal(c.fixedPaymentState(s,s.fixed[0],2026,11,28).paid,false,"una fila dudosa no da el recibo por pagado");
  // «No es este recibo», al reabrir y mezclado con el otro móvil en los dos órdenes; y su vuelta atrás.
  const x=s.expenses.find(e=>e.id==="a2"), r=c.reciboSinMarca(x,s), u=c.quitarPagoDelExtracto(s,s.fixed[0],x,r.y,r.m,r.today,reloj.t).state;
  const v=c.reponerCargoDeRecibo(u,"a2","r1",2026,11,28,null,reloj.t+1000); assert.ok(v);
  const viaja=(de,cajonDe)=>[json(de),c.fusionarEstado3(s,de,s).estado,c.fusionarEstado3(s,s,de).estado].forEach((q,i)=>assert.equal(cajon(q,"a2"),cajonDe,cajonDe+" "+i));
  viaja(u,"cuenta"); viaja(v.state,"recibo");
  assert.deepEqual(cuatro(u),[560,560,560,560]);
  // Enlazado por él, la copia que llega después no le quita la confirmación.
  const otro=estado(HOY,[fila("a2","2026-11-26",480,"Casa","vivienda")]), l=c.linkFixedPayment(otro,"a2","r1",2026,11,28);
  const con=Object.assign({},l,{expenses:l.expenses.concat(fila("b","2026-11-26",480,"Casa","vivienda",Object.assign(ob("b"),{possibleDup:true,possibleDupOf:"a2"})))});
  assert.equal(cajon(con,"a2"),"recibo"); viaja(con,"recibo");
  // Si él dice que no es una copia, son dos cargos: los dos se ven y el apunte cuenta.
  assert.equal(cajon(estado(HOY,[alq("a2","2026-11-26"),copia({possibleDup:undefined,possibleDupOf:undefined})]),"a2"),"cuenta");
});

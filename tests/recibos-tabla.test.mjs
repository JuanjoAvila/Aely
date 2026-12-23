/* La tabla cerrada de recibos y cuotas cuando la nómina se retrasa (30 filas, 23/12/2026): lo que pintaba la 4.26.320
   (`pub`) y lo que debe salir (`debe`), en euros. Ejecuta el código real. Datos inventados.
   1-8: Recibos, Cuotas, Gastado y Libre del Plan. 9-30: cajón de lo apuntado a mano, Recibos, Gastado y Libre.
   TABLA_COPIA=<carpeta de la 4.26.320> pasa la tabla por esa copia y exige `pub`. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

process.env.TZ="Europe/Madrid";
const COPIA=process.env.TABLA_COPIA, RAIZ=COPIA||path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const lee=f=>fs.readFileSync(path.join(RAIZ,f),"utf8").replace(/\r\n/g,"\n"), json=x=>JSON.parse(JSON.stringify(x));
const reloj={t:0}, pon=iso=>{ reloj.t=Date.parse(iso); };
const c=loadPureLogic(lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(lee("src/build-order.json")).map(f=>lee("src/modules/"+f)).join("\n")));
c.Date=class extends Date { constructor(...a){ super(...(a.length?a:[reloj.t])); } static now(){ return reloj.t; } };

const fila=(id,date,amount,merchant,category,mas)=>({id,uuid:id,date,amount,merchant,category,...mas});
const cartera=(expenseBanks,mas,budgetCycle=true)=>{ const v=json(c.buildEmpty()); return {...v,onboarded:true,budget:1200,...mas,settings:{...v.settings,expenseBanks,budgetCycle}}; };
const euros=(...x)=>x.map(v=>v/100);
// Plan, Gastos e Inicio dicen el mismo gastado, siempre.
const plan=s=>{ const P=c.planReparto(s,{});
  assert.deepEqual([c.monthBudgetStats(s,null,null,null,c.budgetPeriodOf(s)).gastado,c.dashboardBudgetStats(s).gastado],euros(P.gastado,P.gastado)); return P; };

const tabla=[];
const caso=(nombre,pub,debe,hace)=>tabla.push({n:tabla.length+1,nombre,pub,debe,hace});

/* ── 1-8: nómina del 20/11, alquiler de 320 y cuota de 65 ── */
const retraso=(hoy,cobro,partida)=>{
  pon(hoy); const cb={ent:"caixabank",source:"ob"}, cuota={...cb,debtId:"d"};
  const s=cartera(["caixabank"],{accounts:[{id:"a",ent:"caixabank",name:"Cuenta",role:"ambos",spendFrom:true,value:2000}],
    fixed:[{id:"f",name:"Alquiler Ejemplo",amount:320,day:24,freq:"mes",account:"caixabank",category:"vivienda"}],
    debts:[{id:"d",name:"Prestamo Ejemplo",value:900,monthly:65,months:12,day:25,asOf:2026*12+10,account:"caixabank"}],
    expenses:[fila("n","2026-11-20T08:00:00Z",-1400,"Nomina Empresa SL","ingreso",cb),fila("a1","2026-11-24T08:00:00Z",320,"ALQUILER EJEMPLO","vivienda",cb),
      fila("d1","2026-11-25T08:00:00Z",65,"PRESTAMO EJEMPLO","deudas",cuota),fila("a2","2026-12-24T08:00:00Z",320,"ALQUILER EJEMPLO","vivienda",cb),
      ...(partida?[30,35]:[65]).map((v,i)=>fila("d2"+i,"2026-12-25T08:00:00Z",v,"PRESTAMO EJEMPLO","deudas",cuota)),
      fila("g","2026-12-25T10:00:00Z",20,"Compra Ejemplo","super",cb),...(cobro?[fila("n2",cobro,-1400,"Nomina Empresa SL","ingreso",cb)]:[])].filter(e=>Date.parse(e.date)<=reloj.t)});
  const P=plan(s); return euros(P.rec,P.deu,P.gastado,P.libre);
};
for(const partida of [false,true]) for(const [nombre,hoy,cobro,pub,debe] of [
  ["antes del retraso","2026-12-19T10:00:00Z",null,[320,65,0,1015]],
  ["la nómina no ha llegado","2026-12-26T10:00:00Z",null,[320,65,20,995],[640,130,20,610]],
  ["la nómina llegó el 28","2026-12-29T10:00:00Z","2026-12-28T08:00:00Z",[320,65,0,1015]],
  ["la nómina llegó a tiempo","2026-12-26T10:00:00Z","2026-12-20T08:00:00Z",[320,65,20,995]],
]) caso(nombre+(partida?", cuota en dos apuntes":""),pub,debe||pub,()=>retraso(hoy,cobro,partida));

/* ── 9-30: nómina del 23/10 y alquiler de 500 el día 26, con una fila apuntada a mano ── */
const HOY="2026-11-28T11:00:00Z", ALQ={id:"r1",name:"Alquiler Ejemplo",amount:500,day:26,freq:"mes",account:"sabadell",category:"vivienda"};
const mano=(id,dia,mas)=>fila(id,(dia||"2026-11-26")+"T10:00:00Z",500,"Alquiler Ejemplo","vivienda",{ent:"sabadell",source:"manual",...mas});
const banco=(id,mas)=>mano(id,null,{source:"ob",extId:"x-"+id,...mas}), dudosa=mas=>banco("b",{possibleDup:true,possibleDupOf:"a",...mas});
const con=(filas,fixed=[ALQ],hoy=HOY,ciclo=true)=>{ pon(hoy);
  const cuenta=(ent,value)=>({id:ent,ent,name:"Cuenta",value,role:"ambos",spendFrom:true});
  return cartera(["sabadell","bbva","efectivo"],{accounts:[cuenta("sabadell",2000),cuenta("bbva",200),cuenta("efectivo",200)],fixed:json(fixed),
    expenses:[fila("n","2026-10-23T10:00:00Z",-1500,"Nomina Empresa SL","ingreso",{ent:"sabadell",source:"ob",extId:"x-n"}),...filas]},ciclo); };
const cajon=(s,id="a")=>c.expenseBucket(s.expenses.find(e=>e.id===id),s);
const ve=s=>{ const P=plan(s); return [cajon(s),...euros(P.rec,P.gastado,P.libre)]; };
const CONTRATO="INMOBILIARIA EJEMPLO SL";   // el extracto lo llama de otra manera
// La fila del banco lleva la referencia de su apunte del extracto: con dos distintas serían dos cargos (23/12/2026).
const extracto=(s,id="x-b")=>({...s,bankTx:[{ent:"sabadell",id,date:"2026-11-26T10:00:00Z",amount:500,merchant:CONTRATO,status:"BOOK"}]});
// «No es este recibo» desde su ficha. La 4.26.320 no tenía ese botón para lo apuntado a mano: se queda como estaba.
const veta=s=>{ const x=s.expenses.find(e=>e.id==="a"), r=c.reciboSinMarca(x,s), u=r&&c.quitarPagoDelExtracto(s,s.fixed[0],x,r.y,r.m,r.today,reloj.t); assert.ok(u||COPIA); return u?u.state:s; };
const OCIO={category:"ocio",catAckAt:Date.parse(HOY),note:"Compra de entradas, no alquiler"}, C=(...x)=>["cuenta",...x], R=(...x)=>["recibo",...x];

caso("es el alquiler",C(500,500,500),R(1000,0,500),()=>ve(con([mano("a")])));
caso("otra categoría confirmada y otra nota",C(500,500,500),C(1000,500,0),()=>ve(con([mano("a",null,OCIO)])));
caso("el nombre lo contiene pero es otra compra",C(500,500,500),C(1000,500,0),()=>ve(con([mano("a",null,{merchant:"ALQUILER EJEMPLO COMPRA MOBILIARIO",category:"hogar",note:"Compra de muebles"})])));
caso("otra categoría, en mes natural",C(500,500,0),C(500,500,0),()=>ve(con([mano("a",null,OCIO)],[ALQ],HOY,false)));
// 13, 14 y 21: no se sabe qué fila paga qué recibo. Ante la duda el gasto no desaparece: cuentan la fila Y el recibo.
caso("dos recibos iguales y una fila",C(1000,500,0),C(2000,500,-1000),()=>ve(con([mano("a")],[ALQ,{...ALQ,id:"r2"}])));
caso("dos filas iguales y un recibo",C(500,1000,0),C(1000,1000,-500),()=>ve(con([mano("a"),mano("b")])));
caso("en otro banco",C(500,500,500),C(1000,500,0),()=>ve(con([mano("a",null,{ent:"bbva"})])));
caso("en efectivo",C(500,500,500),C(1000,500,0),()=>ve(con([mano("a",null,{ent:"efectivo"})])));
caso("recibo en pausa",C(500,500,500),C(500,500,500),()=>ve(con([mano("a")],[{...ALQ,pausedFrom:2026*12+11,pausedUntil:2026*12+13}])));
caso("recibo anual de otro mes",C(0,500,1000),C(500,500,500),()=>ve(con([mano("a","2026-10-26")],[{...ALQ,freq:"año",months:[11]}])));
caso("copia dudosa del banco, sin extracto",C(500,500,500),R(1000,0,500),()=>ve(con([mano("a"),dudosa()])));
caso("copia dudosa del banco, con extracto",C(500,500,500),R(1000,0,500),()=>{ const s=extracto(con([mano("a"),dudosa({merchant:CONTRATO})]));
  assert.equal(c.fixedPaymentState(s,s.fixed[0],2026,11,28).paid,true); return ve(s); });
caso("otro cargo igual que no es copia",C(500,1000,0),C(1000,1000,-500),()=>ve(con([mano("a"),banco("b")])));
const otroMovil=[["en su móvil",(s,u)=>u],["en otro móvil",(s,u)=>json(u)],["mezclado",(s,u)=>c.fusionarEstado3(s,u,s).estado],["mezclado al revés",(s,u)=>c.fusionarEstado3(s,s,u).estado]];
for(const [donde,llega] of otroMovil) caso("«no es este recibo», "+donde,C(500,500,500),C(1000,500,0),()=>{ const s=con([mano("a")]); return ve(llega(s,veta(s))); });
caso("cuatro meses seguidos a mano",["cuenta×4",500,500,0],["recibo×4",500,0,0],()=>{
  const s=con([mano("a","2026-10-26"),mano("b"),mano("c","2026-12-26"),mano("d","2027-01-26")],[ALQ],"2027-01-28T11:00:00Z"), v=ve(s);
  assert.deepEqual(["b","c","d"].map(id=>cajon(s,id)),[v[0],v[0],v[0]]); return [v[0]+"×4",...v.slice(1)];
});

// La nómina nueva llega el 25/11 y el alquiler se apuntó a mano antes, sin cargo del banco: sigue siendo un recibo de ESTE mes.
const cobro=fila("n2","2026-11-25T08:00:00Z",-1500,"Nomina Empresa SL","ingreso",{ent:"sabadell",source:"ob",extId:"x-n2"});
for(const dia of ["2026-11-23","2026-11-24"]) caso("apuntado el "+dia.slice(8)+", antes de la nómina y del día del recibo",C(500,0,1000),R(500,0,1000),()=>ve(con([mano("a",dia),cobro])));
caso("lo mismo, el día de la nómina",C(500,0,1000),R(500,0,1000),()=>ve(con([mano("a","2026-11-24"),cobro],[ALQ],"2026-11-25T11:00:00Z")));
caso("lo mismo, y luego cobra el banco",C(500,0,1000),C(500,0,1000),()=>ve(con([mano("a","2026-11-24"),cobro,banco("b")])));

if(!COPIA) test("la copia dudosa con otra referencia que el cargo del extracto es otro cargo: cuenta si consta de quién es copia",()=>{
  const s=extracto(con([mano("a"),dudosa({merchant:CONTRATO})]),"otra"), gemelos=json(c.gemelosDeImportacion(s.expenses.filter(e=>e.id==="b"),s.expenses));
  assert.equal(gemelos.length,1); assert.deepEqual(ve({...s,gemelos}),C(1000,500,0)); assert.deepEqual(ve(s),R(1000,0,500),"sin el vínculo, como siempre");
});

test("las 30 filas de la tabla, exactas",()=>{
  assert.equal(tabla.length,30);
  assert.deepEqual(tabla.map(f=>[f.n,f.nombre,...f.hace()]),tabla.map(f=>[f.n,f.nombre,...f[COPIA?"pub":"debe"]]));
});

/* FUERA DE LA TABLA: decir «no es este recibo» y deshacerlo deja las cuentas donde estaban, con y sin extracto, aquí y
   en el otro móvil. Lo que traía la candidata: con el recibo ya pagado por el extracto el gasto no volvía a su sitio, y
   sin él se apuntaba un pago que nadie había dicho y que cada móvil contaba según el orden en que mezclara. */
if(!COPIA) for(const conExtracto of [false,true]) test("vetar y deshacer lo apuntado a mano, "+(conExtracto?"pagado por el extracto":"sin extracto"),()=>{
  const s0=con([mano("a"),dudosa(conExtracto?{merchant:CONTRATO}:{})]), s=conExtracto?extracto(s0):s0;
  const mira=x=>[...ve(x),c.fixedPaymentState(x,x.fixed[0],2026,11,28).paid], antes=mira(s);
  assert.deepEqual(antes,["recibo",1000,0,500,conExtracto]);
  const u=veta(s); assert.deepEqual(mira(u),["cuenta",1000,500,0,conExtracto]);
  const v=c.reponerCargoDeRecibo(u,"a","r1",2026,11,28,null,reloj.t+1000);
  assert.ok(v); assert.equal(v.e,null); assert.deepEqual(json(v.state.fixed),json(s.fixed),"no apunta ningún pago");
  // Igual que baja de la nube (11): la mezcla de tres y, encima, lo último que se dijo de cada recibo.
  const baja=(base,local,nube)=>Object.assign(c.fusionarEstado3(base,local,nube).estado,c.reciboNoUnion(local,nube));
  for(const [i,x] of [v.state,json(v.state),baja(u,v.state,u),baja(u,u,v.state),baja(s,v.state,u),baja(s,u,v.state)].entries()) assert.deepEqual(mira(x),antes,"vuelta "+i);
  for(const [i,x] of [baja(s,u,s),baja(s,s,u)].entries()) assert.deepEqual(mira(x),mira(u),"veto "+i);
  assert.equal(c.reponerCargoDeRecibo(v.state,"a","r1",2026,11,28,null,reloj.t+2000),null,"deshecho una vez, no queda nada que deshacer");
});

// EL REDONDEO DEL BANCO (feedback 1/12/2026, dos casos reales con cifras cambiadas de nombre):
// · Hipoteca de 660,85 cobrada en dos trozos: 195,00 y luego 465,90, cinco céntimos más de lo que
//   faltaba. El segundo trozo no se ataba (195 + 465,90 > 660,85), se quedaba en «Otros», la cuota
//   seguía «faltan 465,85» y en la ficha del cargo la hipoteca no salía en «Recibo».
// · IBI previsto en 166,60 cobrado a 166,61 sin el nombre: por importe se exigía el céntimo.
// Ahora tolera `CENTIMOS_REDONDEO` (10 céntimos) al casar y al cerrar, y lo enlazado a mano se suma
// a los trozos. Motor real con el reloj clavado; nombres inventados (el repo es público).
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {createLogicSandbox,extractPureLogicSource} from "../scripts/load-pure-logic.mjs";
import {base} from "./helpers/plan-reparto-fixture.mjs";

const read=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8");
function motorA(iso){
  const AHORA=Date.parse(iso);
  const js=JSON.parse(read("src/build-order.json")).map(f=>read("src/modules/"+f)).join("\n");
  class Reloj extends Date{constructor(...a){super(...(a.length?a:[AHORA]));}static now(){return AHORA;}}
  const c=createLogicSandbox({Date:Reloj});
  vm.runInNewContext(extractPureLogicSource(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>js)),c);
  // La hoja «¿Te llega?» (planRecibosBancos) vive en 14, fuera de la lógica pura.
  vm.runInNewContext(read("src/modules/14-v4-screens.js"),c);
  return c;
}
const dic=motorA("2026-12-01T11:00:00Z");   // martes 1/12, 12:00 Madrid: el día de la cuota
const NOV=2026*12+10;
const cts=x=>Math.round(x*100);

const hipoteca={id:"hp",name:"Hipoteca",value:120000,monthly:660.85,months:300,day:1,asOf:NOV-6,account:"sabadell"};
const cargo=(id,date,amount,extra)=>Object.assign({id:id,date:date,amount:amount,ent:"sabadell",source:"ob",status:"BOOK",
  merchant:"PRESTAMOS ADEUDO CUOTA N.807756",obName:"PRESTAMOS ADEUDO CUOTA N.807756",category:"otros"},extra||{});
const novEntera=cargo("c-nov","2026-11-01T10:00:00.000Z",660.85,{category:"deudas",debtId:"hp"});
const trozo1=cargo("t1","2026-11-30T10:00:00.000Z",195);
const trozo2=cargo("t2","2026-12-01T10:00:00.000Z",465.90);
const estado=extra=>base({debts:[hipoteca],expenses:base().expenses.concat([novEntera],extra||[])});
const marcar=(s)=>{ const r=dic.marcarCuotasDeDeuda(s); return r?r.state:s; };
const conTrozo1=()=>marcar(estado([trozo1]));
const mas=(s,e)=>Object.assign({},s,{expenses:s.expenses.concat([e])});

let total=0,fallos=0;
function test(name,fn){ try{ fn();total++;console.log("✓ "+name); }catch(e){ fallos++;console.log("✗ "+name+"\n  "+String(e.message).split("\n")[0]); } }

test("hipoteca: 195 + 465,90 de 660,85 → el segundo trozo se ata solo y la cuota queda PAGADA",()=>{
  const s1=conTrozo1();
  assert.equal(s1.expenses.find(x=>x.id==="t1").debtId,"hp");
  const s=marcar(mas(s1,trozo2));
  const t2=s.expenses.find(x=>x.id==="t2");
  assert.equal(t2.debtId,"hp","el trozo de 465,90 es de la hipoteca");
  assert.equal(t2.category,"deudas","y deja de salir como «Otros»");
  const st=dic.debtPaymentState(s,hipoteca,2026,12,1);
  assert.equal(st.paid,true);
  assert.equal(st.parcial,undefined);
  assert.equal(cts(st.paidAmount),66090,"lo cobrado de verdad: los 5 céntimos de más no se esconden");
  const p=dic.planChargesMonth(s,12,2026,1);
  assert.equal(p.pendingBills.filter(x=>x.id==="debt_hp").length,0,"ya no está por pagar");
  assert.equal(p.paidBills.filter(x=>x.id==="debt_hp").length,1,"una sola fila pagada");
  assert.deepEqual(JSON.parse(JSON.stringify(dic.debtCuotaPartes(s,hipoteca,2026,12,1))),{paid:true,pagado:660.85,falta:0},"sin deuda de -0,05 ni falta fantasma");
  assert.equal(dic.debtBalance(s.debts.find(d=>d.id==="hp")),dic.debtBalance(hipoteca),"el saldo no se descuenta dos veces");
  assert.equal(dic.cuotasDeDeudaPorMarcar(s).length,0,"nada más que marcar");
});
test("el redondeo es de céntimos: 195 + 466,00 (15 céntimos de más) ya no se ata solo",()=>{
  const s=marcar(mas(conTrozo1(),cargo("t2b","2026-12-01T10:00:00.000Z",466)));
  assert.equal(s.expenses.find(x=>x.id==="t2b").debtId,undefined);
});
test("enlace a mano: la ficha ofrece la hipoteca a medias en «Recibo» para el cargo de 465,90",()=>{
  const s=mas(conTrozo1(),trozo2);
  const ofrecidas=dic.cuotasEnlazablesAMano(s,s.expenses.find(x=>x.id==="t2"));
  assert.equal(ofrecidas.map(q=>q.d.id).join(","),"hp");
  assert.equal(cts(ofrecidas[0].falta),46585,"dice lo que falta");
  // Ya pagada no se ofrece aquí (para cambiarla está «Deuda»).
  const pagada=marcar(s);
  assert.equal(dic.cuotasEnlazablesAMano(pagada,cargo("otro","2026-12-01T10:00:00.000Z",30)).length,0);
});
test("enlace a mano de 465,90 con el trozo de 195 ya atado: se SUMAN y la cuota queda pagada por 660,90",()=>{
  const s0=mas(conTrozo1(),trozo2);
  const r=dic.marcarCuotaAMano(s0,"t2","hp");
  assert.ok(r,"lo deja enlazar");
  const st=dic.debtPaymentState(r.state,hipoteca,2026,12,1);
  assert.equal(st.paid,true);
  assert.equal(cts(st.paidAmount),66090,"195 + 465,90, no solo 465,90");
});
test("enlace a mano que se pasa: lo deja y lo cuenta como lo que es; uno que no llega deja lo que falta",()=>{
  const pasa=dic.marcarCuotaAMano(mas(conTrozo1(),cargo("t4","2026-12-01T10:00:00.000Z",500)),"t4","hp").state;
  const st=dic.debtPaymentState(pasa,hipoteca,2026,12,1);
  assert.equal(st.paid,true);
  assert.equal(cts(st.paidAmount),69500,"195 + 500");
  const corto=dic.marcarCuotaAMano(mas(conTrozo1(),cargo("t5","2026-12-01T10:00:00.000Z",300)),"t5","hp").state;
  const sc=dic.debtPaymentState(corto,hipoteca,2026,12,1);
  assert.equal(sc.paid,false);
  assert.equal(cts(sc.parcial.pagado),49500);
  assert.equal(cts(sc.parcial.falta),16585);
});
test("una fila a mano SOLA sigue pagando la cuota con lo cobrado (decisión de la 4.26.200)",()=>{
  const s=dic.marcarCuotaAMano(estado([cargo("m1","2026-12-01T10:00:00.000Z",661.40)]),"m1","hp").state;
  const st=dic.debtPaymentState(s,hipoteca,2026,12,1);
  assert.equal(st.paid,true);
  assert.equal(cts(st.paidAmount),66140);
});

// IBI: recibo fijo sin su nombre en el cargo, cobrado un céntimo por encima.
const ibi={id:"ibi",name:"IBI",amount:166.60,freq:"mes",day:1,account:"sabadell"};
const cargoIbi=p=>Object.assign({id:"ref-ibi",ent:"sabadell",date:"2026-12-01",amount:166.61,merchant:"AJUNTAMENT SINTETIC",concept:"ADEUDO RECIBO SEPA 0000",status:"BOOK"},p);
const estadoIbi=p=>Object.assign({accounts:[{id:"sb",ent:"sabadell",role:"fijos",value:900}],
  fixed:[ibi],bankTx:[cargoIbi()],debts:[],oneoffs:[],flows:[],goals:[],expenses:[]},p);
test("IBI: 166,61 frente a 166,60 casa solo y sale en «Ya pagados» con lo cobrado",()=>{
  const st=dic.fixedPaymentState(estadoIbi(),ibi,2026,12,1);
  assert.equal(st.paid,true);
  assert.equal(cts(st.paidAmount),16661);
  assert.deepEqual(JSON.parse(JSON.stringify(dic.planChargesMonth(estadoIbi(),12,2026,1).paidBills.map(x=>x.id))),["fixed_ibi"]);
});
test("IBI: lo que baila más que el redondeo sigue sin casar solo (166,75)",()=>{
  assert.equal(dic.fixedPaymentState(estadoIbi({bankTx:[cargoIbi({amount:166.75})]}),ibi,2026,12,1).paid,false);
});
test("IBI: dos recibos a un céntimo del cargo empatan y no paga ninguno (no se paga dos veces)",()=>{
  const otro={id:"bas",name:"Basuras",amount:166.62,freq:"mes",day:1,account:"sabadell"};
  const s=estadoIbi({fixed:[ibi,otro]});
  assert.equal(dic.fixedPaymentState(s,ibi,2026,12,1).paid,false);
  assert.equal(dic.fixedPaymentState(s,otro,2026,12,1).paid,false);
});

test("recibo compartido: «Recibos que faltan» suma tu parte, como la cabecera, y la de otros va aparte",()=>{
  // Feedback 1/12/2026: «¿Te llega?» restaba el cargo entero (65) y la cabecera tu parte (30).
  const agua={id:"ag",name:"Agua",amount:30,bankAmount:65,day:25,freq:"mes",account:"sabadell",reparto:[{id:"p1",n:"Ana",via:"bizum",amt:35}]};
  const luz={id:"lz",name:"Luz",amount:40,day:20,freq:"mes",account:"sabadell"};
  const s=base({fixed:[agua,luz],debts:[],expenses:[]});
  const p=dic.planChargesMonth(s,12,2026,1);
  assert.equal(cts(p.pendingBillsTotal),7000);
  assert.equal(cts(p.pendingByBank.sabadell),10500,"lo que sale del banco: el agua entera");
  assert.equal(cts(p.otrosByBank.sabadell),3500,"la parte de otros, aparte");
  const b=dic.planRecibosBancos({},p,null).find(x=>x.bank==="sabadell");
  assert.equal(cts(b.pend),7000,"la fila de recibos cuadra con la cabecera");
  assert.equal(cts(b.otros),3500);
});
if(fallos){ console.log(`recibos-centimos: ${fallos} fallan`); process.exit(1); }
console.log(`recibos-centimos: ${total} pruebas OK`);

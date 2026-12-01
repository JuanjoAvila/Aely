// LA CUOTA COBRADA A TROZOS (relevo de cobros parciales, 30/11/2026). Un préstamo de 660 € al mes que el
// banco cobra en dos cargos —195 € el 30/11 y 465 € el 2/12— con el mismo número de préstamo en el
// concepto. Antes el trozo no casaba con nada (ni céntimos ni nombre + importe parecido), se quedaba en
// «Otros», y pasado el día 1 la cuota salía pagada por la fecha con 465 € sin cobrar. Ahora el trozo se
// ata a su cuota, se suma con los demás del mes y la cuota dice «Pagado 195 de 660 · faltan 465» hasta
// completarse. También: Recibos con «Mi ciclo» mira el mismo ciclo de nómina que Gastos, y la última
// cuota de una deuda cobrada con unos céntimos de diferencia la deja saldada.
// Motor real con el reloj clavado; cifras y nombres inventados (el repo es público).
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
  return c;
}
const dic=motorA("2026-12-03T11:00:00Z");   // jueves 3/12, 12:00 Madrid: el día 1 de la cuota ya pasó
const nov30=motorA("2026-11-30T11:00:00Z"); // lunes 30/11: la nómina ha llegado hoy
const NOV=2026*12+10;
const cts=x=>Math.round(x*100);

const prestamo={id:"pc",name:"Préstamo coche sintético",value:20000,monthly:660,months:36,day:1,asOf:NOV-6,account:"sabadell"};
const cargo=(id,date,amount,extra)=>Object.assign({id:id,date:date,amount:amount,ent:"sabadell",source:"ob",status:"BOOK",
  merchant:"PRESTAMOS ADEUDO CUOTA N.807756",obName:"PRESTAMOS ADEUDO CUOTA N.807756",category:"otros"},extra||{});
// La cuota de noviembre ya enlazada (entera, al céntimo): de ella sale el número de préstamo.
const novEntera=cargo("c-nov","2026-11-01T10:00:00.000Z",660,{category:"deudas",debtId:"pc"});
const trozo1=cargo("t1","2026-11-30T10:00:00.000Z",195);
const trozo2=cargo("t2","2026-12-02T10:00:00.000Z",465);
const estado=extra=>base({debts:[prestamo],expenses:base().expenses.concat([novEntera],extra||[])});
const marcar=(motor,s)=>{ const r=motor.marcarCuotasDeDeuda(s); return r?r.state:s; };
const fila=(p)=>p.pendingBills.concat(p.paidBills).find(x=>x.id==="debt_pc");

let total=0,fallos=0;
function test(name,fn){ try{ fn();total++;console.log("✓ "+name); }catch(e){ fallos++;console.log("✗ "+name+"\n  "+String(e.message).split("\n")[0]); } }

test("el trozo de 195 € se ata a la deuda por el número de préstamo (sin nombre ni importe parecido)",()=>{
  const asig=dic.cuotasDeDeudaPorMarcar(estado([trozo1]));
  assert.equal(asig.length,1);
  assert.equal(asig[0].e.id,"t1");
  assert.equal(asig[0].debtId,"pc");
});
test("con 195 de 660: la cuota de diciembre NO está pagada aunque su día ya pasó, y faltan 465",()=>{
  const s=marcar(dic,estado([trozo1]));
  const st=dic.debtPaymentState(s,prestamo,2026,12,3);
  assert.equal(st.paid,false,"un trozo no paga la cuota, ni la fecha tampoco");
  assert.ok(st.parcial,"lleva el detalle del trozo");
  assert.equal(cts(st.parcial.pagado),19500);
  assert.equal(cts(st.parcial.falta),46500);
});
test("con 195 de 660: Recibos la tiene pendiente por 465 € y el texto dice cuánto falta",()=>{
  const s=marcar(dic,estado([trozo1]));
  const p=dic.planChargesMonth(s,12,2026,3);
  const f=p.pendingBills.find(x=>x.id==="debt_pc");
  assert.ok(f,"está pendiente");
  assert.equal(cts(f.amount),46500,"lo pendiente es lo que falta, no la cuota entera");
  assert.equal(cts(f.bankAmt),46500);
  assert.equal(cts(f.parcial.pagado),19500);
  assert.equal(cts(f.parcial.cuota),66000);
  assert.equal(cts(p.pendingByBank.sabadell),46500,"el banco aún tiene que sacar 465, no 660");
  assert.equal(dic.tf("pr6_parcial",{a:"195 €",b:"660 €"}),"Pagado 195 € de 660 €");
  assert.equal(dic.tf("pr6_parcial_falta",{c:"465 €"}),"faltan 465 €");
});
test("con 195 de 660: «¿Te llega?» resta 465 y no la cuota entera",()=>{
  const s=marcar(dic,estado([trozo1]));
  const evs=dic.bankPendingEvents(s,"sabadell",2026,12,3);
  const sum=evs.reduce((a,e)=>a+cts(e.amt),0);
  const sinTrozo=dic.bankPendingEvents(estado([]),"sabadell",2026,12,3).reduce((a,e)=>a+cts(e.amt),0);
  assert.equal(sinTrozo,0,"sin trozo, la cuota se da por cobrada por la fecha (como siempre)");
  assert.equal(sum,-46500);
});
test("con 195 de 660: Inicio y sus totales tampoco la dan por pagada; 195 cobrados y 465 pendientes, como Recibos",()=>{
  const s=marcar(dic,estado([trozo1]));
  assert.equal(dic.isDebtPaidThisMonth(prestamo,3,s,2026,12),false,"pasado el día 1 un trozo no la paga");
  const cp=dic.debtCuotaPartes(s,prestamo,2026,12,3);
  assert.equal(cts(cp.pagado),19500);
  assert.equal(cts(cp.falta),46500);
  const p=dic.planChargesMonth(s,12,2026,3);
  assert.equal(cts(cp.falta),cts(p.pendingBills.find(x=>x.id==="debt_pc").amount),"la misma cifra que Recibos");
  // Sin trozos, la fecha como siempre; y con la cuota completa, pagada entera.
  assert.deepEqual(JSON.parse(JSON.stringify(dic.debtCuotaPartes(estado([]),prestamo,2026,12,3))),{paid:true,pagado:660,falta:0});
  const s2=marcar(dic,Object.assign({},s,{expenses:s.expenses.concat([trozo2])}));
  assert.equal(dic.debtCuotaPartes(s2,prestamo,2026,12,3).paid,true);
});
test("por el nombre solo no se ata un cargo que se llama como un recibo del Plan (el seguro del coche no es trozo del préstamo)",()=>{
  const seguro=cargo("sg","2026-12-02T10:00:00.000Z",171.55,{merchant:"LINEA DIRECTA SEGURO COCHE",obName:"LINEA DIRECTA SEGURO COCHE"});
  const sinRecibo=estado([seguro]);
  // «coche» es lo financiado, no quien cobra: no basta ni sin recibo que se llame así (taller, parking…).
  assert.equal(dic.cuotasDeDeudaPorMarcar(sinRecibo).filter(a=>a.e.id==="sg").length,0,"«coche» solo no ata");
  const conRecibo=Object.assign({},sinRecibo,{fixed:[{id:"sc",name:"Seguro coche",amount:172.05,day:12,account:"sabadell"}]});
  assert.equal(dic.cuotasDeDeudaPorMarcar(conRecibo).filter(a=>a.e.id==="sg").length,0,"se llama como el recibo: no se adivina");
});
// Una deuda de 210 € con un relleno de 1 € que comparte una palabra genérica: no es un trozo (lo-descuento-undo).
const sintetico={id:"ps",name:"Préstamo sintético",value:6000,monthly:210,months:30,day:20,asOf:NOV-2,account:"sabadell"};
const relleno=(id,date,amount,merchant)=>({id:id,date:date,amount:amount,merchant:merchant,ent:"sabadell",source:"ob"});
test("un cargo de 1 € «Otro sintético» NO se ata a «Préstamo sintético» por una palabra suelta",()=>{
  const s=base({debts:[sintetico],expenses:base().expenses.concat([relleno("r1","2026-11-22T10:00:00.000Z",1,"Otro sintético")])});
  assert.equal(dic.cuotasDeDeudaPorMarcar(s).filter(a=>a.e.id==="r1").length,0);
});
test("por el nombre ata solo con la palabra que dice quién cobra, y no un cargo de calderilla",()=>{
  const cet={id:"ce",name:"Préstamo Cetelem sintético",value:6000,monthly:210,months:30,day:20,asOf:NOV-2,account:"sabadell"};
  const con=(e)=>dic.cuotasDeDeudaPorMarcar(base({debts:[cet],expenses:base().expenses.concat([e])})).filter(a=>a.e.id===e.id).length;
  assert.equal(con(relleno("k1","2026-11-22T10:00:00.000Z",80,"CETELEM ADEUDO")),1,"«cetelem» identifica");
  assert.equal(con(relleno("k2","2026-11-22T10:00:00.000Z",1,"CETELEM ADEUDO")),0,"1 € de 210 no es un trozo");
  assert.equal(con(relleno("k3","2026-11-22T10:00:00.000Z",80,"OTRO PRESTAMO SINTETICO")),0,"sin «cetelem» no ata");
});
test("el caso real sigue: 195 € «PRESTAMOS ADEUDO CUOTA N.807756» casa por el número aunque el nombre no diga nada",()=>{
  const s=estado([trozo1]);
  assert.equal(dic.cuotasDeDeudaPorMarcar(s).map(a=>a.e.id+">"+a.debtId).join(","),"t1>pc");
  // Y por el comercio aprendido para esa deuda, sin cargo anterior con número.
  const sinNum=base({debts:[prestamo],expenses:base().expenses.concat([cargo("t9","2026-11-30T10:00:00.000Z",195,{merchant:"Cobro sintético",obName:"Cobro sintético"})])});
  const ak=dic.cuotaAliasKey(sinNum.expenses.find(x=>x.id==="t9"));
  assert.equal(dic.cuotasDeDeudaPorMarcar(sinNum).filter(a=>a.e.id==="t9").length,0,"sin alias ni número no se adivina");
  assert.equal(dic.cuotasDeDeudaPorMarcar(Object.assign({},sinNum,{cuotaAlias:{[ak]:"pc"}})).filter(a=>a.e.id==="t9").length,1,"con alias, sí");
});
test("llega el segundo trozo de 465: se ata también y la cuota queda pagada por 660, sin duplicar",()=>{
  let s=marcar(dic,estado([trozo1]));
  s=marcar(dic,Object.assign({},s,{expenses:s.expenses.concat([trozo2])}));
  assert.equal(s.expenses.filter(x=>x.debtId==="pc").length,3,"noviembre entera + los dos trozos");
  const st=dic.debtPaymentState(s,prestamo,2026,12,3);
  assert.equal(st.paid,true);
  assert.equal(cts(st.paidAmount),66000);
  assert.equal(st.parcial,undefined);
  const p=dic.planChargesMonth(s,12,2026,3);
  assert.equal(p.pendingBills.filter(x=>x.id==="debt_pc").length,0);
  assert.equal(p.paidBills.filter(x=>x.id==="debt_pc").length,1,"una sola fila");
  assert.equal(cts(fila(p).amount),66000);
  assert.equal(dic.cuotasDeDeudaPorMarcar(s).length,0,"nada más que marcar");
});
test("los trozos nunca pasan de la cuota: un tercer cargo que se pasaría no se ata",()=>{
  let s=marcar(dic,estado([trozo1]));
  s=marcar(dic,Object.assign({},s,{expenses:s.expenses.concat([cargo("t3","2026-12-02T10:00:00.000Z",500)])}));
  assert.equal(s.expenses.find(x=>x.id==="t3").debtId,undefined,"195 + 500 > 660");
});
test("el saldo de la deuda no cambia con los trozos (baja por calendario, no se descuenta dos veces)",()=>{
  const sin=dic.debtBalance(prestamo);
  const s=marcar(dic,estado([trozo1,trozo2]));
  assert.equal(dic.debtBalance(s.debts.find(d=>d.id==="pc")),sin);
});
test("24,99 frente a 25,02 sigue como siempre: es la cuota con otro importe, no un trozo",()=>{
  assert.equal(dic.cuotaEsTrozo(25.02,24.99),false);
  assert.equal(dic.cuotaEsTrozo(174.48,175.17),false);
  assert.equal(dic.cuotaEsTrozo(660,195),true);
  const gym={id:"g",name:"Financiación suelo gym sintética",value:250.2,monthly:25.02,months:10,day:5,asOf:NOV-1,account:"sabadell"};
  const x=cargo("cof","2026-12-05T10:00:00.000Z",24.99,{merchant:"Cofidis",obName:"Cofidis",category:"deudas",debtId:"g"});
  const s=base({debts:[gym],expenses:base().expenses.concat([x])});
  const st=dic.debtPaymentState(s,gym,2026,12,6);
  assert.equal(st.parcial,undefined,"no es un trozo");
  assert.equal(st.paid,true,"cuota intermedia: por calendario, como siempre");
});
test("ciclo: con «Mi ciclo» y la nómina del 30/11, Recibos mira diciembre (el ciclo de Gastos)",()=>{
  const nomina={id:"nom",date:"2026-11-30T09:00:00.000Z",amount:-2000,merchant:"NÓMINA EMPRESA SINTÉTICA",category:"ingreso",ent:"sabadell",source:"ob"};
  const s=base({settings:{expenseBanks:["sabadell"],budgetCycle:true},debts:[prestamo],expenses:[nomina,novEntera,trozo1]});
  const tot={curMonth:11,curYear:2026,today:30};
  const r=nov30.planMesDeCiclo(s,tot);
  assert.equal(r.curMonth,12);
  assert.equal(r.curYear,2026);
  assert.equal(r.today,0,"de diciembre aún no ha vencido nada");
  assert.equal(nov30.budgetPeriodOf(s).cycle.start.getDate(),30,"el mismo ciclo que Gastos");
  // El trozo del 30/11 ya cuenta para la cuota de diciembre.
  const sm=marcar(nov30,s);
  const f=nov30.planChargesMonth(sm,r.curMonth,r.curYear,r.today).pendingBills.find(x=>x.id==="debt_pc");
  assert.ok(f&&f.parcial,"pendiente con el trozo");
  assert.equal(cts(f.amount),46500);
});
test("ciclo: sin «Mi ciclo», o con la nómina a principios de mes, Recibos sigue en su mes",()=>{
  const tot={curMonth:11,curYear:2026,today:30};
  assert.equal(nov30.planMesDeCiclo(base({debts:[prestamo]}),tot),tot,"sin ciclo, el mismo objeto");
  const nomina={id:"nom",date:"2026-11-02T09:00:00.000Z",amount:-2000,merchant:"NÓMINA EMPRESA SINTÉTICA",category:"ingreso",ent:"sabadell",source:"ob"};
  const s=base({settings:{expenseBanks:["sabadell"],budgetCycle:true},expenses:[nomina]});
  assert.equal(nov30.planMesDeCiclo(s,tot),tot);
});
test("deuda saldada: última cuota de 174,48 cobrada a 175,17 y enlazada por el motor → 0 €, 0 cuotas y pagada",()=>{
  const gym={id:"gym",name:"Financiación gym sintética",value:174.48,original:1040,monthly:174.48,months:1,day:29,asOf:NOV,account:"sabadell"};
  const x=cargo("cg","2026-11-29T10:00:00.000Z",175.17,{merchant:"Gym sintético",obName:"Gym sintético",category:"deudas",debtId:"gym"});
  const s=base({debts:[gym],expenses:base().expenses.concat([x])});
  assert.equal(nov30.debtBalance(gym),0);
  assert.equal(nov30.debtLeft(gym),0);
  const st=nov30.debtPaymentState(s,gym,2026,11,30);
  assert.equal(st.paid,true,"cobrada, aunque con 69 céntimos de más");
  assert.equal(cts(st.paidAmount),17517);
  const p=nov30.planChargesMonth(s,11,2026,30);
  assert.equal(p.pendingBills.filter(x=>x.id==="debt_gym").length,0,"no sale vencida");
  assert.equal(p.paidBills.filter(x=>x.id==="debt_gym").length,1);
  // Sin cargo sigue pendiente (lo fija deuda-ultima-cuota-sin-cargo).
  assert.equal(nov30.debtPaymentState(base({debts:[gym]}),gym,2026,11,30).paid,false);
});

// Deudas leía «pagada sí/no» del reparto: con 195 cobrados decía «0,00 pagados», y cobrada a 660,90
// decía 660 (cuadre de la 4.26.273). Lo pagado y lo que falta salen de `debtPaymentState`, como Recibos.
test("reparto: con 195 de 660, la deuda lleva 195 pagados y 465 por pagar (lo que lee Deudas)",()=>{
  const s=marcar(dic,estado([trozo1]));
  const x=dic.planReparto(s,{}).deudas.find(d=>d.id==="pc");
  assert.ok(x,"la cuota está en el periodo");
  assert.equal(x.pagada,false);
  assert.equal(x.pagadoC,19500);
  assert.equal(x.faltaC,46500);
  assert.equal(cts(x.parcial.pagado),19500);
});
test("reparto: cobrada a 660,90 enlazada a mano, lo pagado es lo que cobró el banco y no falta nada",()=>{
  const x0=cargo("cm","2026-12-01T10:00:00.000Z",660.9,{category:"deudas",debtId:"pc",debtManual:true});
  const s=estado([x0]);
  const x=dic.planReparto(s,{}).deudas.find(d=>d.id==="pc");
  assert.equal(x.pagada,true);
  assert.equal(x.pagadoC,66090);
  assert.equal(x.faltaC,0);
});

if(fallos){ console.log(`cobros-parciales: ${fallos} fallan`); process.exit(1); }
console.log(`cobros-parciales: ${total} pruebas OK`);

// LOS TRES FALLOS DE LA CUENTA DE LA PAREJA (02/12/2026), con la forma de sus datos reales y cifras
// redondeadas o inventadas (nunca nombres ni IBAN de una cartera real):
//   1. La nómina prevista de 1.400 € cobró 1.400,25 con el nombre de la empresa: al céntimo no casaba.
//   2. El traspaso de CaixaBank a Trade Republic contó como ingreso; «Es un traspaso entre mis cuentas»
//      no salía porque su cuenta de TR no sabe su IBAN (el puente no lo trae) y tuvo que borrar la fila.
//   3. Su recibo «Lloguer» de 600 € (TR, cuenta «para todo») enlazado a mano seguía sumando al
//      presupuesto del mes: 600 € dentro de un presupuesto de 350.
// Los contraejemplos protegen que las reglas no se ensanchen de más.
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const source=file=>fs.readFileSync(new URL("../"+file,import.meta.url),"utf8").replaceAll("\r\n","\n");
const order=JSON.parse(source("src/build-order.json"));
const shell=source("src/shell.html");
const AHORA=Date.parse("2026-12-02T12:00:00Z");
const c=loadPureLogic(shell.replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>source("src/modules/"+f)).join("\n")));
c.Date=class extends Date{ constructor(...a){ super(...(a.length?a:[AHORA])); } static now(){ return AHORA; } };

const copia=x=>JSON.parse(JSON.stringify(x));
let n=0;
const check=(nombre,fn)=>{ fn(); n++; console.log("  ✓ "+nombre); };
const uuid=i=>"00000000-0000-4000-8000-"+String(i).padStart(12,"0");
const fila=(i,ent,date,amount,merchant,category,extra)=>Object.assign({id:uuid(i),ent,date:date+"T11:00:00.000Z",amount,merchant,obName:merchant,category,source:"ob",status:"BOOK"},extra||{});
const estado=(expenses,cambios)=>copia(Object.assign({
  _historyOwner:"owner-prueba",
  accounts:[{id:"tr",ent:"trade_republic",role:"ambos",spendFrom:true,value:6000},{id:"cx",ent:"caixabank",role:"fijos",value:30,bankIban:"ES00CX"}],
  fixed:[],debts:[],oneoffs:[],flows:[],goals:[],expenses,bankTx:[],deleted:[],investments:[],assets:[],aportaciones:[],obAccounts:[],budget:350,
  settings:{profile:{fullName:"Nadia Prueba Ejemplo"}}},cambios||{}));

/* ---------- 1. Nómina con céntimos de diferencia ---------- */
const SOU={id:"sou",to:"caixabank",kind:"income",name:"Sou",when:"last",amount:1400};
const NOMINA=fila(1,"caixabank","2026-11-30",-1400.25,"EMPRESA EJEMPLO S.A.","ingreso",{obAcc:"ES00CX"});
check("la nómina de 1.400,25 casa sola con el «Sou» de 1.400",()=>{
  const s=estado([NOMINA],{flows:[SOU]});
  const st=c.flowEstadoMes(s,s.flows[0],2026,11,30);
  assert.equal(st.llego,true);
  assert.equal(st.expense&&st.expense.id,NOMINA.id,"antes salía «sin movimiento»: exigía el céntimo exacto sin nombre");
  assert.equal(st.auto,true);
});
check("a mano también se puede elegir, con su importe distinto",()=>{
  const s=estado([NOMINA],{flows:[SOU]});
  assert.ok(c.flowFilasElegibles(s,s.flows[0],2026,11,30).some(x=>x.id===NOMINA.id));
  const u=c.flowEnlazar(s,"sou",NOMINA.id,2026,11,30);
  assert.notEqual(u,s);
  assert.equal(c.flowEstadoMes(u,u.flows[0],2026,11,30).expense.id,NOMINA.id);
});
check("contraejemplo: un 2 % de diferencia sin nombre no casa solo",()=>{
  const otra=fila(2,"caixabank","2026-11-30",-1428,"EMPRESA EJEMPLO S.A.","ingreso");
  const s=estado([otra],{flows:[SOU]});
  assert.equal(c.flowEstadoMes(s,s.flows[0],2026,11,30).expense,undefined);
});
check("contraejemplo: con dos candidatos parecidos no elige ninguno",()=>{
  const otra=fila(3,"caixabank","2026-11-29",-1399.80,"OTRA EMPRESA","ingreso");
  const s=estado([NOMINA,otra],{flows:[SOU]});
  assert.equal(c.flowEstadoMes(s,s.flows[0],2026,11,30).expense,undefined);
});
check("contraejemplo: un ingreso pequeño sigue al céntimo (Bizum de 5 € no es el de 5,25)",()=>{
  const spot={id:"sp",to:"caixabank",kind:"income",name:"Parte Spotify",day:15,amount:5.25};
  const biz=fila(4,"caixabank","2026-11-15",-5,"Ruth","ingreso");
  const s=estado([biz],{flows:[spot]});
  assert.equal(c.flowEstadoMes(s,s.flows[0],2026,11,20).expense,undefined);
});

/* ---------- 2. Traspaso CaixaBank → Trade Republic ---------- */
const SALE=fila(10,"caixabank","2026-11-30",1380,"Nadia Prueba Ejemplo","traspaso",{obAcc:"ES00CX"});
const ENTRA=fila(11,"trade_republic","2026-11-30",-1380,"Movimiento","ingreso",{obAcc:"ES00TR"});
check("el par Caixa → TR se reconoce solo y la llegada no es ingreso",()=>{
  const s=estado([NOMINA,SALE,ENTRA]);
  assert.equal(c.traspasoPropioDerivado(ENTRA,s),true);
  assert.equal(c.expenseBucket(ENTRA,s),"neutra");
});
check("sin la otra pata, la llegada a TR (cuenta sin IBAN) se puede marcar como traspaso a mano",()=>{
  const s=estado([NOMINA,ENTRA]);
  const p=c.incomeOwnTransferPlan(s,s.expenses[1]);
  assert.ok(p,"antes no salía: la cuenta de TR no declara IBAN");
  assert.equal(p.category,"traspaso");
  assert.equal(c.incomeOwnTransferPlanValid(s,p),true);
});
check("contraejemplo: si la cuenta declara otro IBAN, el movimiento no es de ella",()=>{
  const s=estado([ENTRA],{accounts:[{id:"tr",ent:"trade_republic",role:"ambos",value:6000,bankIban:"ES00OTRA"},{id:"cx",ent:"caixabank",role:"fijos",value:30,bankIban:"ES00CX"}]});
  assert.equal(c.incomeOwnTransferPlan(s,s.expenses[0]),null);
});
check("contraejemplo: con dos cuentas del mismo banco sin IBAN no se adivina cuál",()=>{
  const s=estado([ENTRA],{accounts:[{id:"tr",ent:"trade_republic",role:"ambos",value:6000},{id:"tr2",ent:"trade_republic",role:"fijos",value:1},{id:"cx",ent:"caixabank",role:"fijos",value:30,bankIban:"ES00CX"}]});
  assert.equal(c.incomeOwnTransferPlan(s,s.expenses[0]),null);
});

/* ---------- 3. Recibo enlazado a mano en una cuenta «para todo» ---------- */
const LLOGUER={id:"llog",day:1,freq:"mes",name:"Lloguer",amount:600,account:"trade_republic",category:"hogar"};
const PAGO=fila(20,"trade_republic","2026-12-01",600,"Lloguer","recibos",{obName:"Movimiento",obAcc:"ES00TR"});
const CAFE=fila(21,"trade_republic","2026-12-02",3.2,"Panaderia Ejemplo","super",{obAcc:"ES00TR"});
const gastado=s=>c.monthBudgetStats(s,new Date(2026,11,2,12).getTime()).spent;
check("enlazado a mano, el cargo del recibo deja de sumar en el presupuesto y el recibo sigue pagado",()=>{
  const s=estado([PAGO,CAFE],{fixed:[LLOGUER]});
  assert.equal(Math.round(gastado(s)*100),60320,"sin enlazar es un gasto más");
  const l=c.linkFixedPayment(s,PAGO.id,"llog",2026,12,2);
  assert.notEqual(l,s);
  const r=c.marcarCargosEnlazados(l,2026,12,2,PAGO.id);
  assert.equal(r.subir.length,1);
  assert.equal(r.subir[0].reciboId,"llog");
  const fila2=r.state.expenses.find(x=>x.id===PAGO.id);
  assert.equal(c.expenseCountsBudget(fila2,r.state),false);
  assert.equal(c.expenseBucket(fila2,r.state),"recibo");
  assert.equal(Math.round(gastado(r.state)*100),320,"antes: 603,20 de un presupuesto de 350");
  assert.equal(c.fixedPaymentState(r.state,r.state.fixed[0],2026,12,2).paid,true);
});
check("el enlace que ya estaba (sin marca) la gana al leer el banco, y el saldo pintado no se mueve",()=>{
  const l=c.linkFixedPayment(estado([PAGO,CAFE],{fixed:[LLOGUER]}),PAGO.id,"llog",2026,12,2);
  const r=c.marcarCargosEnlazados(l,2026,12,2);
  assert.equal(JSON.stringify(r.subir.map(x=>x.id)),JSON.stringify([PAGO.id]));
  const i0=c.insumosSaldoGasto(l), i1=c.insumosSaldoGasto(r.state);
  assert.equal(c.saldoCuentaMostrada(r.state.accounts[0],i1).toFixed(2),c.saldoCuentaMostrada(l.accounts[0],i0).toFixed(2));
  assert.equal(c.marcarCargosEnlazados(r.state,2026,12,2).subir.length,0,"dos pasadas no marcan dos veces");
});
check("deshacer quita la marca: vuelve a ser un gasto",()=>{
  const l=c.linkFixedPayment(estado([PAGO,CAFE],{fixed:[LLOGUER]}),PAGO.id,"llog",2026,12,2);
  const r=c.marcarCargosEnlazados(l,2026,12,2,PAGO.id);
  const u=c.desmarcarCargoEnlazado(c.linkFixedPayment(r.state,PAGO.id,null,2026,12,2),PAGO.id,"llog");
  assert.equal(u.e.reciboId,undefined);
  assert.equal(Math.round(gastado(u.state)*100),60320);
});
check("contraejemplo: un cargo de otro banco enlazado al recibo no se marca (la marca es del banco del recibo)",()=>{
  const otro=fila(22,"caixabank","2026-12-01",600,"Lloguer","recibos",{obAcc:"ES00CX"});
  const s=estado([otro,CAFE],{fixed:[LLOGUER]});
  const l=c.linkFixedPayment(s,otro.id,"llog",2026,12,2);
  assert.equal(c.marcarCargosEnlazados(l,2026,12,2).subir.length,0);
});
check("contraejemplo: sin prueba de pago de esa fila no se marca nada",()=>{
  const s=estado([PAGO,CAFE],{fixed:[LLOGUER]});
  assert.equal(c.marcarCargosEnlazados(s,2026,12,2).state,s);
});
console.log(`pareja-nomina-traspaso-recibo: ${n} OK`);

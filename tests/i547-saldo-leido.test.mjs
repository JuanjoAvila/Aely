import assert from "node:assert/strict";
import { test } from "node:test";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";
const c=loadPureLogicFromFile();
let now=0;
c.Date=class extends Date { constructor(...a){ super(...(a.length?a:[now])); } static now(){ return now; } };
const reloj=s=>{now=+new Date(s);};
const iban="ES00SINTETICA0547";
const blank=()=>({_dataVer:6,_dynBalAnchored:true,_netoUnaCuenta:true,trAnchor:"2026-12",cierreSinDiaria:"2026-12",fixed:[],bankTx:[],expenses:[],oneoffs:[],flows:[],deleted:[],investments:[],assets:[],aportaciones:[],obAccounts:[],debts:[],goals:[],settings:{expenseBanks:["trade_republic","bbva"]},accounts:[{id:"a",ent:"trade_republic",role:"ambos",spendFrom:true,value:0,inject:900},{id:"b",ent:"bbva",role:"fijos",value:0,bankIban:iban}]});
const read=(s,t=1000,b=500,ts=now)=>{const i=c.insumosSaldoGasto(s);s=c.applyTrCash(s,t,{injTR:i.injTR,spentByBank:i.spentByBank,paidNetByBank:i.paidNetByBank,roundupThisMonth:i.roundup,monthlyInvestThisMonth:i.monthlyInvest});return c.applyBankBalances(s,[{aspsp:"BBVA",ok:true,accountPhases:1,accounts:[{uid:"u",iban,ok:true,balanceOk:true,balanceAt:new Date(ts).toISOString(),balances:[{type:"CLBD",amount:String(b),currency:"EUR"}]}]}]).state;};
const show=s=>s.accounts.map(a=>c.saldoCuentaMostrada(a,c.insumosSaldoGasto(s)));
const gasto=(id,date,amount,ent,source="manual",at=now)=>({id,date,amount,ent,source,apuntadoAt:at,merchant:"Prueba sintetica",category:"super"});
test("saldo banco menos compra manual posterior, no previsiones ni fila de banco",()=>{
 reloj("2026-12-30T09:00:00");let s=blank();s.expenses=[gasto("antes","2026-12-30",30,"trade_republic")];s=read(s);
 reloj("2026-12-30T09:10:00");s.expenses=s.expenses.concat([gasto("nuevo","2026-12-30",20,"trade_republic"),gasto("banco","2026-12-30",33,"bbva","ob")]);
 assert.deepEqual(Array.from(show(s)),[980,500]);
 reloj("2027-01-01T10:00:00");assert.deepEqual(Array.from(show(c.reconcileTR(JSON.parse(JSON.stringify(s))))),[980,500]);
 s=read(s,980,500);assert.deepEqual(Array.from(show(s)),[980,500]);
});
test("solo saldo de su cuenta y no antiguo dia",()=>{
 reloj("2026-12-30T09:00:00");let s=read(blank());reloj("2026-12-30T09:10:00");
 s.expenses=[gasto("g1","2026-12-29",20,"bbva"),gasto("g2","2026-12-30",20,"bbva"),gasto("g3","2026-12-30",-60,"bbva")];
 assert.deepEqual(Array.from(show(s)),[1000,480]);
});
test("lectura de banco antigua no pisa la nueva",()=>{
 reloj("2026-12-31T12:00:00");let s=read(blank());reloj("2026-12-31T12:01:00");s=read(s,1000,400,now-120000);
 assert.deepEqual(Array.from(show(s)),[1000,500]);
});
import vm from "node:vm";
import fs from "node:fs";
const app=fs.readFileSync(new URL("../src/modules/11-app-main.js",import.meta.url),"utf8").replace(/\r\n/g,"\n");
const ai=app.indexOf("const totals=useMemo(()=>{"),af=app.indexOf("\n\n  const budgetMonth=",ai);
const totalsDe=vm.runInNewContext("(function(state,calendarDay){"+app.slice(ai,af)+";return totals;})",c);
const wi=app.indexOf("const widgetSafeLiq=(function(){"),wf=app.indexOf("})();",wi);
const widgetDe=vm.runInNewContext("(function(state,totals,trAccW,widgetSinLeer){"+app.slice(wi,wf)+"})();return widgetSafeLiq;})",c);
test("Inicio, Cartera y widget toman el recibo real, y Te llega aparta el futuro",()=>{
 reloj("2026-12-30T09:00:00");let s=blank();s.fixed=[{id:"f",name:"Recibo sintético",account:"trade_republic",amount:100,day:31,freq:"mensual"}];s=read(s);
 reloj("2026-12-30T10:00:00");s.expenses=[gasto("g","2026-12-30",20,"trade_republic")];
 const t=totalsDe(s,"2026-12-30");
 assert.equal(t.bankBal.trade_republic,980);
 assert.equal(show(s)[0],980);
 assert.equal(t.projectedByBank.trade_republic,880);
 assert.equal(widgetDe(s,t,s.accounts[0],false),880);
});
test("copia antigua guardada mas tarde no borra el recibo reciente al fusionar",()=>{
 reloj("2026-12-28T10:00:00");const old=read(blank(),2000,1100);
 old._savedAt=now;const base=c.estadoSyncBase(old);
 reloj("2026-12-31T10:00:00");const nuevo=read(JSON.parse(JSON.stringify(old)),1800,900);
 nuevo._savedAt=now;
 reloj("2027-01-01T10:00:00");const stale=c.reconcileTR(JSON.parse(JSON.stringify(old)));stale._savedAt=now;delete stale.accounts[0].leido;delete stale.accounts[1].leido;
 const f=c.fusionarEstado3(base,stale,nuevo,{localNewer:true});
 const s=c.reconcileTR(f.estado);
 assert.deepEqual(Array.from(show(s)),[1800,900]);
 const sinBase=c.fusionarEstado3({},stale,nuevo,{localNewer:true});
 assert.deepEqual(Array.from(show(sinBase.estado)),[1800,900]);
});
test("un aparato instalado de nuevo conserva el recibo y no cuenta una compra ya leida",()=>{
 reloj("2026-12-31T09:00:00");let s=blank();s.expenses=[gasto("antes","2026-12-31",40,"trade_republic")];s=read(s);
 reloj("2027-01-01T08:00:00");const n=c.reconcileTR(JSON.parse(JSON.stringify(s)));
 assert.deepEqual(Array.from(show(n)),[1000,500]);
 n.expenses.push(gasto("otro","2027-01-01",20,"trade_republic"));
 assert.deepEqual(Array.from(show(n)),[980,500]);
});
test("Te llega conserva traspaso vencido sin evidencia y no reserva dos veces el ya incluido",()=>{
 reloj("2026-12-30T09:00:00");let s=blank();s.flows=[{id:"f",kind:"transfer",name:"A la diaria",amount:100,from:"bbva",to:"trade_republic",day:1,freq:"mes"}];
 s=read(s,1000,500);reloj("2027-01-02T09:00:00");s=c.reconcileTR(s);
 let t=totalsDe(s,"2027-01-02");assert.equal(t.bankBal.bbva,500);assert.equal(t.projectedByBank.bbva,400);
 reloj("2026-12-31T09:00:00");let n=blank();n.flows=s.flows;n.expenses=[{...gasto("tras","2026-12-30",100,"bbva","ob"),merchant:"Traspaso a la diaria",category:"traspaso",status:"BOOK"}];
 n=read(n,1000,500);reloj("2027-01-02T09:00:00");n=c.reconcileTR(n);t=totalsDe(n,"2027-01-02");
 assert.equal(t.bankBal.bbva,500);assert.equal(t.projectedByBank.bbva,500);
});
test("cuenta leida no inventa aportacion fija ni patrimonio por previsiones",()=>{
 reloj("2026-12-30T09:00:00");let s=blank();s.accounts[0].monthlyInvest=100;s.accounts[0].interestApr=12;s=read(s);
 reloj("2027-01-02T09:00:00");s=c.reconcileTR(s);const t=totalsDe(s,"2027-01-02");
 assert.equal(t.liquid,1500);assert.equal(t.netWorth,1500);
});
test("respuesta tardia no absorbe una compra que ocurrio despues de la lectura",()=>{
 reloj("2026-12-30T09:00:00");const at=now;
 reloj("2026-12-30T09:10:00");let s=blank();s.expenses=[gasto("tras","2026-12-30",20,"bbva")];
 s=read(s,1000,500,at);
 assert.deepEqual(Array.from(show(s)),[1000,480]);
});

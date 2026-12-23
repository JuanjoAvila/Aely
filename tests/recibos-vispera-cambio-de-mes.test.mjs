// f860b: la víspera del recibo o la cuota del DÍA 1 cae el último día del mes anterior.
// El calendario del worker era solo del mes en curso y el efecto web solo miraba ese mes:
// el alquiler, la hipoteca o cualquier cuota sin día (día 1) no avisaban nunca.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";
import { codeMask } from "../scripts/beta-source-code.mjs";

const root=new URL("../",import.meta.url);
const source=f=>fs.readFileSync(new URL(f,root),"utf8").replaceAll("\r\n","\n");
const main=source("src/modules/11-app-main.js");
const order=JSON.parse(source("src/build-order.json"));
const pureHTML=source("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>source("src/modules/"+f)).join("\n"));
function block(start,open,close){
  const mask=codeMask(main);let i=mask.indexOf(open,start),depth=1,end=i+1;
  for(;depth&&end<mask.length;end++){ if(mask[end]===open) depth++; else if(mask[end]===close) depth--; }
  return main.slice(start,end);
}
function fn(name){ const st=main.indexOf("function "+name+"(");assert(st>=0);return block(st,"{","}"); }

function harness(y,m,d){
  const c=loadPureLogic(pureHTML);
  const clock=new Date(y,m-1,d,12).getTime();
  c.Date=class extends Date { constructor(...a){ super(...(a.length?a:[clock])); } static now(){ return clock; } };
  c.localStorage={getItem:()=>null,setItem:()=>{}};
  vm.runInNewContext(fn("receiptEveProducer"),c);
  const day=y+"-"+String(m).padStart(2,"0")+"-"+String(d).padStart(2,"0");
  const ts=main.indexOf("const totals=useMemo(()=>{"),te=main.indexOf("\n\n  const budgetMonth=",ts);
  const totals=vm.runInNewContext("(function(state,calendarDay){"+main.slice(ts,te)+";return totals;})",c);
  const ms=main.indexOf("const alertCalendar=useMemo(function(){"),me=main.indexOf("const alertCalendarOf=",ms);
  const calendar=vm.runInNewContext("(function(state,totals,calendarDay,localStorage,useMemo){"+main.slice(ms,me)+"return alertCalendar;})",c);
  const rs=main.indexOf("useEffect(function(){",main.indexOf("// Recordatorio de recibos:"));
  const reminder=vm.runInNewContext("(function(state,locked,showAuth,totals,alertCalendar,alertCalendarOf,natPlugin,localStorage,useEffect){"+block(rs,"(",")")+";})",c);
  return {c,day,
    run(s){
      const t=totals(s,day),cal=calendar(s,t,day,{getItem:()=>null},f=>f());
      const sent=[],keys=[];
      reminder(s,false,false,t,cal,()=>cal,()=>({showNotification:n=>{sent.push(n);return Promise.resolve();}}),
        {getItem:()=>null,setItem:k=>keys.push(k)},f=>f());
      return {t,cal,sent,keys};
    }};
}
function fixture(){
  return {onboarded:true,accounts:[{id:"a",ent:"sabadell",role:"fijos",value:2000,saldoLeidoAt:"2026-10-30T08:00:00Z"}],
    fixed:[{id:"alq",name:"Alquiler sintético",amount:650,freq:"mes",day:1,account:"sabadell"}],
    debts:[{id:"h",name:"Cuota sintética",monthly:120,value:5000,account:"sabadell"}],
    expenses:[],bankTx:[],oneoffs:[],flows:[],deleted:[],investments:[],assets:[],aportaciones:[],obAccounts:[],settings:{}};
}
let n=0;const check=(name,f)=>{f();n++;console.log("ok "+name);};

check("último día: el calendario del worker es el del mes de mañana con lo del día 1",()=>{
  const h=harness(2026,10,31),{cal}=h.run(fixture());
  assert.equal(cal.ym,"2026-11");
  const alq=cal.charges.find(x=>x.id==="alq"),deu=cal.charges.find(x=>x.id==="debt_h");
  assert(alq&&alq.day===1&&alq.amount===650,"alquiler del día 1 en el calendario");
  assert(deu&&deu.day===1,"cuota sin día (día 1) en el calendario");
  assert.equal(alq.eve.dueOn,"2026-11-01","el worker acepta el texto calculado hoy para mañana");
  assert.equal(alq.eve.calculatedOn,"2026-10-31");
});
check("último día con la app abierta: avisa la víspera del día 1, sellado con su mes",()=>{
  const h=harness(2026,10,31),{sent,keys}=h.run(fixture());
  assert(keys.includes("_rc1_alq_2026-11"),"sello del alquiler: "+keys.join(","));
  assert(keys.includes("_rc1_debt_h_2026-11"),"sello de la cuota");
  assert(sent.some(x=>/Alquiler sintético/.test(x.body)),"notificación del alquiler");
});
check("diciembre pasa a enero del año siguiente",()=>{
  const h=harness(2026,12,31),{cal,keys}=h.run(fixture());
  assert.equal(cal.ym,"2027-01");assert(keys.includes("_rc1_alq_2027-01"));
});
check("cualquier otro día no cambia: calendario del mes en curso y sin aviso del día 1",()=>{
  const h=harness(2026,10,30),{cal,keys}=h.run(fixture());
  assert.equal(cal.ym,"2026-10");assert(!keys.some(k=>/_2026-11$/.test(k)));
});
check("pagado por adelantado (paidYm del mes siguiente): no avisa",()=>{
  const s=fixture();s.fixed[0].paidYm=2026*12+11;
  const h=harness(2026,10,31),{cal,keys}=h.run(s);
  assert(!cal.charges.some(x=>x.id==="alq"));assert(!keys.includes("_rc1_alq_2026-11"));
});
check("gordo del día 2 avisa con 2 días de antelación desde el mes anterior",()=>{
  const s=fixture();s.fixed[0].day=2;s.debts=[];
  const h=harness(2026,10,31),{keys}=h.run(s);
  assert(keys.includes("_rc_alq_2026-11_2"),"aviso de gordo cerca: "+keys.join(","));
  const h2=harness(2026,10,28),r2=h2.run(s);assert(!r2.keys.some(k=>/2026-11/.test(k)),"a 5 días, nada");
});
check("cobrado por adelantado el último hábil (cargo del mismo nombre e importe): no avisa",()=>{
  const s=fixture();
  s.bankTx=[{id:"t1",ent:"sabadell",date:"2026-10-30",amount:650,merchant:"Alquiler sintético",status:"BOOK"},
    {id:"t2",ent:"sabadell",date:"2026-10-30",amount:120,merchant:"Cuota sintética",status:"BOOK"}];
  const h=harness(2026,10,31),{cal,keys}=h.run(s);
  assert(!cal.charges.some(x=>x.id==="alq"),"el worker no debe avisar del alquiler ya cobrado");
  assert(!cal.charges.some(x=>x.id==="debt_h"),"ni de la cuota ya cobrada");
  assert(!keys.includes("_rc1_alq_2026-11"),"sin aviso web del alquiler: "+keys.join(","));
  assert(!keys.includes("_rc1_debt_h_2026-11"),"sin aviso web de la cuota");
});
check("un cargo de fin de mes con otro importe no adelanta nada: sigue avisando",()=>{
  const s=fixture();s.bankTx=[{id:"t1",ent:"sabadell",date:"2026-10-30",amount:300,merchant:"Alquiler sintético",status:"BOOK"}];
  const h=harness(2026,10,31),{keys}=h.run(s);
  assert(keys.includes("_rc1_alq_2026-11"));
});
// #1162, orden 99: el cargo del 2/12 pagó noviembre; la marca «diciembre, día 2» que dejó no calla la víspera del 30.
check("la marca de un cargo que pagó el mes de antes no calla la víspera",()=>{
  const s=fixture();s.debts=[];
  Object.assign(s.fixed[0],{day:30,paidYm:2026*12+12,paidDay:2});
  s.bankTx=["2026-10-30","2026-12-02"].map((date,i)=>({id:"t"+i,ent:"sabadell",date,amount:650,merchant:"Alquiler sintético",status:"BOOK"}));
  const {cal,keys}=harness(2026,12,29).run(s);
  assert(cal.charges.some(x=>x.id==="alq"),"en el calendario del worker");
  assert(keys.includes("_rc1_alq_2026-12"),"aviso web: "+keys.join(","));
  s.bankTx=s.bankTx.concat({id:"t9",ent:"sabadell",date:"2026-12-29",amount:650,merchant:"Alquiler sintético",status:"BOOK"});
  const ya=harness(2026,12,29).run(s);
  assert(!ya.cal.charges.some(x=>x.id==="alq")&&!ya.keys.includes("_rc1_alq_2026-12"),"con el del 30 ya cobrado, callado");
});
check("tocar el aviso abre ese recibo o esa cuota en Plan",()=>{
  const h=harness(2026,10,31),{sent}=h.run(fixture());
  const alq=sent.find(x=>/Alquiler sintético/.test(x.body)),deu=sent.find(x=>/Cuota sintética/.test(x.body));
  assert.equal(alq&&alq.gotoTarget,"recibo|alq");assert.equal(deu&&deu.gotoTarget,"recibo|debt_h");
  const st=main.indexOf("const handleGoto=function(g){");assert(st>=0);
  const goto=[],tabs=[];
  const hg=vm.runInNewContext("(function(setTab,setPlanGoto,stateRef,tabOrderOf){"+block(st,"{","}")+";return handleGoto;})",h.c)(
    i=>tabs.push(i),g=>goto.push(g),{current:{}},()=>["dash","gastos","plan","cartera"]);
  hg("recibo|alq");hg("recibo|debt_h");
  assert.deepEqual(tabs,[2,2]);
  assert.equal(goto[0].id,"recibos");assert.equal(goto[0].reciboId,"alq");
  assert.equal(goto[1].id,"deudas");assert.equal(goto[1].debtId,"h");
});
console.log("recibos-vispera-cambio-de-mes: "+n+" comprobaciones");
